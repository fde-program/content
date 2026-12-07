/* Preview only (branch claude/desk-preview-2, never merged): fake trainer sign-in and fake backend answers,
   so the rebuilt desk can be screenshotted without real data. Every name here is made up. */
(function () {
  localStorage.setItem("fde_identity", JSON.stringify({ id: "me000000000000000000000000000000", name: "Sam Trainer", role: "trainer" }));
  localStorage.setItem("fde_session", "preview");
  window.FDE_RUN_URL = "https://preview.invalid";
  var C = [{ slug: "C12", label: "Cohort 12", start: "2026-12-07", holidays: [] }, { slug: "C14", label: "Cohort 14", start: "2026-11-30", holidays: [] }];
  function id(n) { return (n + "00000000000000000000000000000000").slice(0, 32); }
  var L = [
    ["aaa1", "Ada Byron", "C12", 3, "2026-12-09", true, 7.5, 6, 7], ["bbb2", "Grace Hopper", "C12", 1, "2026-12-07", false, null, null, null],
    ["ccc3", "Alan Turing", "C12", 2, "2026-12-08", true, 8, 7, 6.5], ["ddd4", "Katherine Johnson", "C12", 3, "2026-12-09", false, 6, null, 5],
    ["eee5", "Linus Pauling", "C12", 1, "2026-12-03", false, null, null, null], ["fff6", "Mae Jemison", "C14", 8, "2026-12-09", true, 8.5, 8, 7.5]
  ].map(function (r) { return { id: id(r[0]), name: r[1], role: "learner", cohort: r[2], furthestDay: r[3], lastActive: r[4], weeklyInterviewDone: r[5], interviewBest: r[6], collabBest: r[7], sdBest: r[8], daysCompleted: r[3], weakConcepts: r[6] ? ["Retries and backoff", "Prompt evals"] : [] }; });
  L[2].weekPrs = { 1: "open" }; L[5].weekPrs = { 1: "merged", 2: "open" };
  function wk(w, pr, t, so, n) { return { week: w, pr: pr, tickets: { total: t[0], done: t[1], open: t[0] - t[1], byKind: { task: t[2], requirement: t[3], user_story: t[4] } }, signoff: so, ai: { n: n, usd: n * 0.003 } }; }
  var PROG1 = { ok: true, week: 1, weeks: [wk(1, null, [4, 2, 2, 1, 1], null, 18)] };
  var PROG2 = { ok: true, week: 2, weeks: [
    wk(1, { number: 3, title: "Week 1: intake checklist and claim status page", state: "merged", url: "https://github.com/fde-program/example/pull/3" }, [6, 6, 3, 2, 1], { decision: "approved", overridden: false, summary: "Covers the intake asks; status page reads clearly." }, 41),
    wk(2, { number: 7, title: "Week 2: retrieval over policy docs", state: "open", url: "https://github.com/fde-program/example/pull/7" }, [5, 2, 2, 2, 1], null, 23)] };
  var LOGINS = L.map(function (l, i) { return { id: l.id, name: l.name, role: "learner", cohort: l.cohort, source: i % 2 ? "bulk" : "desk", cloud: ["aws", "gcp", ""][i % 3] }; })
    .concat([{ id: id("ttt7"), name: "Tess Trainer", role: "trainer", cohorts: ["C12"], source: "desk" }, { id: "me000000000000000000000000000000", name: "Sam Trainer", role: "trainer", owner: true, cohorts: ["C12", "C14"], source: "builtin" }]);
  var ANS = {
    "/trainer/cohorts": { ok: true, cohorts: C },
    "/trainer/overview": { ok: true, today: "2026-12-09", learners: L },
    "/auth/list": { ok: true, you: { id: "me000000000000000000000000000000", owner: true, cohorts: ["C12", "C14"] }, logins: LOGINS, revoked: [{ id: id("rrr8"), name: "Rosalind Franklin", role: "learner", revokedAt: "2026-12-05T10:00:00Z" }] },
    "/owner/audit": { ok: true, entries: [{ at: "2026-12-09T14:02:00Z", actorName: "Sam Trainer", action: "login.add", targetName: "Ada Byron", cohort: "C12" }, { at: "2026-12-08T16:40:00Z", actorName: "Tess Trainer", action: "learner.rollback", targetName: "Grace Hopper" }] },
    "/trainer/learner/snapshots": { ok: true, name: "Ada Byron", daysCompleted: 3, snapshots: [{ snapshot: "W1D1", daysCompleted: 1 }, { snapshot: "W1D2", daysCompleted: 2 }, { snapshot: "W1D3", daysCompleted: 3 }] },
    "/auth/email/status": { ok: true, on: true },
    "/auth/email/invites": { ok: true, invites: [] }
  };

  function trend(base) { var o = []; for (var i = 0; i < 7; i++) { var d = new Date(Date.UTC(2026, 11, 9 - i)); o.push({ date: d.toISOString().slice(0, 10), usd: +(base * (1 + (i % 3) / 3)).toFixed(2), n: Math.round(base * 40) + i * 3 }); } return o; }
  PROG1.ai = { metered: true, today: { usd: 0.42, n: 18, byFeature: { ask: 14, lead: 4 } }, limit: 1, paused: null, trend: trend(0.4) };
  PROG2.ai = { metered: true, today: { usd: 0.93, n: 41, byFeature: { ask: 30, lead: 11 } }, limit: 1, paused: null, trend: trend(0.7) };
  var BURN = [["aaa1", 0.42, 18, 0, null], ["bbb2", 0.05, 2, 0, null], ["ccc3", 0.84, 33, 1, null], ["ddd4", 1.0, 44, 0, { reason: "daily_cap" }], ["eee5", 0, 0, 0, null], ["fff6", 0.93, 41, 0, null]];
  ANS["/trainer/burn"] = { ok: true, metered: true, site: { date: "2026-12-09", usd: 3.24, ceiling: 10 },
    learners: BURN.map(function (b, i) { return { id: id(b[0]), name: L[i].name, cohort: L[i].cohort, today: { usd: b[1], n: b[2], byFeature: {}, flags: { injection: b[3] } }, paused: b[4], limit: 1, uncapped: false }; }),
    events: [{ type: "injection", at: "2026-12-09T15:12:00Z", date: "2026-12-09", learnerId: id("ccc3"), feature: "ask" }] };
  ANS["/trainer/report"] = { ok: true, report: { generatedAt: "2026-12-07T13:00:00Z", summary: "Steady first week. Tickets went to the lead on Tuesday and the intake checklist is close.",
    weakPoints: ["Retries and backoff", "Writing acceptance criteria"], actionItems: ["Finish the claim status page", "Add one test for a failed upload"] } };
  ANS["/trainer/leads/learner"] = { ok: true, paused: false,
    messageCounts: [{ week: 1, chat: { learner: 12, lead: 12 }, email: { learner: 2, lead: 2 }, held: 1 }],
    flags: [{ at: Date.parse("2026-12-09T15:10:00Z"), week: 1, channel: "chat", sender: "learner", flag: "pressing_hard_stop" }],
    items: [{ week: 1, kind: "task", status: "done" }, { week: 1, kind: "task", status: "open" }, { week: 1, kind: "user_story", status: "open" }, { week: 1, kind: "requirement", status: "done" }],
    signoffs: [], notes: [], scopeChanges: [], escalations: [] };
  ANS["/trainer/leads/scope-changes"] = { ok: true, changes: [] };
  ANS["/trainer/leads/escalations"] = { ok: true, escalations: [] };
  ANS["/trainer/notifications/markers"] = { ok: true, markers: [] };
  window.fetch = function (url) {
    var path = String(url).replace(window.FDE_RUN_URL, "").split("?")[0];
    if (path === "/trainer/learner/progress") { var mae = String(url).indexOf("fff6") > -1; var b2 = mae ? PROG2 : PROG1; return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(b2); } }); }
    var body = ANS[path] || (path.indexOf("/trainer/leads") === 0 ? { ok: false } : { ok: true });
    return Promise.resolve({ ok: !!body.ok, status: body.ok ? 200 : 404, json: function () { return Promise.resolve(body); } });
  };
  window.confirm = function () { return false; };
})();
