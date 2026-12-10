/* trainer-email-signin.js: the trainer desk's side of email sign-in (Logins tab).
   - "Email sign-in" card: paste "Name, email" lines, send one-time invite links,
     and see invites not used yet with Resend and Cancel.
   - Existing logins: each learner's email (a hint like a…@example.com) with
     Remove email, or Add email for someone whose invite can't be used.
   Everything stays hidden while the backend has email sign-in switched off.
   The desk never sees a full address after it is sent, or any link. */
(function () {
  "use strict";

  // "Ada Lovelace, ada@example.com", "ada@example.com, Ada Lovelace",
  // "Ada Lovelace <ada@example.com>" or tab-separated (pasted from a sheet).
  function parseInviteList(text) {
    const entries = [], bad = [];
    String(text || "").split(/\r?\n/).forEach(raw => {
      const line = raw.trim();
      if (!line) return;
      const angle = /^(.*)<([^<>\s]+@[^<>\s]+)>\s*$/.exec(line);
      let name = "", email = "";
      if (angle) { name = angle[1]; email = angle[2]; }
      else {
        const parts = line.split(/[,\t;]+/).map(p => p.trim()).filter(Boolean);
        const at = parts.findIndex(p => /^[^\s@]+@[^\s@]+$/.test(p));
        if (at >= 0) { email = parts[at]; name = parts.filter((_, i) => i !== at).join(" "); }
      }
      name = name.replace(/["']/g, "").replace(/\s+/g, " ").trim();
      email = email.trim();
      if (!email || !name) bad.push(line); else entries.push({ name, email });
    });
    return { entries, bad };
  }

  const RESULT_TEXT = {
    bad_email: "not an email address",
    no_name: "no name",
    duplicate: "listed twice",
    already_linked: "already set up; they can sign in with their email",
    send_failed: "the email didn't send; try again",
    daily_cap: "today's email limit is reached; try tomorrow",
    no_login: "no login with this name in your cohorts. Pick a cohort above to add one, or check the spelling",
    name_shared: "two logins share this name. Use Add email on the right row instead",
    login_has_email: "this login already has an email",
    bad_cohort: "that cohort doesn't exist",
    cohort_not_yours: "that cohort isn't one of yours",
  };
  const STATE_TEXT = { pending: "Waiting", expired: "Expired", locked: "Locked (5 wrong codes)" };
  // Pill tones from trainer-additions.html section 4 (.wst data-s): Waiting is submitted, Expired is missing.
  const STATE_TONE = { pending: "submitted", expired: "missing", locked: "late" };
  // "Today", "Yesterday" or "3 days ago", as the draft's Sent column.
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

  async function api(path, body) {
    const init = { headers: OPTS.headers() };
    if (body !== undefined) { init.method = "POST"; init.body = JSON.stringify(body); }
    try {
      const r = await fetch(OPTS.run + path, init);
      let data = null; try { data = await r.json(); } catch (e) { data = null; }
      return { ok: !!(r.ok && data && data.ok), status: r.status, data };
    } catch (e) { return { ok: false, status: 0, data: null }; }
  }

  function card() { return document.getElementById("ei-card"); }
  // The cohort a new learner login goes in when nobody has the invited name yet ("" = don't add).
  function cohortPick() { const c = document.getElementById("ei-cohort"); return c ? c.value : ""; }
  function cohortLabel() {
    const c = document.getElementById("ei-cohort");
    const o = c && c.options && c.selectedIndex >= 0 ? c.options[c.selectedIndex] : null;
    return c && c.value ? (o ? o.textContent : c.value) : "";
  }
  // What the trainer confirms before anything is sent: each name and address.
  function confirmText(entries, cohort) {
    return "Send a sign-in link to " + entries.length + (entries.length === 1 ? " person" : " people") + "?\n\n" +
      entries.map(e => e.name + "  <" + e.email + ">").join("\n") +
      "\n\nWhoever opens a link is signed in as that learner, so check each address." +
      (cohort ? "\nAnyone without a login gets one in cohort " + cohort + "." : "") +
      "\nEach link works once, within 48 hours.";
  }

  async function sendInvites() {
    const area = document.getElementById("ei-list");
    const err = document.getElementById("ei-err");
    const out = document.getElementById("ei-results");
    const go = document.getElementById("ei-go");
    const parsed = parseInviteList(area.value);
    err.textContent = ""; out.innerHTML = "";
    if (parsed.bad.length) { err.textContent = "Each line needs a name and an email. Check: " + parsed.bad.slice(0, 3).join(" | "); return; }
    if (!parsed.entries.length) { err.textContent = "Paste at least one line: Name, email."; return; }
    if (parsed.entries.length > 40) { err.textContent = "Up to 40 at a time. Split the list."; return; }
    const cohort = cohortPick();
    if (!window.confirm(confirmText(parsed.entries, cohortLabel()))) return;
    go.disabled = true;
    const r = await api("/auth/email/invite", cohort ? { entries: parsed.entries, cohort } : { entries: parsed.entries });
    go.disabled = false;
    if (!r.ok) {
      err.textContent = r.status === 403 ? "Your trainer session has expired. Sign in again."
        : r.data && r.data.error === "site_url_not_set" ? "The site address isn't set on the backend yet (SIGNIN_SITE_URL), so links can't be made."
        : r.status === 0 ? "Roster service is temporarily unavailable. Nothing was sent." : "Could not send invites (" + ((r.data && r.data.error) || r.status) + ").";
      return;
    }
    const rows = r.data.results || [];
    out.innerHTML = rows.map((x, i) => {
      const who = esc(parsed.entries[i] ? parsed.entries[i].name : "");
      return "<li><span>" + who + (x.email ? " <span class=\"muted\">" + esc(x.email) + "</span>" : "") + "</span>" +
        (x.ok ? "<span class=\"wst\" data-on=\"on\">Invite sent</span>" : "<span class=\"ei-bad\">" + esc(RESULT_TEXT[x.error] || x.error || "not sent") + "</span>") + "</li>";
    }).join("");
    if (r.data.sent) area.value = parsed.entries.filter((_, i) => rows[i] && !rows[i].ok).map(e => e.name + ", " + e.email).join("\n");
    loadInvites();
  }

  async function loadInvites() {
    const msg = document.getElementById("ei-msg"), tbl = document.getElementById("ei-tbl"), body = document.getElementById("ei-body");
    const r = await api("/auth/email/invites");
    if (!r.ok) { msg.textContent = "Couldn't load invites."; msg.style.display = ""; tbl.style.display = "none"; return; }
    const list = r.data.invites || [];
    if (!list.length) { msg.textContent = "No invites waiting."; msg.style.display = ""; tbl.style.display = "none"; return; }
    // Rows in the D table (.rt): the name with its email hint under it (.rco), Sent, State as a .wst pill, then actions.
    body.innerHTML = list.map(v =>
      "<tr><th scope=\"row\"><span class=\"who\">" + esc(v.name) + "</span>" + (v.email ? "<span class=\"rco ei-hint\">" + esc(v.email) + "</span>" : "") + "</th>" +
      "<td title=\"" + esc((v.sentAt || "").slice(0, 10)) + "\">" + esc(sentWord(v.sentAt)) + "</td>" +
      "<td><span class=\"wst\" data-s=\"" + (STATE_TONE[v.state] || "submitted") + "\">" + esc(STATE_TEXT[v.state] || v.state) + "</span></td>" +
      "<td><span class=\"row-acts\" style=\"margin:0\"><button class=\"btn btn-quiet btn-sm\" type=\"button\" data-resend=\"" + esc(v.ref) + "\">Resend</button>" +
      "<button class=\"btn btn-quiet btn-sm\" type=\"button\" data-cancel=\"" + esc(v.ref) + "\">Cancel</button></span></td></tr>").join("");
    msg.style.display = "none"; tbl.style.display = "table";
    body.querySelectorAll("[data-resend]").forEach(b => b.addEventListener("click", () => act("resend", b)));
    body.querySelectorAll("[data-cancel]").forEach(b => b.addEventListener("click", () => act("cancel", b)));
  }

  async function act(kind, btn) {
    const row = btn.closest("tr");
    const name = row ? row.querySelector(".who").textContent : "this learner";
    const hintEl = row ? row.querySelector(".ei-hint") : null;
    const hint = hintEl ? hintEl.textContent : "";
    const cohort = kind === "resend" ? cohortPick() : "";
    const label = kind === "resend" ? cohortLabel() : "";
    const ask = kind === "resend"
      ? "Send " + name + (hint ? " (" + hint + ")" : "") + " a sign-in link? It works once, within 48 hours, and signs them in with no access code. The old link stops working." +
        (label ? "\nIf they have no login yet, one is added in cohort " + label + "." : "")
      : "Cancel " + name + "'s invite? The link stops working.";
    if (!window.confirm(ask)) return;
    btn.disabled = true;
    const ref = btn.getAttribute(kind === "resend" ? "data-resend" : "data-cancel");
    const r = await api("/auth/email/invite/" + kind, cohort ? { ref, cohort } : { ref });
    if (!r.ok) {
      const why = r.data && r.data.error;
      window.alert((kind === "resend" ? "Could not resend" : "Could not cancel") + ": " + (RESULT_TEXT[why] || why || r.status) + ".");
    }
    loadInvites();
  }

  // ---- Existing logins: the email cell ----
  function emailCell(l) {
    if (!ON || !l) return "";
    // Trainers sign in by email too (fde-backend PR 98, Charles Dec 10: "we want trainer to have email sign-in too").
    // Only an owner may set a trainer's email (canManage), and owner logins stay code-only: the backend answers
    // owner_code_only, so your own row as an owner and every trainer row a non-owner sees say "Code only".
    const you = (OPTS && OPTS.you && OPTS.you()) || {};
    if (l.role === "trainer" && (!you.owner || l.id === you.id)) return "<span class=\"ei-hint\">Code only</span>";
    if (l.email) {
      return "<span class=\"ei-hint\">" + esc(l.email) + "</span> " +
        "<button class=\"tr-revoke\" type=\"button\" data-email-remove=\"" + esc(l.id) + "\">Remove email</button>";
    }
    return "<button class=\"tr-reset\" type=\"button\" data-email-add=\"" + esc(l.id) + "\">Add email</button>";
  }

  function bindRows(tbody, nameOf) {
    if (!ON || !tbody) return;
    tbody.querySelectorAll("[data-email-remove]").forEach(b => b.addEventListener("click", async () => {
      const id = b.getAttribute("data-email-remove");
      if (!window.confirm("Remove " + nameOf(id) + "'s email? Email sign-in stops for them at once, including any sign-in link already sent. Their access code keeps working.\n\nIf you think their inbox was taken over, also use Reset code, or Revoke to end every session.")) return;
      b.disabled = true;
      const r = await api("/auth/set-email", { id, email: "" });
      if (!r.ok) window.alert("Could not remove the email (" + ((r.data && r.data.error) || r.status) + ").");
      OPTS.reload();
    }));
    tbody.querySelectorAll("[data-email-add]").forEach(b => b.addEventListener("click", async () => {
      const id = b.getAttribute("data-email-add");
      const email = window.prompt("Email for " + nameOf(id) + ". Use this when an invite can't be used (for example two learners share a name). They can sign in with it straight away.");
      if (!email || !email.trim()) return;
      b.disabled = true;
      const r = await api("/auth/set-email", { id, email: email.trim() });
      if (!r.ok) {
        const why = { bad_email: "That isn't an email address.", email_in_use: "That email is already on another login.", owner_code_only: "Owner logins sign in with their access code only." }[r.data && r.data.error];
        window.alert(why || "Could not add the email (" + ((r.data && r.data.error) || r.status) + ").");
      }
      OPTS.reload();
    }));
  }

  // opts: { run, headers(), reload(), you() }; you() is { id, owner } from /auth/list. Resolves true when email sign-in is on.
  async function mount(opts) {
    OPTS = opts;
    try {
      const r = await fetch(opts.run + "/auth/email/status");
      const d = r.ok ? await r.json() : null;
      ON = !!(d && d.on);
    } catch (e) { ON = false; }
    const c = card();
    if (!c) return ON;
    c.hidden = !ON;
    if (!ON) return ON;
    document.getElementById("ei-go").addEventListener("click", sendInvites);
    loadInvites();
    return ON;
  }

  const api_ = { parseInviteList, confirmText, sentWord, mount, emailCell, bindRows, isOn: () => ON };
  if (typeof window !== "undefined") window.FDETrainerEmail = api_;
  if (typeof module !== "undefined" && module.exports) module.exports = api_;
})();
