/* trainer-email-signin.js: the trainer desk's rules and requests for email sign-in. trainer-logins.js draws them.
   - How a pasted invite list is read, and the words for every answer the service gives.
   - Each request: invite, the invites not used yet, resend, cancel, and set or remove a login's email.
   Nothing here shows while the backend has email sign-in switched off.
   The desk never sees a full address after it is sent (only a hint like a…@example.com), or any link. */
(function () {
  "use strict";

  // One entry per line that has words, in order: "Ada Lovelace, ada@example.com", "ada@example.com, Ada Lovelace",
  // "Ada Lovelace <ada@example.com>" or tab-separated (pasted from a sheet). Any other line is bad, with a guess at
  // its two parts for the trainer to put right.
  function parseInviteLines(text) {
    return String(text || "").split(/\r?\n/).map((raw, at) => ({ line: raw.trim(), at })).filter(x => x.line).map(({ line, at }) => {
      const angle = /^(.*)<([^<>\s]+@[^<>\s]+)>\s*$/.exec(line);
      let name = "", email = "";
      if (angle) { name = angle[1]; email = angle[2]; }
      else {
        const parts = line.split(/[,\t;]+/).map(p => p.trim()).filter(Boolean);
        const found = parts.findIndex(p => /^[^\s@]+@[^\s@]+$/.test(p));
        if (found >= 0) { email = parts[found]; name = parts.filter((_, i) => i !== found).join(" "); }
      }
      const tidy = s => s.replace(/["']/g, "").replace(/\s+/g, " ").trim();
      name = tidy(name);
      if (name && email) return { at, line, name, email, bad: false };
      if (!email) {
        const parts = line.split(/[,\t;]+/).map(p => p.trim()).filter(Boolean), last = parts[parts.length - 1] || "";
        const word = line.split(/[\s,;<>]+/).find(w => w.includes("@")) || (parts.length > 1 && !/\s/.test(last) ? last : "");
        email = word;
        name = tidy((word ? line.replace(word, " ") : line).replace(/[<>,;\t]+/g, " "));
      }
      return { at, line, name, email, bad: true };
    });
  }
  function parseInviteList(text) {
    const all = parseInviteLines(text);
    return { entries: all.filter(x => !x.bad).map(x => ({ name: x.name, email: x.email })), bad: all.filter(x => x.bad).map(x => x.line) };
  }
  function looksLikeEmail(s) { return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s); }

  const RESULT_TEXT = {
    bad_email: "not an email address",
    no_name: "no name",
    duplicate: "listed twice",
    already_linked: "already set up; they can sign in with their email",
    send_failed: "the email didn't send; try again",
    daily_cap: "today's email limit is reached; try tomorrow",
    no_login: "no login with this name in your cohorts. Pick a cohort to add one, or check the spelling",
    name_shared: "two logins share this name. Use Add email on the right row instead",
    login_has_email: "this login already has an email",
    bad_cohort: "that cohort doesn't exist",
    cohort_not_yours: "that cohort isn't one of yours",
    site_url_not_set: "the site address isn't set on the backend yet (SIGNIN_SITE_URL), so links can't be made",
  };
  const EMAIL_TEXT = {
    bad_email: "That isn't an email address.",
    email_in_use: "That email is already on another login.",
    owner_code_only: "Owner logins sign in with their access code only.",
  };
  const STATE_TEXT = { expired: "Expired", locked: "Locked (5 wrong codes)" };
  // "Today", "Yesterday" or "3 days ago".
  function sentWord(at, now) {
    const t = Date.parse(at || "");
    if (!isFinite(t)) return "";
    const day = (ms) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
    const n = Math.round((day(now == null ? Date.now() : now) - day(t)) / 864e5);
    return n <= 0 ? "Today" : n === 1 ? "Yesterday" : n + " days ago";
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c])); }

  let OPTS = null;
  let ON = false;

  // status 0 is a dropped connection.
  async function api(path, body) {
    const init = { headers: OPTS.headers() };
    if (body !== undefined) { init.method = "POST"; init.body = JSON.stringify(body); }
    try {
      const r = await fetch(OPTS.run + path, init);
      let data = null; try { data = await r.json(); } catch (e) { data = null; }
      return { ok: !!(r.ok && data && data.ok), status: r.status, data };
    } catch (e) { return { ok: false, status: 0, data: null }; }
  }
  // cohort: where a login is added for a name nobody has yet; "" adds none.
  const invite = (entries, cohort) => api("/auth/email/invite", cohort ? { entries, cohort } : { entries });
  const invites = () => api("/auth/email/invites");
  const resend = (ref, cohort) => api("/auth/email/invite/resend", cohort ? { ref, cohort } : { ref });
  const cancel = (ref) => api("/auth/email/invite/cancel", { ref });
  const setEmail = (id, email) => api("/auth/set-email", { id, email });

  // Trainers sign in by email too (fde-backend PR 98, Charles Dec 10: "we want trainer to have email sign-in too").
  // Only an owner may set a trainer's email (canManage), and owner logins stay code-only: the backend answers
  // owner_code_only, so your own row as an owner and every trainer row a non-owner sees say "Code only".
  function mayEmail(l) {
    const you = (OPTS && OPTS.you && OPTS.you()) || {};
    return ON && !!l && !(l.role === "trainer" && (!you.owner || l.id === you.id));
  }
  function emailCell(l) {
    if (!ON || !l) return "";
    if (!mayEmail(l)) return "<span class=\"muted\">Code only</span>";
    if (l.email) return esc(l.email);
    return "<button class=\"linkish\" type=\"button\" data-email-add=\"" + esc(l.id) + "\">Add email<span class=\"vh\"> for " + esc(l.name) + "</span></button>";
  }

  // opts: { run, headers(), you() }; you() is { id, owner } from /auth/list. Resolves true when email sign-in is on.
  async function mount(opts) {
    OPTS = opts;
    try {
      const r = await fetch(opts.run + "/auth/email/status");
      const d = r.ok ? await r.json() : null;
      ON = !!(d && d.on);
    } catch (e) { ON = false; }
    return ON;
  }

  const api_ = { parseInviteList, parseInviteLines, looksLikeEmail, RESULT_TEXT, EMAIL_TEXT, STATE_TEXT, sentWord, mount, mayEmail, emailCell, invite, invites, resend, cancel, setEmail, isOn: () => ON };
  if (typeof window !== "undefined") window.FDETrainerEmail = api_;
  if (typeof module !== "undefined" && module.exports) module.exports = api_;
})();
