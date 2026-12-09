/* Preview only for PR 189 (branch claude/desk-preview-3, never merged): fake trainer sign-in and fake backend
   answers, so the days-opened desk can be screenshotted without real data. Every name here is made up.
   ?theme=light|dark sets the colour scheme. Nothing is sent anywhere: fetch is replaced below. */
(function () {
  try { var th = new URLSearchParams(location.search).get("theme"); if (th === "light" || th === "dark") localStorage.setItem("fde-d:theme", th); } catch (e) {}
  localStorage.setItem("fde_identity", JSON.stringify({ id: "me000000000000000000000000000000", name: "Sam Trainer", role: "trainer" }));
  localStorage.setItem("fde_session", "preview");
  window.FDE_RUN_URL = "https://preview.invalid";
  var C = [{ slug: "C12", label: "Cohort 12", start: "2026-12-07", holidays: [] }, { slug: "C10", label: "Cohort 10", start: "2026-11-02", holidays: [] }];
  function id(n) { return (n + "00000000000000000000000000000000").slice(0, 32); }
  // [id, name, cohort, furthestDay, furthestOpened, daysOpened, lastActive]
  var L = [
    ["aaa1", "Sam Hartley", "C12", 0, 3, ["w01d1", "w01d2", "w01d3"], "2026-12-09"],
    ["bbb2", "Mira Okafor", "C12", 1, 3, ["w01d2", "w01d3"], "2026-12-09"],
    ["ccc3", "Priya Lindqvist", "C12", 3, 3, [], "2026-12-09"],
    ["ddd4", "Jonah Reyes", "C12", 2, 2, [], "2026-12-08"],
    ["eee5", "Ren Ito", "C12", 0, 0, [], "2026-12-07"],
    ["fff6", "Tess Morgan", "C12", null, null, null, null],
    ["ggg7", "Ada Byron", "C10", 9, 12, ["w03d1", "w03d2"], "2026-12-09"],
    ["hhh8", "Alan Turing", "C10", 14, 15, ["w03d5"], "2026-12-09"],
    ["iii9", "Grace Hopper", "C10", 17, 17, [], "2026-12-08"]
  ].map(function (r) { return { id: id(r[0]), name: r[1], role: "learner", cohort: r[2], furthestDay: r[3], furthestOpened: r[4], daysOpened: r[5], lastActive: r[6], daysCompleted: r[3], weeklyInterviewDone: false, weakConcepts: [] }; });
  var LOGINS = L.filter(function (l) { return l.lastActive; }).map(function (l) { return { id: l.id, name: l.name, role: "learner", cohort: l.cohort, source: "desk", cloud: "aws" }; })
    .concat([{ id: "me000000000000000000000000000000", name: "Sam Trainer", role: "trainer", owner: true, cohorts: ["C12", "C10"], source: "builtin" }]);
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
    if (path === "/trainer/overview") { var c = q.get("cohort"); body = { ok: true, today: "2026-12-09", cohort: c || "__all", learners: c ? L.filter(function (l) { return l.cohort === c; }) : L }; }
    if (path === "/trainer/learner/progress") body = { ok: true, week: 1, weeks: [], ai: { metered: true, today: { usd: 0, n: 0, byFeature: {} }, limit: 1, paused: null, trend: [] } };
    if (!body) body = path.indexOf("/trainer/leads") === 0 ? { ok: false } : { ok: true };
    return Promise.resolve({ ok: !!body.ok, status: body.ok ? 200 : 404, json: function () { return Promise.resolve(body); } });
  };
  window.confirm = function () { return false; };
})();
