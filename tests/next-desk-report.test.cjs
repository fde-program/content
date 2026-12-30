"use strict";
// The cohort report and one learner's report on the real page scripts; the service is a stub. Names are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["trainer-ui.js", "trainer-leads.js", "trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "makeup-days.js", "trainer-cohort.js", "trainer-desk.js", "trainer-report.js"];
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const TODAY = "2026-12-23"; // Week 3, Day 3 of Cohort A
const one = (n, name, furthestDay, more = {}) => ({ id: id(n), name, role: "learner", cohort: "C-A", furthestDay, daysCompleted: furthestDay, furthestOpened: furthestDay, daysOpened: [], dayPct: {}, lastActive: TODAY, interviewBest: null, sdBest: null, collabBest: null, weakConcepts: [], weeklyInterviewDone: true, email: "private.person@example.com", code: "SECRET-CODE", github: "private-handle", ...more });
const CLASS = [
  one(1, "Avery Example", 13, { interviewBest: 80, sdBest: 70, collabBest: 60, weakConcepts: ["Retries", "Tracing"] }),
  one(2, "Blake Sample", 12, { daysCompleted: 10, daysOpened: ["w01d2", "w02d4", "w03d3"], interviewBest: 61, weakConcepts: ["retries"], lastActive: "2026-12-21" }),
  one(5, "Morgan Mock", 0, { lastActive: "" }),
  one(8, "Quinn Pattern", 13, { role: "practice" }),
];
const COHORT = (slug, label) => ({ slug, label, start: "2026-12-07", holidays: [] });
const PULL = (state) => ({ number: 4, title: "PRIVATE TITLE", state, url: "https://github.com/private-handle/fork/pull/4" });
const WEEK = (week, state, done, usd, more) => ({ week, pr: state ? PULL(state) : null, tickets: { total: 3, done, byKind: {} }, signoff: null, ai: { n: 2, usd }, ...more });
const WEEKS = {
  [id(1)]: [WEEK(1, "merged", 3, 1.5, { signoff: { decision: "approved", summary: "PRIVATE SIGNOFF" } }), WEEK(2, "merged", 3, 2), WEEK(3, "open", 1, 0.25)],
  [id(2)]: [WEEK(1, "merged", 2, 1), WEEK(2, null, 0, 0), WEEK(3, null, 0, 0.004)],
  [id(5)]: [1, 2, 3].map((w) => ({ week: w, pr: null, tickets: { total: 0, done: 0 }, signoff: null, ai: { n: 0, usd: 0 } })),
};

async function open({ learners = CLASS, cohorts = [COHORT("C-A", "Cohort A")], today = TODAY, picked = "", weeks = WEEKS, fail = null, hold = null, report = { generatedAt: "2026-12-18T15:00:00Z", summary: "Steady <b>progress</b>.", weakPoints: [], actionItems: [] }, hidden = [], steps = null } = {}) {
  const state = { fail, status: 500, learners, now: 0, most: 0 }, files = [];
  // steps: a browser history at one address, as [state, ...]; the last one is on screen.
  const setup = `window.URLSearchParams = function (q) { return new URL("https://desk.test/?" + String(q || "").replace(/^\\?/, "")).searchParams; };
window.leaving = []; window.popped = []; const listen = window.addEventListener; window.addEventListener = (type, l) => { if (type === "beforeunload") window.leaving.push(l); if (type === "popstate") window.popped.push(l); listen(type, l); };
${steps ? `const trail = ${JSON.stringify(steps)}; let at = trail.length - 1; const plain = window.history;
window.trail = { list: trail, at: () => at, left: false, hash(h) { trail.length = at + 1; trail.push(null); at++; window.location.hash = h; window.popped.forEach((l) => l({ state: null })); } };
window.history = { get state() { return trail[at]; }, pushState(s, t, u) { if (u != null) throw new Error("the address changed"); trail.length = at + 1; trail.push(JSON.parse(JSON.stringify(s))); at++; },
  replaceState(s, t, u) { if (u != null) plain.replaceState(s, t, u); trail[at] = s; },
  go(d) { Promise.resolve().then(() => { if (at + d < 0) { window.trail.left = true; return; } if (at + d >= trail.length) return; at += d; window.popped.forEach((l) => l({ state: trail[at] })); }); }, back() { this.go(-1); } };` : ""}
${picked ?`window.sessionStorage.setItem("fde-desk:cohort", ${JSON.stringify(picked)});` : ""}
`;
  const ui = fs.readFileSync(path.join(__dirname, "../assets/js/trainer-ui.js"), "utf8");
  const page = await openPage("next/trainer.html", {
    run: RUN, identity: { id: id(9), role: "trainer", name: "Trainer One" }, files: { "trainer-ui.js": setup + ui }, now: Date.parse(today + "T17:00:00Z"),
    async answer(route) {
      const at = route.split("?")[0], who = (/[?&]id=([^&]+)/.exec(route) || [])[1], co = (/cohort=([^&]+)/.exec(route) || [])[1];
      if (at === "/trainer/learner/progress") { state.most = Math.max(state.most, ++state.now); await null; await null; state.now--; }
      if (hold && hold.on.test(route)) await hold.until;
      if (state.fail && state.fail.test(route)) return { status: state.status, body: { ok: false } };
      const mine = state.learners.filter((l) => !co || l.cohort === co);
      return { ok: true, ...({
        "/trainer/cohorts": { cohorts }, "/auth/list": { you: { id: id(9), owner: false, cohorts: cohorts.map((c) => c.slug) }, logins: learners.map((l) => ({ id: l.id, name: l.name, role: l.role, cohort: l.cohort })), revoked: [] },
        "/trainer/overview": { today, cohort: co, learners: mine, counts: {} }, "/trainer/hidden": { hidden }, "/trainer/ticket-counts": { learners: [] },
        "/trainer/leads/scope-changes": { changes: [] }, "/trainer/leads/escalations": { escalations: [] }, "/trainer/notifications/markers": { markers: [] },
        "/trainer/final-prs": { learners: mine.map((l) => { const w = +(/week=(\d+)/.exec(route) || [])[1], row = (weeks[l.id] || []).find((x) => x.week === w); return { id: l.id, final: row && row.pr ? { state: row.pr.state, number: 4 } : null, devPrs: 0 }; }) },
        "/trainer/learner/progress": { week: 3, weeks: weeks[who] || [], ai: {} }, "/trainer/report": { report }, "/trainer/burn": { metered: true, learners: [], events: [] },
      }[at] || {}) };
    },
  });
  page.settleAll = async () => { for (let i = 0; i < 60; i++) await page.settle(); };
  await page.settleAll();
  page.files = files;
  page.window.Blob = function (parts) { files.push(parts.join("")); };
  page.window.URL = { createObjectURL: () => "blob:made-here", revokeObjectURL() {} };
  page.window.scrollY = 0;
  page.window.scrollTo = (to) => { page.window.scrollY = to.top; };
  page.state = state;
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden && !e.hasAttribute("hidden"));
  page.say = (q) => words(page.$(q));
  page.press = async (n, why) => { assert.ok(page.shown(n), (why || "the button") + " is there to press"); n.focus(); n.click(); await page.settleAll(); };
  page.click = (q) => page.press(page.$(q), q);
  page.report = async (n) => { await page.click("#rp-open"); if (n) await page.click(`.rp-hm [data-rp-one="${id(n)}"]`); };
  page.tiles = () => page.$$(".rp-kp > div").map((d) => words(d.querySelector("dd")) + " | " + words(d.querySelector("dt")));
  page.rows = (cls) => page.$$(cls + " tbody tr").map((r) => r.children.map(words));
  page.card = (title) => page.$$(".rp-card").find((c) => words(c.querySelector("h3")) === title);
  page.reads = (part) => page.requests.filter((r) => r.url.includes(part)).length;
  page.warns = () => { let stopped = false; page.window.leaving.forEach((l) => l({ preventDefault() { stopped = true; } })); return stopped; };
  page.go = async (d) => { page.window.history.go(d); await page.settleAll(); };
  page.again = async () => { page.window.FDETrainerDesk.report.again(); await page.settleAll(); };
  page.type = (text) => { const note = page.$("#rp-note"); note.focus(); note.value = text; page.$("#rp-view").dispatch("input", { target: note }); };
  page.focusIs = (n, why) => assert.ok(!!n && page.doc.activeElement === n, why);
  return page;
}

test("AC-REPORT-CLASS: one press opens the report for the cohort on screen, one more opens a learner, and Back goes to the same place", async () => {
  const page = await open();
  page.window.scrollY = 120;
  await page.report();
  assert.equal(page.say("#rp-h"), "Cohort report");
  assert.equal(page.say("#rp-sub"), "Cohort A, Dec 7, 2026 to Feb 12, 2027. Week 3 of 10 so far. 3 learners.");
  assert.ok(page.$("#panel-reports").classList.contains("is-report") && page.window.scrollY === 0);
  page.focusIs(page.$("#rp-h"), "focus starts at the report's name");
  page.window.scrollY = 640;
  const link = () => page.$(`.rp-every [data-rp-one="${id(2)}"]`);
  await page.press(link(), "Blake in the table");
  assert.equal(page.say("#rp-h"), "Blake Sample");
  assert.equal(page.window.scrollY, 0);
  await page.click("#rp-back");
  assert.equal(page.say("#rp-h"), "Cohort report");
  assert.equal(page.window.scrollY, 640);
  page.focusIs(link(), "back on the same name");
  await page.click("#rp-back");
  assert.ok(page.$("#rp-view").hidden && !page.$("#panel-reports").classList.contains("is-report"));
  assert.equal(page.window.scrollY, 120);
  page.focusIs(page.$("#rp-open"), "back on Cohort report");
});

test("AC-REPORT-CLASS: who is behind and on what, with practice logins left out", async () => {
  const page = await open();
  await page.report();
  assert.deepEqual(page.rows(".rp-every"), [
    ["Avery Example", "13 of 50", "None short", "2 of 2, 1 not due yet", "7 of 9", "80", "70", "$3.75", "Dec 23"],
    ["Blake Sample", "10 of 50", "3 days short", "1 of 2, 1 not due yet", "2 of 9", "61", "No score yet", "$1.00", "Dec 21"],
    ["Morgan Mock", "0 of 50", "13 days short", "0 of 2, 1 not due yet", "None yet", "No score yet", "No score yet", "$0.00", "No visit yet"],
  ]);
  assert.deepEqual(page.$$(".rp-weak > div").map(words), ["RetriesAvery Blake", "TracingAvery"]);
  assert.match(words(page.card("Still weak on")), /None recorded for Morgan\.$/);
  assert.doesNotMatch(page.say("#rp-view"), /Quinn/);
});

test("AC-REPORT-CLASS: Cohort report keeps its place while the desk loads, and can be pressed once a cohort is there", async () => {
  let go; const page = await open({ hold: { on: /cohorts|overview/, until: new Promise((k) => { go = k; }) } }), b = page.$("#rp-open");
  assert.ok(page.shown(b), "a button that arrives late pushes the roster down");
  assert.ok(b.disabled || b.hasAttribute("disabled"), "nothing to report on yet");
  go(); await page.settleAll();
  assert.ok(page.shown(b));
  await page.report();
  assert.ok(page.shown(page.$("#rp-view")));
});

test("AC-REPORT-CLASS: all cohorts have no report, another cohort closes this one, and an empty or hidden cohort says so", async () => {
  const two = { cohorts: [COHORT("C-A", "Cohort A"), COHORT("C-B", "Cohort B")] };
  const all = await open({ ...two, picked: "__all" });
  assert.ok(all.$("#rp-open").hidden, "no button for all cohorts at once");
  const page = await open({ ...two, picked: "C-A" });
  await page.report();
  const pick = page.$("#dk-tools select");
  pick.value = "C-B"; pick.dispatch("change"); await page.settleAll();
  assert.ok(page.$("#rp-view").hidden, "the report was for the other cohort");
  await page.report();
  assert.match(page.say("#rp-body"), /^No learners in this cohort yet\.$/);
  assert.ok(page.$("#rp-dl").hidden, "nothing to download");
  const fewer = await open({ hidden: [id(2)] });
  await fewer.report();
  assert.match(fewer.say("#rp-sub"), /2 learners\. 1 hidden learner is left out\.$/);
  assert.doesNotMatch(fewer.say("#rp-view"), /Blake/);
});

test("AC-REPORT-ONE: one learner week by week", async () => {
  const page = await open();
  await page.report(1);
  assert.equal(page.say("#rp-sub"), "Cohort A, Dec 7, 2026 to Feb 12, 2027. Week 3 of 10 so far. Last visit Dec 23.");
  assert.deepEqual(page.tiles(), ["13 of 50 | days finished, 13 due so far", "2 of 2 | pull requests merged, 1 not due yet", "80 and 70 | best interview and design", "$3.75 | AI spend"]);
  assert.deepEqual(page.rows(".rp-weeks").map((r) => r.slice(1)), [
    ["5", "Merged", "3 of 3", "Signed off", "$1.50"], ["5", "Merged", "3 of 3", "Not yet", "$2.00"], ["3", "Open", "1 of 3", "Not yet", "$0.25"],
  ]);
  assert.deepEqual(page.$$(".rp-bars li").map(words), ["$1.50Week 1", "$2.00Week 2", "$0.25Week 3"]);
  assert.deepEqual(page.$$(".rp-bars i").map((i) => i.getAttribute("style")), ["--p:0.75", "--p:1", "--p:0.125"], "one scale, from zero");
  assert.deepEqual(page.$$(".rp-best li").map(words), ["InterviewInterview: 80", "DesignDesign: 70", "Pair sessionPair session: 60"]);
  assert.match(words(page.card("In short")), /From the weekly report made Dec 18/);
  assert.equal(page.say(".rp-short"), "Steady <b>progress</b>.", "the service's words, as text");
});

test("AC-REPORT-ONE: the note lives on the open page, says so before it could be lost, and survives a read that lands late", async () => {
  let free;
  const page = await open({ hold: { on: /report\?id=/, until: new Promise((r) => { free = r; }) } });
  await page.report(1);
  const note = page.$("#rp-note");
  assert.equal(page.warns(), false);
  assert.equal(page.say("#rp-note-p"), "Kept on this page only, until you download the report.");
  note.focus(); note.value = "Ask about retries."; page.$("#rp-view").dispatch("input", { target: note });
  assert.equal(page.say("#rp-note-p"), "Not in a file yet. Download the report to keep it. Closing or reloading this page loses it.");
  free(); await page.settleAll();
  assert.match(words(page.card("In short")), /Steady/);
  assert.ok(page.$("#rp-note") === note && note.value === "Ask about retries.");
  page.focusIs(note, "still typing in the note");
  await page.click("#rp-csv");
  assert.match(page.say("#rp-said"), /Your note isn’t in them\./);
  assert.equal(page.warns(), true, "leaving now would lose it");
  await page.click("#rp-get");
  assert.equal(page.warns(), false, "it's in a file");
  assert.match(page.files.at(-1), /Trainer’s note<\/h3><p class="rp-short">Ask about retries\./);
  assert.match(page.say("#rp-note-p"), /in the report you downloaded/);
  await page.click("#rp-back");
  await page.click(`.rp-hm [data-rp-one="${id(2)}"]`);
  assert.equal(page.$("#rp-note").value || "", "", "one learner's note never shows on another");
});

test("AC-REPORT-TRUE: every total is the sum of its rows, and a missed day lands in its own week", async () => {
  const page = await open();
  await page.report();
  assert.deepEqual(page.tiles(), ["23 of 150 | days finished, 39 due so far", "3 of 6 | pull requests merged, 3 not due yet", "71 and 70 | average best interview and design, for 2 and 1 of 3 learners", "$4.75 | AI spend, $1.58 a learner"]);
  assert.deepEqual(page.rows(".rp-hm"), [["Avery Example", "5", "5", "3"], ["Blake Sample", "4", "4", "2"], ["Morgan Mock", "0", "0", "0"]]);
});

test("AC-REPORT-CLASS: AI spend is the fourth number, one bar a week and a column, from the reads already made", async () => {
  const page = await open();
  await page.report();
  const chart = page.card("AI use by week");
  assert.match(words(chart), /^AI use by weekWeeks 1 to 3\$3Week 1\$2Week 2<\$1Week 3Each bar is everyone’s spend that week, to the nearest dollar\.$/);
  assert.deepEqual([...chart.querySelectorAll("i")].map((i) => i.getAttribute("style")), ["--p:1", "--p:0.8", "--p:0.1016"], "one total each, on one scale from zero");
  assert.equal(page.$$(".rp-g > .rp-card").indexOf(chart), 0, "first card, as drawn");
  assert.equal(page.reads("/trainer/learner/progress"), 3);
  assert.equal(page.reads("/trainer/report"), 0);
  // One learner's second and third weeks are missing: their known week counts, the average leaves them out and says so.
  const part = await open({ weeks: { ...WEEKS, [id(2)]: [WEEK(1, "merged", 2, 1), { week: 2, pr: null }, WEEK(3, null, 0, "x")] } });
  await part.report();
  assert.equal(part.tiles()[3], "$4.75 | AI spend, $1.88 a learner for 2 of 3, 2 weeks not known");
  assert.match(words(part.card("AI use by week")), /Weeks 2 and 3 leave out anyone whose spend isn’t known\.$/);
  // One learner couldn't be read at all.
  const less = await open({ fail: new RegExp("progress\\?id=" + id(2)) });
  await less.report();
  assert.equal(less.tiles()[3], "$3.75 | AI spend for 2 of 3 learners, $1.88 a learner");
  assert.match(words(less.card("AI use by week")), /Weeks 1 to 3 leave out/);
});

test("AC-REPORT-TRUE: a class that crunched or shifted a day has the dates, week and days due its plan gives", async () => {
  const off = "2027-01-18", rec = (more) => ({ slug: "C-A", label: "Cohort A", start: "2026-12-07", holidays: [off], ...more });
  const shifted = await open({ today: "2027-01-19", cohorts: [rec({ shiftedDays: [off] })] });
  await shifted.report();
  const plan = shifted.window.FDEMakeUp.plan("2026-12-07", [off], [off], shifted.window.FDEMakeUp.RULES.ltm);
  assert.equal(plan.last, "2027-02-12");
  assert.equal(shifted.say("#rp-sub"), "Cohort A, Dec 7, 2026 to Feb 12, 2027. Week 7 of 10 so far. 3 learners.");
  const due = Math.max(...plan.on["2027-01-19"]);
  assert.match(shifted.tiles()[0], new RegExp("days finished, " + due * 3 + " due so far$"));
  assert.equal(shifted.rows(".rp-every")[0][2], due - 13 + " days short");
  const crunched = await open({ today: "2027-01-19", cohorts: [rec({ shiftedDays: [] })] });
  await crunched.report();
  assert.match(crunched.say("#rp-sub"), /to Feb 12, 2027\. Week 7 of 10/);
  const two = crunched.window.FDEMakeUp.plan("2026-12-07", [off], [], crunched.window.FDEMakeUp.RULES.ltm);
  assert.match(crunched.tiles()[0], new RegExp(Math.max(...two.on["2027-01-19"]) * 3 + " due so far$"));
  const older = await open({ today: "2027-01-19", cohorts: [rec({})] });
  await older.report();
  assert.match(older.say("#rp-sub"), /to Feb 15, 2027\./, "no list: the desk's own dates, as before");
  const last = await open({ today: "2027-02-12", cohorts: [rec({ shiftedDays: [off] })] });
  await last.report();
  assert.equal(last.rows(".rp-every")[2][2], "50 days short", "every day is due on the final day");
});

test("AC-REPORT-TRUE: a failed dev-to-main read is left out of the total and said, and older weeks say what they count", async () => {
  const page = await open({ fail: /final-prs/ });
  await page.report();
  const said = "Pull requests for weeks 2 and 3 couldn’t be loaded, so they’re left out of the total.";
  assert.equal(page.tiles()[1], "2 of 3 | pull requests merged, without weeks 2 and 3");
  assert.ok(page.say(".rp-fail").startsWith(said));
  assert.equal(page.rows(".rp-every")[0][3], "1 of 1, 2 weeks couldn’t load");
  const any = "For week 1, any pull request into main counts, not only dev to main.";
  assert.ok(page.say("#rp-view").includes(any));
  await page.click("#rp-get"); await page.click("#rp-csv");
  for (const file of page.files) for (const line of [said, any]) assert.ok(file.includes(line), line);
  page.state.fail = null;
  await page.click("[data-rp-again]");
  assert.equal(page.tiles()[1], "3 of 6 | pull requests merged, 3 not due yet");
  const one = await open({ fail: /final-prs/ });
  await one.report(1);
  assert.deepEqual(one.rows(".rp-weeks").map((r) => r[2]), ["Merged", "Couldn’t load", "Couldn’t load"]);
  assert.ok(one.say("#rp-weeks").includes(any));
});

test("AC-REPORT-PRIVATE: after a minute, opening a learner reads that learner again and nobody else", async () => {
  const page = await open();
  await page.report();
  await page.wait(61000);
  const before = page.requests.length;
  await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
  assert.deepEqual(page.requests.slice(before).map((r) => r.url.replace(/^.*(\/trainer\/.*)$/, "$1")).sort(), ["/trainer/learner/progress?id=" + id(1), "/trainer/report?id=" + id(1)]);
  await page.click("#rp-back");
  assert.equal(page.tiles()[1], "3 of 6 | pull requests merged, 3 not due yet", "everyone else's numbers are still there");
  assert.equal(page.reads("/trainer/learner/progress"), 4, "and going back reads nobody again");
  await page.click("#rp-back"); await page.wait(61000);
  const reopened = page.reads("/trainer/learner/progress");
  await page.click("#rp-open");
  assert.equal(page.reads("/trainer/learner/progress") - reopened, 3, "opened again later, the class is read again");
});

test("AC-REPORT-ONE: a learner who leaves the roster keeps their page, note and downloads, and nothing moves on another tab", async () => {
  const page = await open();
  await page.report(2);
  page.type("Half a thought");
  await page.click("#tab-logins");
  page.$("#lg-q").focus(); page.window.scrollY = 40;
  page.state.learners = page.state.learners.filter((l) => l.id !== id(2));
  await page.again();
  page.focusIs(page.$("#lg-q"), "still in the Logins search");
  assert.equal(page.window.scrollY, 40);
  await page.click("#tab-reports");
  assert.equal(page.say("#rp-h"), "Blake Sample");
  assert.match(page.say("#rp-sub"), /No longer in this cohort\.$/);
  assert.equal(page.tiles()[0], "10 of 50 | days finished, 13 due so far");
  assert.equal(page.$("#rp-note").value, "Half a thought");
  await page.click("#rp-back");
  assert.match(page.say("#rp-body"), /^Your note on Blake Sample isn’t in a file yet\. No longer in this cohort\./);
  await page.click("#rp-body .btn");
  await page.click("#rp-get"); await page.click("#rp-csv");
  assert.match(page.files[0], /No longer in this cohort\..*Half a thought/s);
  assert.match(page.files[1], /"Blake Sample","1",[^]*No longer in this cohort\./);
  const hid = await open();
  await hid.report(2);
  const desk = hid.window.FDETrainerDesk.report, now = desk.now;
  desk.now = () => { const f = now(); return { ...f, learners: f.learners.filter((l) => l.id !== id(2)), hidden: [id(2)] }; };
  hid.window.FDETrainerReport.sync(); await hid.settleAll();
  assert.match(hid.say("#rp-sub"), /Hidden from the desk now\.$/);
});

test("AC-REPORT-FILE: every warning on screen is in both files", async () => {
  const page = await open({ fail: new RegExp("final-prs|progress\\?id=" + id(2)) });
  await page.report();
  page.state.fail = /overview|final-prs/;
  await page.again();
  const said = page.$$(".rp-fail p").map(words);
  assert.equal(said.length, 3);
  assert.equal(said[0], "The newest roster couldn’t be loaded, so days and scores are from the read before.");
  await page.click("#rp-get"); await page.click("#rp-csv");
  for (const line of said) for (const file of page.files) assert.ok(file.includes(line), line);
  const one = await open({ fail: /\/trainer\/report|progress/ });
  await one.report(1);
  await one.click("#rp-get"); await one.click("#rp-csv");
  for (const line of ["Their pull requests, tickets and AI spend couldn’t be loaded.", "Their weekly report couldn’t be loaded."]) {
    assert.ok(one.say("#rp-view").includes(line));
    for (const file of one.files) assert.ok(file.includes(line), line);
  }
});

test("AC-REPORT-TRUE: this week's pull request counts from its due day, or once it's merged", async () => {
  const tile = async (today, state) => {
    const page = await open({ today, learners: [one(1, "Avery Example", 11)], weeks: { [id(1)]: [WEEK(1, "merged", 3, 1), WEEK(2, "merged", 3, 1), WEEK(3, state, 0, 0)] } });
    await page.report(1);
    return [page.tiles()[1], page.rows(".rp-weeks")[2][2]];
  };
  assert.deepEqual(await tile("2026-12-21", null), ["2 of 2 | pull requests merged, 1 not due yet", "Due Friday"]);
  assert.deepEqual(await tile("2026-12-21", "merged"), ["3 of 3 | pull requests merged", "Merged"]);
  assert.equal((await tile("2026-12-24", null))[0], "2 of 2 | pull requests merged, 1 not due yet");
  assert.deepEqual(await tile("2026-12-25", null), ["2 of 3 | pull requests merged", "Not in"]);
});

test("AC-REPORT-TRUE: a field that is missing or odd is not known; only a real empty one is none, 0 or not yet", async () => {
  const bare = one(1, "Avery Example", 13), odd = one(2, "Blake Sample", 13, { lastActive: "2026-12-23T09:30:00Z", weakConcepts: "Retries", interviewBest: "80" });
  for (const k of ["interviewBest", "sdBest", "collabBest", "weakConcepts", "lastActive"]) delete bare[k];
  const page = await open({ learners: [bare, odd, one(5, "Morgan Mock", 13, { lastActive: null })], weeks: { ...WEEKS, [id(1)]: [{ ...WEEK(1, "merged", 3, 1), tickets: { total: 3 } }, WEEK(2, "merged", 3, 1), WEEK(3, "merged", 3, 1)] } });
  await page.report();
  const rows = page.rows(".rp-every");
  assert.deepEqual(rows.map((r) => [r[5], r[6], r[8]]), [["Not known", "Not known", "Not known"], ["Not known", "No score yet", "Dec 23"], ["No score yet", "No score yet", "No visit yet"]]);
  assert.equal(rows[0][4], "6 of 6, 1 week not known");
  assert.match(words(page.card("Still weak on")), /None recorded for Morgan\. Not known for Avery and Blake\.$/);
  await page.click("#rp-csv");
  assert.match(page.files[0], /"Avery Example",.*"6","6","1","Not known","Not known","Not known",.*,"Not known","5"/);
  await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
  assert.match(words(page.card("In short")), /Still weak onNot known\.$/);
  const off = await open({ weeks: { [id(1)]: [WEEK(1, "merged", 3), { week: 2, pr: null }, { week: 3, pr: null }] }, learners: [CLASS[0]] });
  await off.report();
  assert.equal(off.tiles()[3], "Not known | AI spend");
  assert.match(words(off.card("AI use by week")), /AI spend isn’t known for these weeks\.$/);
  assert.doesNotMatch(off.say("#rp-view"), /\$/);
});

test("AC-REPORT-TRUE: an average says how many it covers unless that is everyone", async () => {
  const ls = (a, b) => [one(1, "Avery Example", 13, a), one(2, "Blake Sample", 13, b)];
  const tile = async (a, b) => { const p = await open({ learners: ls(a, b) }); await p.report(); return p.tiles()[2]; };
  assert.equal(await tile({ interviewBest: 90, sdBest: 20 }, {}), "90 and 20 | average best interview and design, for 1 of 2 learners");
  assert.equal(await tile({ interviewBest: 90, sdBest: 20 }, { interviewBest: 70, sdBest: 40 }), "80 and 30 | average best interview and design");
  assert.equal(await tile({ interviewBest: 90 }, { interviewBest: 71 }), "81 | average best interview, no design score yet");
});

test("AC-REPORT-CLASS: learners are listed by name in every part and in the file, whatever order they arrive in", async () => {
  const learners = [one(3, "casey Example", 13, { weakConcepts: ["Tracing"] }), one(1, "Drew Sample", 2, { weakConcepts: ["Tracing"] }), one(2, "Avery Mock", 9, { interviewBest: 20, weakConcepts: ["Tracing"] })];
  const page = await open({ learners }), names = ["Avery Mock", "casey Example", "Drew Sample"];
  await page.report();
  assert.deepEqual(page.rows(".rp-every").map((r) => r[0]), names);
  assert.deepEqual(page.$$(".rp-hm tbody th").map(words), names);
  assert.deepEqual(page.$$(".rp-sc li > span").map(words), names);
  assert.deepEqual(page.$$(".rp-chip").map(words), ["Avery", "casey", "Drew"]);
  await page.click("#rp-csv");
  assert.deepEqual(page.files[0].split("\r\n").map((line) => line.split(",")[0].replace(/"/g, "")).filter((n) => names.includes(n)), names);
});

test("AC-REPORT-CLASS: two learners with one name are numbered everywhere, in one order", async () => {
  const learners = [one(5, "sam  lee", 13, { weakConcepts: ["Tracing"] }), one(1, "Sam Lee", 4, { weakConcepts: ["Tracing"] }), one(2, "Sam Pattern", 13, { weakConcepts: ["Tracing"] })];
  const page = await open({ learners });
  await page.report();
  assert.deepEqual(page.rows(".rp-every").map((r) => r[0] + ", " + r[1]), ["Sam Lee 1, 4 of 50", "sam lee 2, 13 of 50", "Sam Pattern, 13 of 50"]);
  assert.deepEqual(page.$$(".rp-chip").map(words), ["Sam Lee 1", "sam lee 2", "Sam Pattern"], "a first name two people share isn't enough");
  await page.click("#rp-csv");
  assert.match(page.files[0], /"Sam Lee 1","4".*\r\n"sam lee 2","13"/);
  const names = [], make = page.doc.createElement.bind(page.doc);
  page.doc.createElement = (tag) => { const n = make(tag); if (tag === "a") { const set = n.setAttribute.bind(n); n.setAttribute = (k, v) => { if (k === "download") names.push(v); set(k, v); }; } return n; };
  for (const n of [1, 5]) { await page.click(`.rp-hm [data-rp-one="${id(n)}"]`); await page.click("#rp-get"); await page.click("#rp-back"); }
  assert.deepEqual(names, ["sam-lee-1-report-2026-12-23.html", "sam-lee-2-report-2026-12-23.html"]);
});

test("AC-REPORT-CLASS: the browser's Back goes learner, cohort report, Roster, and Forward comes back", async () => {
  const page = await open({ steps: [null] });
  const on = () => (page.$("#rp-view").hidden ? "Roster" : page.say("#rp-h"));
  page.window.scrollY = 120;
  await page.report();
  page.window.scrollY = 640;
  await page.press(page.$(`.rp-every [data-rp-one="${id(2)}"]`));
  assert.equal(page.window.trail.at(), 2);
  await page.go(-1);
  assert.deepEqual([on(), page.window.scrollY], ["Cohort report", 640]);
  page.focusIs(page.$(`.rp-every [data-rp-one="${id(2)}"]`), "on the name it came from");
  await page.go(-1);
  assert.deepEqual([on(), page.window.scrollY], ["Roster", 120]);
  await page.go(1); assert.equal(on(), "Cohort report");
  await page.go(1); assert.equal(on(), "Blake Sample");
  await page.go(-2); assert.equal(on(), "Roster");
  assert.equal(page.window.trail.left, false);
  // The page's own Back uses the same steps, and pressing it fast doesn't leave the desk.
  await page.go(2);
  const back = page.$("#rp-back"); back.click(); back.click(); back.click(); await page.settleAll();
  assert.deepEqual([on(), page.window.trail.at(), page.window.trail.left], ["Cohort report", 1, false]);
  // Back from another tab shows the report it goes to.
  await page.go(1); await page.click("#tab-logins"); await page.go(-1);
  assert.ok(page.shown(page.$("#rp-h")) && on() === "Cohort report");
  // A link to a place on the page keeps the report open.
  page.window.trail.hash("#main"); await page.settleAll();
  assert.equal(on(), "Cohort report");
  await page.go(-1); await page.go(-1);
  assert.equal(on(), "Roster");
});

test("AC-REPORT-CLASS: a reload opens the same report, and a step that can't be shown is passed over", async () => {
  const at = (rp) => ({ rp, slug: "C-A" }), two = { cohorts: [COHORT("C-A", "Cohort A"), COHORT("C-B", "Cohort B")] };
  const page = await open({ steps: [null, at("class"), at(id(1))] });
  assert.equal(page.say("#rp-h"), "Avery Example");
  await page.go(-1); assert.equal(page.say("#rp-h"), "Cohort report");
  await page.go(-1); assert.ok(page.$("#rp-view").hidden);
  let free;
  const late = await open({ steps: [null, at("class")], hold: { on: /overview/, until: new Promise((r) => { free = r; }) } });
  await late.click("#tab-logins");
  late.$("#lg-q").focus(); late.window.scrollY = 40;
  free(); await late.settleAll();
  assert.equal(late.say("#rp-h"), "Cohort report");
  late.focusIs(late.$("#lg-q"), "the roster came in while another tab was in use");
  assert.equal(late.window.scrollY, 40);
  const gone = await open({ steps: [null, at("class"), at(id(7))] });
  assert.equal(gone.say("#rp-h"), "Cohort report", "their learner left, so the report before it");
  const other = await open({ ...two, picked: "C-A", steps: [null] });
  await other.report(1);
  const pick = other.$("#dk-tools select");
  pick.value = "C-B"; pick.dispatch("change"); await other.settleAll();
  assert.deepEqual([other.$("#rp-view").hidden, other.window.trail.at()], [true, 0], "another cohort closes it and takes its steps back");
  await other.go(1);
  assert.deepEqual([other.$("#rp-view").hidden, other.window.trail.at()], [true, 0], "Forward doesn't land on the other cohort's report");
});

test("AC-REPORT-TRUE: an ended session says to sign in again, on either report", async () => {
  for (const status of [401, 403]) {
    const page = await open();
    page.state.fail = /progress|\/trainer\/report/; page.state.status = status;
    await page.report();
    assert.match(page.say(".rp-fail"), /Your trainer session has expired\. Sign in again\.$/);
    await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
    assert.match(page.say(".rp-fail"), /Your trainer session has expired\. Sign in again\.$/);
  }
  const one403 = await open({ fail: new RegExp("progress\\?id=" + id(2)) });
  one403.state.status = 403;
  await one403.report();
  assert.doesNotMatch(one403.say(".rp-fail"), /expired/, "one refused learner isn't an ended session");
});

test("AC-REPORT-ONE: a note comes back with its learner, and the cohort's download says it isn't in a file", async () => {
  const page = await open();
  await page.report(1);
  page.type("Ask about </textarea><b>retries</b>");
  await page.click("#rp-back");
  await page.click("#rp-get");
  assert.equal(page.say("#rp-said"), "Your browser is saving the report. Your note on Avery Example isn’t in a file yet. Download each learner’s own report to keep them.");
  assert.doesNotMatch(page.files[0], /Ask about/);
  await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
  assert.match(page.$("#rp-note").textContent || page.$("#rp-note").value, /Ask about/);
  assert.equal(page.$$(".rp-note b").length, 0, "typed markup stays text");
  await page.click("#rp-get"); await page.click("#rp-back"); await page.click("#rp-get");
  assert.equal(page.say("#rp-said"), "Your browser is saving the report.");
});

test("AC-REPORT-PRIVATE: names, topics and the weekly report stay text on screen and in the file", async () => {
  const bad = "<img src=x>", page = await open({ learners: [one(1, bad + " One", 13, { interviewBest: 50, weakConcepts: [bad] })], cohorts: [COHORT("C-A", bad)] });
  await page.report();
  assert.equal(page.$$("#rp-view img").length, 0);
  await page.click("#rp-get");
  await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
  assert.equal(page.$$("#rp-view img").length, 0);
  await page.click("#rp-get");
  for (const file of page.files) { assert.doesNotMatch(file, /<img/); assert.ok(file.includes("&lt;img src=x&gt;")); }
});

test("AC-REPORT-PRIVATE: closing the report drops the reads still waiting", async () => {
  let free;
  const many = Array.from({ length: 12 }, (_, i) => ({ ...one(1, "Learner " + i, 13), id: (i + 16).toString(16).repeat(16) }));
  const page = await open({ learners: many, weeks: {}, hold: { on: /progress/, until: new Promise((r) => { free = r; }) } });
  await page.report();
  await page.click("#rp-back");
  free(); await page.settleAll();
  assert.equal(page.reads("/trainer/learner/progress"), 4);
});

test("AC-REPORT-FILE: a score off the scale has no bar, the file has light colors only, and any language names a file", async () => {
  const page = await open({ learners: [one(1, "李小龍", 13, { interviewBest: 130, sdBest: 60 })] });
  page.doc.styleSheets = [{ cssRules: [
    { selectorText: ":root", cssText: ":root { --a: 1; }" }, { selectorText: ':root[data-theme="dark"]', cssText: "DARK-ONE" }, { selectorText: '.x, .rp[data-theme="dark"]', cssText: "DARK-THREE" }, { selectorText: ".rp-card", cssText: ".rp-card { x: 1; }" }, { selectorText: ".tr-other", cssText: "OTHER" },
    { cssText: "@media (prefers-color-scheme: dark) { .rp { DARK-TWO } }", cssRules: [{ selectorText: ".rp", cssText: ".rp { DARK-TWO }" }] },
    { cssText: "@container rp (max-width: 48em) { .rp-tbl { y: 1; } }", cssRules: [{ selectorText: ".rp-tbl", cssText: ".rp-tbl { y: 1; }" }] },
  ] }];
  await page.report();
  assert.deepEqual(page.$$(".rp-sc .rp-bar").map((b) => [words(b), b.querySelectorAll("i").length]), [["Interview: 130", 0], ["Design: 60", 1]]);
  let named = ""; const make = page.doc.createElement.bind(page.doc);
  page.doc.createElement = (tag) => { const n = make(tag), set = n.setAttribute.bind(n); n.setAttribute = (k, v) => { if (k === "download") named = v; set(k, v); }; return n; };
  await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
  await page.click("#rp-get");
  assert.equal(named, "李小龍-report-2026-12-23.html");
  assert.match(page.files[0], /:root \{ --a: 1; \}\n\.rp-card \{ x: 1; \}\n@container rp \(max-width: 48em\) \{\.rp-tbl \{ y: 1; \}\}/);
  assert.doesNotMatch(page.files[0], /DARK|OTHER/);
});

test("AC-REPORT-CLASS: every table has a name, and a week is running only up to its last class day", async () => {
  const page = await open();
  await page.report();
  assert.deepEqual(page.$$("#rp-view table").map((t) => t.getAttribute("aria-label")), ["Days finished each week", "Every learner"]);
  assert.match(words(page.card("Days finished each week")), /Week 3 is still running\.$/);
  const sat = await open({ today: "2026-12-19" });
  await sat.report();
  assert.match(words(sat.card("Days finished each week")), /out of 5\.$/);
});

test("AC-REPORT-TRUE: what the service doesn't say is not known, never a guess or 0", async () => {
  const page = await open({ learners: [one(1, "Avery Example", 12, { daysCompleted: 10, interviewBest: "high" }), one(2, "Blake Sample", 9, { daysCompleted: null })], weeks: { ...WEEKS, [id(2)]: [WEEK(1, "merged", 3, 1), { week: 2, pr: PULL("merged") }, { week: 3, pr: null }] } });
  await page.report();
  assert.deepEqual(page.rows(".rp-hm"), [["Avery Example", "10 days finished, weeks not known"], ["Blake Sample", "Days not known"]]);
  assert.equal(page.tiles()[0], "10 of 50 | days finished, 13 due so far, without 1 learner");
  assert.equal(page.rows(".rp-every")[0][5], "Not known");
  assert.equal(page.rows(".rp-every")[1][1], "Not known");
  assert.equal(page.rows(".rp-every")[1][2], "Not known");
  assert.equal(page.rows(".rp-every")[1][4], "3 of 3, 2 weeks not known");
  await page.click(`.rp-hm [data-rp-one="${id(2)}"]`);
  assert.equal(page.tiles()[3], "$1.00 | AI spend, 2 weeks not known");
  assert.deepEqual(page.rows(".rp-weeks")[1].slice(1), ["Not known", "Merged", "Not known", "Not known", "Not known"]);
});

test("AC-REPORT-TRUE: a failed read says so, leaves its learner out of the total, and Try again reads only what failed", async () => {
  const page = await open({ fail: new RegExp("progress\\?id=" + id(2)) });
  await page.report();
  assert.match(page.say(".rp-fail"), /^Pull requests, tickets and AI spend couldn’t be loaded for Blake\. ?Try again$/);
  assert.equal(page.tiles()[1], "2 of 4 | pull requests merged, 2 not due yet, without 1 learner");
  assert.deepEqual(page.rows(".rp-every")[1].slice(3, 5), ["Couldn’t load", "Couldn’t load"]);
  page.state.fail = null;
  const before = page.reads("/trainer/learner/progress");
  await page.click("[data-rp-again]");
  assert.equal(page.reads("/trainer/learner/progress") - before, 1);
  assert.equal(page.tiles()[1], "3 of 6 | pull requests merged, 3 not due yet");
  const none = await open({ fail: /progress|\/trainer\/report/ });
  await none.report(1);
  assert.equal(none.tiles()[1], "Couldn’t load | pull requests merged");
  assert.equal(none.tiles()[3], "Couldn’t load | AI spend");
  assert.match(words(none.card("In short")), /Their weekly report couldn’t be loaded\./);
  assert.doesNotMatch(none.say("#rp-view"), /\$0/);
  const roster = await open({ fail: /\/trainer\/overview/ });
  await roster.report();
  assert.match(roster.say("#rp-body"), /The learners couldn’t be loaded\./);
  assert.equal(roster.tiles().length, 0);
});

test("AC-REPORT-TRUE: a class that ended reads as ended, and a learner with nothing yet reads as nothing yet", async () => {
  const page = await open({ today: "2027-02-20" });
  await page.report();
  assert.equal(page.say("#rp-sub"), "Cohort A, Dec 7, 2026 to Feb 12, 2027. 3 learners.");
  assert.doesNotMatch(page.say("#rp-view"), /so far|still running/);
  assert.deepEqual(page.rows(".rp-every").map((r) => r[2]), ["37 days short", "40 days short", "50 days short"], "all 50 are due");
  const now = await open({ report: null });
  await now.report(5);
  assert.match(now.say("#rp-sub"), /No visit yet\.$/);
  assert.deepEqual(now.tiles(), ["0 of 50 | days finished, 13 due so far", "0 of 2 | pull requests merged, 1 not due yet", "No scores yet | best interview and design", "$0.00 | AI spend"]);
  assert.match(words(now.card("In short")), /No weekly report yet\..*None recorded\./);
});

test("AC-REPORT-FILE: both files are made here, from what is on screen, and nothing is sent or stored", async () => {
  const page = await open();
  await page.report();
  const sent = page.requests.length, kept = JSON.stringify([page.window.localStorage, page.window.sessionStorage].map((s) => Array.from({ length: s.length || 0 }, (_, i) => s.key(i))));
  await page.click("#rp-get");
  await page.click("#rp-csv");
  const [html, table] = page.files;
  for (const x of ["23 of 150", "3 of 6", "71 and 70", "$4.75", "AI use by week", "Keep it somewhere private."]) assert.ok(html.includes(x), x);
  assert.doesNotMatch(html, /<script|<button|<link|https?:|data-rp-/);
  const lines = table.replace(/^\ufeff/, "").trim().split("\r\n");
  assert.equal(lines.length, 6, "a heading, three learners, a gap and one note");
  assert.match(lines[2], /^"Blake Sample","10","50","3 days short","1","2","1",.*,"1\.004","0","Dec 21","4","4","2","1","0","0\.004"$/);
  assert.equal(lines[5], '"Note: For week 1, any pull request into main counts, not only dev to main."');
  await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
  const reads = page.requests.length;
  await page.click("#rp-csv");
  assert.match(page.files[2], /"Avery Example","2",.*,"5","Merged","3","3","Not yet","2"\r\n/);
  assert.equal(page.requests.length, reads);
  assert.equal(page.requests.filter((r) => r.init.method === "POST").length, 0);
  assert.equal(page.requests.slice(sent).every((r) => /\/trainer\/report\?id=/.test(r.url)), true, "opening a learner reads one weekly report and nothing else");
  assert.equal(JSON.stringify([page.window.localStorage, page.window.sessionStorage].map((s) => Array.from({ length: s.length || 0 }, (_, i) => s.key(i)))), kept);
});

test("AC-REPORT-FILE: a cell can't run in a spreadsheet, and markup in a name or note stays text", async () => {
  const page = await open({ learners: [one(1, "=HYPERLINK(\"x\") <img src=x>", 13, { weakConcepts: ["+1", "@now"] })] });
  const cell = page.window.FDETrainerReport._test.cell;
  for (const bad of ["=1", "+1", "-1", "@a", " =1", "\t=1", "\u00a0=1", "\uff1d1"]) assert.equal(cell(bad), "\"'" + bad + "\"", JSON.stringify(bad));
  assert.equal(cell("a \"b\""), "\"a \"\"b\"\"\"");
  await page.report();
  await page.click("#rp-csv");
  assert.match(page.files[0], /\r\n"'=HYPERLINK\(""x""\) <img src=x>",.*,"'\+1; @now",/);
  await page.click("#rp-get");
  assert.doesNotMatch(page.files[1], /<img/);
});

test("AC-REPORT-FILE: nothing downloads while a number is still loading", async () => {
  let free;
  const page = await open({ hold: { on: /progress/, until: new Promise((r) => { free = r; }) } });
  await page.report();
  assert.equal(page.$("#rp-get").getAttribute("aria-disabled"), "true");
  await page.click("#rp-get");
  assert.equal(page.files.length, 0);
  assert.equal(page.say("#rp-said"), "Still loading. You can download once everything is in.");
  free(); await page.settleAll();
  assert.ok(!page.$("#rp-get").hasAttribute("aria-disabled"));
  assert.equal(page.say("#rp-said"), "", "the line goes once it's no longer true");
});

test("AC-REPORT-PRIVATE: no email, code, handle, title, link or sign-off words on screen or in a file", async () => {
  const PRIVATE = /private\.person|SECRET-CODE|private-handle|PRIVATE TITLE|PRIVATE SIGNOFF|github\.com|\/pull\//;
  const page = await open();
  await page.report();
  const all = () => page.$("#rp-view").textContent + page.$$("#rp-view *").map((n) => [...n.attributes.values()].join(" ")).join(" ");
  const seen = [all()];
  await page.click("#rp-get"); await page.click("#rp-csv");
  await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
  seen.push(all());
  await page.click("#rp-get"); await page.click("#rp-csv");
  assert.equal(page.files.length, 4);
  for (const x of [...seen, ...page.files]) { assert.ok(x.includes("Avery")); assert.doesNotMatch(x, PRIVATE); }
});

test("AC-REPORT-PRIVATE: a class is read once per learner, four at a time, and only when the report opens", async () => {
  const many = Array.from({ length: 15 }, (_, i) => one(i, "Learner " + String.fromCharCode(65 + i), 13)).map((l, i) => ({ ...l, id: (i + 16).toString(16).repeat(16) }));
  const page = await open({ learners: many, weeks: {} });
  assert.equal(page.reads("/trainer/learner/progress"), 0);
  await page.report();
  assert.equal(page.reads("/trainer/learner/progress"), 15);
  assert.ok(page.state.most <= 4 && page.state.most > 1, page.state.most + " at once");
  assert.equal(page.reads("/trainer/report"), 0);
  await page.click("#rp-back"); await page.click("#rp-open");
  assert.equal(page.reads("/trainer/learner/progress"), 15, "read less than a minute ago");
});

test("AC-REPORT-PENDING: an interview score still being graded says so, and a best score stays", async () => {
  const page = await open({ learners: [one(1, "Avery Example", 13, { interviewBest: 80, sdBest: 70, interviewPending: true }), one(2, "Blake Sample", 13, { interviewPending: true }), one(5, "Morgan Mock", 13, { interviewPending: "yes" })] });
  await page.report();
  assert.deepEqual(page.rows(".rp-every").map((r) => r[5]), ["80, a newer one is pending", "Score pending", "No score yet"]);
  assert.deepEqual(page.$$(".rp-sc li").map(words), ["Avery ExampleInterview: 80Design: 70", "Blake SampleInterview: Score pendingDesign: No score yet", "Morgan MockNo scores yet"]);
  assert.equal(page.tiles()[2], "80 and 70 | average best interview and design, for 1 of 3 learners");
  await page.click("#rp-csv");
  assert.match(page.files[0], /"Avery Example",.*,"80","70",/);
  assert.match(page.files[0], /"Blake Sample",.*,"Score pending","No score yet",/);
  await page.click("#rp-get");
  assert.match(page.files[1], /80, a newer one is pending/);
  await page.click(`.rp-hm [data-rp-one="${id(1)}"]`);
  assert.match(words(page.card("Best scores")), /Interview: 80.*A newer interview score is pending\.$/);
  await page.click("#rp-back");
  await page.click(`.rp-hm [data-rp-one="${id(2)}"]`);
  assert.match(words(page.card("Best scores")), /Interview: Score pending.*Design: No score yet/);
  assert.equal(page.tiles()[2], "Score pending | best interview, no design score yet");
});

test("AC-REPORT-PENDING: with only pending scores the cohort's scores say pending, not none", async () => {
  const page = await open({ learners: [one(2, "Blake Sample", 13, { interviewPending: true })] });
  await page.report();
  assert.match(words(page.card("Best scores")), /Interview: Score pending/);
  const design = await open({ learners: [one(2, "Blake Sample", 13, { sdBest: 70, interviewPending: true })] });
  await design.report(2);
  assert.equal(design.tiles()[2], "Score pending and 70 | best interview and design");
});
