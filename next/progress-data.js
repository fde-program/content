/* FDE_PROGRESS_DATA.load() -> Promise of
     { signedIn, live, week, over, position, sections: { days, pr, codex, tickets, ai, scores }, aiToday, aiRead, cloud,
       report, reportRead, client, forkPull, forkFailed, pull }
   Each section is { source: "real" | "example" | "missing", weeks: [ten entries, Week 1 first] }:
     days     days finished, 0 to 5; on a failed load, only what this browser has
     pr       "merged" | "open" | "closed" | "missing" | "upcoming" | "unknown"; unknown when that client's fork wasn't read
     codex    { runs, passed }
     tickets  { reviewed, signed } by the client, or null when the counts didn't come. A ticket counts once, in the week
              it was first reviewed
     ai       number of AI requests, or null when it didn't come
     scores   not ten entries: one { week, interview, design } for each week that has a finished score, lowest week
              first. A missing or unfinished score is null, never a zero, so a pending score never draws a point.
   position  { source, week, day }, the day after the last one finished
   live      false when the record never came, or came without its weeks
   over      true once the service is past Week 10
   aiToday   { source, usd, limit, n, paused }, or null when AI isn't metered or couldn't be read; aiRead tells which
   cloud     { source, value: "aws" | "gcp" | "" }
   report    { source, generatedAt, focus, actionItems }, or null when there is none; reportRead is false when the
             answer never came
   client    this week's client name; forkPull the address of any pull request in its fork; forkFailed is true when
             that fork is linked and couldn't be read; pull this week's { number }, or null
   Example work is only for a signed-out visitor, who makes no request. Signed in, a section is "real" (zeros
   included) once the service answers and "missing", with weeks null, when it doesn't. */
(function (root) {
  "use strict";
  var WEEKS = 10;

  // Made-up work, shown under an "Example" label.
  var EXAMPLE = {
    days: [5, 5, 4, 2, 0, 0, 0, 0, 0, 0],
    pr: ["merged", "merged", "open", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming"],
    codex: [{ runs: 2, passed: 2 }, { runs: 2, passed: 1 }, { runs: 1, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 },
            { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }],
    tickets: [{ reviewed: 4, signed: 4 }, { reviewed: 5, signed: 4 }, { reviewed: 3, signed: 1 }, { reviewed: 0, signed: 0 }, { reviewed: 0, signed: 0 },
              { reviewed: 0, signed: 0 }, { reviewed: 0, signed: 0 }, { reviewed: 0, signed: 0 }, { reviewed: 0, signed: 0 }, { reviewed: 0, signed: 0 }],
    ai: [38, 52, 61, 17, 0, 0, 0, 0, 0, 0],
    scores: [{ week: 1, interview: 72, design: 70 }, { week: 2, interview: 78, design: 75 }, { week: 3, interview: null, design: 68 }],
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
  function realDays() {
    var P = root.FDE_PROGRESS;
    if (!P || typeof P.status !== "function") return null;
    var out = [];
    for (var w = 1; w <= WEEKS; w++) {
      var n = 0;
      for (var d = 1; d <= 5; d++) if (P.status("w" + pad(w) + "d" + d) === "completed") n++;
      out.push(n);
    }
    return out;
  }
  // The larger of this browser's measure and the service's dayPct, so a day read on another device still counts.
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
  // Week 1, Day 1 before any day is finished; never past Day 50.
  function realPosition() {
    var P = root.FDE_PROGRESS, last = 0;
    if (P && typeof P.status === "function") {
      for (var i = 0; i < WEEKS * 5; i++) if (P.status("w" + pad(Math.floor(i / 5) + 1) + "d" + (i % 5 + 1)) === "completed") last = i + 1;
    }
    var at = Math.min(last, WEEKS * 5 - 1);
    return { source: "real", week: Math.floor(at / 5) + 1, day: at % 5 + 1 };
  }
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  // once: no second try after a 401, so the report never forces a second session refresh.
  async function get(path, retried, once, kept) {
    var K = root.FDE_KEEP, had = kept && K && K.get(path);
    if (kept) return had ? { status: 200, ok: true, body: had.body } : null;
    if (!run() || typeof root.fetch !== "function") return null;
    var t = await token(retried);
    if (!t) return null;
    var res, body = null;
    try { res = await root.fetch(run() + path, { headers: { authorization: "Bearer " + t } }); } catch (e) { return null; }
    if (res.status === 401 && !retried && !once) return get(path, true);
    try { body = await res.json(); } catch (e) { body = null; }
    if (K && res.ok && body && body.ok) K.put(path, body);
    return { status: res.status, ok: !!(res.ok && body && body.ok), body: body };
  }
  async function remote(kept) { var r = await get("/me/progress", false, false, kept); return r && r.ok ? r.body : null; }

  // The report's next-step parts, or null when there is no report or the service can't be reached.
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
  async function report(kept) {
    var r = await get("/me/report", false, true, kept);
    return { read: !!r && (r.ok || r.status === 404), report: fromReport(r) };
  }

  // null when AI isn't metered for this login
  function fromAi(ai) {
    if (!ai || !ai.metered) return null;
    var limit = Number(ai.limit), usd = Number(ai.today && ai.today.usd) || 0, n = Number(ai.today && ai.today.n) || 0;
    if (!(limit > 0)) return null;
    var paused = ai.paused && ai.paused.reason ? { reason: String(ai.paused.reason) } : null;
    return { source: "real", usd: Math.max(0, usd), limit: limit, n: Math.max(0, Math.round(n)), paused: paused };
  }

  /* One finished score, or null. A score that is still being marked arrives as null, a string or a missing field, and
     none of those is a number, so none of them ever draws a point. */
  function mark(v) { return typeof v === "number" && isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : null; }
  // null when the reply carries no list at all; [] when it carries one and no week has a score yet.
  function fromScores(list) {
    if (!Array.isArray(list)) return null;
    var out = [];
    list.forEach(function (x) {
      var w = x && typeof x === "object" ? Number(x.week) : NaN;
      if (!(w >= 1 && w <= WEEKS) || Math.floor(w) !== w) return;
      var i = mark(x.interview), d = mark(x.design);
      if (i === null && d === null) return;
      if (out.some(function (y) { return y.week === w; })) return;
      out.push({ week: w, interview: i, design: d });
    });
    return out.sort(function (a, b) { return a.week - b.week; });
  }

  var PR_STATE = { merged: "merged", open: "open", closed: "closed" };
  function count(v) { return typeof v === "number" && isFinite(v) && v >= 0 ? v : null; }
  // Can't tell is not zero, the rule work() in ai-ring.js has: no pull request only when that client's fork was read.
  function fromRoute(r) {
    if (!r || !Array.isArray(r.weeks)) return {};
    var real = Math.max(1, Number(r.week) || 1), cur = Math.min(WEEKS, real);
    var fork = function (x) { return (x && x.client && x.client.key && (Array.isArray(r.forks) ? r.forks : []).filter(function (f) { return f && f.client === x.client.key; })[0]) || null; };
    var at = function (w) { return r.weeks.filter(function (x) { return x && Number(x.week) === w; })[0] || null; };
    var pr = [], tickets = [], ai = [];
    for (var w = 1; w <= WEEKS; w++) {
      var x = at(w), p = x && x.pr, tk = (x && x.tickets) || {}, f = fork(x), later = w > real;
      // due Friday at noon, so this week is never missing
      pr.push(p ? (PR_STATE[p.state] || "open") : later ? "upcoming" : !f || f.read !== true ? "unknown" : w < real ? "missing" : "upcoming");
      var total = count(tk.total), done = count(tk.done);
      tickets.push(later && !x ? { reviewed: 0, signed: 0 } : total === null || done === null ? null : { reviewed: total, signed: done });
      ai.push(later && !x ? 0 : count(x && x.ai && x.ai.n));
    }
    var codexOn = !!(r.codex && r.codex.available && Array.isArray(r.codex.weeks));
    var now = at(cur) || {}, client = now.client || {};
    var inFork = r.weeks.filter(function (x) { return x && x.pr && x.pr.url && x.client && client.key && x.client.key === client.key; })[0];
    return {
      week: cur,
      over: real > WEEKS,
      client: String(client.name || "").slice(0, 80),
      forkPull: inFork ? String(inFork.pr.url) : "",
      forkFailed: !!(fork(now) && fork(now).read !== true),
      pull: now.pr ? { number: Number(now.pr.number) || 0 } : null,
      pr: pr,
      tickets: tickets,
      ai: ai,
      scores: fromScores(r.scores),
      codex: codexOn ? r.codex.weeks.slice(0, WEEKS) : null,
      codexOff: !codexOn
    };
  }

  function section(real, key, signedIn) {
    if (real) return { source: "real", weeks: real };
    return signedIn ? { source: "missing", weeks: null } : { source: "example", weeks: EXAMPLE[key].slice() };
  }
  function example(key) {
    var v = EXAMPLE[key];
    return Object.assign({ source: "example" }, v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : { value: v });
  }
  function localCloud() { try { var v = root.localStorage.getItem("fde_cloud_path"); return v === "aws" || v === "gcp" ? v : ""; } catch (e) { return ""; } }
  /* kept: only what this tab read before, with no request; null when there is none. */
  async function load(kept) {
    var me = ident(), signedIn = !!(me && me.code);
    if (kept && !signedIn) return null;
    var route = signedIn ? await remote(kept) : null;
    if (kept && !route) return null;
    var rep = signedIn ? await report(kept) : { read: true, report: example("report") };   // after /me/progress, which refreshes a stale session first
    var mine = fromRoute(route);
    // ai-ring.js takes this answer instead of asking again.
    var ring = root.FDE_AI_RING;
    if (route && !kept) { try { root.document.dispatchEvent(new root.CustomEvent("fde-ai-today", { detail: { ai: route.ai || null, cloud: route.cloud || "", work: ring && ring.work ? ring.work(route) : undefined } })); } catch (e) { /* no page */ } }
    var codex = section(mine.codex, "codex", signedIn);
    if (route && mine.codexOff) codex.notConnected = true;
    var cloud = !signedIn ? { source: "example", value: EXAMPLE.cloud }
      : route ? { source: "real", value: route.cloud === "aws" || route.cloud === "gcp" ? route.cloud : "" }
      : { source: "browser", value: localCloud() };
    return {
      signedIn: signedIn,
      kept: !!kept,
      live: !!mine.week,
      week: mine.week || (signedIn ? currentWeek() : EXAMPLE.position.week), // so the table's "this week" row matches the header
      over: !!mine.over,
      position: signedIn ? realPosition() : example("position"),
      sections: {
        days: Object.assign(section(signedIn ? realDays() : null, "days", signedIn), signedIn ? { part: realParts(route && route.dayPct) } : {}),
        pr: section(mine.pr, "pr", signedIn),
        codex: codex,
        tickets: section(mine.tickets, "tickets", signedIn),
        ai: section(mine.ai, "ai", signedIn),
        scores: section(mine.scores, "scores", signedIn)
      },
      aiToday: signedIn ? fromAi(route && route.ai) : example("aiToday"),
      aiRead: !signedIn || !!route && route.ai !== undefined,
      cloud: cloud,
      report: rep.report,
      reportRead: rep.read,
      client: mine.client || "",
      forkPull: mine.forkPull || "",
      forkFailed: !!mine.forkFailed,
      pull: mine.pull || null
    };
  }

  root.FDE_PROGRESS_DATA = { load: load, EXAMPLE: EXAMPLE, WEEKS: WEEKS, _test: { realParts: realParts, fromRoute: fromRoute, fromReport: fromReport, fromAi: fromAi, realPosition: realPosition, fromScores: fromScores } };
})(typeof window !== "undefined" ? window : this);
