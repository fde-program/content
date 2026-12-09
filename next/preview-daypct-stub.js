/* Preview only for the day-percent PR (branch claude/desk-preview-daypct, never merged): fake trainer sign-in,
   fake backend answers and a fake learner's saved lesson state, so the pages can be screenshotted without real
   data. Every name and number here is made up. ?theme=light|dark sets the colour scheme. fetch is replaced below,
   so nothing is sent anywhere. */
(function () {
  try { var th = new URLSearchParams(location.search).get("theme"); if (th === "light" || th === "dark") localStorage.setItem("fde-d:theme", th); } catch (e) {}
  // Hub: this browser's learner finished Day 1 and is 60% through Day 2 and 20% through Day 3.
  try {
    var st = JSON.parse(localStorage.getItem("fde-d:v1") || "{}");
    st.days = Object.assign(st.days || {}, { w01d1: "done", w01d2: "in-progress", w01d3: "in-progress" });
    st.lesson = st.lesson || {};
    st.lesson.w01d2 = Object.assign(st.lesson.w01d2 || {}, { pct: 60 });
    st.lesson.w01d3 = Object.assign(st.lesson.w01d3 || {}, { pct: 20 });
    localStorage.setItem("fde-d:v1", JSON.stringify(st));
  } catch (e) {}
  // The hub preview is a signed-out visitor, so the desk preview's fake trainer sign-in (same site) doesn't
  // replace this browser's day states with server progress.
  if (!/desk-preview/.test(location.pathname)) { localStorage.removeItem("fde_identity"); localStorage.removeItem("fde_session");
    // Preview only: hide the sign-in gate so the curriculum underneath can be looked at.
    document.write("<style>.login-overlay{display:none!important}</style>"); return; }
  localStorage.setItem("fde_identity", JSON.stringify({ id: "me000000000000000000000000000000", name: "Sam Trainer", role: "trainer" }));
  localStorage.setItem("fde_session", "preview");
  window.FDE_RUN_URL = "https://preview.invalid";
  var C = [{ slug: "C12", label: "Cohort 12", start: "2026-12-07", holidays: [] }, { slug: "C10", label: "Cohort 10", start: "2026-11-02", holidays: [] }];
  function id(n) { return (n + "00000000000000000000000000000000").slice(0, 32); }
  // [id, name, cohort, furthestDay, daysOpened, dayPct, lastActive]
  var L = [
    ["aaa1", "Sam Hartley", "C12", 0, ["w01d1", "w01d2", "w01d3"], { w01d1: 40, w01d2: 30, w01d3: 10 }, "2026-12-09"],
    ["bbb2", "Mira Okafor", "C12", 1, ["w01d2", "w01d3"], { w01d2: 85, w01d3: 30 }, "2026-12-09"],
    ["ccc3", "Priya Lindqvist", "C12", 3, [], {}, "2026-12-09"],
    ["ddd4", "Jonah Reyes", "C12", 1, ["w01d2"], { w01d2: 55 }, "2026-12-08"],
    ["eee5", "Ren Ito", "C12", 0, ["w01d1"], null, "2026-12-07"],
    ["fff6", "Tess Morgan", "C12", null, null, null, null],
    ["ggg7", "Ada Byron", "C10", 9, ["w03d1", "w03d2"], { w03d1: 92, w03d2: 15 }, "2026-12-09"]
  ].map(function (r) {
    var o = { id: id(r[0]), name: r[1], role: "learner", cohort: r[2], furthestDay: r[3], daysOpened: r[4], lastActive: r[6], daysCompleted: r[3], weeklyInterviewDone: false, weakConcepts: [] };
    if (r[5]) o.dayPct = r[5];
    if (r[4]) o.furthestOpened = Math.max(r[3] || 0, r[4].length ? (+r[4][r[4].length - 1].slice(1, 3) - 1) * 5 + +r[4][r[4].length - 1].slice(4) : 0);
    return o;
  });
  var LOGINS = L.filter(function (l) { return l.lastActive; }).map(function (l) { return { id: l.id, name: l.name, role: "learner", cohort: l.cohort, source: "desk", cloud: "aws" }; })
    .concat([{ id: "me000000000000000000000000000000", name: "Sam Trainer", role: "trainer", owner: true, cohorts: ["C12", "C10"], source: "builtin" }]);
  var R = [7, 7, 6, 6, 5, 3, 3, 2, 2], K = [5, 5, 4, 4, 3, 3, 2, 1, 1];
  var USE = {
    w01d2: { ok: true, day: "w01d2", learners: 9, opened: 7, chapters: R.map(function (n, i) { return { i: i, reached: n }; }), checks: K.map(function (n, i) { return { i: i, answered: n }; }) },
    w01d1: { ok: true, day: "w01d1", learners: 9, opened: 0, chapters: [], checks: [] }
  };
  var ANS = {
    "/trainer/cohorts": { ok: true, cohorts: C },
    "/auth/list": { ok: true, you: { id: "me000000000000000000000000000000", owner: true, cohorts: ["C12", "C10"] }, logins: LOGINS, revoked: [] },
    "/owner/audit": { ok: true, entries: [] },
    "/auth/email/status": { ok: true, on: true },
    "/auth/email/invites": { ok: true, invites: [] },
    "/trainer/burn": { ok: true, metered: true, site: { date: "2026-12-09", usd: 0.4, ceiling: 10 }, learners: [], events: [] },
    "/trainer/leads/scope-changes": { ok: true, changes: [] },
    "/trainer/leads/escalations": { ok: true, escalations: [] },
    "/trainer/notifications/markers": { ok: true, markers: [] }
  };
  window.fetch = function (url) {
    var s = String(url).replace(window.FDE_RUN_URL, ""), path = s.split("?")[0], q = new URLSearchParams(s.split("?")[1] || "");
    var body = ANS[path];
    if (path === "/trainer/overview") { var c = q.get("cohort"); body = { ok: true, today: "2026-12-09", cohort: c || "__all", learners: c && c !== "__all" ? L.filter(function (l) { return l.cohort === c; }) : L }; }
    if (path === "/trainer/day-use") body = USE[q.get("day")] || USE.w01d1;
    if (path === "/trainer/learner/progress") body = { ok: true, week: 1, weeks: [], ai: { metered: true, today: { usd: 0, n: 0, byFeature: {} }, limit: 1, paused: null, trend: [] } };
    if (!body) body = path.indexOf("/trainer/leads") === 0 ? { ok: false } : { ok: true };
    return Promise.resolve({ ok: !!body.ok, status: body.ok ? 200 : 404, json: function () { return Promise.resolve(body); } });
  };
  window.confirm = function () { return false; };
})();
