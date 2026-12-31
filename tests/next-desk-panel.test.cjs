"use strict";
// The learner panel on the real page scripts; the service is a stub. Names are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["trainer-ui.js", "trainer-leads.js", "trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "trainer-cohort.js", "trainer-desk.js"];
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const TODAY = "2026-12-23"; // Week 3, Day 3 of Cohort A
const one = (n, name, furthestDay, more = {}) => ({ id: id(n), name, role: "learner", cohort: "C-A", furthestDay, daysCompleted: furthestDay, furthestOpened: furthestDay, daysOpened: [], dayPct: {}, lastActive: TODAY, weeklyInterviewDone: true, ...more });
const CLASS = [
  one(1, "Avery Example", 13, { interviewBest: 7, sdBest: 8, sdMastered: true, collabBest: 6, weakConcepts: ["Retries"], dayPct: { w03d4: 20 }, privacyAck: { at: "2026-12-08T15:00:00Z" } }),
  one(2, "Jordan Sample", 13),
  one(4, "Riley Test", 3, { lastActive: "2026-12-09" }),
  one(5, "Morgan Mock", 0, { lastActive: "", weeklyInterviewDone: false }),
  one(8, "Quinn Pattern", 13, { role: "practice" }),
];
const COHORT_A = { slug: "C-A", label: "Cohort A", start: "2026-12-07", holidays: [] };
const COHORT_B = { slug: "C-B", label: "Cohort B", start: "2026-12-07", holidays: [] };
const LOGINS = [
  ...CLASS.map((l) => ({ id: l.id, name: l.name, role: l.role, cohort: l.cohort })),
  { id: id(7), name: "Auditor One", role: "qc", cohort: "C-A" }, { id: id(3), name: "Trainer Two", role: "trainer", cohorts: ["C-A"] }, { id: id(9), name: "Trainer One", role: "trainer", cohorts: ["C-A"] },
];
const flag = (n, reason = "distress") => ({ esc_id: id("e"), learner_id: id(n), week: 3, status: "open", reason, created_at: 1 });
const scope = (n) => ({ change_id: id("c"), learner_id: id(n), week: 3, status: "open", summary: "Add a second intake channel", created_at: 1 });
const PULL = (n, state) => ({ number: n, title: "Week intake", state, url: "https://github.com/example/fork/pull/" + n });
const WEEKS = [
  { week: 1, pr: PULL(4, "merged"), tickets: { total: 3, done: 3, byKind: {} }, ai: {} },
  { week: 2, pr: PULL(5, "merged"), tickets: { total: 3, done: 3, byKind: {} }, ai: {} },
  { week: 3, pr: PULL(6, "open"), tickets: { total: 3, done: 1, byKind: {} }, ai: {} },
];
const METER = { metered: true, today: { usd: 0.42, n: 31, byFeature: {} }, limit: 1, paused: null, trend: [{ date: "2026-12-22", usd: 0.2, n: 9 }, { date: TODAY, usd: 0.42, n: 31 }] };
const TRIES = { kinds: [{ kind: "iv", used: 2, allowed: 3, extra: 0, left: 1, canAdd: true }, { kind: "sd", used: 1, allowed: 3, extra: 0, left: 2, canAdd: true }] };

async function open({ learners = CLASS, cohorts = [COHORT_A], changes = [], escalations = [], finals = null, over = {}, fail = null, hold = null, owner = false, yes = true, go = "", picked = "", leadMore = {}, weeks = WEEKS } = {}) {
  const asked = [], state = { fail, yes };
  const setup = `window.URLSearchParams = function (q) { return new URL("https://desk.test/?" + String(q || "").replace(/^\\?/, "")).searchParams; };
window.location.search = ${JSON.stringify(go)};
${picked ? `window.sessionStorage.setItem("fde-desk:cohort", ${JSON.stringify(picked)});` : ""}
`;
  const ui = fs.readFileSync(path.join(__dirname, "../assets/js/trainer-ui.js"), "utf8");
  const page = await openPage("next/trainer.html", {
    run: RUN, identity: { id: id(9), role: "trainer", name: "Trainer One" }, files: { "trainer-ui.js": setup + ui }, now: Date.parse(TODAY + "T17:00:00Z"),
    async answer(route) {
      const at = route.split("?")[0], co = (/cohort=([^&]+)/.exec(route) || [])[1], of = (list) => list.filter((x) => !co || learners.some((l) => l.id === x.id && l.cohort === co));
      if (state.fail && state.fail.test(at)) return { status: 500, body: { ok: false } };
      if (hold && hold.on.test(at)) await hold.until;
      if (at in over) return typeof over[at] === "function" ? over[at](route) : over[at];
      // Today's service has no record of past days, so the daily view comes from each learner's own seven-day trend.
      if (at === "/trainer/burn/history") return { status: 404, body: { ok: false } };
      return { ok: true, ...({
        "/trainer/cohorts": { cohorts }, "/auth/list": { you: { id: id(9), owner, cohorts: cohorts.map((c) => c.slug) }, logins: LOGINS, revoked: [] },
        "/trainer/overview": { today: TODAY, cohort: co, learners: of(learners), counts: {} }, "/trainer/hidden": { hidden: [] }, "/trainer/ticket-counts": { learners: [] },
        "/trainer/leads/scope-changes": { changes }, "/trainer/leads/escalations": { escalations }, "/trainer/notifications/markers": { markers: [] },
        "/trainer/final-prs": { learners: of(finals || learners.map((l) => ({ id: l.id, final: l.id === id(1) ? { state: /week=3/.test(route) ? "open" : "merged", number: /week=3/.test(route) ? 6 : 5 } : { state: "merged", number: 1 }, devPrs: 0 }))) },
        "/trainer/leads/learner": { learner: { cohort: "C-A" }, paused: false, messageCounts: [], flags: [], signoffs: [], notes: [], items: [], escalations: escalations.filter((e) => route.includes(e.learner_id)), scopeChanges: changes.filter((c) => route.includes(c.learner_id)), ...leadMore },
        "/trainer/leads/escalation": { context: { before: [], flagged: { at: 1, from: "learner", channel: "chat", body: "Can a trainer look?" }, after: [] } },
        "/trainer/learner/progress": { week: 3, weeks, ai: METER }, "/trainer/burn": { metered: true, learners: [{ id: id(1), name: "Avery Example", cohort: "C-A", today: METER.today, limit: 1, paused: null, trend: METER.trend }], events: [] },
        "/trainer/attempts": TRIES, "/trainer/attempts/grant": TRIES, "/trainer/report": { report: { generatedAt: "2026-12-18T15:00:00Z", summary: "Steady progress.", weakPoints: ["Retries"], actionItems: ["Add a test"] } },
        "/trainer/learner/snapshots": { name: "Avery Example", daysCompleted: 13, snapshots: [{ snapshot: "2026-12-22", kind: "daily", daysCompleted: 12 }] }, "/trainer/learner/rollback": { from: 13, to: 12 },
        "/auth/reset": { code: "MADE-UP-CODE" }, "/trainer/learner/erase": { confirmId: "c2", phrase: "delete avery example", notBefore: Date.parse(TODAY + "T17:00:00Z") + 10000, plan: { kv: 12 } },
      }[at] || {}) };
    },
  });
  page.window.confirm = (text) => { asked.push(text); return state.yes; };
  page.window.prompt = (text) => { asked.push(text); return null; };
  page.settleAll = async () => { for (let i = 0; i < 40; i++) await page.settle(); };
  await page.settleAll();
  page.asked = asked;
  page.state = state;
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden && !e.hasAttribute("hidden"));
  page.say = (q) => words(page.$(q));
  page.press = async (n, why) => { assert.ok(page.shown(n) && !n.disabled, (why || "the button") + " is there to press"); n.focus(); n.click(); await page.settleAll(); };
  page.click = (q) => page.press(page.$(q), q);
  page.button = (text, within = "#dk-learner") => page.$$(within + " button").find((b) => words(b) === text && page.shown(b));
  page.learner = async (n) => { page.$(`#ov-body .rname[data-open="${id(n)}"]`).focus(); await page.click(`#ov-body .rname[data-open="${id(n)}"]`); };
  page.tab = async (key) => page.click("#dk-tb-" + key);
  // Set limit and Unpause ask inside the panel, so each is two presses.
  page.limit = async (usd = "0.50") => { await page.click("#dk-ai [data-ai-limit]"); page.$("#us-lim").value = usd; await page.click('#dk-ai [data-us="go"]'); };
  page.unpause = async () => { await page.click("#dk-ai [data-ai-unpause]"); await page.click('#dk-ai [data-us="go"]'); };
  page.on = () => page.say("#dk-learner [role=tab][aria-selected=true]");
  page.tabs = () => page.$$("#dk-learner [role=tab]").map(words);
  page.look = () => page.$$("#dk-look li").map(words);
  page.week = (title) => { const c = page.$$("#dk-wks .wkc").find((x) => words(x.querySelector("h3")).startsWith(title)); return c && Object.fromEntries([...c.querySelectorAll("dl > div")].map((d) => [words(d.querySelector("dt")), words(d.querySelector("dd"))])); };
  page.focusIs = (n, why) => assert.ok(!!n && page.doc.activeElement === n, why);
  page.sent = () => page.requests.filter((r) => r.init.method === "POST").map((r) => [new URL(r.url).pathname, JSON.parse(r.init.body)]);
  page.reads = (part) => page.requests.filter((r) => r.url.includes(part)).length;
  page.shut = async () => { page.$("#dk-learner [data-x]").click(); page.$("#dk-learner").dispatch("close"); await page.settleAll(); };
  return page;
}

test("AC-PANEL-SHELL: name, pace and last active on top, four tabs, and the privacy line last", async () => {
  const page = await open();
  await page.learner(1);
  assert.match(page.say(".ld-who"), /^Avery Example ?On pace ?Last active today$/);
  assert.deepEqual(page.tabs(), ["Overview", "Client work", "Practice and AI", "Access"]);
  assert.equal(page.on(), "Overview");
  const last = page.$(".ld").children.at(-1);
  assert.equal(words(last), "Chats stay private, except a flagged message. You see counts, scores and what they hand in.");
  for (const key of ["work", "practice", "access", "overview"]) {
    await page.tab(key);
    assert.deepEqual(page.$$("#dk-learner [role=tabpanel]").filter(page.shown).map((p) => p.id), ["dk-tab-" + key], "one panel at a time");
    assert.ok(page.shown(last) && page.$("#dk-learner").classList.contains("dk-full"), "same frame on " + key);
  }
});

test("AC-PANEL-SHELL: arrow keys walk the tabs, and focus goes to the name and back to the row", async () => {
  const page = await open();
  await page.learner(1);
  page.focusIs(page.$("#dk-l-h"), "the name is read first");
  page.$("#dk-tb-overview").dispatch("keydown", { key: "ArrowLeft", preventDefault() {} });
  await page.settleAll();
  assert.equal(page.on(), "Access");
  page.focusIs(page.$("#dk-tb-access"), "focus moves with the tab");
  await page.shut();
  page.focusIs(page.$(`#ov-body .rname[data-open="${id(1)}"]`), "back on the name that opened it");
});

test("AC-PANEL-SHELL: the cohort is named only when all of them are on show", async () => {
  const page = await open();
  await page.learner(1);
  assert.doesNotMatch(page.say(".ld-head"), /Cohort/);
  const all = await open({ cohorts: [COHORT_A, COHORT_B], picked: "__all" });
  await all.learner(1);
  assert.match(all.say(".ld-head"), /Cohort A/);
});

test("AC-PANEL-SHELL: Weekly report opens above the tabs, and a new one is made only on its own press", async () => {
  const page = await open();
  await page.learner(1);
  assert.ok(!page.shown(page.$("#dk-rep")));
  assert.equal(page.$("#dk-rep-b").getAttribute("aria-expanded"), "false");
  await page.click("#dk-rep-b");
  assert.equal(page.$("#dk-rep-b").getAttribute("aria-expanded"), "true");
  for (const part of [/Steady progress\./, /Weak points Retries|Weak pointsRetries/, /Add a test/, /Make a new report/]) assert.match(page.say("#dk-rep"), part);
  await page.tab("access");
  assert.ok(page.shown(page.$("#dk-rep")), "it stays open on the next tab");
  assert.deepEqual(page.sent(), [], "opening it makes nothing");
  await page.click("[data-rep-gen]");
  assert.deepEqual(page.sent(), [["/trainer/report/generate", { id: id(1) }]]);
  await page.click("#dk-rep-b");
  assert.ok(!page.shown(page.$("#dk-rep")));
});

test("AC-PANEL-OVERVIEW: every open reason is a line in words with the button that answers it", async () => {
  const page = await open({ escalations: [flag(4)], changes: [scope(4)], finals: [{ id: id(4), final: { state: "open", number: 7 }, devPrs: 0 }], learners: CLASS.map((l) => (l.id === id(4) ? { ...l, weeklyInterviewDone: false } : l)) });
  await page.learner(4);
  assert.match(page.say("#dk-flags"), /A message may show distress ?Urgent.*Show the message.*Mark handled/);
  assert.match(page.say("#dk-flags"), /Add a second intake channel.*Keep the change.*Overrule/);
  assert.deepEqual(page.look(), [
    "Gone 10 class daysLast finished W1 D3Weekly report", "This week’s AI interview not doneSee practice",
    "Pull request #7 is waiting for your reviewWeek 3Review", "Pull request #7 is waiting for your reviewWeek 2Review",
  ]);
  assert.equal(page.say("#dk-look-note"), "", "and nothing says all is well");
});

test("AC-PANEL-OVERVIEW: each button goes to the place that answers it, with focus there", async () => {
  const page = await open({ finals: [{ id: id(4), final: { state: "open", number: 7 }, devPrs: 0 }], learners: CLASS.map((l) => (l.id === id(4) ? { ...l, weeklyInterviewDone: false } : l)) });
  await page.learner(4);
  await page.press(page.button("Weekly report", "#dk-look"));
  assert.ok(page.shown(page.$("#dk-rep")));
  page.focusIs(page.$("#dk-rep"), "on the report");
  await page.press(page.button("See practice", "#dk-look"));
  assert.equal(page.on(), "Practice and AI");
  page.focusIs(page.$("#dk-tb-practice"), "on the tab");
  await page.tab("overview");
  const before = page.reads("/trainer/learner/final-pr?");
  await page.click('#dk-look [data-go-pr="2"]');
  assert.equal(page.on(), "Client work");
  const asks = page.requests.filter((r) => r.url.includes("/trainer/learner/final-pr?")).slice(before).filter((r) => r.url.includes("id=" + id(4)));
  assert.equal(asks.length, 1, "one read");
  assert.match(asks[0].url, /week=2/, "for the week that was pressed");
});

test("AC-PANEL-OVERVIEW: last week sits beside this week, from what the page already read", async () => {
  const page = await open();
  await page.learner(1);
  assert.deepEqual(page.$$("#dk-wks h3").map(words), ["Last week Week 2", "This week Week 3"]);
  assert.deepEqual(page.$$("#dk-wks .num").map(words), ["100% of its lessons read", "64% of its lessons read"], "three days and a fifth of the fourth");
  assert.deepEqual(page.week("Last week"), { Lessons: "5 of 5", Tickets: "3 of 3", "Pull request": "Merged #5 on GitHub" });
  assert.deepEqual(page.week("This week"), { Lessons: "3 of 5", Tickets: "1 of 3", "Pull request": "Open #6 on GitHub", "AI interview": "Done" });
  assert.deepEqual(page.$$("#dk-wks a").map((a) => a.getAttribute("href")), ["https://github.com/example/fork/pull/5", "https://github.com/example/fork/pull/6"]);
});

test("AC-PANEL-OVERVIEW: ticket counts that couldn't be read say so, never None yet", async () => {
  const page = await open({ weeks: WEEKS.map((w) => ({ ...w, tickets: { total: null, done: null, open: null } })) });
  await page.learner(1);
  assert.equal(page.week("This week").Tickets, "Couldn’t load");
});

test("AC-PANEL-OVERVIEW: a pull request links only to a GitHub address for the same number", async () => {
  const page = await open({ weeks: WEEKS.map((w) => (w.week === 3 ? { ...w, pr: { ...w.pr, url: "javascript:alert(1)" } } : w.week === 2 ? { ...w, pr: PULL(99, "open") } : w)) });
  await page.learner(1);
  assert.equal(page.$$("#dk-wks a").length, 0);
  assert.equal(page.week("Last week")["Pull request"], "Merged #5");
});

test("AC-PANEL-OVERVIEW: with all cohorts on show the pull request comes from the learner's own weeks, never another cohort's read", async () => {
  const page = await open({ cohorts: [COHORT_A, COHORT_B], picked: "__all" });
  await page.learner(1);
  assert.equal(page.week("This week")["Pull request"], "Open #6 on GitHub");
  assert.ok(page.look().includes("Pull request #6 is waiting for your reviewWeek 3Review"));
});

test("AC-PANEL-OVERVIEW: week 1 has no last week, and a cohort with no class days says why", async () => {
  const first = await open({ cohorts: [{ ...COHORT_A, start: "2026-12-21" }], weeks: WEEKS.slice(0, 1) });
  await first.learner(1);
  assert.deepEqual(first.$$("#dk-wks h3").map(words), ["This week Week 1"]);
  const none = await open({ cohorts: [{ ...COHORT_A, start: "" }] });
  await none.learner(1);
  assert.match(none.say("#dk-look-note"), /class days haven’t started or aren’t set/);
  assert.equal(none.$$("#dk-wks .wkc").length, 0);
  assert.ok(none.$("details.more").hasAttribute("open"), "every week is open instead");
});

for (const [from, way] of [
  ["the list of who needs a look", (page) => page.click(`.dk-nd [data-open="${id(2)}"]`)],
  ["a circle", (page) => page.click(`.dk-lc[data-open="${id(2)}"]`)],
]) test("AC-PANEL-OVERVIEW: a flag opened from " + from + " lands on it, on Overview", async () => {
  const page = await open({ escalations: [flag(2)] });
  await way(page);
  assert.equal(page.on(), "Overview");
  assert.match(page.say("#tl-focus"), /A message may show distress/);
  page.focusIs(page.$("#tl-focus"), "focus is on the flag");
});

test("AC-PANEL-OVERVIEW: the bell's two links land on the flag and on the scope change", async () => {
  const esc = await open({ escalations: [flag(4)], go: `?learner=${id(4)}&escalation=${id("e")}` });
  assert.equal(esc.on(), "Overview");
  esc.focusIs(esc.$("#tl-focus"), "on the flag");
  assert.match(esc.say("#tl-focus"), /distress/);
  const change = await open({ changes: [scope(2)], go: `?learner=${id(2)}&change=${id("c")}` });
  assert.equal(change.on(), "Overview");
  change.focusIs(change.$("#tl-focus"), "on the change");
  assert.match(change.say("#tl-focus"), /Add a second intake channel/);
  const old = await open({ go: `?learner=${id(4)}&escalation=${id("e")}` });
  assert.match(old.say("#dk-flags"), /already handled/);
});

test("AC-PANEL-OVERVIEW: show the message, mark it handled, keep or overrule a scope change", async () => {
  const page = await open({ escalations: [flag(4)], changes: [scope(4)] });
  await page.learner(4);
  assert.equal(page.reads("/trainer/leads/escalation?"), 0, "no message is read before it is asked for");
  await page.press(page.button("Show the message"));
  assert.match(page.say("#dk-flags"), /Can a trainer look\?/);
  assert.deepEqual(page.sent(), []);
  await page.press(page.button("Overrule"));
  assert.deepEqual(page.sent(), [], "an overrule needs its note first");
  page.$("#dk-flags textarea").value = "Stay with one channel";
  await page.press(page.button("Overrule"));
  await page.press(page.button("Keep the change"));
  await page.press(page.button("Mark handled"));
  page.focusIs(page.$("#dk-look-h"), "the pressed button is gone, so focus is on the list's heading");
  assert.deepEqual(page.sent().map(([at, body]) => [at, body.action || "", body.id, (body.note || "").trim()]), [
    ["/trainer/leads/scope-change/review", "overrule", id("c"), "Stay with one channel"], ["/trainer/leads/scope-change/review", "ack", id("c"), ""], ["/trainer/leads/escalation/close", "", id("e"), ""],
  ]);
});

test("AC-PANEL-OVERVIEW: nothing to look at is said only once every read is in", async () => {
  let free;
  const page = await open({ hold: { on: /leads\/learner/, until: new Promise((r) => { free = r; }) } });
  await page.learner(2);
  assert.match(page.say("#dk-flags"), /Checking client lead flags/);
  assert.doesNotMatch(page.say(".look-c"), /Nothing needs a look/);
  free();
  await page.settleAll();
  assert.equal(page.say("#dk-look-note"), "Nothing needs a look.");
});

test("AC-PANEL-OVERVIEW: a failed read is named where it belongs and is never a zero", async () => {
  const page = await open({ fail: /learner\/progress|leads\/learner|final-prs|trainer\/report|trainer\/burn/, escalations: [flag(4)] });
  await page.learner(4);
  assert.match(page.say("#dk-flags"), /^Client lead flags: /);
  assert.ok(page.look().some((w) => /needs a trainer|distress/i.test(w)), "the flag the roster knows about still shows");
  assert.equal(page.say("#dk-look-note"), "Pull requests couldn’t be checked just now.");
  const week = page.week("This week");
  assert.deepEqual([week.Tickets, week["Pull request"]], ["Couldn’t load", "Couldn’t load"]);
  assert.equal(week.Lessons, "0 of 5", "lessons came from another read, which worked");
  assert.doesNotMatch(page.say("#dk-learner"), /Nothing needs a look|No dev to main PR/);
  await page.click("#dk-rep-b");
  assert.match(page.say("#dk-rep"), /[Cc]ouldn’t|[Cc]ould not/);
  await page.tab("practice");
  assert.match(page.say("#dk-ai"), /AI use couldn’t be loaded/);
  assert.match(page.say("#dk-ai"), /AI flags couldn’t be read/);
  assert.doesNotMatch(page.say("#dk-ai"), /\$0|No flags/);
});

test("AC-PANEL-OVERVIEW: while it loads each week keeps its lines, with no figure made up", async () => {
  let free;
  const page = await open({ hold: { on: /learner\/progress|final-prs/, until: new Promise((r) => { free = r; }) } });
  await page.learner(1);
  assert.deepEqual(page.week("Last week"), { Lessons: "5 of 5", Tickets: "", "Pull request": "" });
  assert.equal(page.$$("#dk-wks .bone").length, 4);
  free();
  await page.settleAll();
  assert.equal(page.$$("#dk-wks .bone").length, 0);
});

// Every read came back, and none of them holds any work or AI use.
const IDLE_WEEKS = [1, 2, 3].map((week) => ({ week, pr: null, tickets: { total: 0, done: 0, byKind: {} }, signoff: null, ai: { n: 0, usd: 0 } }));
const IDLE_METER = { metered: true, today: { usd: 0, n: 0, byFeature: {} }, limit: 1, paused: null, trend: [{ date: "2026-12-22", usd: 0, n: 0 }, { date: TODAY, usd: 0, n: 0 }] };
const IDLE_TRIES = { ok: true, kinds: TRIES.kinds.map((k) => ({ ...k, used: 0, left: k.allowed })) };
const IDLE = { "/trainer/learner/progress": { ok: true, week: 3, weeks: IDLE_WEEKS, ai: IDLE_METER }, "/trainer/attempts": IDLE_TRIES, "/trainer/burn": { ok: true, metered: true, learners: [{ id: id(5), name: "Morgan Mock", cohort: "C-A", today: IDLE_METER.today, limit: 1, paused: null, trend: IDLE_METER.trend }], events: [] } };
const UNUSED = { finals: CLASS.map((l) => ({ id: l.id, final: null, devPrs: 0 })), over: IDLE };

test("AC-PANEL-OVERVIEW: someone who hasn't started gets one plain sentence and what will show, and their flags still show", async () => {
  const page = await open({ escalations: [flag(5)], ...UNUSED });
  await page.learner(5);
  assert.match(page.say("#dk-wks"), /^Morgan hasn’t started yet/);
  assert.equal(page.$$("#dk-wks li").length, 4);
  assert.equal(page.$$("#dk-wks .wkc").length, 0, "no empty weeks");
  assert.doesNotMatch(page.say(".ld-who"), /signed in/, "the page can't know that");
  assert.match(page.say("#dk-flags"), /distress/);
  await page.press(page.button("See access", "#dk-look"));
  assert.equal(page.on(), "Access");
  await page.tab("practice");
  assert.match(page.say("#dk-tab-practice"), /^Morgan hasn’t practiced or used AI yet\./);
});

test("AC-PANEL-OVERVIEW: older weeks, days read in part and the privacy notice are one press away", async () => {
  const page = await open();
  await page.learner(1);
  const more = page.$("details.more");
  assert.ok(!more.hasAttribute("open"));
  assert.equal(words(more.querySelector("summary")), "Week by week and more");
  assert.deepEqual([...more.querySelectorAll("#dk-weeks tbody th")].map(words), ["Week 3 Now", "Week 2", "Week 1"]);
  assert.match(words(more), /Days finished ?13/);
  assert.match(words(more), /Privacy notice ?Accepted Dec 8/);
  assert.match(words(more), /20% ?Day 4, part read/);
});

const verdicts = (week, approved, sentBack) => (route) => ({ ok: true, learners: route.includes("week=" + week) ? [{ id: id(1), reviewed: approved + sentBack, approved, sentBack }] : [] });
const weekCells = (page, name) => page.$$(`#dk-weeks [data-l="${name}"]`).map(words);
const openWeeks = async (page) => { const more = page.$("details.more"); more.open = true; more.dispatch("toggle"); await page.settleAll(); };
test("AC-PANEL-WEEKS: opening the list reads each week's ticket verdicts once, and not before", async () => {
  const page = await open({ over: { "/trainer/ticket-counts": verdicts(2, 5, 1) } });
  await page.learner(1);
  const before = page.reads("/trainer/ticket-counts");
  await openWeeks(page);
  assert.equal(page.reads("/trainer/ticket-counts") - before, 3, "one read a week");
  assert.deepEqual(weekCells(page, "Tickets"), ["None yet", "5 signed off, 1 sent back", "None yet"]);
  assert.deepEqual(weekCells(page, "Pull request"), ["Open #6 on GitHub", "Merged #5 on GitHub", "Merged #4 on GitHub"]);
  await openWeeks(page);
  assert.equal(page.reads("/trainer/ticket-counts") - before, 3, "nothing is read again");
});

test("AC-PANEL-WEEKS: a verdict read that failed says so, and opening the list again tries again", async () => {
  const page = await open({ fail: /ticket-counts/ });
  await page.learner(1);
  await openWeeks(page);
  assert.deepEqual(weekCells(page, "Tickets"), ["Couldn’t load", "Couldn’t load", "Couldn’t load"]);
  page.state.fail = null;
  await openWeeks(page);
  assert.deepEqual(weekCells(page, "Tickets"), ["None yet", "None yet", "None yet"]);
});

test("AC-PANEL-PRACTICE: Client work is the review; the scores, AI use and client lead are on Practice and AI", async () => {
  const page = await open({ leadMore: { forks: [{ client: "juniper-vale", repo: "example/fork", readable: true, aheadBy: 7, pulls: [] }], messageCounts: [{ week: 3, chat: { learner: 4, lead: 5 }, email: { learner: 1, lead: 2 }, held: 0 }], signoffs: [{ signoff_id: id("d"), week: 2, decision: "approved", summary: "Met every point.", criteria: [], created_at: 1 }] } });
  await page.learner(1);
  await page.tab("work");
  assert.ok(!page.$("#dk-tab-work").textContent.includes("example/fork"));
  assert.equal(page.reads("/trainer/leads/learner"), 1, "one read feeds the flags and the lead");
  await page.tab("practice");
  assert.deepEqual(page.$$(".pr-c").map(words), ["AI interview7 best scoreThis week’s is done", "System design8 best scoreMastered", "Pair work6 best score", "Weak spotsRetries"]);
  assert.match(page.say("#dk-ai"), /\$0\.42 of \$1\.00 today/);
  assert.match(page.say("#dk-ai"), /AI interview 2 of 3 used, 1 left/);
  assert.deepEqual(page.$$("#dk-cost .mk-two h3").map(words), ["Platform", "Their apps"], "their own cost, one graph each");
  assert.match(page.say("#dk-lead"), /Past decisions.*Change this decision.*Notes to the lead/);
});

test("AC-PANEL-PRACTICE: an interview still being graded says its score is pending, beside the best one if there is one", async () => {
  const card = async (more) => { const page = await open({ learners: [one(1, "Avery Example", 13, more)] }); await page.learner(1); await page.tab("practice"); return words(page.$(".pr-c")); };
  assert.equal(await card({ interviewBest: null, interviewPending: true }), "AI interviewScore pendingThis week’s is done");
  assert.equal(await card({ interviewBest: 80, interviewPending: true }), "AI interview80 best scoreA newer score is pendingThis week’s is done");
  assert.equal(await card({ interviewBest: null, interviewPending: false }), "AI interviewNo score yetThis week’s is done");
  assert.equal(await card({ interviewBest: 80 }), "AI interview80 best scoreThis week’s is done");
});

test("AC-PANEL-PRACTICE: limit, unpause, a try, pausing the lead, a note and a new decision keep their requests and words", async () => {
  const paused = { reason: "limit", at: "2026-12-23T15:00:00Z" };
  const page = await open({ over: { "/trainer/learner/progress": { ok: true, week: 3, weeks: WEEKS, ai: { ...METER, paused } }, "/trainer/burn": { ok: true, metered: true, learners: [{ id: id(1), name: "Avery Example", cohort: "C-A", today: METER.today, limit: 1, paused, trend: METER.trend }], events: [] } }, leadMore: { signoffs: [{ signoff_id: id("d"), week: 2, decision: "changes", summary: "One gap.", criteria: [], created_at: 1 }] } });
  await page.learner(1);
  await page.tab("practice");
  const asks = [];
  for (const what of ["limit", "unpause"]) {
    await page.click(`#dk-ai [data-ai-${what}]`);
    asks.push(page.say("#us-q"));
    await page.click('#dk-ai [data-us="no"]');
    assert.ok(!page.$(".us-ask"));
  }
  assert.deepEqual(asks, [
    "Daily AI limit for Avery Example, in dollars. 0 turns their AI off.",
    "Unpause Avery Example’s AI? Over their daily limit, this gives them one more day’s allowance today.",
  ]);
  assert.deepEqual(page.sent(), [], "no to either sends nothing");
  await page.limit();
  await page.unpause();
  await page.click('[data-try-add="iv"]');
  await page.press(page.button("Pause the lead"));
  page.$$("#dk-lead details").forEach((d) => d.setAttribute("open", ""));
  page.$("#dk-lead textarea[id^=tl-note-]").value = "Keep it short";
  await page.press(page.button("Send to the lead"));
  page.$("#dk-lead textarea[id^=tl-so-]").value = "Look again";
  await page.press(page.button("Save the new decision"));
  assert.deepEqual(page.asked, [], "no browser box");
  const sent = page.sent();
  assert.deepEqual(sent.slice(0, 5), [
    ["/trainer/burn/limit", { id: id(1), usd: 0.5 }], ["/trainer/burn/unpause", { id: id(1) }], ["/trainer/attempts/grant", { id: id(1), kind: "iv" }],
    ["/trainer/leads/pause", { id: id(1), paused: true }], ["/trainer/leads/comment", { id: id(1), body: "Keep it short", kind: "comment" }],
  ]);
  assert.deepEqual([sent[5][0], sent[5][1].id, sent[5][1].note, sent.length], ["/trainer/leads/signoff/override", id("d"), "Look again", 6]);
});

test("AC-PANEL-PRACTICE: in week 1 the two ticket reviews ask first, in the same words", async () => {
  const page = await open({ cohorts: [{ ...COHORT_A, start: "2026-12-21" }], leadMore: { messageCounts: [{ week: 1, chat: { learner: 1, lead: 1 }, email: {}, held: 0 }] } });
  page.doc.defaultView = page.window;
  await page.learner(1);
  await page.tab("practice");
  page.state.yes = false;
  await page.press(page.button("Review tickets again"));
  assert.deepEqual(page.sent(), []);
  page.state.yes = true;
  await page.press(page.button("Review tickets again"));
  await page.press(page.button("Review the rest"));
  assert.match(page.asked[1], /will read Avery's newest ticket email and fork again, and Avery will see the verdicts\. Go ahead\?$/);
  assert.match(page.asked[2], /will read Avery's ticket folder email and fork again and review only tickets with no verdict yet\. Avery will see the verdicts\. Go ahead\?$/);
  assert.deepEqual(page.sent(), [["/trainer/leads/review-tickets", { id: id(1) }], ["/trainer/leads/review-tickets", { id: id(1), folder: true }]]);
});

test("AC-PANEL-PRACTICE: a practice login has no tries to add, and the Usage tab opens a learner here", async () => {
  const page = await open();
  await page.learner(8);
  await page.tab("practice");
  assert.ok(!page.button("Add a try"));
  await page.shut();
  await page.click("#tab-ai");
  await page.press(page.$$("[data-panel=ai] .rname")[0]);
  assert.equal(page.on(), "Practice and AI");
});

const ACCESS = {
  code: ['[data-do="reissue"]', "Issue a new code for Avery Example? The old code stops working and its sessions end. Their reading progress, interview and system-design history carry over.", ["/auth/reset", { id: id(1) }]],
  revoke: ['[data-do="revoke"]', "Revoke Avery Example? They are signed out everywhere and their code stops working. You can restore them from Revoked on the Logins tab.", ["/auth/revoke", { id: id(1) }]],
  rollback: ["[data-snap]", "Roll Avery Example's reading progress back to this point? What they have now is saved first, so you can undo it from this list.", ["/trainer/learner/rollback", { id: id(1), snapshot: "2026-12-22" }]],
};
for (const [name, [button, ask, request]] of Object.entries(ACCESS)) test("AC-PANEL-ACCESS: " + name + " asks in the same words, sends one request, and no sends nothing", async () => {
  const page = await open({ yes: false });
  await page.learner(1);
  await page.tab("access");
  await page.click(button);
  assert.deepEqual([page.asked, page.sent()], [[ask], []]);
  page.state.yes = true;
  await page.click(button);
  assert.deepEqual([page.asked, page.sent()], [[ask, ask], [request]]);
  if (name === "code") assert.match(page.say("#dk-code-out"), /MADE-UP-CODE/);
});

test("AC-PANEL-ACCESS: a role is picked, then changed; no puts the picker back and sends nothing", async () => {
  const page = await open({ yes: false });
  await page.learner(1);
  await page.tab("access");
  const role = page.$("#dk-role"), pick = async (to) => { role.value = to; role.dispatch("change", { target: role, currentTarget: role }); await page.settleAll(); };
  await pick("qc");
  assert.deepEqual([page.asked, page.sent()], [[], []], "picking alone does nothing, so arrow keys are safe");
  await page.click('[data-do="role"]');
  assert.equal(page.asked[0], "Make Avery Example a QC auditor (view only)? They can only read lessons and client briefs and export a week, and stop counting as a learner. Their code stays the same and everything saved under their login stays. They’re signed out and sign in again with the same code.");
  assert.deepEqual([page.sent(), role.value], [[], "learner"]);
  page.state.yes = true;
  await pick("qc");
  await page.click('[data-do="role"]');
  assert.deepEqual(page.sent(), [["/trainer/login/role", { id: id(1), role: "qc" }]]);
});

test("AC-PANEL-ACCESS: hide says what it did, and the same button shows them again", async () => {
  const page = await open();
  await page.learner(1);
  await page.tab("access");
  await page.click('[data-do="hide"]');
  assert.equal(page.say('[data-do="hide"]'), "Show on desk");
  assert.match(page.say(".ac:has([data-do=hide]) .ac-msg"), /^Hidden\./);
  await page.click('[data-do="hide"]');
  assert.deepEqual(page.sent(), [["/trainer/hide", { id: id(1), hidden: true }], ["/trainer/hide", { id: id(1), hidden: false }]]);
});

test("AC-PANEL-ACCESS: delete needs the typed phrase and ten seconds", async () => {
  const page = await open();
  await page.learner(1);
  await page.tab("access");
  await page.click("[data-erase]");
  const go = page.$("#dk-e-form [type=submit]"), box = page.$("#dk-e-type"), send = async () => { page.$("#dk-e-form").dispatch("submit", { preventDefault() {} }); await page.settleAll(); };
  assert.deepEqual(page.sent(), [["/trainer/learner/erase", { id: id(1) }]], "the first request only asks what is stored");
  const type = async (t) => { box.value = t; box.dispatch("input", { target: box }); await page.settleAll(); };
  await type("delete avery example");
  await send();
  assert.equal(page.sent().length, 1, "not before the wait is over");
  await page.wait(10500);
  await type("delete avery");
  await send();
  assert.equal(page.sent().length, 1, "not without the whole phrase");
  await type("delete avery example");
  assert.ok(!go.disabled);
  await send();
  assert.deepEqual(page.sent()[1], ["/trainer/learner/erase", { id: id(1), confirmId: "c2", typed: "delete avery example" }]);
});

test("AC-PANEL-ACCESS: saved points that fail to load are named, and nothing is offered in their place", async () => {
  const page = await open({ fail: /snapshots/ });
  await page.learner(1);
  await page.tab("access");
  assert.equal(page.say("#dk-sn-msg"), "Could not load saved points.");
  assert.equal(page.$$("[data-snap]").length, 0);
});

test("AC-PANEL-ACCESS: who can do what: a trainer, an admin, and logins with no overview data", async () => {
  const roles = (page) => page.$$("#dk-role option").map((o) => o.getAttribute("value"));
  const access = async (page, name) => { await page.click("#tab-logins"); await page.click(`[data-access="${LOGINS.find((l) => l.name === name).id}"]`); };
  const page = await open();
  await page.learner(1);
  assert.deepEqual(roles(page), ["learner", "qc", "practice"], "only an admin can make a trainer");
  await page.shut();
  await access(page, "Auditor One");
  assert.deepEqual(page.tabs(), ["Access"], "no other tab, and none of their reads");
  assert.equal(page.reads("progress?id=" + id(7)) + page.reads("leads/learner?id=" + id(7)) + page.reads("report?id=" + id(7)), 0);
  assert.equal(page.say(".ld-who .ld-last"), "Cohort A, QC auditor (view only)");
  assert.ok(page.$("#dk-rep-b") === null);
  assert.ok(page.button("Revoke") && page.button("Delete") && page.button("Hide from desk"));
  assert.ok(page.$(`[data-access="${id(3)}"]`) === null, "a trainer can't open another trainer");
  const admin = await open({ owner: true });
  await access(admin, "Trainer Two");
  assert.equal(admin.say(".ld-who .ld-last"), "Trainer");
  assert.ok(admin.button("Issue new code") && admin.button("Revoke"));
  assert.ok(!admin.button("Delete") && !admin.button("Hide from desk") && !admin.$("#dk-snaps"));
  assert.ok(roles(admin).includes("trainer"));
});

test("AC-PANEL-ACCESS: a second learner in the same panel gets one request for one press", async () => {
  const page = await open();
  await page.learner(2);
  const listening = () => (page.$("#dk-learner").listeners.get("click") || []).length, first = listening();
  await page.shut();
  await page.learner(1);
  assert.equal(listening(), first, "the dialog is reused, so nothing may pile up on it");
  await page.tab("access");
  await page.click('[data-do="reissue"]');
  assert.deepEqual(page.sent(), [["/auth/reset", { id: id(1) }]]);
  await page.tab("overview");
  const before = page.reads("/trainer/learner/final-pr?");
  await page.click("#dk-look [data-go-pr]");
  assert.equal(page.reads("/trainer/learner/final-pr?"), before + 1);
});

/* ---- what the panel may say, by what it read ---- */
const LEAD = "/trainer/leads/learner", GONE = { status: 404, body: { ok: false, error: "not_found" } };
const leadOf = (more = {}) => ({ ok: true, learner: { cohort: "C-A" }, paused: false, messageCounts: [{ week: 3, chat: { learner: 4, lead: 5 }, email: {}, held: 0 }], flags: [], signoffs: [], notes: [], items: [], escalations: [], scopeChanges: [], ...more });
const gate = () => { let free; const until = new Promise((r) => { free = r; }); return { until, free }; };
const later = (g, answer) => async () => { await g.until; return answer; };
const MARKER = { "/trainer/notifications/markers": { ok: true, markers: [{ learnerId: id(2), notificationId: id("a") }] } };
const swap = (n, more) => CLASS.map((l) => (l.id === id(n) ? { ...l, ...more } : l));
const CLEAR = "Nothing needs a look.";
const DISTRESS = /A message may show distress/;

for (const [when, answer] of [["answers 404", GONE], ["has no list of flags", leadOf({ escalations: null })], ["has no list of changes", leadOf({ scopeChanges: {} })], ["has no lists at all", { ok: true }], ["fails", { status: 500, body: { ok: false } }]]) test("AC-PANEL-READS 1: when the lead read " + when + ", the flags the roster knows stay on show", async () => {
  const page = await open({ escalations: [flag(2)], changes: [scope(2)], over: { [LEAD]: answer } });
  await page.learner(2);
  const seen = page.say(".look-c");
  // A list that did come back, empty, may drop its own line.
  if (!Array.isArray(answer.escalations)) assert.match(seen, DISTRESS);
  if (!Array.isArray(answer.scopeChanges)) assert.match(seen, /Client scope changed ?Add a second intake channel/);
  assert.doesNotMatch(seen, /Nothing needs a look|already handled|already reviewed/);
});

test("AC-PANEL-READS 1: a list that did come back is drawn once, with its own buttons, beside the roster's line for the other", async () => {
  const page = await open({ escalations: [flag(2)], changes: [scope(2)], over: { [LEAD]: leadOf({ escalations: null, scopeChanges: [scope(2)] }) } });
  await page.learner(2);
  assert.ok(page.button("Keep the change"));
  assert.deepEqual(page.look(), ["A message may show distressClient lead, week 3Try again reading their client lead"]);
});

test("AC-PANEL-READS 1: a lead read that lacks a list never ends in all is well", async () => {
  for (const missing of [{ escalations: null }, { scopeChanges: null }]) {
    const page = await open({ over: { [LEAD]: leadOf(missing) } });
    await page.learner(2);
    assert.deepEqual(page.look(), []);
    assert.equal(page.say("#dk-look-note"), "");
    assert.match(page.say("#dk-flags"), /Client lead flags: Couldn't load all of them\./);
  }
});

test("AC-PANEL-READS 1: already handled and already reviewed are said only when a real list lacks the item", async () => {
  const at = (what) => `?learner=${id(4)}&${what}`;
  for (const [go, words] of [[at("escalation=" + id("e")), /already handled/], [at("change=" + id("c")), /already reviewed\. It’s under past decisions/]]) {
    assert.match((await open({ go })).say("#dk-flags"), words);
    for (const answer of [GONE, leadOf({ escalations: null, scopeChanges: null })]) assert.doesNotMatch((await open({ go, over: { [LEAD]: answer } })).say("#dk-learner"), /already (handled|reviewed)/);
  }
});

test("AC-PANEL-READS 1: with no client lead, all is well is said only once the roster's own lead reads came back", async () => {
  const over = { [LEAD]: GONE };
  const fine = await open({ over });
  await fine.learner(2);
  assert.equal(fine.say("#dk-look-note"), CLEAR);
  for (const fail of [/leads\/escalations/, /leads\/scope-changes/]) {
    const page = await open({ over, fail });
    await page.learner(2);
    assert.equal(page.say("#dk-look-note"), "Client lead flags couldn’t be checked just now.");
  }
});

test("AC-PANEL-READS 1: a flag the roster knows shows while the lead is still being read", async () => {
  const g = gate(), page = await open({ escalations: [flag(2)], hold: { on: /leads\/learner/, until: g.until } });
  await page.learner(2);
  assert.match(page.look().join(), DISTRESS);
  assert.ok(!page.button("Try again"), "nothing failed yet");
  g.free();
  await page.settleAll();
  assert.deepEqual([page.look(), page.$$("#dk-flags .audit > li").length], [[], 1], "then the full one takes its place");
});

test("AC-PANEL-READS 2: flags and the lead show before the ticket counts, which fill in without a made-up figure", async () => {
  const g = gate(), page = await open({ escalations: [flag(2)], leadMore: { messageCounts: leadOf().messageCounts }, over: { "/trainer/ticket-counts": later(g, { ok: true, learners: [{ id: id(2), reviewed: 6, approved: 5 }] }) } });
  await page.learner(2);
  assert.ok(page.button("Mark handled"), "answerable at once");
  await page.tab("practice");
  const tiles = () => page.$$("#dk-lead .kv div").map(words);
  assert.deepEqual(tiles(), ["Messages this week9", "Emails this week0", "Tickets reviewed", "Signed off"]);
  assert.equal(page.$$("#dk-lead .kv .bone").length, 2);
  g.free();
  await page.settleAll();
  assert.deepEqual(tiles().slice(2), ["Tickets reviewed6", "Signed off5 of 6"]);
});

test("AC-PANEL-READS 2: a reload keeps what was there until the new answer is in", async () => {
  const g = gate();
  let slow = false;
  const page = await open({ escalations: [flag(4)], changes: [scope(4)], over: { [LEAD]: async () => { if (slow) await g.until; return leadOf({ escalations: slow ? [] : [flag(4)], scopeChanges: [scope(4)] }); }, "/trainer/ticket-counts": async () => { if (slow) await g.until; return { ok: true, learners: [{ id: id(4), reviewed: 6, approved: 5 }] }; } } });
  await page.learner(4);
  slow = true;
  await page.press(page.button("Mark handled"));
  assert.match(page.say("#dk-flags"), DISTRESS);
  assert.ok(page.button("Keep the change"), "no blank moment");
  assert.match(page.say("#dk-lead"), /Signed off5 of 6/);
  g.free();
  await page.settleAll();
  assert.doesNotMatch(page.say("#dk-flags"), DISTRESS);
});

test("AC-PANEL-READS 3: while the roster's pull requests are being read the panel says so, then draws them when they land", async () => {
  const g = gate(), page = await open({ hold: { on: /final-prs/, until: g.until }, weeks: WEEKS.map((w) => ({ ...w, pr: PULL(40 + w.week, "merged") })) });
  await page.learner(1);
  assert.equal(page.say("#dk-look-note"), "Checking pull requests…");
  assert.equal(page.week("This week")["Pull request"], "", "not their other read's answer");
  const weeks = () => page.$$('#dk-weeks [data-l="Pull request"]').map(words);
  assert.deepEqual(weeks().slice(0, 2), ["Checking…", "Checking…"]);
  g.free();
  await page.settleAll();
  assert.equal(page.week("This week")["Pull request"], "Open #6");
  assert.deepEqual(page.look(), ["Pull request #6 is waiting for your reviewWeek 3Review"]);
  assert.equal(weeks()[0], "Open #6", "the week's row says the same");
  assert.equal(page.say("#dk-look-note"), "");
});

test("AC-PANEL-READS 3 and 10: a flag the roster reads late joins the open panel, and is announced", async () => {
  const g = gate(), page = await open({ over: { [LEAD]: GONE, "/trainer/leads/escalations": later(g, { ok: true, escalations: [flag(2)] }) } });
  await page.learner(2);
  assert.equal(page.say("#dk-look-note"), "Checking client lead flags…");
  const said = page.$("#dk-look-said");
  assert.ok(said.getAttribute("role") === "status" && said.classList.contains("vh"));
  assert.equal(words(said), "");
  g.free();
  await page.settleAll();
  assert.match(page.look().join(), DISTRESS);
  assert.ok(page.$("#dk-look-said") === said, "the same live region");
  assert.equal(words(said), "Open from their client lead: A message may show distress.");
});

test("AC-PANEL-READS 4: hasn't started is said once every read is in and none of them holds any use", async () => {
  const none = await open(UNUSED);
  await none.learner(5);
  assert.match(none.say("#dk-wks"), /^Morgan hasn’t started yet/);
  assert.match(none.look().join(), /Hasn’t started/);
  assert.match(none.say(".ld-who"), /Not started/);
  await none.tab("practice");
  assert.match(none.say("#dk-tab-practice"), /^Morgan hasn’t practiced or used AI yet\./);
});

const USED = {
  "a try used today": { over: { ...IDLE, "/trainer/attempts": { ok: true, ...TRIES } } },
  "AI use today": { over: { ...IDLE, "/trainer/learner/progress": { ok: true, week: 3, weeks: IDLE_WEEKS, ai: { ...IDLE_METER, today: METER.today } } } },
  "AI use in an earlier week": { over: { ...IDLE, "/trainer/learner/progress": { ok: true, week: 3, weeks: IDLE_WEEKS.map((w) => (w.week === 1 ? { ...w, ai: { n: 4 } } : w)), ai: IDLE_METER } } },
  "their own app's use, on the meter alone": { over: { ...IDLE, "/trainer/burn": { ok: true, metered: true, learners: [{ id: id(5), cohort: "C-A", today: { usd: 0, n: 0, byFeature: { "learner-gateway": { n: 3, usd: 0.01 } } }, trend: [] }], events: [] } } },
  "this week's interview": { learners: swap(5, { weeklyInterviewDone: true }) },
  "a pull request": { over: { ...IDLE, "/trainer/learner/progress": { ok: true, week: 3, weeks: IDLE_WEEKS.map((w) => (w.week === 2 ? { ...w, pr: PULL(5, "merged") } : w)), ai: IDLE_METER } } },
  "a failed read of their weeks": { fail: /learner\/progress/ }, "a failed read of their tries": { fail: /attempts/ }, "a failed read of the meter": { fail: /burn/ },
  "a meter that is off": { over: { ...IDLE, "/trainer/learner/progress": { ok: true, week: 3, weeks: IDLE_WEEKS, ai: { metered: false } } } },
  "weeks still loading": { hold: { on: /learner\/progress/, until: new Promise(() => {}) } }, "tries still loading": { hold: { on: /attempts/, until: new Promise(() => {}) } }, "a meter still loading": { hold: { on: /burn/, until: new Promise(() => {}) } },
};
for (const [why, how] of Object.entries(USED)) test("AC-PANEL-READS 4: with " + why + ", the panel does not say they haven't started", async () => {
  const page = await open({ ...UNUSED, ...how });
  await page.learner(5);
  assert.doesNotMatch(page.say("#dk-tab-overview"), /hasn’t started|No lesson opened/i);
  assert.doesNotMatch(page.say(".ld-who"), /Not started/);
  assert.equal(page.$$("#dk-wks .wkc").length, 2, "their weeks show instead");
  assert.match(page.look().join(), /No lesson finished yet/);
  await page.tab("practice");
  assert.doesNotMatch(page.$$("#dk-tab-practice > *").filter(page.shown).map(words).join(" "), /hasn’t practiced/);
});

test("AC-PANEL-READS 5: No flags is said only when the flags of this learner's cohort were read", async () => {
  const other = one(6, "Blake Other", 13, { cohort: "C-B" }), burnA = { ok: true, cohort: "C-A", metered: true, learners: [{ id: id(1), name: "Avery Example", cohort: "C-A", today: METER.today, limit: 1, paused: null, trend: METER.trend }], events: [] };
  const page = await open({ cohorts: [COHORT_A, COHORT_B], picked: "C-A", learners: [...CLASS, other], over: { "/trainer/burn": burnA } });
  await page.learner(1);
  await page.tab("practice");
  assert.match(page.say("#dk-ai"), /No flags\./, "cohort A's were read");
  await page.shut();
  page.state.fail = /burn/;
  const pick = page.$("#dk-cohort");
  pick.value = "C-B";
  pick.dispatch("change", { target: pick });
  await page.settleAll();
  await page.learner(6);
  await page.tab("practice");
  assert.doesNotMatch(page.say("#dk-ai"), /No flags/);
  assert.match(page.say("#dk-ai"), /AI flags couldn’t be read/);
  const off = await open({ over: { "/trainer/burn": { ok: true, metered: false } } });
  await off.learner(1);
  await off.tab("practice");
  assert.doesNotMatch(off.say("#dk-ai"), /No flags/, "nothing is flagged while the meter is off");
});

test("AC-PANEL-READS 5: a flag that was read stays on show after a later read fails", async () => {
  const seen = { type: "injection", at: "2026-12-22T15:00:00Z", learnerId: id(1), feature: "reading" };
  const page = await open({ over: { "/trainer/burn": { ok: true, metered: true, learners: [], events: [seen] } } });
  await page.learner(1);
  assert.match(page.say("#dk-ai"), /Injection try In Ask\./);
});

test("AC-PANEL-READS 6: a practice login gets no pace, interview or Not in lines, and still gets a flag", async () => {
  const behind = { furthestDay: 2, furthestOpened: 2, lastActive: "2026-12-09", weeklyInterviewDone: false };
  const page = await open({ learners: swap(8, behind), finals: [], escalations: [flag(8)], weeks: WEEKS.map((w) => ({ ...w, pr: null })) });
  await page.learner(8);
  assert.deepEqual(page.look(), []);
  assert.match(page.say("#dk-flags"), DISTRESS);
  assert.doesNotMatch(page.say("#dk-learner .ld-who"), /class days|behind/);
  assert.doesNotMatch(page.say("#dk-tab-overview"), /Not in|interview|class days|dev to main/i);
  assert.equal(page.week("Last week")["Pull request"], "None yet");
  await page.tab("practice");
  assert.doesNotMatch(page.say(".pr-g"), /This week’s/);
  const same = await open({ learners: swap(4, behind), finals: [], weeks: WEEKS.map((w) => ({ ...w, pr: null })) });
  await same.learner(4);
  assert.match(same.look().join(), /class days.*interview/, "a learner with the same record gets both");
  assert.equal(same.week("Last week")["Pull request"], "Not in");
});

test("AC-PANEL-READS 7: a flag handled while another panel is opened still refreshes the roster, and leaves the new panel alone", async () => {
  const errs = [], note = (e) => errs.push(e.message);
  process.on("unhandledRejection", note);
  const g = gate(), page = await open({ escalations: [flag(2)], over: { "/trainer/leads/escalation/close": later(g, { ok: true }) } });
  await page.learner(2);
  const before = page.reads("leads/escalations?");
  page.button("Mark handled").click();
  await page.shut();
  await page.click("#tab-logins");
  await page.click(`[data-access="${id(7)}"]`);
  const at = page.doc.activeElement, seen = page.say("#dk-learner");
  g.free();
  await page.settleAll();
  process.off("unhandledRejection", note);
  assert.deepEqual(errs, []);
  assert.equal(page.reads("leads/escalations?"), before + 1);
  assert.ok(page.doc.activeElement === at, "focus stays");
  assert.equal(page.say("#dk-learner"), seen);
});

test("AC-PANEL-READS 7: the roster is refreshed after a write even when the panel can't draw the new answer", async () => {
  let bad = false;
  const page = await open({ escalations: [flag(4)], over: { [LEAD]: () => leadOf(bad ? { notes: [null] } : { escalations: [flag(4)] }) } });
  await page.learner(4);
  const before = page.reads("leads/escalations?");
  bad = true;
  await page.press(page.button("Mark handled"));
  assert.equal(page.reads("leads/escalations?"), before + 1);
  assert.match(page.say("#dk-flags [role=status]"), /^Marked handled\. The rest couldn't be shown again\. Reopen this learner\.$/);
});

test("AC-PANEL-READS 7: a write that is still saving when another one redraws the panel can't be sent twice", async () => {
  const g = gate(), page = await open({ escalations: [flag(4)], changes: [scope(4)], over: { "/trainer/leads/scope-change/review": later(g, { ok: true }) } });
  await page.learner(4);
  await page.press(page.button("Keep the change"));
  await page.press(page.button("Mark handled"));
  for (const word of ["Keep the change", "Overrule"]) { const b = page.button(word); assert.ok(b.disabled, word); b.dispatch("click", { target: b, currentTarget: b }); }
  g.free();
  await page.settleAll();
  assert.equal(page.sent().filter(([at]) => at.endsWith("scope-change/review")).length, 1);
});

test("AC-PANEL-READS: one read of the client lead feeds the lead and the flags, and a read that failed says so in each", async () => {
  const page = await open({ escalations: [flag(2)] });
  await page.learner(2);
  assert.equal(page.reads(LEAD), 1);
  assert.match(page.say("#dk-flags"), DISTRESS);
  assert.match(page.say("#dk-lead"), /Client lead/);
  const off = await open({ fail: /leads\/learner/ });
  await off.learner(2);
  assert.match(off.say("#dk-lead"), /Couldn't load the client lead/);
  assert.match(off.say("#dk-flags"), /Client lead flags: Couldn't load/);
});

test("AC-PANEL-READS 7: one learner's late answers never land in another learner's panel", async () => {
  const g = gate(), slow = (hers, his) => async (route) => { if (!route.includes(id(1))) return his; await g.until; return hers; };
  const page = await open({ over: { "/trainer/learner/progress": slow({ ok: true, week: 3, weeks: WEEKS.map((w) => ({ ...w, pr: PULL(70 + w.week, "open"), tickets: { total: 9, done: 8, byKind: {} } })), ai: METER }, { ok: true, week: 3, weeks: WEEKS, ai: METER }), [LEAD]: slow(leadOf({ escalations: [flag(1)], forks: [{ client: "juniper-vale", repo: "example/avery-fork", readable: true, pulls: [] }] }), leadOf()), "/trainer/learner/snapshots": slow({ ok: true, name: "Avery Example", daysCompleted: 77, snapshots: [] }, { ok: true, name: "Jordan Sample", daysCompleted: 13, snapshots: [] }) } });
  await page.learner(1);
  await page.tab("access");
  await page.shut();
  page.$(`#ov-body .rname[data-open="${id(2)}"]`).click();
  await page.settle();
  g.free();
  await page.settleAll();
  await page.tab("access");
  assert.match(page.say("#dk-tab-overview"), /1 of 3/, "Jordan's own weeks are there");
  assert.doesNotMatch(page.say("#dk-learner"), /8 of 9|8\/9|distress|77|avery/i);
});

test("AC-PANEL-READS 7: a new code or a revoke that answers late stays with the login it was for", async () => {
  const g = gate(), page = await open({ over: { "/auth/reset": later(g, { ok: true, code: "MADE-UP-CODE" }), "/auth/revoke": later(g, { ok: true }) } });
  await page.learner(1);
  await page.tab("access");
  page.$('[data-do="reissue"]').click();
  page.$('[data-do="revoke"]').click();
  await page.shut();
  await page.learner(2);
  g.free();
  await page.settleAll();
  assert.doesNotMatch(page.say("#dk-learner"), /MADE-UP-CODE/);
  assert.ok(page.$("#dk-learner").open, "Jordan's panel is still open");
});

const SCOPE_ROW = /Client scope changed/;
for (const [when, how, row, button] of [
  ["the change shows with its own buttons", { [LEAD]: leadOf({ scopeChanges: [scope(2)] }) }, false],
  ["it was reviewed already", { [LEAD]: leadOf({ scopeChanges: [{ ...scope(2), status: "ack" }] }) }, true, "Client lead"],
  ["the lead couldn't be read", { [LEAD]: { status: 500, body: { ok: false } } }, true, "Try again reading their client lead"],
  ["there is no lead", { [LEAD]: GONE }, true, "Try again reading their client lead"],
  ["the list of changes is missing", { [LEAD]: leadOf({ scopeChanges: null }) }, true, "Try again reading their client lead"],
]) test("AC-PANEL-READS 8: only the bell knows of a scope change, and " + when, async () => {
  const page = await open({ over: { ...MARKER, ...how } });
  await page.learner(2);
  assert.equal(page.look().some((w) => SCOPE_ROW.test(w)), row);
  if (!row) { assert.ok(page.button("Keep the change")); return; }
  assert.doesNotMatch(page.say(".look-c"), /Nothing needs a look/);
  await page.press(page.button(button, "#dk-look"));
  if (button === "Client lead") { assert.equal(page.on(), "Practice and AI"); page.focusIs(page.$("#dk-lead")); } else assert.equal(page.on(), "Overview", "a change is answered here once it is read");
});

test("AC-PANEL-READS 9: weeks that answered with no row for a week are None yet, never Couldn't load", async () => {
  const page = await open({ weeks: [], fail: /final-prs/ });
  await page.learner(1);
  for (const which of ["Last week", "This week"]) assert.deepEqual([page.week(which).Tickets, page.week(which)["Pull request"]], ["None yet", "None yet"]);
  assert.doesNotMatch(page.say("#dk-tab-overview"), /Couldn’t load|couldn’t be checked/);
  const failed = await open({ fail: /final-prs|learner\/progress/ });
  await failed.learner(1);
  assert.deepEqual([failed.week("This week").Tickets, failed.week("This week")["Pull request"]], ["Couldn’t load", "Couldn’t load"]);
  assert.equal(failed.say("#dk-look-note"), "Pull requests couldn’t be checked just now.");
});

test("AC-PANEL-READS 10: Try again reads the lead again, and the flag can then be answered", async () => {
  let down = true;
  const page = await open({ escalations: [flag(2)], over: { [LEAD]: () => (down ? { status: 500, body: { ok: false } } : leadOf({ escalations: [flag(2)] })) } });
  await page.click(`.dk-nd [data-open="${id(2)}"]`);
  const before = page.requests.length;
  await page.press(page.button("Try again reading their client lead"));
  assert.deepEqual(page.requests.slice(before).map((r) => new URL(r.url).pathname), [LEAD], "one read, and it failed again");
  page.focusIs(page.button("Try again reading their client lead"), "ready to press again");
  down = false;
  await page.press(page.button("Try again reading their client lead"));
  assert.ok(page.button("Mark handled") && !page.look().length);
  page.focusIs(page.$("#dk-look-h"), "focus is not lost");
  assert.deepEqual(page.sent(), []);
});

test("AC-PANEL-READS 10: a cohort with no dates still shows a known flag", async () => {
  const page = await open({ cohorts: [{ ...COHORT_A, start: "" }], escalations: [flag(2)], fail: /leads\/learner/ });
  await page.learner(2);
  assert.match(page.look().join(), DISTRESS);
  assert.ok(page.button("Try again reading their client lead"));
  const blind = await open({ cohorts: [{ ...COHORT_A, start: "" }], over: { [LEAD]: GONE }, fail: /leads\/escalations/ });
  await blind.learner(2);
  assert.match(blind.say("#dk-look-note"), /no pace to check\. Client lead flags couldn’t be checked just now\.$/);
});

test("AC-PANEL-READS 10: a pull request into main that isn't from dev gets the roster's words, not Not in", async () => {
  const other = await open({ finals: CLASS.map((l) => ({ id: l.id, final: { state: "missing", otherMain: 1 }, devPrs: 0 })), weeks: WEEKS.map((w) => ({ ...w, pr: null })) });
  await other.learner(1);
  assert.equal(other.week("Last week")["Pull request"], "No dev to main PR, 1 other PR into main not counted");
  assert.equal(other.week("This week")["Pull request"], "Due Friday, 1 other PR into main not counted");
  const own = await open({ finals: CLASS.map((l) => ({ id: l.id, final: null, devPrs: 0 })), weeks: WEEKS.map((w) => ({ ...w, pr: PULL(5, "open") })) });
  await own.learner(1);
  assert.equal(own.week("Last week")["Pull request"], "No dev to main PR, 1 other PR into main not counted");
  assert.doesNotMatch(own.look().join(), /waiting for your review/, "the roster doesn't count it either");
});

test("AC-PANEL-READS 10: a note being typed survives every redraw, with focus, and goes once it is sent", async () => {
  const signoff = { signoff_id: id("d"), week: 2, decision: "changes_requested", summary: "One gap.", criteria: [], created_at: 1 };
  const page = await open({ escalations: [flag(4)], changes: [scope(4)], leadMore: { signoffs: [signoff] } });
  await page.learner(4);
  const box = (q) => page.$("#dk-learner textarea[id^=" + q + "]");
  box("tl-sc-").value = "half a scope note";
  await page.press(page.button("Mark handled"));
  assert.equal(box("tl-sc-").value, "half a scope note", "the same box");
  await page.tab("practice");
  page.$$("#dk-lead details").forEach((d) => d.setAttribute("open", ""));
  box("tl-note-").value = "half a lead note";
  page.$("#dk-lead .tl-check input").checked = true;
  box("tl-so-").value = "half a decision";
  page.$("#dk-lead select").value = "changes_requested";
  page.button("Pause the lead").click();
  box("tl-note-").focus();
  await page.settleAll();
  assert.deepEqual([box("tl-sc-").value, box("tl-note-").value, page.$("#dk-lead .tl-check input").checked, box("tl-so-").value, page.$("#dk-lead select").value], ["half a scope note", "half a lead note", true, "half a decision", "changes_requested"]);
  page.focusIs(box("tl-note-"), "still typing");
  assert.ok(page.shown(box("tl-so-")) && page.$$("#dk-lead details").every((d) => d.open), "and still open");
  page.state.fail = /leads\/learner/;
  await page.press(page.button("Pause the lead"));
  page.state.fail = null;
  await page.tab("overview");
  await page.press(page.button("Try again reading their client lead", "#dk-look"));
  assert.equal(box("tl-note-").value, "half a lead note", "a failed reload keeps it too");
  await page.tab("practice");
  await page.press(page.button("Send to the lead"));
  assert.deepEqual(page.sent().at(-1), ["/trainer/leads/comment", { id: id(4), body: "half a lead note", kind: "overrule" }]);
  assert.deepEqual([box("tl-note-").value, page.$("#dk-lead .tl-check input").checked, box("tl-so-").value], ["", false, "half a decision"], "only the sent one is cleared");
});

test("AC-PANEL-READS 10: the status lines stay in the page when empty", () => {
  for (const file of ["next/trainer.css", "assets/css/trainer-desk.css"]) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), /(#dk-look-note|\.tl-status):empty\s*\{[^}]*display/);
});

test("AC-PANEL-READS: nothing on the desk says mock interview", async () => {
  const page = await open({ learners: swap(4, { weeklyInterviewDone: false }).map((l) => (l.id === id(2) ? { ...l, weeklyInterviewDone: false } : l)) });
  const spoken = () => page.$$("body *").map((n) => [n.getAttribute("aria-label"), n.getAttribute("data-tip")].join(" ")).join(" ") + page.say("body");
  assert.match(spoken(), /this week’s AI interview not yet/);
  assert.doesNotMatch(spoken(), /mock interview/i);
  await page.learner(4);
  await page.tab("practice");
  assert.equal(page.$('[data-try-add="iv"]').getAttribute("aria-label"), "Add an AI interview try for Riley Test");
  await page.click('[data-try-add="iv"]');
  assert.match(page.say("#dk-tries-msg"), /has 1 AI interview try left today/);
  assert.doesNotMatch(spoken(), /mock interview/i);
});

/* ---- breaks a reviewer made that no test noticed ---- */
const signoff = { signoff_id: id("d"), week: 2, decision: "approved", summary: "Met every point.", criteria: [], created_at: 1 };

test("AC-PANEL-WRITES: a new decision sends the one that was picked", async () => {
  const page = await open({ leadMore: { signoffs: [signoff] } });
  await page.learner(1);
  await page.tab("practice");
  page.$$("#dk-lead details").forEach((d) => d.setAttribute("open", ""));
  page.$("#dk-lead select").value = "changes_requested";
  page.$("#dk-lead textarea[id^=tl-so-]").value = "Look again";
  await page.press(page.button("Save the new decision"));
  assert.deepEqual(page.sent(), [["/trainer/leads/signoff/override", { id: id("d"), decision: "changes_requested", note: "Look again" }]]);
});

const PRESS = {
  "Mark handled": { tab: "overview", at: "/trainer/leads/escalation/close", box: "#dk-flags", done: /Marked handled\./ },
  "Keep the change": { tab: "overview", at: "/trainer/leads/scope-change/review", box: "#dk-flags", done: /Change kept\./ },
  Overrule: { tab: "overview", at: "/trainer/leads/scope-change/review", box: "#dk-flags", done: /Overruled\./, type: "tl-sc-" },
  "Pause the lead": { tab: "practice", at: "/trainer/leads/pause", box: "#dk-lead", done: /The lead is paused\./ },
  "Send to the lead": { tab: "practice", at: "/trainer/leads/comment", box: "#dk-lead", done: /Sent\./, type: "tl-note-" },
  "Save the new decision": { tab: "practice", at: "/trainer/leads/signoff/override", box: "#dk-lead", done: /Decision changed\./, type: "tl-so-" },
};
for (const [word, how] of Object.entries(PRESS)) test("AC-PANEL-WRITES: " + word + " locks while it saves, says what happened beside it, and a refusal is never a success", async () => {
  let g = gate(), ok = false;
  const page = await open({ escalations: [flag(4)], changes: [scope(4)], leadMore: { signoffs: [signoff] }, over: { [how.at]: async () => { await g.until; return ok ? { ok: true } : { status: 500, body: { ok: false } }; } } });
  await page.learner(4);
  await page.tab(how.tab);
  page.$$("#dk-lead details").forEach((d) => d.setAttribute("open", ""));
  if (how.type) page.$("textarea[id^=" + how.type + "]").value = "A note";
  const status = page.$(how.box + " [role=status]"), other = page.$((how.box === "#dk-lead" ? "#dk-flags" : "#dk-lead") + " [role=status]"), feeds = page.reads("leads/escalations?");
  await page.press(page.button(word));
  assert.ok(page.button(word).disabled, "a second press sends nothing");
  assert.equal(words(status), "Saving…");
  g.free();
  await page.settleAll();
  assert.equal(words(status), "That didn't save. Nothing changed.");
  assert.ok(!page.button(word).disabled);
  assert.equal(page.reads("leads/escalations?"), feeds, "nothing changed, so nothing is read again");
  if (how.type) assert.equal(page.$("textarea[id^=" + how.type + "]").value, "A note", "the note is still there to send");
  ok = true;
  await page.press(page.button(word));
  assert.match(words(status), how.done);
  assert.equal(words(other), "", "and not on the other tab");
  assert.ok(page.reads("leads/escalations?") > feeds, "the roster reads its flags again");
});

for (const [name, [button, at, refused]] of Object.entries({ hide: ['[data-do="hide"]', "/trainer/hide", /^Could not hide them/], revoke: ['[data-do="revoke"]', "/auth/revoke", /^Could not revoke/], role: ['[data-do="role"]', "/trainer/login/role", /^Could not change the role/], code: ['[data-do="reissue"]', "/auth/reset", /^Could not issue a new code/], rollback: ["[data-snap]", "/trainer/learner/rollback", /^Could not roll back/] })) test("AC-PANEL-WRITES: a refused " + name + " says so, changes nothing on the page, and locks while it saves", async () => {
  const g = gate(), page = await open({ over: { [at]: later(g, { status: 500, body: { ok: false } }) } });
  await page.learner(1);
  await page.tab("access");
  if (name === "role") { const pick = page.$("#dk-role"); pick.value = "qc"; pick.dispatch("change", { target: pick }); }
  const words0 = page.say(button);
  await page.click(button);
  assert.ok(page.$(button).disabled, "a second press sends nothing");
  g.free();
  await page.settleAll();
  assert.match(name === "rollback" ? page.say("#dk-sn-msg") : words(page.$(button).closest(".ac").querySelector(".ac-msg")), refused);
  assert.ok(page.$("#dk-learner").open && !page.$(button).disabled);
  assert.equal(page.say(button), words0);
  assert.ok(!page.shown(page.$("#dk-code-out")));
});

test("AC-PANEL-WRITES: a limit and an unpause lock while they save, and a refusal says nothing changed", async () => {
  const paused = { reason: "limit", at: "2026-12-23T15:00:00Z" }, g = gate(), no = later(g, { status: 403, body: { ok: false } });
  const page = await open({ over: { "/trainer/learner/progress": { ok: true, week: 3, weeks: WEEKS, ai: { ...METER, paused } }, "/trainer/burn/limit": no, "/trainer/burn/unpause": no } });
  await page.learner(1);
  await page.tab("practice");
  await page.limit();
  assert.ok(page.$("#dk-ai [data-ai-limit]").disabled);
  await page.unpause();
  assert.ok(page.$("#dk-ai [data-ai-unpause]").disabled);
  g.free();
  await page.settleAll();
  assert.match(page.say("#dk-ai-msg"), /Nothing changed\./);
  assert.ok(!page.$("#dk-ai [data-ai-limit]").disabled && !page.$("#dk-ai [data-ai-unpause]").disabled);
});

test("AC-PANEL-WRITES: text a learner or the lead wrote is text, in every row", async () => {
  const x = '<img src=x onerror=1>"';
  const page = await open({ learners: swap(1, { name: x + " Z", weakConcepts: [x], interviewBest: x }), changes: [{ ...scope(1), summary: x }], escalations: [{ ...flag(1), detail: x, reason: x }], fail: /leads\/learner/ });
  await page.learner(1);
  assert.match(page.look().join(), /Client scope changed<img src=x/);
  assert.match(page.say(".pr-g"), /Weak spots<img/);
  assert.equal(page.$$("#dk-learner img").length, 0);
});

test("AC-PANEL-OVERVIEW: a flag that arrives late takes focus only from the name", async () => {
  for (const [move, lands] of [[false, true], [true, false]]) {
    const g = gate(), page = await open({ escalations: [flag(2)], over: { [LEAD]: later(g, leadOf({ escalations: [flag(2)] })) } });
    await page.click(`.dk-nd [data-open="${id(2)}"]`);
    if (move) page.$("#dk-rep-b").focus();
    g.free();
    await page.settleAll();
    page.focusIs(page.$(lands ? "#tl-focus" : "#dk-rep-b"), lands ? "nothing else was in use" : "they had moved on");
  }
});

test("AC-PANEL-OVERVIEW: a redraw keeps focus on the same button, or on the heading when it is gone", async () => {
  const g = gate(), page = await open({ hold: { on: /learner\/progress/, until: g.until }, finals: [{ id: id(4), final: { state: "open", number: 7 }, devPrs: 0 }], over: { [LEAD]: leadOf() }, learners: swap(4, { weeklyInterviewDone: false }) });
  await page.learner(4);
  page.button("See practice", "#dk-look").focus();
  g.free();
  await page.settleAll();
  assert.ok(page.$("#dk-learner").contains(page.doc.activeElement) && page.doc.activeElement.isConnected, "focus is still in the panel");
  const two = await open({ escalations: [flag(2)], over: { [LEAD]: GONE, "/trainer/leads/escalations": { ok: true, escalations: [flag(2)] } } });
  await two.learner(2);
  two.button("Try again reading their client lead").focus();
  const D = two.window.FDETrainerDesk;
  D._test.state.lead.escalations = [];
  D.redraw();
  assert.deepEqual(two.look(), []);
  two.focusIs(two.$("#dk-look-h"), "the button is gone");
});

test("AC-PANEL-OVERVIEW: what is being checked is a live region with the words in it", async () => {
  const g = gate(), page = await open({ hold: { on: /final-prs|learner\/progress/, until: g.until } });
  await page.learner(2);
  const note = page.$("#dk-look-note");
  assert.equal(note.getAttribute("role"), "status");
  assert.equal(words(note), "Checking pull requests…");
  g.free();
  await page.settleAll();
  assert.ok(page.$("#dk-look-note") === note, "the same line, so the change is heard");
  assert.equal(words(note), CLEAR);
});

test("AC-PANEL-PRACTICE: their cost is two line graphs against their own limits, never one number for both", async () => {
  const read = (page, kind) => { page.$$(".ai-chart").forEach((b) => { b.clientWidth = 900; }); page.window.FDETrainerAI.drawChart();
    const box = page.$("#dkc-" + kind); box.focus(); box.dispatch("focus");
    box.dispatch("keydown", { key: "ArrowRight", preventDefault() {} });
    return box; };
  const mine = { ...METER, today: { ...METER.today, byFeature: { "learner-gateway": { usd: 0.1, n: 4 } } } };
  const both = await open({ over: { "/trainer/learner/progress": { ok: true, week: 3, weeks: WEEKS, ai: mine }, "/trainer/burn": { ok: true, metered: true, learners: [{ id: id(1), cohort: "C-A", today: mine.today, limit: 1, trend: mine.trend }], events: [] } } });
  await both.learner(1);
  await both.tab("practice");
  read(both, "platform");
  assert.deepEqual(both.$$("#dk-cost .limt").map(words), ["Their limit, $1 a day"], "their own limit, not the whole site's");
  assert.match(both.say("#dkc-platform ~ .ai-say"), /^Platform, Today\. \$0\.42\.$/);
  read(both, "apps");
  assert.match(both.say("#dkc-apps ~ .ai-say"), /^Their apps, Today\. \$0\.10\.$/, "their apps stay their own, never added to Platform");
  await both.click('#dk-cost [data-cost-span="week"]');
  assert.equal(both.say("#dk-cost .mk-ttl"), "Week of Dec 21");
  assert.match(both.say("#dk-cost"), /Full weeks and months aren’t saved yet/);
});

/* ---- the panel says only what it knows, and each button sends once ---- */
const never = new Promise(() => {}), NOBODY = CLASS.map((l) => ({ id: l.id, final: null, devPrs: 0 }));
const oneWeek = (w, more) => ({ ...IDLE, "/trainer/final-prs": (route) => ({ ok: true, learners: NOBODY.map((x) => (route.includes("week=" + w) ? { ...x, ...more } : x)) }) });
const said = (week, who) => [{ week, chat: { learner: 0, lead: 0, [who]: 1 }, email: { learner: 0, lead: 0 }, held: 0 }];
const WORK = {
  "a pull request open this week": { over: oneWeek(3, { final: { state: "open", number: 7 } }) },
  "a pull request merged last week": { over: oneWeek(2, { final: { state: "merged", number: 7 } }) },
  "another pull request into main": { over: oneWeek(3, { final: { state: "missing", otherMain: 1 } }) },
  "a pull request into dev": { over: oneWeek(2, { devPrs: 2 }) },
  "a message to the lead": { leadMore: { messageCounts: said(3, "learner") } }, "a message from the lead last week": { leadMore: { messageCounts: said(2, "lead") } },
  "a sign-off": { leadMore: { signoffs: [{ signoff_id: id("d"), week: 2, decision: "approved", created_at: 1 }] } },
  "a failed read of the lead": { fail: /leads\/learner/ }, "the lead still loading": { hold: { on: /leads\/learner/, until: never } },
  "a lead answer with no messages list": { leadMore: { messageCounts: null } }, "a lead answer with no sign-offs list": { leadMore: { signoffs: null } },
  "a failed read of the pull requests": { fail: /final-prs/ }, "the pull requests still loading": { hold: { on: /final-prs/, until: never } },
  "a tries answer with no list": { over: { ...IDLE, "/trainer/attempts": { ok: true } } },
  "flags on the meter": { over: { ...IDLE, "/trainer/burn": { ok: true, metered: true, learners: [{ id: id(5), cohort: "C-A", today: { usd: 0, n: 0, byFeature: {}, flags: { injection: 1 } }, trend: [] }], events: [] } } },
  "all cohorts on show, whose pull requests aren't read": { cohorts: [COHORT_A, COHORT_B], picked: "__all" },
};
for (const [why, how] of Object.entries(WORK)) test("AC-PANEL-KNOWN 1: with " + why + ", the panel does not say they haven't started", async () => {
  const page = await open({ ...UNUSED, ...how });
  await page.learner(5);
  assert.doesNotMatch(page.say("#dk-tab-overview"), /hasn’t started|No lesson opened/i);
  assert.doesNotMatch(page.say(".ld-who"), /Not started/);
  assert.equal(page.$$("#dk-wks .wkc").length, 2, "their weeks show instead");
  await page.tab("practice");
  if (!/lead|sign-off|pull request/.test(why)) assert.ok(!page.shown(page.$("#dk-none")));
});

test("AC-PANEL-KNOWN 1: with no client lead and nothing else anywhere, they still haven't started", async () => {
  const page = await open({ ...UNUSED, over: { ...IDLE, [LEAD]: GONE } });
  await page.learner(5);
  assert.match(page.say("#dk-wks"), /^Morgan hasn’t started yet/);
  assert.match(page.say(".ld-who"), /Not started/);
});

test("AC-PANEL-KNOWN 1: a tries answer with no list is a failed read, not an empty one", async () => {
  const page = await open({ over: { "/trainer/attempts": { ok: true } } });
  await page.learner(1);
  assert.match(page.say("#dk-tries"), /tries didn’t load/);
  assert.doesNotMatch(page.say("#dk-tries"), /No tries to show/);
});

const burnOf = (row, events = []) => ({ "/trainer/burn": { ok: true, metered: true, learners: row ? [{ id: id(1), name: "Avery Example", cohort: "C-A", today: METER.today, limit: 1, paused: null, trend: METER.trend, ...row }] : [], events } });
const tryOf = (n, at = "2026-12-23T15:00:00Z") => ({ type: "injection", at, date: at.slice(0, 10), learnerId: id(n), feature: "reading" });
for (const [when, over, seen] of [
  ["the day's count is above none and nothing is listed", burnOf({ today: { ...METER.today, flags: { injection: 2 } } }), /AI flags ?2 today ?2 injection tries today\./],
  ["the day's count is above what is listed", burnOf({ today: { ...METER.today, flags: { injection: 3 } } }, [tryOf(1)]), /AI flags ?3 today.*Injection try/],
  ["the meter has no row for them", burnOf(null), /None listed\. Older flags may not show here\./],
  ["the list is as long as it gets", burnOf({}, new Array(50).fill(tryOf(2))), /None listed\. Older flags may not show here\./],
  ["the answer has no list", burnOf({}, null), /None listed\. Older flags may not show here\./],
]) test("AC-PANEL-KNOWN 2: when " + when + ", the panel does not say No flags", async () => {
  const page = await open({ over });
  await page.learner(1);
  assert.match(page.say("#dk-ai"), seen);
  assert.doesNotMatch(page.say("#dk-ai"), /No flags/);
});

test("AC-PANEL-KNOWN 2: No flags is still said for a learner on the meter with none", async () => {
  const page = await open({ over: burnOf({ today: { ...METER.today, flags: { injection: 0 } } }, [tryOf(2)]) });
  await page.learner(1);
  assert.match(page.say("#dk-ai"), /No flags\./);
});

const posts = (page, at) => page.sent().filter(([p]) => p === at).length;
// A press that ignores the lock, as a second click in the same moment would.
const force = async (page, q) => { const b = page.$(q); if (b) b.dispatch("click", { target: b, currentTarget: b }); await page.settleAll(); };
const TRY = '[data-try-add="iv"]';

test("AC-PANEL-ONCE 3: a try being added is sent once through every redraw, and says so until it lands", async () => {
  const w = gate(), page = await open({ over: { "/trainer/attempts/grant": later(w, { ok: true, ...TRIES }) } });
  await page.learner(1);
  await page.tab("practice");
  await page.click(TRY);
  assert.ok(page.$(TRY).disabled);
  await page.limit();
  assert.ok(page.$(TRY).disabled, "still locked after the redraw");
  assert.ok(page.$('[data-try-add="sd"]').disabled, "each answer replaces both counts, so they go one at a time");
  assert.equal(page.say("#dk-tries-msg"), "Adding…");
  await force(page, TRY);
  assert.equal(posts(page, "/trainer/attempts/grant"), 1);
  w.free();
  await page.settleAll();
  assert.ok(!page.$(TRY).disabled, "live again");
  assert.match(page.say("#dk-tries-msg"), /^Added\. Avery Example has 1 AI interview try left today\.$/);
  await page.click(TRY);
  assert.equal(posts(page, "/trainer/attempts/grant"), 2, "a new press is a new try");
});

test("AC-PANEL-ONCE 3: a try pressed before their weeks land, or before the panel is reopened, is still sent once", async () => {
  const w = gate(), r = gate(), page = await open({ over: { "/trainer/attempts/grant": later(w, { ok: true, ...TRIES }), "/trainer/learner/progress": later(r, { ok: true, week: 3, weeks: WEEKS, ai: METER }) } });
  await page.learner(1);
  await page.tab("practice");
  await page.click(TRY);
  r.free();
  await page.settleAll();
  assert.ok(page.$(TRY).disabled);
  await page.shut();
  await page.learner(1);
  await page.tab("practice");
  assert.ok(page.$(TRY).disabled, "locked in the reopened panel too");
  await force(page, TRY);
  w.free();
  await page.settleAll();
  assert.equal(posts(page, "/trainer/attempts/grant"), 1);
  assert.ok(!page.$(TRY).disabled);
});

const PAUSED = { reason: "daily_cap", at: "2026-12-23T15:00:00Z" };
test("AC-PANEL-ONCE 3: unpause stays locked until the meter was read again, and is sent once", async () => {
  const w = gate(), r = gate();
  let slow = false, paused = PAUSED;
  const page = await open({ over: { "/trainer/learner/progress": { ok: true, week: 3, weeks: WEEKS, ai: { ...METER, paused: PAUSED } }, "/trainer/burn/unpause": later(w, { ok: true }), "/trainer/burn": async () => { if (slow) await r.until; return burnOf({ paused })["/trainer/burn"]; } } });
  await page.learner(1);
  await page.tab("practice");
  const UN = "#dk-ai [data-ai-unpause]";
  await page.unpause();
  await page.limit();
  assert.ok(page.$(UN).disabled, "through the limit's redraw");
  slow = true;
  paused = null;
  w.free();
  await page.settleAll();
  assert.ok(page.$(UN).disabled, "saved, but the panel still shows them paused");
  await force(page, UN);
  assert.equal(posts(page, "/trainer/burn/unpause"), 1);
  assert.equal(page.say("#dk-ai-msg"), "Unpaused. Their AI tools work again.");
  r.free();
  await page.settleAll();
  assert.ok(!page.$(UN), "then it is gone");
  assert.equal(page.say("#dk-ai-msg"), "Unpaused. Their AI tools work again.", "and the words stay");
});

test("AC-PANEL-ONCE 3: a meter read that began before the write is not taken for the one after it", async () => {
  const old = gate();
  let n = 0;
  const page = await open({ over: { "/trainer/learner/progress": { ok: true, week: 3, weeks: WEEKS, ai: { ...METER, paused: PAUSED } }, "/trainer/burn": async () => { const first = !n++; if (first) await old.until; return burnOf({ paused: first ? PAUSED : null })["/trainer/burn"]; } } });
  await page.learner(1);
  await page.tab("practice");
  await page.unpause();
  old.free();
  await page.settleAll();
  assert.ok(!page.$("#dk-ai [data-ai-unpause]"));
});

test("AC-PANEL-ONCE 3: Saved and the focus outlive the redraw after a limit change", async () => {
  const page = await open({ over: { "/trainer/burn/limit": { ok: true, limit: 0.5 } } });
  await page.learner(1);
  await page.tab("practice");
  await page.limit();
  assert.equal(page.say("#dk-ai-msg"), "Saved. Avery Example’s limit is $0.50 a day.");
  page.focusIs(page.$("#dk-ai [data-ai-limit]"), "on the button that was pressed");
  await page.click(TRY);
  page.focusIs(page.$(TRY), "and after a try");
  await page.shut();
  await page.learner(1);
  await page.tab("practice");
  assert.equal(page.say("#dk-ai-msg"), "", "a new look starts clean");
});

test("AC-PANEL-ONCE 3: a redraw leaves focus alone once they have moved on", async () => {
  const w = gate(), page = await open({ over: { "/trainer/burn/limit": later(w, { ok: true, limit: 0.5 }) } });
  await page.learner(1);
  await page.tab("practice");
  await page.limit();
  page.$("#dk-rep-b").focus();
  w.free();
  await page.settleAll();
  page.focusIs(page.$("#dk-rep-b"));
});

test("AC-PANEL-ONCE 3: tries read before one was added never replace the new count", async () => {
  const slow = gate(), more = { ok: true, kinds: TRIES.kinds.map((k) => ({ ...k, extra: 1, allowed: 4, left: k.left + 1 })) };
  let n = 0;
  const w = gate(), page = await open({ over: { "/trainer/attempts": async () => { if (n++) await slow.until; return { ok: true, ...TRIES }; }, "/trainer/attempts/grant": later(w, more) } });
  await page.learner(1);
  await page.tab("practice");
  await page.click(TRY);
  await page.wait(31000);
  await page.limit();
  w.free();
  await page.settleAll();
  slow.free();
  await page.settleAll();
  assert.match(page.say("#dk-tries"), /AI interview 2 of 4 used \(1 added\), 2 left/);
});

const weekOne = (over) => ({ cohorts: [{ ...COHORT_A, start: "2026-12-21" }], leadMore: { messageCounts: said(1, "learner") }, over });
test("AC-PANEL-ONCE 4: either ticket review locks both until the lead was read again", async () => {
  const w = gate(), page = await open(weekOne({ "/trainer/leads/review-tickets": later(w, { ok: true, ticketReviews: 2 }) }));
  page.doc.defaultView = page.window;
  await page.learner(1);
  await page.tab("practice");
  const both = () => ["Review tickets again", "Review the rest"].map((x) => page.button(x).disabled);
  await page.press(page.button("Review tickets again"));
  assert.deepEqual(both(), [true, true]);
  await page.press(page.button("Pause the lead"));
  assert.deepEqual(both(), [true, true], "after another write redrew the box");
  const b = page.button("Review the rest");
  b.dispatch("click", { target: b, currentTarget: b });
  await page.settleAll();
  assert.equal(posts(page, "/trainer/leads/review-tickets"), 1);
  w.free();
  await page.settleAll();
  assert.match(page.say("#dk-lead [role=status]"), /^2 verdicts saved\./);
  assert.deepEqual(both(), [false, false]);
});

const TWO_WAYS = {
  "Overrule": { other: "Keep the change", at: "/trainer/leads/scope-change/review", type: "tl-sc-" },
  "Keep the change": { other: "Overrule", at: "/trainer/leads/scope-change/review", type: "tl-sc-" },
  "Mark handled": { at: "/trainer/leads/escalation/close" },
  "Save the new decision": { at: "/trainer/leads/signoff/override", type: "tl-so-", tab: "practice" },
  "Pause the lead": { at: "/trainer/leads/pause", tab: "practice" },
};
for (const [word, how] of Object.entries(TWO_WAYS)) for (const end of ["lands", "fails"]) test("AC-PANEL-ONCE 5: after " + word + ", its buttons stay locked until the reload " + end, async () => {
  const w = gate(), r = gate();
  let slow = false;
  const page = await open({ escalations: [flag(4)], changes: [scope(4)], over: { [how.at]: later(w, { ok: true }), [LEAD]: async () => { if (slow) { await r.until; if (end === "fails") return { status: 500, body: { ok: false } }; } return leadOf({ escalations: [flag(4)], scopeChanges: [scope(4)], signoffs: [signoff] }); } } });
  await page.learner(4);
  if (how.tab) await page.tab(how.tab);
  page.$$("#dk-lead details").forEach((d) => d.setAttribute("open", ""));
  const note = () => { if (how.type) page.$("textarea[id^=" + how.type + "]").value = "A note"; };
  note();
  slow = true;
  await page.press(page.button(word));
  const names = [word, how.other].filter(Boolean), locked = () => names.every((x) => page.button(x).disabled);
  assert.ok(locked(), "while it saves");
  w.free();
  await page.settleAll();
  assert.ok(locked(), "and while the panel is read again");
  note();
  for (const x of names) { const b = page.button(x); b.dispatch("click", { target: b, currentTarget: b }); }
  await page.settleAll();
  assert.equal(posts(page, how.at), 1);
  r.free();
  await page.settleAll();
  slow = false;
  if (end === "fails") { await page.tab("overview"); await page.press(page.button("Try again reading their client lead")); if (how.tab) await page.tab(how.tab); page.$$("#dk-lead details").forEach((d) => d.setAttribute("open", "")); }
  assert.ok(names.every((x) => !page.button(x).disabled), "what the reload still shows open can be answered");
});

test("AC-PANEL-ONCE 5: a second write's reload keeps the first one's buttons locked until it lands", async () => {
  const r = gate();
  let n = 0;
  const lead = () => leadOf({ escalations: [flag(4)], scopeChanges: [scope(4)] });
  const page = await open({ escalations: [flag(4)], changes: [scope(4)], over: { [LEAD]: async () => { if (++n === 3) await r.until; if (n === 2) await new Promise((ok) => setTimeout(ok, 5)); return lead(); } } });
  await page.learner(4);
  page.button("Keep the change").click();
  await page.settle();
  page.button("Mark handled").click();
  await page.settleAll();
  assert.ok(page.button("Keep the change").disabled && page.button("Mark handled").disabled, "the panel still shows both as they were");
  r.free();
  await page.settleAll();
  assert.ok(!page.button("Keep the change").disabled && !page.button("Mark handled").disabled);
});

test("AC-PANEL-ONCE 5: closing and opening the learner again doesn't bring a button back while it saves", async () => {
  const w = gate(), changes = [scope(4)], page = await open({ changes, over: { "/trainer/leads/scope-change/review": async () => { await w.until; changes.length = 0; return { ok: true }; } } });
  await page.learner(4);
  await page.press(page.button("Keep the change"));
  await page.shut();
  await page.learner(4);
  assert.ok(page.button("Keep the change").disabled && page.button("Overrule").disabled);
  w.free();
  await page.settleAll();
  assert.ok(!page.button("Keep the change"), "the open panel shows the answer");
  assert.match(page.say("#dk-flags [role=status]"), /^Change kept\.$/);
  assert.equal(posts(page, "/trainer/leads/scope-change/review"), 1);
});

test("AC-PANEL-ONCE: a code, a revoke and a paid report pressed again in a reopened panel are sent once", async () => {
  for (const [at, q, tab] of [["/auth/reset", '[data-do="reissue"]', "access"], ["/auth/revoke", '[data-do="revoke"]', "access"], ["/trainer/report/generate", "[data-rep-gen]", ""]]) {
    const w = gate(), page = await open({ over: { [at]: later(w, { ok: true, code: "MADE-UP-CODE", report: { summary: "New." } }) } });
    const go = async () => { await page.learner(1); if (tab) await page.tab(tab); else await page.click("#dk-rep-b"); await page.click(q); };
    await go();
    await page.shut();
    await go();
    w.free();
    await page.settleAll();
    assert.equal(posts(page, at), 1, at);
    if (tab === "access" && at === "/auth/reset") assert.match(page.say("#dk-code-out"), /MADE-UP-CODE/, "and the open panel shows the one code");
  }
});

test("AC-PANEL-KNOWN 6: a rollback shows in the open panel: pace, weeks, days and what needs a look", async () => {
  const learners = CLASS.map((l) => ({ ...l }));
  const page = await open({ learners, over: { "/trainer/learner/rollback": () => { learners[0] = { ...learners[0], furthestDay: 2, daysCompleted: 2, furthestOpened: 2, dayPct: {}, interviewBest: 4 }; return { ok: true, from: 13, to: 2 }; } } });
  await page.learner(1);
  await page.tab("access");
  await page.click("[data-snap]");
  await page.tab("overview");
  assert.match(page.say(".ld-who"), /11 days behind/);
  assert.equal(page.$(".ld-pace").getAttribute("data-tone"), "degraded");
  assert.equal(page.week("Last week").Lessons, "0 of 5");
  assert.match(page.look().join(), /11 days behind/);
  assert.match(page.say("details.more"), /Days finished ?2 ?Furthest finished ?Week 1, Day 2/);
  assert.doesNotMatch(page.say("details.more"), /W3 D4/);
  await page.tab("practice");
  assert.match(page.say(".pr-g"), /AI interview ?4 best score/);
});

test("AC-PANEL-KNOWN 6: once they are a practice login, Overview follows the practice rules", async () => {
  const learners = CLASS.map((l) => ({ ...l, weeklyInterviewDone: false }));
  const page = await open({ learners, over: { "/trainer/login/role": () => { learners[2] = { ...learners[2], role: "practice" }; return { ok: true }; } } });
  await page.learner(4);
  assert.match(page.look().join(), /class days.*interview/);
  await page.tab("access");
  const role = page.$("#dk-role");
  role.value = "practice";
  role.dispatch("change", { target: role, currentTarget: role });
  await page.click('[data-do="role"]');
  await page.tab("overview");
  assert.deepEqual(page.look(), page.look().filter((w) => /Pull request/.test(w)));
  assert.ok(page.$(".ld-pace") === null, "no pace");
  assert.ok(!("AI interview" in page.week("This week")));
  await page.tab("practice");
  assert.doesNotMatch(page.say(".pr-g"), /This week’s/);
  assert.ok(!page.button("Add a try"));
});

test("AC-PANEL-KNOWN 6: a learner who left the roster stays as they were shown", async () => {
  const learners = CLASS.map((l) => ({ ...l }));
  const page = await open({ learners, over: { "/trainer/login/role": () => { learners.splice(0, 1); return { ok: true }; } } });
  await page.learner(1);
  const seen = [page.say(".ld-who"), page.say("#dk-tab-overview")];
  await page.tab("access");
  const role = page.$("#dk-role");
  role.value = "qc";
  role.dispatch("change", { target: role, currentTarget: role });
  await page.click('[data-do="role"]');
  assert.deepEqual([page.say(".ld-who"), page.say("#dk-tab-overview")], seen);
});

test("AC-PANEL-KNOWN 6: class dates that load on a second try give the open panel its pace and its weeks", async () => {
  const page = await open({ fail: /trainer\/cohorts$/ });
  await page.learner(1);
  assert.ok(page.$(".ld-pace") === null);
  page.state.fail = null;
  await page.window.FDETrainerDesk._test.state.bridge.reloadCohorts();
  await page.settleAll();
  assert.equal(page.say("#dk-look-note"), "");
  assert.match(page.say(".ld-who"), /On pace/);
  assert.equal(page.$$("#dk-wks .wkc").length, 2);
});

test("AC-PANEL-KNOWN 7: cohorts that didn't load are named, never taken for dates that aren't set", async () => {
  const page = await open({ fail: /trainer\/cohorts$/ });
  await page.learner(1);
  assert.match(page.say("#dk-look-note"), /^The class dates couldn’t be loaded, so there’s no pace to check\./);
  assert.doesNotMatch(page.say("#dk-learner"), /aren’t set/);
});

test("AC-PANEL-KNOWN 8: a flag the roster read after the panel did stays, with Try again", async () => {
  const escalations = [];
  const page = await open({ over: { [LEAD]: () => leadOf({ escalations: escalations.slice(1) }), "/trainer/leads/escalations": () => ({ ok: true, escalations }) } });
  await page.learner(2);
  assert.equal(page.say("#dk-look-note"), CLEAR);
  escalations.push(flag(2));
  await page.tab("practice");
  await page.press(page.button("Pause the lead"));
  await page.tab("overview");
  assert.match(page.look().join(), DISTRESS);
  assert.doesNotMatch(page.say(".look-c"), /Nothing needs a look/);
  assert.match(page.say("#dk-look-said"), DISTRESS);
  await page.press(page.button("Try again reading their client lead"));
  assert.deepEqual([page.look(), page.say("#dk-look-note")], [[], CLEAR], "the panel's newer list has none");
});

test("AC-PANEL-KNOWN 8: a flag drawn above with its buttons is not listed twice after a write", async () => {
  const page = await open({ escalations: [flag(2)], changes: [scope(2)] });
  await page.learner(2);
  await page.tab("practice");
  await page.press(page.button("Pause the lead"));
  await page.tab("overview");
  assert.ok(page.button("Mark handled") && page.button("Keep the change"));
  assert.deepEqual(page.look(), []);
});

test("AC-PANEL-KNOWN 8: a handled flag stays gone when the roster's next read of flags fails", async () => {
  const escalations = [flag(2)];
  const page = await open({ escalations, over: { "/trainer/leads/escalation/close": () => { escalations.length = 0; page.state.fail = /leads\/escalations/; return { ok: true }; } } });
  await page.learner(2);
  await page.press(page.button("Mark handled"));
  assert.deepEqual(page.look(), []);
});

const drop = () => { throw new Error("dropped"); };
test("AC-PANEL-DROPPED 9: a read whose connection drops is a failed read, not one that loads forever", async () => {
  const page = await open({ over: { "/trainer/learner/progress": drop, "/trainer/report": drop, "/trainer/learner/snapshots": drop } });
  await page.learner(1);
  assert.equal(page.week("This week").Tickets, "Couldn’t load");
  assert.match(page.say("#dk-weeks"), /Could not load their weeks \(no answer\)/);
  assert.match(page.say("#dk-rep"), /Couldn’t load their report \(no answer\)/);
  await page.tab("practice");
  assert.match(page.say("#dk-ai"), /AI use couldn’t be loaded/);
  await page.tab("access");
  assert.equal(page.say("#dk-sn-msg"), "Could not load saved points.");
});

const UNSURE = /couldn[’']t be confirmed.*[Cc]heck.*before you try again/;
const CLAIMS = /[Nn]othing (changed|was)|didn[’']t save|wasn’t added|Could not|Couldn’t (unpause|make|delete)/;
const DROPS = {
  hide: ['[data-do="hide"]', "/trainer/hide", "access"], revoke: ['[data-do="revoke"]', "/auth/revoke", "access"], role: ['[data-do="role"]', "/trainer/login/role", "access"],
  code: ['[data-do="reissue"]', "/auth/reset", "access"], rollback: ["[data-snap]", "/trainer/learner/rollback", "access"],
  limit: ["#dk-ai [data-ai-limit]", "/trainer/burn/limit", "practice"], unpause: ["#dk-ai [data-ai-unpause]", "/trainer/burn/unpause", "practice"], try: [TRY, "/trainer/attempts/grant", "practice"],
  report: ["[data-rep-gen]", "/trainer/report/generate", ""], pause: ["#dk-lead .tl-pause button", "/trainer/leads/pause", "practice"], flag: ["#dk-flags .row-acts button:last-child", "/trainer/leads/escalation/close", "overview"],
};
for (const [name, [button, at, tab]] of Object.entries(DROPS)) test("AC-PANEL-DROPPED 9: a " + name + " whose connection drops can't be confirmed, and its button works again", async () => {
  const page = await open({ escalations: [flag(1)], over: { [at]: drop, "/trainer/learner/progress": { ok: true, week: 3, weeks: WEEKS, ai: { ...METER, paused: PAUSED } }, ...(name === "unpause" ? burnOf({ paused: PAUSED }) : {}) } });
  await page.learner(1);
  if (tab) await page.tab(tab); else await page.click("#dk-rep-b");
  if (name === "role") { const pick = page.$("#dk-role"); pick.value = "qc"; pick.dispatch("change", { target: pick }); }
  if (page[name]) await page[name](); else await page.click(button);
  assert.equal(posts(page, at), 1, "sent once");
  const told = page.$$("#dk-learner [role=status]").filter(page.shown).map(words).join(" ") + (name === "report" ? page.say("#dk-rep") : "");
  assert.match(told, UNSURE);
  assert.doesNotMatch(told, CLAIMS);
  assert.ok(!page.$(button).disabled);
});

test("AC-PANEL-DROPPED 9: a delete whose connection drops doesn't say nothing was removed", async () => {
  const page = await open({ over: { "/trainer/learner/erase": (() => { let n = 0; return () => (n++ ? drop() : { ok: true, confirmId: "c2", phrase: "delete avery example", notBefore: 0, plan: { kv: 12 } }); })() } });
  await page.learner(1);
  await page.tab("access");
  await page.click("[data-erase]");
  const box = page.$("#dk-e-type");
  box.value = "delete avery example";
  box.dispatch("input", { target: box });
  page.$("#dk-e-form").dispatch("submit", { preventDefault() {} });
  await page.settleAll();
  assert.match(page.say("#dk-e-err"), UNSURE);
  assert.doesNotMatch(page.say("#dk-erase"), /Nothing was removed/);
});

test("AC-PANEL-DROPPED 9: an answer cut off before its words is not a refusal", async () => {
  const page = await open();
  const api = page.window.FDETrainerDesk._test.state.bridge.api, real = page.window.fetch;
  page.window.fetch = async () => ({ ok: true, status: 200, json: async () => { throw new Error("cut off"); } });
  const got = await api("/trainer/leads/pause", { method: "POST", body: "{}" });
  page.window.fetch = real;
  assert.deepEqual([got.ok, got.status], [false, 0]);
});

test("AC-PANEL-KNOWN 10: a scope-change read that failed leaves the bell item unread", async () => {
  const page = await open({ escalations: [flag(4)], fail: /leads\/scope-changes/, over: { "/trainer/notifications/markers": { ok: true, markers: [{ learnerId: id(4), notificationId: id("a") }] } } });
  await page.learner(4);
  await page.press(page.button("Mark handled"));
  assert.equal(posts(page, "/notifications/read"), 0);
  page.state.fail = null;
  await page.press(page.button("Mark handled"));
  assert.equal(posts(page, "/notifications/read"), 1, "read once it is known that none is open");
});

test("AC-PANEL-KNOWN 11: a pull request with no state draws, and is never all is well", async () => {
  const page = await open({ cohorts: [COHORT_A, COHORT_B], picked: "__all", weeks: WEEKS.map((w) => ({ ...w, pr: { number: 3, title: "x", url: "" } })) });
  await page.learner(1);
  assert.equal(page.week("This week")["Pull request"], "Status unknown #3");
  assert.equal(page.week("This week").Tickets, "1 of 3");
  assert.match(page.say("#dk-weeks"), /Status unknown #3/);
  assert.equal(page.say("#dk-look-note"), "Pull requests couldn’t be checked just now.");
});

test("AC-PANEL-KNOWN 11: a pull request whose status the page doesn't know is never all is well", async () => {
  const page = await open({ finals: [{ id: id(1), final: { state: "parked", number: 9 }, devPrs: 0 }] });
  await page.learner(1);
  assert.equal(page.week("This week")["Pull request"], "Status unknown #9");
  assert.equal(page.say("#dk-look-note"), "Pull requests couldn’t be checked just now.");
});

test("AC-PANEL-KNOWN 11: ticket counts that failed are named, and only an older service falls back to the lead's list", async () => {
  const tiles = async (more) => { const page = await open(more); await page.learner(1); return page.$$("#dk-lead .kv div").map(words).slice(2); };
  const off = ["Tickets reviewedCouldn’t load", "Signed offCouldn’t load"];
  assert.deepEqual(await tiles({ fail: /ticket-counts/ }), off);
  let n = 0;
  assert.deepEqual(await tiles({ over: { "/trainer/ticket-counts": () => (n++ ? drop() : { ok: true, learners: [] }) } }), off);
  assert.deepEqual(await tiles({ over: { "/trainer/ticket-counts": { ok: true } } }), off);
  assert.deepEqual(await tiles({ over: { "/trainer/ticket-counts": GONE }, leadMore: { items: [{ kind: "task", week: 3, status: "done" }] } }), ["Tickets sent1", "Signed off1 of 1"]);
  assert.deepEqual(await tiles({ over: { "/trainer/ticket-counts": GONE }, leadMore: { items: null } }), off);
});

test("AC-PANEL-ACCESS: each saved point is a day in words, and its button says which day it rolls back to", async () => {
  const page = await open();
  await page.learner(1);
  await page.tab("access");
  assert.equal(page.say("#dk-snaps li > b"), "End of Tue, Dec 22");
  assert.equal(page.say("#dk-snaps li > span"), "12 days done");
  assert.equal(page.say("[data-snap]"), "Roll back to end of Tue, Dec 22");
  assert.equal(page.$("[data-snap]").getAttribute("data-snap"), "2026-12-22", "the service still gets its own date");
  assert.deepEqual(page.$$(".ac-row h3").map(words), ["Can’t sign in?", "Role", "Remove access"]);
});

test("AC-PANEL-KNOWN 11: a refused Mark handled that lands under another learner leaves the flag on the roster", async () => {
  const w = gate(), page = await open({ escalations: [flag(4)], over: { "/trainer/leads/escalation/close": later(w, { status: 500, body: { ok: false } }) } });
  await page.learner(4);
  await page.press(page.button("Mark handled"));
  await page.shut();
  await page.learner(2);
  w.free();
  await page.settleAll();
  assert.match(page.say(".dk-nd"), /Riley Test ?A message may show distress/);
  await page.shut();
  await page.learner(4);
  assert.ok(!page.button("Mark handled").disabled);
});

test("AC-PANEL-KNOWN 11: counts and numbers are drawn as text", async () => {
  const x = "<img src=x onerror=1>", weeks = WEEKS.map((w) => ({ ...w, pr: { ...w.pr, number: x }, tickets: { total: x + "9", done: x, byKind: { task: x } }, ai: { n: x } }));
  for (const more of [{ cohorts: [COHORT_A, COHORT_B], picked: "__all" }, { finals: CLASS.map((l) => ({ id: l.id, final: { state: "open", number: x }, devPrs: 0 })) }]) {
    const page = await open({ weeks, ...more });
    await page.learner(1);
    assert.match(page.say("#dk-wks"), /<img src=x/);
    assert.equal(page.$$("#dk-learner #dk-tab-overview img").length, 0);
  }
});

test("AC-PANEL-KNOWN 12: a failed lead read can always be tried again, with one button", async () => {
  const count = (page) => page.$$("#dk-learner [data-lead-again]").filter(page.shown).length;
  const none = await open({ fail: /leads\/learner/ });
  await none.learner(2);
  assert.equal(count(none), 1);
  none.state.fail = null;
  await none.press(none.button("Try again reading their client lead"));
  assert.equal(count(none), 0);
  assert.equal(none.say("#dk-look-note"), CLEAR);
  none.focusIs(none.$("#dk-look-h"), "focus is not lost");
  const both = await open({ escalations: [flag(2)], changes: [scope(2)], fail: /leads\/learner/ });
  await both.learner(2);
  assert.equal(both.look().length, 2);
  assert.equal(count(both), 1, "one read answers both rows");
  const gone = await open({ over: { [LEAD]: GONE } });
  await gone.learner(2);
  assert.equal(count(gone), 0, "no lead is an answer");
});

test("AC-PANEL-ONCE: one roll back at a time, whichever point is pressed and however the panel is reopened", async () => {
  const w = gate(), points = [["2026-12-22", 12], ["2026-12-21", 11]].map(([snapshot, daysCompleted]) => ({ snapshot, kind: "daily", daysCompleted }));
  const page = await open({ over: { "/trainer/learner/snapshots": { ok: true, name: "Avery Example", daysCompleted: 13, snapshots: points }, "/trainer/learner/rollback": later(w, { ok: true, from: 13, to: 11 }) } });
  await page.learner(1);
  await page.tab("access");
  await page.click('[data-snap="2026-12-21"]');
  assert.ok(page.$$("[data-snap]").every((b) => b.disabled), "the other point waits too");
  await page.shut();
  await page.learner(1);
  await page.tab("access");
  await page.click('[data-snap="2026-12-22"]');
  assert.match(page.say("#dk-sn-msg"), /still saving/);
  assert.equal(posts(page, "/trainer/learner/rollback"), 1);
  w.free();
  await page.settleAll();
  await page.click('[data-snap="2026-12-22"]');
  assert.equal(posts(page, "/trainer/learner/rollback"), 2);
});

test("AC-PANEL-ONCE: another role can't be sent while the first is saving, and hiding twice is one request", async () => {
  const w = gate(), page = await open({ over: { "/trainer/login/role": later(w, { ok: true }), "/trainer/hide": later(w, { ok: true }) } });
  const role = async (to) => { const r = page.$("#dk-role"); r.value = to; r.dispatch("change", { target: r, currentTarget: r }); await page.click('[data-do="role"]'); };
  const go = async () => { await page.learner(1); await page.tab("access"); };
  await go();
  await role("qc");
  await page.click('[data-do="hide"]');
  await page.shut();
  await go();
  await role("practice");
  assert.match(page.say("#dk-tab-access"), /still saving/);
  await page.click('[data-do="hide"]');
  w.free();
  await page.settleAll();
  assert.deepEqual(page.sent().filter(([at]) => /role|hide/.test(at)).map(([, body]) => body), [{ id: id(1), role: "qc" }, { id: id(1), hidden: true }]);
});

test("AC-PANEL-KNOWN 11: a lead answer with no messages list doesn't count them as none", async () => {
  const page = await open({ leadMore: { messageCounts: undefined } });
  await page.learner(1);
  assert.deepEqual(page.$$("#dk-lead .kv div").map(words).slice(0, 2), ["Messages this weekCouldn’t load", "Emails this weekCouldn’t load"]);
});

test("AC-PANEL-DROPPED 9: cohort dates whose save drops can't be confirmed, and Save works again", async () => {
  const page = await open({ over: { "/trainer/cohort/schedule": drop } });
  await page.click("#dk-sched");
  page.$("#dk-s-form").dispatch("submit", { preventDefault() {} });
  await page.settleAll();
  assert.match(page.say("#dk-s-err"), UNSURE);
  assert.doesNotMatch(page.say("#dk-s-err"), CLAIMS);
  assert.ok(page.$("#dk-s-form button[type=submit]").getAttribute("aria-disabled") === null);
});

test("AC-PANEL-DROPPED 9: an unconfirmed limit or try is read again when the learner is reopened", async () => {
  const page = await open({ over: { "/trainer/burn/limit": drop, "/trainer/attempts/grant": drop } });
  await page.learner(1);
  await page.tab("practice");
  await page.limit();
  await page.click(TRY);
  const was = [page.reads("/trainer/attempts?"), page.reads("/trainer/burn?")];
  await page.shut();
  await page.learner(1);
  assert.deepEqual([page.reads("/trainer/attempts?"), page.reads("/trainer/burn?")], was.map((n) => n + 1));
});
