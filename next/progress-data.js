/* progress-data.js: the one place the Your progress page gets its numbers (next/progress.html).
   Charles, Dec 7: "draft and design a 'Your progress page' that shows a breakdown and graph of their work, you can
   have an example there while they still haven't completed any tasks which will get replaced one they finish some
   work on the system." Redrawn the same day to the approved learner page draft
   (site-redesign-d/d/learner-progress-draft.html, "Your progress"): owner, Dec 7, "do as recommended".

   FDE_PROGRESS_DATA.load() -> Promise of
     { signedIn, live, week, position, sections: { days, pr, codex, tickets, ai }, aiToday, cloud, report }
   Each section is { source: "real" | "example", weeks: [ten entries, Week 1 first] }:
     days:    number of the week's five days finished (0 to 5)
     pr:      "merged" | "open" | "closed" | "missing" | "upcoming"   (the week's PR to fork main, due Friday 11:59 PM)
     codex:   { runs, passed }                               (Codex review runs on that PR)
     tickets: { sent, signed }                               (tickets written on the lead page, and ticked done)
     ai:      number of AI requests that week
   A section is "real" as soon as there is a record of the learner's own work in it, and "example" until then.
   The draft's other parts:
     position: { source, week, day }   the learner's own place: the day after the last day they finished. The draft's
                                       "Your cohort is on Day 3" needs the cohort's day, which no learner route returns
                                       (GET /me/progress has the cohort's week only), so only the learner's own place is kept.
     aiToday:  { source, usd, limit, n, paused } | null      GET /me/progress ai part, null when not metered
     cloud:    { source, value: "aws" | "gcp" | "" }         GET /me/progress cloud ("" = not picked yet)
     report:   { source, generatedAt, focus: [..], actionItems: [..] } | null
               GET /me/report (fde-backend draft PR 53, src/progress.js "/me/report"): the learner's own latest weekly
               report, its weak points (shown as "Focus next week") and action items only. null while the route answers
               404 (not deployed yet), answers report:null, or can't be reached, and the page then hides the block.

   Where each comes from: days finished, from the progress record every lesson already keeps (assets/js/progress.js,
   synced to the backend's uprog:<code>). The rest, from the backend's learner-scoped GET /me/progress
   (fde-backend PR 43, src/progress.js), which reads the learner from the session token only and has no id, name or
   week parameter: weeks[].pr (their PR into their fork's main that week, from GitHub), weeks[].tickets (their own
   tickets on the lead page; "done" is the learner's own tick, POST /leads/tasks/tick), weeks[].ai (AI requests),
   ai (today's meter), cloud (their pick), and codex ({available:false, reason:"not_connected"} until the Codex review
   module lands). A section stays example work while the route has nothing in it for this learner, or when it can't be
   reached. Signed out, no request is made and every part is example work. */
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
    ai: [38, 52, 61, 17, 0, 0, 0, 0, 0, 0],
    position: { week: 4, day: 3 },
    aiToday: { usd: 0.41, limit: 1, n: 96, paused: null },
    cloud: "aws",
    report: { generatedAt: null, focus: ["Retries and backoff", "Writing acceptance criteria"],
      actionItems: ["Add jitter to the retries in your API client.", "Rewrite one ticket's acceptance criteria so each line can be checked."] }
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
  // Part of each unfinished day read, per week, as a fraction of days (owner, Dec 9: "% completion for each day
  // that's tracable on the progress bar"). The larger of this browser's measure (lesson page, shell dayPct) and the
  // server's (GET /me/progress dayPct, fde-backend PR 65), so a day read on another device still counts.
  function realParts(server) {
    var P = root.FDE_PROGRESS, F = root.FDE, sv = server && typeof server === "object" ? server : {}, out = [];
    for (var w = 1; w <= WEEKS; w++) {
      var part = 0;
      for (var d = 1; d <= 5; d++) {
        var k = "w" + pad(w) + "d" + d;
        if (P && typeof P.status === "function" && P.status(k) === "completed") continue;
        var a = F && typeof F.dayPct === "function" ? F.dayPct(k) || 0 : 0, b = Number(sv[k]) || 0;
        part += Math.max(0, Math.min(99, Math.max(a, b))) / 100;
      }
      out.push(Math.round(part * 100) / 100);
    }
    return out;
  }
  // The learner's own place: the day after the last day they finished (Week 1, Day 1 before any), never past Day 50.
  function realPosition() {
    var P = root.FDE_PROGRESS, last = 0;
    if (P && typeof P.status === "function") {
      for (var i = 0; i < WEEKS * 5; i++) if (P.status("w" + pad(Math.floor(i / 5) + 1) + "d" + (i % 5 + 1)) === "completed") last = i + 1;
    }
    var at = Math.min(last, WEEKS * 5 - 1);
    return { source: "real", week: Math.floor(at / 5) + 1, day: at % 5 + 1 };
  }
  // GET /me/progress with the learner's own session, the same way the lead page and Your fork call the backend.
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  // One learner-scoped GET with the session: /me/progress or /me/report. -> { status, ok, body } or null when unreachable.
  // once: no second try after a 401, so the report never forces a second session refresh after /me/progress's.
  async function get(path, retried, once) {
    if (!run() || typeof root.fetch !== "function") return null;
    var t = await token(retried);
    if (!t) return null;
    var res, body = null;
    try { res = await root.fetch(run() + path, { headers: { authorization: "Bearer " + t } }); } catch (e) { return null; }
    if (res.status === 401 && !retried && !once) return get(path, true);
    try { body = await res.json(); } catch (e) { body = null; }
    return { status: res.status, ok: !!(res.ok && body && body.ok), body: body };
  }
  async function remote() { var r = await get("/me/progress"); return r && r.ok ? r.body : null; }

  // GET /me/report (draft PR 53) -> the report's next-step parts, or null (404 before deploy, report:null, unreachable).
  function strings(v) {
    return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string" && x.trim(); }).slice(0, 12).map(function (x) { return x.trim().slice(0, 400); }) : [];
  }
  function fromReport(r) {
    var rep = r && r.ok && r.body && r.body.report;
    if (!rep || typeof rep !== "object") return null;
    var focus = strings(rep.focus), items = strings(rep.actionItems);
    if (!focus.length && !items.length) return null;
    return { source: "real", generatedAt: typeof rep.generatedAt === "string" ? rep.generatedAt : null, focus: focus, actionItems: items };
  }
  async function report() { return fromReport(await get("/me/report", false, true)); }

  // The route's ai part -> today's use against the limit, or null when AI isn't metered for this login.
  function fromAi(ai) {
    if (!ai || !ai.metered) return null;
    var limit = Number(ai.limit), usd = Number(ai.today && ai.today.usd) || 0, n = Number(ai.today && ai.today.n) || 0;
    if (!(limit > 0)) return null;
    var paused = ai.paused && ai.paused.reason ? { reason: String(ai.paused.reason) } : null;
    return { source: "real", usd: Math.max(0, usd), limit: limit, n: Math.max(0, Math.round(n)), paused: paused };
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
  function example(key) {
    var v = EXAMPLE[key];
    return Object.assign({ source: "example" }, v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : { value: v });
  }
  function localCloud() { try { var v = root.localStorage.getItem("fde_cloud_path"); return v === "aws" || v === "gcp" ? v : ""; } catch (e) { return ""; } }
  async function load() {
    var me = ident(), signedIn = !!(me && me.code);
    var route = signedIn ? await remote() : null;
    var rep = signedIn ? await report() : null;           // after /me/progress, which refreshes a stale session first
    var mine = fromRoute(route);
    // the avatar's AI ring (ai-ring.js) takes this answer instead of asking the route again
    if (route) { try { root.document.dispatchEvent(new root.CustomEvent("fde-ai-today", { detail: { ai: route.ai || null } })); } catch (e) { /* no page */ } }
    var codex = section(mine.codex, "codex");
    if (route && mine.codexOff) codex.notConnected = true;
    var cloud = !signedIn ? { source: "example", value: EXAMPLE.cloud }
      : route ? { source: "real", value: route.cloud === "aws" || route.cloud === "gcp" ? route.cloud : "" }
      : { source: "browser", value: localCloud() };
    return {
      signedIn: signedIn,
      live: !!route,
      week: mine.week || (signedIn ? currentWeek() : EXAMPLE.position.week), // example mode: the example week, so the table's "this week" row matches the kicker
      position: signedIn ? realPosition() : example("position"),
      sections: {
        days: Object.assign(section(signedIn ? realDays() : null, "days"), signedIn ? { part: realParts(route && route.dayPct) } : {}),
        pr: section(mine.pr, "pr"),
        codex: codex,
        tickets: section(mine.tickets, "tickets"),
        ai: section(mine.ai, "ai")
      },
      aiToday: signedIn ? fromAi(route && route.ai) : example("aiToday"),
      cloud: cloud,
      report: signedIn ? rep : example("report")
    };
  }

  root.FDE_PROGRESS_DATA = { load: load, EXAMPLE: EXAMPLE, WEEKS: WEEKS, _test: { realParts: realParts, fromRoute: fromRoute, fromReport: fromReport, fromAi: fromAi, realPosition: realPosition } };
})(typeof window !== "undefined" ? window : this);
