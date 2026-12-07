/* Trainer desk draft, one page. Made-up data only; every action changes this page's memory and nothing else.
   Top to bottom: sprint strip and pace map (this week and last), what needs you, then Roster, Logins and Admin tabs.
   A learner opens in a full drill-down; nudges and one-on-ones share one dialog; holidays shift the cohort's days. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function wk(d) { return Math.ceil(d / 5); }
  function dIn(d) { return ((d - 1) % 5) + 1; }
  function dayName(d) { return "Week " + wk(d) + ", Day " + dIn(d); }
  function shortDay(d) { return "W" + wk(d) + " D" + dIn(d); }
  function first(n) { return n.split(" ")[0]; }
  function short(n) { var p = n.split(" "); return p[0] + (p[1] ? " " + p[1][0] + "." : ""); }

  /* ---------- icons (stroke, currentColor) ---------- */
  var I = {
    alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    down: '<path d="M3 7l6.5 6.5 4-4L21 17"/><path d="M21 11.5V17h-5.5"/>',
    inbox: '<path d="M3.5 13.5 6 5h12l2.5 8.5V19h-17z"/><path d="M3.5 13.5H9l1 2h4l1-2h5.5"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
    plan: '<rect x="3.5" y="4" width="7" height="6" rx="1.5"/><rect x="13.5" y="14" width="7" height="6" rx="1.5"/><path d="M7 10v4.5a2 2 0 0 0 2 2h4.5"/>',
    send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    git: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="9" r="2.2"/><path d="M6 8.2v7.6M18 11.2c0 3-3 3.8-9.8 5.6"/>',
    scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 12h8"/>'
  };
  function ic(n, cls) { return '<svg class="ic ' + (cls || "") + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + I[n] + "</svg>"; }

  /* ---------- calendar: lesson days skip weekends and cohort holidays ---------- */
  var TODAY = "2026-12-03";
  function iso(dt) { return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0"); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmt(s, long) { return parse(s).toLocaleDateString("en-US", long ? { weekday: "long", month: "short", day: "numeric" } : { weekday: "short", month: "short", day: "numeric" }); }
  var COHORTS = {
    "12": { label: "Cohort 12", start: "2026-11-23", hol: ["2026-11-26"] },
    "14": { label: "Cohort 14", start: "2026-11-09", hol: ["2026-11-26"] }
  };
  function schedule(c) {
    var out = [], dt = parse(COHORTS[c].start);
    while (out.length < 50) {
      var s = iso(dt), w = dt.getDay();
      if (w !== 0 && w !== 6 && COHORTS[c].hol.indexOf(s) < 0) out.push(s);
      dt.setDate(dt.getDate() + 1);
    }
    return out;
  }
  function todayDay(c) { var s = schedule(c), n = 0; s.forEach(function (d, i) { if (d <= TODAY) n = i + 1; }); return Math.max(1, n); }
  /* The program's six sections, same names and colors as the curriculum page. */
  var SPRINTS = [
    { n: 1, a: 1, b: 2, name: "Foundation AI Engineering", c: "#e8590c" },
    { n: 2, a: 3, b: 5, name: "Agentic Systems", c: "#1c7ed6" },
    { n: 3, a: 6, b: 7, name: "Production AI Systems", c: "#0b7285" },
    { n: 4, a: 8, b: 8, name: "AI Observability", c: "#0ca678" },
    { n: 5, a: 9, b: 9, name: "Production and Security", c: "#e03131" },
    { n: 6, a: 10, b: 10, name: "Delivery and Handover", c: "#f08c00" }];
  function wks(s) { return s.a === s.b ? "Week " + s.a : "Weeks " + s.a + "–" + s.b; }
  function sprintOf(w) { return SPRINTS.find(function (s) { return w >= s.a && w <= s.b; }); }

  /* ---------- made-up learners ---------- */
  var LEARNERS = [
    { id: "a1", name: "Mira Okafor", cohort: "12", day: 8, last: 0, iv: { 1: 70, 2: 78 }, sd: { 1: 81 }, work: { 1: "reviewed" }, weak: ["Sampling"] },
    { id: "a2", name: "Jonah Reyes", cohort: "12", day: 5, last: 3, iv: { 1: 55 }, sd: {}, work: { 1: "missing" }, weak: ["Context window", "Retries"] },
    { id: "a3", name: "Priya Lindqvist", cohort: "12", day: 9, last: 0, iv: { 1: 83, 2: 88 }, sd: { 1: 86, 2: 90 }, work: { 1: "submitted" }, weak: [] },
    { id: "a4", name: "Sam Hartley", cohort: "12", day: 7, last: 1, iv: { 1: 71, 2: 52 }, sd: { 1: 64 }, work: { 1: "submitted" }, weak: ["Model selection"] },
    { id: "a5", name: "Sam Hartley", cohort: "12", day: 8, last: 0, iv: { 1: 68 }, sd: { 1: 70 }, work: { 1: "reviewed" }, weak: ["Hallucination"], note: "Shares a name with another learner. Every action uses the id, so the two never mix." },
    { id: "a6", name: "Tess Morgan", cohort: "12", day: 2, last: 6, iv: {}, sd: {}, work: { 1: "missing" }, weak: [] },
    { id: "a7", name: "Ola Bergström", cohort: "12", day: 8, last: 0, iv: { 1: 77 }, sd: { 1: 75, 2: 79 }, work: { 1: "reviewed" }, weak: ["Token budget"] },
    { id: "a8", name: "Ren Ito", cohort: "12", day: 6, last: 0, iv: { 1: 72 }, sd: { 1: 68 }, work: { 1: "late" }, weak: ["Retries"], ask: "Can we go over retries and backoff before Friday?" },
    { id: "b1", name: "Cal Duarte", cohort: "14", day: 18, last: 0, iv: { 1: 70, 2: 74, 3: 79, 4: 81 }, sd: { 1: 77, 2: 80, 3: 84 }, work: { 1: "reviewed", 2: "reviewed", 3: "submitted" }, weak: ["Embeddings"] },
    { id: "b2", name: "Nia Brooks", cohort: "14", day: 9, last: 2, iv: { 1: 65, 2: 61 }, sd: { 1: 60 }, work: { 1: "reviewed", 2: "late", 3: "missing" }, weak: ["Chunking", "Reranking"] },
    { id: "b3", name: "Elio Ferraro", cohort: "14", day: 19, last: 0, iv: { 1: 82, 2: 85, 3: 90, 4: 88 }, sd: { 1: 84, 2: 88, 3: 91, 4: 92 }, work: { 1: "reviewed", 2: "reviewed", 3: "submitted" }, weak: [] },
    { id: "b4", name: "Hana Sato", cohort: "14", day: 17, last: 1, iv: { 1: 68, 2: 73, 3: 71 }, sd: { 1: 70, 2: 72, 3: 74 }, work: { 1: "reviewed", 2: "reviewed", 3: "reviewed" }, weak: ["Evaluation"], ask: "Could we talk about the Week 4 client ask? I'm unsure what they want." },
    { id: "b5", name: "Arlo Vance", cohort: "14", day: 16, last: 0, iv: { 1: 74, 2: 76, 3: 78, 4: 61 }, sd: { 1: 72, 2: 70, 3: 75 }, work: { 1: "reviewed", 2: "reviewed", 3: "submitted" }, weak: ["Reranking"] }
  ];
  /* Client work, sample data only. Each learner forks the two brownfield projects into their own repo and works
     on branches there. Once a week an adversarial code review runs on their repo (day to be decided, or when the
     learner presses "Ready for review"). The review keeps to the few flags that change what they do next. */
  var REPO = {
    a1: { repo: "loss-desk", push: 0, commits: 14, branches: 3, pr: "Retry policy for the claims client", on: "on",
      flags: [{ sev: "med", t: "Retries have no jitter, so a busy minute retries in lockstep" }],
      keep: ["Add jitter before Friday's demo"], risk: ["The prompt library has no tests yet"] },
    a2: { repo: "loss-desk", push: 4, commits: 2, branches: 1, pr: "", on: "off",
      flags: [{ sev: "high", t: "Nothing pushed since Monday; the Week 1 client ask is not started" }],
      keep: ["Push the LLM client stub today", "Open a PR for Week 1 even if it is partial"], risk: [] },
    a3: { repo: "loss-desk", push: 0, commits: 22, branches: 4, pr: "Token budget and caching", on: "on", flags: [], keep: [], risk: ["Caching keys include the user id; check that is on purpose"] },
    a4: { repo: "loss-desk", push: 1, commits: 9, branches: 2, pr: "Model routing", on: "watch",
      flags: [{ sev: "med", t: "Model names are hard-coded in three places" }], keep: ["Move model names into one config file"], risk: [] },
    a6: { repo: "", push: 6, commits: 0, branches: 0, pr: "", on: "off",
      flags: [{ sev: "high", t: "No fork of the brownfield project yet" }], keep: ["Fork the brownfield project and push a first branch"], risk: [] },
    a8: { repo: "loss-desk", push: 0, commits: 6, branches: 2, pr: "Backoff for the API client", on: "watch",
      flags: [{ sev: "high", t: "Retry loop has no upper limit and can run forever on a 429" }], keep: ["Cap retries and log the last error"], risk: ["Asked for a one-on-one on the same topic"] },
    b2: { repo: "payments-ops", push: 2, commits: 5, branches: 1, pr: "", on: "off",
      flags: [{ sev: "high", t: "Chunking change broke ingestion; tests fail on main of their fork" }, { sev: "med", t: "Week 3 deliverable branch is two weeks behind upstream" }],
      keep: ["Fix the failing ingestion test first", "Rebase the Week 3 branch"], risk: [] },
    b5: { repo: "payments-ops", push: 0, commits: 17, branches: 3, pr: "Reranking with a cross-encoder", on: "watch",
      flags: [{ sev: "med", t: "Reranker adds about 900 ms per query with no budget set" }], keep: ["Set a latency budget and measure it"], risk: [] }
  };
  function repoOf(l) { return REPO[l.id] || { repo: l.cohort === "14" ? "payments-ops" : "loss-desk", push: l.last, commits: 8 + l.day % 7, branches: 2, pr: "", on: "on", flags: [], keep: [], risk: [] }; }
  LEARNERS.forEach(function (l) { l.flags = repoOf(l).flags; });
  var REVIEW_REQ = {};
  var RUBRIC = ["Structure", "Tradeoffs", "Depth", "Communication"];
  var DESIGN_PROMPTS = ["A resilient LLM client for a claims desk", "Model routing for a support queue", "Retrieval for a policy library", "Evaluating a summarizer before launch", "Streaming events for payment checks", "A review queue for flagged payments", "Rolling out to a second region", "Cost limits for a shared assistant", "An audit trail for agent actions", "A handover plan for the client team"];
  function rub(score, seed) { return RUBRIC.map(function (r, i) { return Math.max(35, Math.min(98, score + ((seed * 7 + i * 13) % 17) - 8)); }); }
  var TRAINERS = [
    { id: "t1", name: "You", role: "Admin", cohorts: ["12", "14", "UAT"], last: "Now", acts: { nudges: 6, reviews: 4, rollbacks: 1 } },
    { id: "t2", name: "Rowan Pike", role: "Trainer", cohorts: ["12"], last: "Today, 9:14 AM", acts: { nudges: 3, reviews: 2, rollbacks: 1 } },
    { id: "t3", name: "Imani Clarke", role: "Trainer", cohorts: ["14", "UAT"], last: "Yesterday", acts: { nudges: 1, reviews: 5, rollbacks: 0 } }
  ];
  var PRACTICE = [{ id: "p1", name: "Demo practice code", role: "practice", cohort: "UAT" }];
  var REVOKED = [{ id: "r1", name: "Quinn Avery", role: "learner", cohort: "12", at: "Dec 1" }];
  var AUDIT = [
    { at: "Dec 2, 9:14 PM", who: "Rowan Pike", what: "Rolled back Ren Ito to the end of Week 1, Day 4" },
    { at: "Dec 2, 3:40 PM", who: "Imani Clarke", what: "Reviewed Hana Sato’s Week 3 client deliverable" },
    { at: "Dec 1, 4:02 PM", who: "You", what: "Revoked Quinn Avery" },
    { at: "Nov 30, 10:30 AM", who: "You", what: "Gave Imani Clarke cohort 14 and UAT" }
  ];
  var BELL = [
    { t: "Priya Lindqvist submitted the Week 1 client deliverable", when: "12 min ago", learner: "a3", fresh: true },
    { t: "Ren Ito asked for a one-on-one", when: "40 min ago", learner: "a8", fresh: true },
    { t: "Daily digest: 2 inactive 2+ days, 4 deliverables to review", when: "8:00 AM", fresh: true },
    { t: "Hana Sato asked for a one-on-one", when: "Yesterday", learner: "b4" }
  ];
  var SENT = [];
  var LEARNER_BELL = [{ t: "Week 2, Day 3 is open: Prompt engineering and requirements", when: "6:00 AM" }];

  var state = { cohort: "12", sec: "roster", owner: true, sel: {}, filter: "all" };

  function cw(c) { return wk(todayDay(c)); }
  function pace(l) {
    var gap = todayDay(l.cohort) - l.day;
    if (l.last >= 2) return { k: "stuck", w: "Inactive " + l.last + " days", tone: "fault" };
    if (gap >= 2) return { k: "behind", w: gap + " days behind", tone: "degraded" };
    if (gap < 0) return { k: "ahead", w: "Ahead by " + (-gap), tone: "healthy" };
    return { k: "on", w: "On pace", tone: "healthy" };
  }
  function byId(id) { return LEARNERS.find(function (l) { return l.id === id; }); }
  function inCohort(l) { return l.cohort === state.cohort; }
  function toReview(l) { return Object.keys(l.work).filter(function (w) { return l.work[w] === "submitted"; }); }
  function lastWord(n) { return n === 0 ? "Today" : n === 1 ? "Yesterday" : n + " days ago"; }
  function pill(p) { return '<span class="pace" data-tone="' + p.tone + '">' + esc(p.w) + "</span>"; }
  function toast(msg) { var t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 3600); }
  function log(what) { AUDIT.unshift({ at: "Just now", who: "You", what: what }); }

  /* ---------- top: head and sprints ---------- */
  function renderHead() {
    var t = todayDay(state.cohort);
    $("#today-line").textContent = fmt(TODAY, true) + " · " + COHORTS[state.cohort].label + " is on " + dayName(t);
  }
  function renderSprints() {
    var c = state.cohort, t = todayDay(c), w = wk(t), cur = sprintOf(w), sch = schedule(c);
    $("#sprints").innerHTML = '<h2 class="sec-h" id="board-h">' + esc(cur.name) + " pace</h2>" +
      '<ol class="sp-list" aria-label="Sections">' + SPRINTS.map(function (s) {
        var a = (s.a - 1) * 5 + 1, b = s.b * 5, n = b - a + 1, done = Math.max(0, Math.min(n, t - a + 1));
        var st = t > b ? "done" : s === cur ? "now" : "next";
        return '<li class="sp" style="--pc:' + s.c + '" data-st="' + st + '"' + (st === "now" ? ' aria-current="step"' : "") + "><span class=\"sp-n\">" + esc(s.name) + '</span><span class="sp-w">' + wks(s) + '</span><span class="sp-bar"><i style="width:' + Math.round(done / n * 100) + '%"></i></span><span class="sp-d">' + (st === "done" ? "Done" : st === "now" ? "Day " + done + " of " + n + " · ends " + fmt(sch[b - 1]) : "Starts " + fmt(sch[a - 1])) + "</span></li>";
      }).join("") + "</ol>";
  }

  /* ---------- pace map: this week and the one before ---------- */
  function chip(l) {
    var p = pace(l), w = cw(l.cohort), ivd = l.iv[w] != null, sdd = l.sd[w] != null, nm = l.name.split(" ");
    return '<button type="button" class="lc" data-tone="' + p.tone + '" data-k="' + p.k + '" data-act="open" data-id="' + l.id + '" aria-label="' + esc(l.name) + ", " + p.w + ", furthest " + dayName(l.day) + ", this week's interview " + (ivd ? "done" : "not yet") + ", design " + (sdd ? "done" : "not yet") + '">' +
      '<span class="lc-n">' + esc(nm[0]) + '</span><span class="lc-i">' + esc(nm[1] ? nm[1][0] + "." : "") + '</span><span class="lc-p" aria-hidden="true"><b class="' + (ivd ? "on" : "") + '" title="Interview">I</b><b class="' + (sdd ? "on" : "") + '" title="Design">D</b></span></button>';
  }
  function renderBoard() {
    var c = state.cohort, t = todayDay(c), w = wk(t), weeks = w === 1 ? [1, 2] : [w - 1, w], sch = schedule(c);
    var lo = (weeks[0] - 1) * 5 + 1, hi = weeks[1] * 5, ls = LEARNERS.filter(inCohort);
    var below = ls.filter(function (l) { return l.day < lo; });
    var h = '<div class="bd-scroll"><div class="bd" style="--cols:' + (below.length ? 1 : 0) + '">';
    if (below.length) h += '<div class="bd-col bd-below"><div class="bd-stack">' + below.map(chip).join("") + '</div><div class="bd-h"><b>Over a week behind</b><span>Before ' + shortDay(lo) + "</span></div></div>";
    weeks.forEach(function (wn) {
      h += '<div class="bd-week"><div class="bd-wl">Week ' + wn + (wn === w ? " · this week" : " · last week") + '</div><div class="bd-days">';
      for (var d = (wn - 1) * 5 + 1; d <= wn * 5; d++) {
        var prev = d > 1 ? sch[d - 2] : null, hol = prev ? COHORTS[c].hol.filter(function (x) { return x > prev && x < sch[d - 1]; }) : [];
        hol.forEach(function (x) { h += '<div class="bd-col bd-hol"><div class="bd-stack"><span class="bd-hol-t">Holiday</span></div><div class="bd-h"><b>No class</b><span>' + esc(fmt(x)) + "</span></div></div>"; });
        var here = ls.filter(function (l) { return l.day === d || (d === hi && l.day > hi); });
        h += '<div class="bd-col' + (d === t ? " is-today" : "") + (d > t ? " is-future" : "") + '"><div class="bd-stack">' + here.map(chip).join("") + '</div><div class="bd-h"><b>' + (d === t ? "Today" : "Day " + dIn(d)) + "</b><span>" + esc(fmt(sch[d - 1])) + "</span></div></div>";
      }
      h += "</div></div>";
    });
    h += "</div></div>";
    var ivn = ls.filter(function (l) { return l.iv[w] != null; }).length, sdn = ls.filter(function (l) { return l.sd[w] != null; }).length;
    h += '<div class="bd-foot"><div class="bd-legend"><span><i class="lg" data-tone="healthy"></i>On pace or ahead</span><span><i class="lg" data-tone="degraded"></i>Behind</span><span><i class="lg hollow" data-tone="fault"></i>Inactive 2+ days</span><span><b class="pip on">I</b><b class="pip on">D</b>This week’s mock interview and design done</span><span>Each circle sits on the furthest day that learner finished</span></div>' +
      '<p class="bd-week-sum"><span>' + ic("mic") + '<b class="num">' + ivn + "/" + ls.length + '</b> interviews this week</span><span>' + ic("plan") + '<b class="num">' + sdn + "/" + ls.length + "</b> designs this week</span></p></div>";
    $("#board").innerHTML = h;
  }

  /* ---------- needs you: only what needs an action now ----------
     A card goes up for: a one-on-one ask, inactive 2+ days, 2+ days behind, or a client deliverable that is late
     or not in. Everything else (scores, this week's interview or design, reviews) waits in the line under the cards. */
  function reasons(l) {
    var p = pace(l), r = [];
    if (l.ask) r.push({ k: "oneonone", icon: "cal", tone: "advisor", t: "Asked for a one-on-one", d: "“" + l.ask + "”" });
    if (p.k === "stuck") r.push({ k: "stuck", icon: "alert", tone: "fault", t: "Gone " + l.last + " days", d: "Last finished " + shortDay(l.day) });
    else if (p.k === "behind") r.push({ k: "behind", icon: "clock", tone: "degraded", t: p.w, d: "On " + shortDay(l.day + 1) + ", cohort on " + shortDay(todayDay(l.cohort)) });
    Object.keys(l.work).forEach(function (x) { if (l.work[x] === "missing" || l.work[x] === "late") r.push({ k: "work", icon: "inbox", tone: l.work[x] === "missing" ? "fault" : "degraded", t: "Week " + x + " client work " + (l.work[x] === "late" ? "late" : "not in"), d: "Due Monday" }); });
    if (l.flags && l.flags.some(function (f) { return f.sev === "high"; })) r.push({ k: "flag", icon: "alert", tone: "degraded", t: "Code review flagged a blocker", d: l.flags.find(function (f) { return f.sev === "high"; }).t });
    return r;
  }
  var RANK = { stuck: 0, oneonone: 1, work: 2, behind: 3, flag: 4 };
  var ALERT_MAX = 5;
  function weekLater(ls) {
    var w = cw(state.cohort), wd = dIn(todayDay(state.cohort)), out = [];
    var rv = ls.filter(function (l) { return toReview(l).length; }).length;
    var nm = wd >= 3 ? ls.filter(function (l) { return l.iv[w] == null || l.sd[w] == null; }).length : 0;
    if (rv) out.push('<button type="button" class="linkish" data-filter="review">' + ic("inbox") + rv + " to review</button>");
    if (nm) out.push('<button type="button" class="linkish" data-filter="missing">' + ic("mic") + nm + " still owe this week’s interview or design</button>");
    return out;
  }
  function renderAlerts() {
    var ls = LEARNERS.filter(inCohort);
    var cards = ls.map(function (l) { return { l: l, r: reasons(l) }; }).filter(function (x) { return x.r.length; });
    cards.forEach(function (x) { x.r.sort(function (a, b) { return RANK[a.k] - RANK[b.k]; }); x.top = RANK[x.r[0].k]; });
    cards.sort(function (a, b) { return a.top - b.top || b.l.last - a.l.last || a.l.day - b.l.day; });
    var more = cards.length - ALERT_MAX, shown = cards.slice(0, ALERT_MAX);
    var nAlert = cards.filter(function (x) { return x.r[0].tone === "fault"; }).length;
    $("#alerts-h").innerHTML = "Needs you <span class=\"cnt num\">" + cards.length + "</span>" + (nAlert ? '<span class="cnt-f">' + ic("alert") + nAlert + " urgent</span>" : "");
    var later = weekLater(ls);
    $("#alerts").innerHTML = (shown.length ? '<ul class="al-grid">' + shown.map(function (x) {
      var l = x.l, top = x.r[0], also = x.r[1], oo = top.k === "oneonone";
      return '<li class="al" data-tone="' + top.tone + '"><div class="al-top">' + ic(top.icon, "al-ic") + '<button type="button" class="al-name linkish" data-act="open" data-id="' + l.id + '">' + esc(l.name) + "</button></div>" +
        '<p class="al-what"><b>' + esc(top.t) + "</b> " + esc(top.d) + "</p>" +
        (also ? '<p class="al-also">' + ic(also.icon) + "Also: " + esc(also.t.charAt(0).toLowerCase() + also.t.slice(1)) + "</p>" : "") +
        '<div class="al-acts">' + (oo ? '<button type="button" class="btn btn-primary btn-sm" data-act="reply11" data-id="' + l.id + '">' + ic("cal") + "Set up one-on-one</button>" :
          '<button type="button" class="btn btn-primary btn-sm" data-act="nudge" data-id="' + l.id + '">' + ic("send") + "Nudge</button>") +
        '<button type="button" class="btn btn-quiet btn-sm" data-act="open" data-id="' + l.id + '">Details</button></div></li>';
    }).join("") + "</ul>" : '<p class="empty">Nothing needs you right now.</p>') +
      ((more > 0 || later.length) ? '<p class="al-later">' + (more > 0 ? '<button type="button" class="linkish" data-filter="behind">' + more + " more in the roster</button>" : "") + later.join("") + "</p>" : "");
  }

  /* ---------- roster ---------- */
  function sprintTicks(l) {
    var c = l.cohort, t = todayDay(c), s = sprintOf(wk(t)), a = (s.a - 1) * 5 + 1, b = s.b * 5, h = "";
    for (var d = a; d <= b; d++) h += '<i class="' + (d <= l.day ? "done" : "") + (d === t ? " now" : "") + (dIn(d) === 5 ? " wk" : "") + '"></i>';
    return '<span class="ticks" style="--n:' + (b - a + 1) + '" role="img" aria-label="' + esc(s.name) + ": " + Math.max(0, Math.min(b, l.day) - a + 1) + " of " + (b - a + 1) + ' days done">' + h + "</span>";
  }
  function score(v) { return v == null ? '<span class="muted">Not yet</span>' : '<b class="num">' + v + "</b>"; }
  function renderRoster() {
    var w = cw(state.cohort), order = { stuck: 0, behind: 1, on: 2, ahead: 3 };
    var ls = LEARNERS.filter(inCohort).filter(function (l) {
      var k = pace(l).k;
      return state.filter === "all" || (state.filter === "behind" && (k === "behind" || k === "stuck")) || (state.filter === "missing" && (l.iv[w] == null || l.sd[w] == null)) || (state.filter === "review" && toReview(l).length);
    }).sort(function (a, b) { return order[pace(a).k] - order[pace(b).k] || a.day - b.day; });
    var nSel = Object.keys(state.sel).filter(function (k) { return state.sel[k]; }).length;
    $("#sec-roster").innerHTML = '<div class="rtools"><div class="chips" role="group" aria-label="Show">' +
      [["all", "Everyone"], ["behind", "Behind or inactive"], ["missing", "Weekly work missing"], ["review", "To review"]].map(function (f) { return '<button type="button" class="chip" data-filter="' + f[0] + '" aria-pressed="' + (state.filter === f[0]) + '">' + f[1] + "</button>"; }).join("") + "</div>" +
      '<div class="bulk"' + (nSel ? "" : " hidden") + '><span><b class="num">' + nSel + '</b> selected</span><button type="button" class="btn btn-quiet btn-sm" data-bulk="nudge">Nudge</button><button type="button" class="btn btn-quiet btn-sm" data-bulk="announce">Announce to them</button><button type="button" class="linkish" data-bulk="clear">Clear</button></div></div>' +
      '<div class="tbl-wrap"><table class="rt"><thead><tr><th scope="col"><span class="vh">Select</span></th><th scope="col">Learner</th><th scope="col">This section</th><th scope="col">Pace</th><th scope="col">Last active</th><th scope="col">Interview, week ' + w + '</th><th scope="col">Design, week ' + w + '</th><th scope="col">Client work</th></tr></thead><tbody>' +
      ls.map(function (l) {
        var rv = toReview(l), lastW = Object.keys(l.work).pop();
        return '<tr><td><input type="checkbox" data-sel="' + l.id + '" aria-label="Select ' + esc(l.name) + '"' + (state.sel[l.id] ? " checked" : "") + '></td><th scope="row"><button type="button" class="linkish rname" data-act="open" data-id="' + l.id + '">' + esc(l.name) + "</button></th>" +
          "<td>" + sprintTicks(l) + "</td><td>" + pill(pace(l)) + '</td><td class="num">' + lastWord(l.last) + "</td><td>" + score(l.iv[w]) + "</td><td>" + score(l.sd[w]) + "</td>" +
          "<td>" + (rv.length ? '<button type="button" class="btn btn-quiet btn-sm" data-act="review" data-id="' + l.id + '">Review W' + rv[0] + "</button>" : '<span class="wst" data-s="' + l.work[lastW] + '">' + ({ reviewed: "Reviewed", late: "Late", missing: "Not in" }[l.work[lastW]] || "") + "</span>") + "</td></tr>";
      }).join("") + "</tbody></table></div>" + (ls.length ? "" : '<p class="empty">No one matches.</p>');
  }

  /* ---------- learner drill-down ---------- */
  var SNAPS = {}, LD = null;
  function snaps(l) {
    if (!SNAPS[l.id]) { SNAPS[l.id] = []; for (var i = Math.max(1, l.day - 3); i <= l.day; i++) SNAPS[l.id].push({ id: "s" + i, label: "End of " + dayName(i), days: i }); }
    return SNAPS[l.id];
  }
  function bars(vals) { return '<div class="rub">' + RUBRIC.map(function (r, i) { return '<div class="rub-r"><span>' + r + '</span><span class="rub-b"><i style="width:' + vals[i] + '%"></i></span><b class="num">' + vals[i] + "</b></div>"; }).join("") + "</div>"; }
  function openLearner(id, tab) {
    LD = { id: id, tab: tab || "overview", back: document.activeElement };
    drawLearner(); var d = $("#learner"); if (!d.open) d.showModal();
  }
  function drawLearner() {
    var l = byId(LD.id), p = pace(l), c = l.cohort, t = todayDay(c), w = wk(t), weeks = [];
    for (var i = w; i >= 1; i--) weeks.push(i);
    var T = [["overview", "Overview"], ["interviews", "Mock interviews"], ["designs", "Designs"], ["work", "Client work"], ["access", "Access"]], body = "";
    if (LD.tab === "overview") {
      body = '<div class="ld-grid"><div class="ld-blk"><h3>Sections</h3>' + SPRINTS.map(function (s) {
        var a = (s.a - 1) * 5 + 1, b = s.b * 5, n = b - a + 1, done = Math.max(0, Math.min(n, l.day - a + 1));
        return '<div class="ld-sp" style="--pc:' + s.c + '"><span>' + esc(s.name) + ' <span class="muted">' + wks(s) + '</span></span><span class="sp-bar"><i style="width:' + Math.round(done / n * 100) + '%"></i></span><span class="num">' + done + "/" + n + "</span></div>";
      }).join("") + '<p class="muted">Furthest: ' + dayName(l.day) + ". Cohort is on " + dayName(t) + ".</p></div>" +
        '<div class="ld-blk"><h3>Week by week</h3><p class="muted">Open a week to see its interview, design and client work.</p>' + weeks.map(function (x) {
          var iv = l.iv[x], sd = l.sd[x], wkst = l.work[x];
          return '<details class="wk"' + (x === w ? " open" : "") + '><summary><b>Week ' + x + '</b><span class="wk-s">' + ic("mic") + (iv == null ? '<span class="muted">No interview</span>' : '<b class="num">' + iv + "</b>") + "</span><span class=\"wk-s\">" + ic("plan") + (sd == null ? '<span class="muted">No design</span>' : '<b class="num">' + sd + "</b>") + "</span>" + (wkst ? '<span class="wst" data-s="' + wkst + '">' + { reviewed: "Reviewed", submitted: "To review", late: "Late", missing: "Not in" }[wkst] + "</span>" : "") + "</summary>" +
            '<div class="wk-b">' + (iv != null ? "<h4>Mock interview</h4>" + bars(rub(iv, x)) : "") + (sd != null ? "<h4>Design: " + esc(DESIGN_PROMPTS[x - 1]) + "</h4>" + bars(rub(sd, x + 3)) : "") + (iv == null && sd == null ? '<p class="muted">Nothing submitted this week yet.</p>' : "") + "</div></details>";
        }).join("") + "</div></div>" + (l.note ? '<p class="note">' + esc(l.note) + "</p>" : "") + (l.ask ? '<p class="note">' + ic("cal") + " Asked for a one-on-one: “" + esc(l.ask) + "”</p>" : "");
    } else if (LD.tab === "interviews" || LD.tab === "designs") {
      var src = LD.tab === "interviews" ? l.iv : l.sd, keys = Object.keys(src).map(Number).sort(function (a, b) { return b - a; });
      body = (keys.length ? keys.map(function (x) {
        var v = src[x], r = rub(v, LD.tab === "interviews" ? x : x + 3), lo = RUBRIC[r.indexOf(Math.min.apply(null, r))], hi = RUBRIC[r.indexOf(Math.max.apply(null, r))];
        return '<div class="ld-blk"><div class="wl-top"><h3>Week ' + x + (LD.tab === "designs" ? ": " + esc(DESIGN_PROMPTS[x - 1]) : "") + '</h3><b class="num big">' + v + "</b></div>" + bars(r) + "<p>Strongest on " + hi.toLowerCase() + "; " + lo.toLowerCase() + " needs another pass" + (l.weak[0] ? ", especially " + esc(l.weak[0]).toLowerCase() : "") + ".</p></div>";
      }).join("") : '<p class="empty">None yet. One ' + (LD.tab === "interviews" ? "mock interview" : "design") + " a week is expected.</p>") +
        '<p class="privacy">You see scores and the summary. The full conversation stays private to the learner.</p>';
    } else if (LD.tab === "work") {
      var rp = repoOf(l), slug = l.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, "-");
      var onW = { on: "On track", watch: "Watch", off: "Off track" }[rp.on];
      body = '<div class="ld-grid cw"><div class="ld-blk"><h3>' + ic("git", "h-ic") + "Their repo</h3>" +
        (rp.repo ? '<p class="cw-repo num">' + esc(slug + "/" + rp.repo) + '</p><p class="muted">Forked from the brownfield project. Only they push here; the original stays locked.</p>' +
          '<dl class="cw-stats"><div><dt>Last push</dt><dd>' + lastWord(rp.push) + '</dd></div><div><dt>Commits this week</dt><dd class="num">' + rp.commits + '</dd></div><div><dt>Branches</dt><dd class="num">' + rp.branches + "</dd></div><div><dt>Open PR</dt><dd>" + (rp.pr ? esc(rp.pr) : '<span class="muted">None</span>') + "</dd></div></dl>"
          : '<p class="muted">No fork yet.</p>') + "</div>" +
        '<div class="ld-blk cw-rev"><div class="wl-top"><h3>' + ic("scan", "h-ic") + 'Weekly code review</h3><span class="wst" data-on="' + rp.on + '">' + onW + "</span></div>" +
        '<p class="muted">Ran Thursday on their latest branch. ' + (REVIEW_REQ[l.id] ? "A new run was requested just now." : "") + "</p>" +
        (rp.flags.length ? '<h4>Major flags</h4><ul class="cw-l">' + rp.flags.map(function (f) { return '<li data-sev="' + f.sev + '">' + ic(f.sev === "high" ? "alert" : "clock") + "<span>" + esc(f.t) + "</span></li>"; }).join("") + "</ul>" : '<p>No major flags this week.</p>') +
        (rp.keep.length ? "<h4>To stay on track</h4><ul class=\"cw-l plain\">" + rp.keep.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
        (rp.risk.length ? "<h4>Worth a look</h4><ul class=\"cw-l plain\">" + rp.risk.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
        '<div class="row-acts"><button type="button" class="btn btn-quiet btn-sm" data-do="rerun"' + (REVIEW_REQ[l.id] ? " disabled" : "") + ">" + (REVIEW_REQ[l.id] ? "Requested" : "Run the review again") + "</button></div></div></div>" +
        '<h3 class="cw-dh">Deliverables</h3><ul class="wl">' + Object.keys(l.work).map(function (x) {
        var s = l.work[x], lbl = { reviewed: "Reviewed", submitted: "Waiting on your review", late: "Late, not in yet", missing: "Not in" }[s];
        return '<li class="ld-blk"><div class="wl-top"><h3>Week ' + x + ' client deliverable</h3><span class="wst" data-s="' + s + '">' + lbl + "</span></div>" +
          (s === "submitted" ? '<label class="fl">Feedback for ' + esc(first(l.name)) + '<textarea rows="3" data-fb="' + x + '" placeholder="What worked, what to change next week"></textarea></label><div class="row-acts"><button type="button" class="btn btn-quiet btn-sm" data-do="reviewed" data-wk="' + x + '">Mark reviewed and send</button></div>' : "") +
          (s === "reviewed" && l.fb && l.fb[x] ? '<p class="fb">“' + esc(l.fb[x]) + "”</p>" : "") + "</li>";
      }).join("") + "</ul>";
    } else {
      body = '<div class="ld-grid"><div class="ld-blk"><h3>Roll back reading progress</h3><p class="muted">A point is saved each day they make progress. Rolling back saves what it replaces, so you can undo it here.</p><ul class="snaps">' +
        snaps(l).slice().reverse().map(function (s) { return "<li><span>" + esc(s.label) + ' · <span class="num">' + s.days + "</span> " + (s.days === 1 ? "day" : "days") + '</span><button type="button" class="btn btn-outline btn-sm" data-snap="' + s.id + '">Roll back</button></li>'; }).join("") + "</ul></div>" +
        '<div class="ld-blk"><h3>Access code</h3><p>Issue a new code if they lost theirs. The old one stops working and its sessions end. Progress carries over.</p><button type="button" class="btn btn-quiet btn-sm" data-do="reissue">Issue a new code</button><p class="code-out" id="code-out" hidden></p>' +
        '<h3 class="mt">Revoke</h3><p>Removes them from the training: signed out everywhere within a minute. Nothing is deleted, and you can restore them from Logins.</p><button type="button" class="btn btn-outline btn-sm danger" data-do="revoke">Revoke ' + esc(first(l.name)) + "</button>" +
        '<h3 class="mt">Cohort</h3><label class="fl">Move to<select id="mv-co"><option value="12"' + (c === "12" ? " selected" : "") + '>Cohort 12</option><option value="14"' + (c === "14" ? " selected" : "") + "> Cohort 14</option></select></label></div></div>";
    }
    $("#learner").innerHTML = '<div class="ld"><div class="ld-head"><div><h2 id="ld-name">' + esc(l.name) + '</h2><p class="sh-sub">' + COHORTS[c].label + " · " + pill(p) + " · last active " + lastWord(l.last).toLowerCase() + '</p></div><div class="ld-acts"><button type="button" class="btn btn-quiet btn-sm" data-act="nudge" data-id="' + l.id + '">' + ic("send") + 'Nudge</button><button type="button" class="btn btn-quiet btn-sm" data-act="reply11" data-id="' + l.id + '">' + ic("cal") + 'One-on-one</button><button type="button" class="icon-btn" id="ld-close" aria-label="Close">' + ic("x") + "</button></div></div>" +
      '<div class="tabs" role="tablist" aria-label="Learner">' + T.map(function (x) { return '<button role="tab" type="button" data-ldtab="' + x[0] + '" aria-selected="' + (LD.tab === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<div class="ld-body" role="tabpanel">' + body + '</div><p class="privacy">Learners’ Ask chats and raw answers stay private. You see progress, scores, summaries and what they submit.</p></div>';
  }
  function closeLearner() { var d = $("#learner"); if (d.open) d.close(); var b = LD && LD.back; LD = null; if (b && b.focus) b.focus(); }
  function learnerClick(b) {
    var l = byId(LD.id);
    if (b.id === "ld-close") return closeLearner();
    if (b.dataset.ldtab) { LD.tab = b.dataset.ldtab; drawLearner(); var t = $('[data-ldtab="' + LD.tab + '"]'); if (t) t.focus(); return; }
    if (b.dataset.snap) {
      var s = snaps(l).find(function (x) { return x.id === b.dataset.snap; });
      snaps(l).push({ id: "u" + Date.now(), label: "Before rollback just now (undo)", days: l.day });
      l.day = s.days; log("Rolled back " + l.name + " to " + s.label.toLowerCase());
      drawLearner(); renderAll(); toast(l.name + " rolled back to " + s.days + (s.days === 1 ? " day" : " days") + ". Undo is at the top of the list."); return;
    }
    var d = b.dataset.do;
    if (d === "rerun") { REVIEW_REQ[l.id] = 1; drawLearner(); toast("Review requested for " + first(l.name) + ". New flags show here when it finishes."); return; }
    if (d === "reviewed") {
      var ta = $('[data-fb="' + b.dataset.wk + '"]'); if (!ta.value.trim()) { ta.focus(); toast("Add a line of feedback first."); return; }
      l.fb = l.fb || {}; l.fb[b.dataset.wk] = ta.value.trim(); l.work[b.dataset.wk] = "reviewed"; log("Reviewed " + l.name + "’s Week " + b.dataset.wk + " client deliverable");
      drawLearner(); renderAll(); toast("Feedback sent. " + l.name + " sees it on the Client page.");
    }
    if (d === "reissue") { var o = $("#code-out"); o.hidden = false; o.innerHTML = 'New code: <b class="mono">' + code() + "</b>. Share it now; it won’t show again."; }
    if (d === "revoke") {
      if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Press again to revoke"; return; }
      LEARNERS = LEARNERS.filter(function (x) { return x.id !== l.id; });
      REVOKED.unshift({ id: l.id, name: l.name, role: "learner", cohort: l.cohort, at: "Just now", rec: l }); log("Revoked " + l.name);
      closeLearner(); renderAll(); toast(l.name + " is revoked. Restore them from Logins.");
    }
  }
  function code() { return Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(); }

  /* ---------- nudge and one-on-one ---------- */
  var PRESETS = [
    ["Check in", "Checking in: is anything blocking you? Reply here and I’ll help."],
    ["Catch up", "You’re a few days behind the cohort. Today’s lesson is a good place to pick back up."],
    ["Weekly interview", "Your mock interview for this week is still open. It takes about 30 minutes."],
    ["Weekly design", "Your design for this week is still open. Aim to finish it before Friday."],
    ["Client work", "Your client deliverable is due Monday. Send what you have, even if it’s rough."]
  ];
  function openNudge(ids, one) {
    var names = ids.map(function (i) { return byId(i).name; }), l = ids.length === 1 ? byId(ids[0]) : null, d = $("#nudge");
    var msg = one ? "I’d like to set up a one-on-one with you this week. Pick a time below, or reply with what works." : PRESETS[0][1];
    d.innerHTML = '<form class="dlg-in" id="nd-form"><h2 id="nd-h">' + (one ? "One-on-one with " : "Nudge ") + esc(ids.length === 1 ? names[0] : ids.length + " learners") + "</h2>" +
      (l && l.ask ? '<p class="note">' + ic("cal") + " " + esc(first(l.name)) + " asked: “" + esc(l.ask) + "”</p>" : "") +
      (one ? "" : '<div class="nudges" role="group" aria-label="Start from">' + PRESETS.map(function (p, i) { return '<button type="button" class="chip" data-preset="' + i + '" aria-pressed="' + (i === 0) + '">' + p[0] + "</button>"; }).join("") + "</div>") +
      '<label class="fl">Message<textarea id="nd-msg" rows="3" required>' + esc(msg) + "</textarea></label>" +
      '<label class="ck"><input type="checkbox" id="nd-11"' + (one ? " checked" : "") + "> Ask for a one-on-one</label>" +
      '<fieldset class="fs" id="nd-slots"' + (one ? "" : " hidden") + '><legend>Offer times (they pick one, or reply with their own)</legend><div class="slots">' +
      ["Thu Dec 3, 3:00 PM", "Thu Dec 3, 4:30 PM", "Fri Dec 4, 10:00 AM", "Fri Dec 4, 1:30 PM"].map(function (s, i) { return '<label class="slot"><input type="checkbox" value="' + s + '"' + (i < 2 ? " checked" : "") + "> " + s + "</label>"; }).join("") + "</div></fieldset>" +
      '<p class="muted">Lands in their bell and on their curriculum page. Nothing is emailed.</p>' +
      '<div class="dlg-acts"><button type="button" class="btn btn-quiet" id="nd-x">Cancel</button><button type="submit" class="btn btn-primary">' + ic("send") + "Send</button></div></form>";
    $("#nd-11").onchange = function () { $("#nd-slots").hidden = !this.checked; };
    $$("[data-preset]", d).forEach(function (b) { b.onclick = function () { $$("[data-preset]", d).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); $("#nd-msg").value = PRESETS[+b.dataset.preset][1]; }; });
    $("#nd-x").onclick = function () { d.close(); };
    $("#nd-form").onsubmit = function (e) {
      e.preventDefault(); var m = $("#nd-msg").value.trim(); if (!m) return;
      var oo = $("#nd-11").checked, slots = $$("#nd-slots input:checked").map(function (x) { return x.value; });
      ids.forEach(function (i) { var x = byId(i); if (oo) delete x.ask; });
      LEARNER_BELL.unshift({ t: m + (oo && slots.length ? " Times: " + slots.join(", ") + "." : ""), when: "Just now", one: oo });
      log((oo ? "Asked for a one-on-one with " : "Nudged ") + (ids.length === 1 ? names[0] : ids.length + " learners"));
      d.close(); state.sel = {}; renderAll(); if (LD) drawLearner();
      toast(oo ? "One-on-one request sent with " + slots.length + " times." : "Nudge sent to " + (ids.length === 1 ? names[0] : ids.length + " learners") + ".");
    };
    d.showModal();
  }

  /* ---------- holidays ---------- */
  function openHolidays() {
    var c = state.cohort, d = $("#holidays"), dt = parse(TODAY), days = [];
    dt.setDate(dt.getDate() + 1);
    while (days.length < 20) { var w = dt.getDay(); if (w && w !== 6) days.push(iso(dt)); dt.setDate(dt.getDate() + 1); }
    var pick = COHORTS[c].hol.slice();
    function draw() {
      d.innerHTML = '<form class="dlg-in" id="hd-form"><h2 id="hd-h">' + COHORTS[c].label + " holidays</h2><p class=\"muted\">Tap a day to mark it. Lessons after a holiday move one workday later, and learners see the new dates.</p>" +
        '<div class="hd-grid">' + days.map(function (s) { return '<button type="button" class="hd-d" data-d="' + s + '" aria-pressed="' + (pick.indexOf(s) > -1) + '"><span>' + parse(s).toLocaleDateString("en-US", { weekday: "short" }) + "</span><b>" + parse(s).toLocaleDateString("en-US", { month: "short", day: "numeric" }) + "</b></button>"; }).join("") + "</div>" +
        '<p class="muted">Already passed: ' + (COHORTS[c].hol.filter(function (s) { return s <= TODAY; }).map(function (s) { return fmt(s); }).join(", ") || "none") + '</p><p id="hd-eff" class="hd-eff"></p>' +
        '<div class="dlg-acts"><button type="button" class="btn btn-quiet" id="hd-x">Cancel</button><button type="submit" class="btn btn-primary">Save holidays</button></div></form>';
      var old = schedule(c)[49], keep = COHORTS[c].hol; COHORTS[c].hol = pick; var nw = schedule(c)[49]; COHORTS[c].hol = keep;
      $("#hd-eff").textContent = old === nw ? "The last day stays " + fmt(old) + "." : "The last day moves from " + fmt(old) + " to " + fmt(nw) + ".";
      $$(".hd-d", d).forEach(function (b) { b.onclick = function () { var s = b.dataset.d, i = pick.indexOf(s); if (i > -1) pick.splice(i, 1); else pick.push(s); draw(); var f = $('[data-d="' + s + '"]', d); if (f) f.focus(); }; });
      $("#hd-x").onclick = function () { d.close(); };
      $("#hd-form").onsubmit = function (e) { e.preventDefault(); COHORTS[c].hol = pick.sort(); log("Set " + COHORTS[c].label + " holidays"); d.close(); renderAll(); toast("Holidays saved. The schedule shifted to match."); };
    }
    draw(); d.showModal();
  }

  /* ---------- logins ---------- */
  function renderLogins() {
    var ls = LEARNERS.filter(inCohort);
    $("#sec-logins").innerHTML = '<div class="cards2"><div class="card"><h2 class="sub-h">Add a login</h2><form id="add-form" class="form"><label class="fl">Name<input id="ad-name" autocomplete="off" required></label>' +
      '<label class="fl">Role<select id="ad-role"><option value="learner">Learner</option><option value="practice">Practice (sees no learner data)</option>' + (state.owner ? '<option value="trainer">Trainer</option>' : "") + "</select></label>" +
      '<label class="fl">Cohort<select id="ad-co"><option value="12">Cohort 12</option><option value="14">Cohort 14</option><option value="UAT">UAT</option></select></label><button class="btn btn-quiet" type="submit">Create code</button></form><p class="code-out" id="ad-out" hidden></p></div>' +
      '<div class="card"><h2 class="sub-h">Revoked</h2>' + (REVOKED.length ? '<ul class="lst">' + REVOKED.map(function (r) { return "<li><span><b>" + esc(r.name) + '</b> <span class="muted">' + r.role + " · cohort " + r.cohort + " · " + esc(r.at) + '</span></span><button type="button" class="btn btn-outline btn-sm" data-restore="' + r.id + '">Restore</button></li>'; }).join("") + "</ul>" : '<p class="muted">Nothing revoked.</p>') + "</div></div>" +
      '<div class="tbl-wrap"><table class="rt"><thead><tr><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Cohort</th><th scope="col"><span class="vh">Actions</span></th></tr></thead><tbody>' +
      ls.concat(PRACTICE).map(function (l) { return '<tr><th scope="row">' + esc(l.name) + "</th><td>" + (l.role || "learner") + "</td><td>" + l.cohort + "</td><td>" + (l.role === "practice" ? "" : '<button type="button" class="linkish" data-act="open" data-id="' + l.id + '" data-tab="access">Access</button>') + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }

  /* ---------- admin ---------- */
  var BULK = null;
  function renderOwner() {
    $("#sec-owner").innerHTML = '<div class="card"><h2 class="sub-h">Trainers and their cohorts</h2><p class="muted">Tick the cohorts each trainer can see. With none ticked, they see nobody.</p>' +
      '<div class="tbl-wrap"><table class="rt"><thead><tr><th scope="col">Trainer</th><th scope="col">Role</th><th scope="col">Cohorts</th><th scope="col">Last active</th><th scope="col">This week</th></tr></thead><tbody>' +
      TRAINERS.map(function (t) {
        return '<tr><th scope="row">' + esc(t.name) + '</th><td><span class="role" data-r="' + t.role + '">' + t.role + "</span></td><td>" + (t.role === "Admin" ? '<span class="muted">All cohorts</span>' : '<div class="tc">' + ["12", "14", "UAT"].map(function (c) { return '<label><input type="checkbox" data-tc="' + t.id + '" value="' + c + '"' + (t.cohorts.indexOf(c) > -1 ? " checked" : "") + "> " + (c === "UAT" ? "UAT" : c) + "</label>"; }).join("") + "</div>") +
          '</td><td class="num">' + esc(t.last) + '</td><td class="num">' + t.acts.nudges + " nudges · " + t.acts.reviews + " reviews · " + t.acts.rollbacks + " rollbacks</td></tr>";
      }).join("") + "</tbody></table></div></div>" +
      '<div class="cards2"><div class="card"><h2 class="sub-h">What trainers did</h2><ul class="audit">' + AUDIT.slice(0, 8).map(function (a) { return '<li><span class="num muted">' + esc(a.at) + "</span><span><b>" + esc(a.who) + "</b> " + esc(a.what) + "</span></li>"; }).join("") + "</ul></div>" +
      '<div class="card danger-card"><h2 class="sub-h">Whole-cohort changes</h2><p class="muted">These touch everyone in a cohort, so they need the exact phrase and a ten-second hold. Each learner’s state is saved first.</p>' +
      '<div class="form"><label class="fl">Change<select id="bk-act"><option value="roll back">Roll back cohort progress</option><option value="delete">Delete cohort</option></select></label><label class="fl">Cohort<select id="bk-co"><option value="12">Cohort 12</option><option value="14">Cohort 14</option></select></label>' +
      '<button type="button" class="btn btn-quiet" id="bk-go">Continue</button></div><div id="bk-step" hidden><p>Type <code id="bk-ph"></code> to confirm.</p><div class="form"><label class="fl">Phrase<input id="bk-typed" autocomplete="off" spellcheck="false"></label>' +
      '<button type="button" class="hold" id="bk-hold" disabled><i class="fill"></i><span>Hold for 10 seconds</span></button><button type="button" class="linkish" id="bk-x">Cancel</button></div></div></div></div>' +
      '<div class="card"><h2 class="sub-h">Announcements sent</h2>' + (SENT.length ? '<ul class="audit">' + SENT.map(function (s) { return '<li><span class="muted">' + esc(s.to) + "</span><span>" + esc(s.msg) + (s.banner ? " <b>(banner)</b>" : "") + "</span></li>"; }).join("") + "</ul>" : '<p class="muted">None from this draft yet.</p>') + "</div>";
    bindHold();
  }
  function bindHold() {
    var btn = $("#bk-hold"); if (!btn) return;
    var lab = btn.querySelector("span"), timer = null, tick = null;
    function start(e) {
      if (btn.disabled || timer || (e.type === "keydown" && e.repeat)) return;
      e.preventDefault(); btn.classList.add("holding"); var until = Date.now() + 10000;
      tick = setInterval(function () { lab.textContent = "Keep holding, " + Math.max(0, Math.ceil((until - Date.now()) / 1000)) + "s"; }, 200);
      timer = setTimeout(function () { stop(); done(); }, 10000);
    }
    function stop() { clearTimeout(timer); clearInterval(tick); timer = tick = null; btn.classList.remove("holding"); lab.textContent = "Hold for 10 seconds"; }
    function done() { log((BULK.act === "delete" ? "Deleted cohort " : "Rolled back cohort ") + BULK.co); toast(BULK.act === "delete" ? "Cohort " + BULK.co + " deleted (draft only). Its learners move to UAT; nothing of theirs is removed." : "Cohort " + BULK.co + " rolled back (draft only). Each learner can be undone on their own."); BULK = null; renderOwner(); }
    btn.addEventListener("pointerdown", start);
    ["pointerup", "pointerleave", "pointercancel", "blur"].forEach(function (ev) { btn.addEventListener(ev, stop); });
    btn.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") start(e); });
    btn.addEventListener("keyup", function (e) { if (e.key === " " || e.key === "Enter") stop(); });
    $("#bk-go").onclick = function () { BULK = { act: $("#bk-act").value, co: $("#bk-co").value }; BULK.ph = BULK.act + " cohort " + BULK.co; $("#bk-ph").textContent = BULK.ph; $("#bk-step").hidden = false; $("#bk-typed").value = ""; btn.disabled = true; $("#bk-typed").focus(); };
    $("#bk-typed").oninput = function () { btn.disabled = !(BULK && this.value.trim().toLowerCase().replace(/\s+/g, " ") === BULK.ph); };
    $("#bk-x").onclick = function () { BULK = null; $("#bk-step").hidden = true; };
    $("#bk-act").onchange = $("#bk-co").onchange = function () { BULK = null; $("#bk-step").hidden = true; };
  }

  /* ---------- bell, announcements, learner preview ---------- */
  function renderBell() {
    var fresh = BELL.filter(function (n) { return n.fresh; }).length;
    $("#bell-count").textContent = fresh; $("#bell-count").hidden = !fresh;
    $("#bell").setAttribute("aria-label", "Notifications" + (fresh ? ", " + fresh + " new" : ""));
    $("#bell-pop").innerHTML = '<div class="bp-head"><b>Notifications</b><button type="button" class="linkish" id="bp-read">Mark all read</button></div><ul>' +
      BELL.map(function (n) { return '<li class="' + (n.fresh ? "fresh" : "") + '"><button type="button" ' + (n.learner ? 'data-act="open" data-id="' + n.learner + '"' : 'data-go="alerts"') + "><span>" + esc(n.t) + '</span><span class="muted">' + esc(n.when) + "</span></button></li>"; }).join("") +
      '</ul><p class="muted bp-foot">A digest lands here at 8 AM: who is inactive and what is overdue.</p>';
  }
  function bannerHTML(msg, preview) {
    return '<div class="ann" role="region" aria-label="Announcement from your trainer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l6 4V6L7 10z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M17 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><p><b>From your trainer</b> ' + esc(msg) + '</p><button type="button" class="icon-btn ann-x" ' + (preview ? 'tabindex="-1" aria-hidden="true"' : 'id="ann-close" aria-label="Close announcement"') + ">" + ic("x") + "</button></div>";
  }
  function openAnnounce(ids) {
    var d = $("#announce"), names = (ids || []).map(function (i) { return byId(i).name; });
    d.innerHTML = '<form class="dlg-in" id="an-form"><h2 id="an-h">Announce</h2><label class="fl">To<select id="an-to">' + (names.length ? '<option value="sel">' + esc(names.length + " selected: " + names.join(", ")) + "</option>" : "") + '<option value="12">Everyone in cohort 12</option><option value="14">Everyone in cohort 14</option><option value="all">All my cohorts</option></select></label>' +
      '<label class="fl">Message<textarea id="an-msg" rows="3" maxlength="240" required>Friday’s client presentations move to 2 PM. Bring your Week 2 deliverable.</textarea></label>' +
      '<fieldset class="fs"><legend>How it shows</legend><label><input type="radio" name="an-kind" value="banner" checked> Banner at the top of every page until each learner closes it, plus the bell</label><label><input type="radio" name="an-kind" value="bell"> Bell only</label></fieldset>' +
      '<p class="muted">Preview</p><div class="banner-prev" id="an-prev"></div><div class="dlg-acts"><button type="button" class="btn btn-quiet" id="an-cancel">Cancel</button><button type="submit" class="btn btn-primary">Send</button></div></form>';
    function prev() { $("#an-prev").innerHTML = $('[name="an-kind"]:checked').value === "banner" ? bannerHTML($("#an-msg").value || "…", true) : '<p class="muted">Shows only in the bell, with a dot on it.</p>'; }
    prev(); d.oninput = prev; $("#an-cancel").onclick = function () { d.close(); };
    $("#an-form").onsubmit = function (e) {
      e.preventDefault(); var to = $("#an-to"), msg = $("#an-msg").value.trim(); if (!msg) return;
      var banner = $('[name="an-kind"]:checked').value === "banner";
      SENT.unshift({ to: to.options[to.selectedIndex].text, msg: msg, banner: banner }); LEARNER_BELL.unshift({ t: msg, when: "Just now" });
      try { localStorage.removeItem("fde-d:banner-closed"); } catch (er) {}
      d.close(); state.sel = {}; renderAll(); toast(banner ? "Sent. It shows as a banner until each learner closes it." : "Sent to the bell.");
    };
    d.showModal();
  }
  function openPreview() {
    var d = $("#learner-view"), closed = false;
    try { closed = localStorage.getItem("fde-d:banner-closed") === "1"; } catch (e) {}
    var ann = SENT.find(function (s) { return s.banner; }) || { msg: "Friday’s client presentations move to 2 PM. Bring your Week 2 deliverable." };
    d.innerHTML = '<div class="dlg-in"><div class="lv-top"><h2 id="lv-h">What a learner sees</h2><button type="button" class="icon-btn" id="lv-x" aria-label="Close">' + ic("x") + "</button></div>" +
      '<div class="lv-frame"><div class="lv-bar"><span class="lv-brand">FDE program</span><span class="lv-nav">Curriculum · Resources · Client</span><span class="lv-bell">Bell <b class="num">' + LEARNER_BELL.length + "</b></span></div>" + (closed ? "" : bannerHTML(ann.msg, false)) +
      '<div class="lv-body"><p class="muted">Thursday · Week 2, Day 3</p><p class="lv-h1">Prompt engineering and requirements synthesis</p><div class="lv-row"><span class="btn btn-primary" aria-hidden="true">Resume</span><button type="button" class="btn btn-quiet btn-sm" id="lv-11">' + ic("cal") + "Ask my trainer for a one-on-one</button><button type=\"button\" class=\"btn btn-quiet btn-sm\" id=\"lv-rev\">" + ic("scan") + "Ready for my code review</button></div>" +
      '<div class="lv-bellist"><b>Bell</b><ul>' + LEARNER_BELL.map(function (n) { return "<li><span>" + (n.one ? ic("cal") + " " : "") + esc(n.t) + (n.one ? ' <span class="linkish">Pick a time</span>' : "") + '</span><span class="muted">' + esc(n.when) + "</span></li>"; }).join("") + "</ul></div></div></div>" +
      '<p class="muted">' + (closed ? "Closed. It stays closed on every page. " : "") + 'On the live site, closing the banner is saved to the learner’s account, so it stays closed on every page and device. Here it is saved in this browser. <button type="button" class="linkish" id="lv-reset">Show it again</button></p></div>';
    $("#lv-x").onclick = function () { d.close(); };
    $("#lv-reset").onclick = function () { try { localStorage.removeItem("fde-d:banner-closed"); } catch (e) {} openPreview(); };
    $("#lv-11").onclick = function () {
      var me = byId("a1"); me.ask = "Could we find 20 minutes to go over my design feedback?";
      BELL.unshift({ t: me.name + " asked for a one-on-one", when: "Just now", learner: me.id, fresh: true });
      renderAll(); toast("Sent as Mira Okafor. It shows on your desk under Needs you.");
    };
    $("#lv-rev").onclick = function () { REVIEW_REQ.a1 = 1; toast("Sent as Mira Okafor. The review runs on her repo and shows under Client work."); };
    var x = $("#ann-close"); if (x) x.onclick = function () { try { localStorage.setItem("fde-d:banner-closed", "1"); } catch (e) {} openPreview(); };
    if (!d.open) d.showModal();
  }

  /* ---------- wiring ---------- */
  function renderSec() {
    $$(".owner-only").forEach(function (el) { el.hidden = !state.owner; });
    if (!state.owner && state.sec === "owner") state.sec = "roster";
    $$("#sec-tabs [data-sec]").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.sec === state.sec)); });
    ["roster", "logins", "owner"].forEach(function (s) { $("#sec-" + s).hidden = s !== state.sec; });
    if (state.sec === "roster") renderRoster(); else if (state.sec === "logins") renderLogins(); else renderOwner();
  }
  function renderAll() { renderHead(); renderSprints(); renderBoard(); renderAlerts(); renderBell(); renderSec(); }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.closest("#learner") && !b.dataset.act) return learnerClick(b);
    if (b.dataset.sec) { state.sec = b.dataset.sec; renderSec(); return; }
    if (b.dataset.filter) {
      state.filter = b.dataset.filter;
      if (!b.closest("#sec-roster")) { state.sec = "roster"; renderSec(); $("#sec-tabs").scrollIntoView({ block: "start", behavior: "smooth" }); }
      else renderRoster();
      return;
    }
    if (b.dataset.restore) {
      var r = REVOKED.find(function (x) { return x.id === b.dataset.restore; });
      REVOKED = REVOKED.filter(function (x) { return x !== r; }); if (r.rec) LEARNERS.push(r.rec);
      log("Restored " + r.name); renderAll(); toast(r.name + " is restored with the same code and progress."); return;
    }
    if (b.dataset.bulk) {
      var ids = Object.keys(state.sel).filter(function (k) { return state.sel[k]; });
      if (b.dataset.bulk === "clear") { state.sel = {}; renderRoster(); return; }
      return b.dataset.bulk === "nudge" ? openNudge(ids) : openAnnounce(ids);
    }
    if (b.id === "announce-open") return openAnnounce();
    if (b.id === "holidays-open") return openHolidays();
    if (b.id === "as-learner") return openPreview();
    if (b.id === "bell") { var p = $("#bell-pop"), o = p.hidden; p.hidden = !o; b.setAttribute("aria-expanded", String(o)); return; }
    if (b.id === "bp-read") { BELL.forEach(function (n) { n.fresh = false; }); renderBell(); $("#bell-pop").hidden = false; return; }
    if (b.dataset.go) { $("#bell-pop").hidden = true; $("#alerts-h").scrollIntoView({ block: "start" }); return; }
    var a = b.dataset.act, id = b.dataset.id;
    if (a) {
      $("#bell-pop").hidden = true; $("#bell").setAttribute("aria-expanded", "false");
      if (a === "open") return openLearner(id, b.dataset.tab);
      if (a === "review") return openLearner(id, "work");
      if (a === "nudge") return openNudge([id]);
      if (a === "reply11") return openNudge([id], true);
    }
  });
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.id === "cohort") { state.cohort = t.value; state.sel = {}; renderAll(); }
    if (t.dataset.sel) { state.sel[t.dataset.sel] = t.checked; renderRoster(); var c = $('[data-sel="' + t.dataset.sel + '"]'); if (c) c.focus(); }
    if (t.id === "as-owner") { state.owner = t.checked; renderSec(); }
    if (t.dataset.tc) {
      var tr = TRAINERS.find(function (x) { return x.id === t.dataset.tc; });
      tr.cohorts = $$('[data-tc="' + tr.id + '"]').filter(function (x) { return x.checked; }).map(function (x) { return x.value; });
      log("Set " + tr.name + "’s cohorts to " + (tr.cohorts.join(", ") || "none")); toast(tr.name + " now sees " + (tr.cohorts.length ? tr.cohorts.join(", ") : "nobody") + ".");
    }
  });
  document.addEventListener("submit", function (e) {
    if (e.target.id !== "add-form") return; e.preventDefault();
    var n = $("#ad-name").value.trim(); if (!n) return; var o = $("#ad-out"); o.hidden = false;
    o.innerHTML = "Code for " + esc(n) + ': <b class="mono">' + code() + "</b>. Share it now; it won’t show again."; $("#ad-name").value = "";
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return; var p = $("#bell-pop");
    if (!p.hidden) { p.hidden = true; $("#bell").setAttribute("aria-expanded", "false"); $("#bell").focus(); }
  });
  $("#learner").addEventListener("close", function () { LD = null; });

  renderAll();
})();
