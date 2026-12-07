/* progress-data.js: the one place the Your progress page gets its numbers (next/progress.html).
   Charles, Dec 7: "draft and design a 'Your progress page' that shows a breakdown and graph of their work, you can
   have an example there while they still haven't completed any tasks which will get replaced one they finish some
   work on the system."

   FDE_PROGRESS_DATA.load() -> Promise of
     { signedIn, week, sections: { days, pr, codex, tickets, ai } }
   Each section is { source: "real" | "example", weeks: [ten entries, Week 1 first] }:
     days:    number of the week's five days finished (0 to 5)
     pr:      "merged" | "open" | "closed" | "missing" | "upcoming"   (the week's PR to fork main, due Friday 11:59 PM)
     codex:   { runs, passed }                               (Codex review runs on that PR)
     tickets: { sent, signed }                               (tickets written on the lead page, and done)
     ai:      number of AI requests that week
   A section is "real" as soon as there is a record of the learner's own work in it, and "example" until then.

   Where each comes from: days finished, from the progress record every lesson already keeps (assets/js/progress.js,
   synced to the backend's uprog:<code>). The other four, from the backend's learner-scoped GET /me/progress
   (fde-backend PR 43, src/progress.js), which reads the learner from the session token only and has no id, name or
   week parameter: weeks[].pr (their PR into their fork's main that week, from GitHub), weeks[].tickets (their own
   tickets on the lead page), weeks[].ai (AI requests), and codex ({available:false, reason:"not_connected"} until
   the Codex review module lands). A section stays example work while the route has nothing in it for this learner,
   or when it can't be reached; Codex stays example work, marked "not connected", while codex.available is false.
   Signed out, no request is made. */
(function (root) {
  "use strict";
  var WEEKS = 10;

  // Clearly fake sample work, shown under an "Example" label: a learner four weeks in.
  var EXAMPLE = {
    days: [5, 5, 4, 2, 0, 0, 0, 0, 0, 0],
    pr: ["merged", "merged", "open", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming"],
    codex: [{ runs: 2, passed: 2 }, { runs: 2, passed: 1 }, { runs: 1, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 },
            { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }],
    tickets: [{ sent: 4, signed: 4 }, { sent: 5, signed: 4 }, { sent: 3, signed: 1 }, { sent: 0, signed: 0 }, { sent: 0, signed: 0 },
              { sent: 0, signed: 0 }, { sent: 0, signed: 0 }, { sent: 0, signed: 0 }, { sent: 0, signed: 0 }, { sent: 0, signed: 0 }],
    ai: [38, 52, 61, 17, 0, 0, 0, 0, 0, 0]
  };

  function ident() { try { return JSON.parse(root.localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; } }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function currentWeek() {
    var open = (root.FDE_OPEN_WEEKS || [1]).filter(function (n) { return n >= 1 && n <= WEEKS; });
    return open.length ? Math.max.apply(null, open) : 1;
  }
  // Days finished per week, from the lesson progress record (local cache, which progress.js keeps in step with the server).
  function realDays() {
    var P = root.FDE_PROGRESS;
    if (!P || typeof P.status !== "function") return null;
    var out = [], any = false;
    for (var w = 1; w <= WEEKS; w++) {
      var n = 0;
      for (var d = 1; d <= 5; d++) if (P.status("w" + pad(w) + "d" + d) === "completed") n++;
      if (n) any = true;
      out.push(n);
    }
    return any ? out : null;
  }
  // GET /me/progress with the learner's own session, the same way the lead page and Your fork call the backend.
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  async function remote(retried) {
    if (!run() || typeof root.fetch !== "function") return null;
    var t = await token(retried);
    if (!t) return null;
    var res, body = null;
    try { res = await root.fetch(run() + "/me/progress", { headers: { authorization: "Bearer " + t } }); } catch (e) { return null; }
    if (res.status === 401 && !retried) return remote(true);
    try { body = await res.json(); } catch (e) { return null; }
    return res.ok && body && body.ok ? body : null;
  }

  // The route's answer -> ten-week arrays for each section, or null for a section with nothing of the learner's in it.
  var PR_STATE = { merged: "merged", open: "open", closed: "closed" };
  function fromRoute(r) {
    if (!r || !Array.isArray(r.weeks)) return {};
    var cur = Math.min(WEEKS, Math.max(1, Number(r.week) || 1));
    var at = function (w) { return r.weeks.filter(function (x) { return x && Number(x.week) === w; })[0] || null; };
    var pr = [], tickets = [], ai = [], anyPr = false, anyTickets = false, anyAi = false;
    for (var w = 1; w <= WEEKS; w++) {
      var x = at(w), p = x && x.pr, tk = (x && x.tickets) || {}, n = Number(x && x.ai && x.ai.n) || 0;
      if (p) anyPr = true;
      // no PR yet: missing for a past week, upcoming for this week (due Friday 11:59 PM) and later ones
      pr.push(p ? (PR_STATE[p.state] || "open") : (w < cur ? "missing" : "upcoming"));
      var total = Number(tk.total) || 0, done = Number(tk.done) || 0;
      if (total) anyTickets = true;
      tickets.push({ sent: total, signed: done });
      if (n) anyAi = true;
      ai.push(n);
    }
    var codexOn = !!(r.codex && r.codex.available && Array.isArray(r.codex.weeks));
    return {
      week: cur,
      pr: anyPr ? pr : null,
      tickets: anyTickets ? tickets : null,
      ai: anyAi ? ai : null,
      codex: codexOn ? r.codex.weeks.slice(0, WEEKS) : null,
      codexOff: !codexOn
    };
  }

  function section(real, key) {
    return real ? { source: "real", weeks: real } : { source: "example", weeks: EXAMPLE[key].slice() };
  }
  async function load() {
    var me = ident(), signedIn = !!(me && me.code);
    var route = signedIn ? await remote() : null;
    var mine = fromRoute(route);
    // the avatar's AI ring (ai-ring.js) takes this answer instead of asking the route again
    if (route) { try { root.document.dispatchEvent(new root.CustomEvent("fde-ai-today", { detail: { ai: route.ai || null } })); } catch (e) { /* no page */ } }
    var codex = section(mine.codex, "codex");
    if (route && mine.codexOff) codex.notConnected = true;
    return {
      signedIn: signedIn,
      live: !!route,
      week: mine.week || currentWeek(),
      sections: {
        days: section(signedIn ? realDays() : null, "days"),
        pr: section(mine.pr, "pr"),
        codex: codex,
        tickets: section(mine.tickets, "tickets"),
        ai: section(mine.ai, "ai")
      }
    };
  }

  root.FDE_PROGRESS_DATA = { load: load, EXAMPLE: EXAMPLE, WEEKS: WEEKS, _test: { fromRoute: fromRoute } };
})(typeof window !== "undefined" ? window : this);
