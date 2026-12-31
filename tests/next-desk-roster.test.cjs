"use strict";
// The trainer desk's bar and Roster on the real page scripts; the service is a stub. Names are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["trainer-ui.js", "trainer-leads.js", "trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "trainer-cohort.js", "trainer-desk.js"];
const SETUP = `window.URLSearchParams = function (q) { return new URL("https://desk.test/?" + String(q || "").replace(/^\\?/, "")).searchParams; };
`;
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const TODAY = "2026-12-23"; // Week 3, Day 3 of Cohort A; Dec 25 is a day off
const one = (n, name, furthestDay, more = {}) => ({ id: id(n), name, role: "learner", cohort: "C-A", furthestDay, furthestOpened: furthestDay, daysOpened: [], dayPct: {}, lastActive: TODAY, weeklyInterviewDone: false, ...more });
const CLASS = [
  one(1, "Avery Example", 13, { weeklyInterviewDone: true }),
  one(2, "Jordan Sample", 12, { furthestOpened: 14, daysOpened: ["w03d3", "w03d4"] }),
  one(3, "Casey Demo", 11),
  one(4, "Riley Test", 3, { lastActive: "2026-12-09" }),
  one(5, "Morgan Mock", 0, { lastActive: "" }),
  one(6, "Taylor Trial", 8),
];
const COHORT_A = { slug: "C-A", label: "Cohort A", start: "2026-12-07", holidays: ["2026-12-25"] };
const COHORT_B = { slug: "C-B", label: "Cohort B", start: "2026-12-21", holidays: ["2026-12-25"] };

async function open({ learners = CLASS, cohorts = [COHORT_A], today = TODAY, changes = [], escalations = [], finals = [], hidden = [], tickets = [], fail = null, failRoute = null, hold = null, holdOnly = null, owner = false, picked = "" } = {}) {
  const state = { fail, today, hold };
  const keep = picked ? `window.sessionStorage.setItem("fde-desk:cohort", ${JSON.stringify(picked)});\n` : "";
  const page = await openPage("next/trainer.html", {
    run: RUN, identity: { id: id(9), role: "trainer", name: "Trainer One" }, files: { "trainer-ui.js": SETUP + keep + require("node:fs").readFileSync(require("node:path").join(__dirname, "../assets/js/trainer-ui.js"), "utf8") }, now: Date.parse(today + "T17:00:00Z"),
    async answer(route) {
      const at = route.split("?")[0], co = (/cohort=([^&]+)/.exec(route) || [])[1], of = (list) => list.filter((x) => !co || learners.some((l) => l.id === x.id && l.cohort === co));
      if ((state.fail && state.fail.test(at)) || (failRoute && failRoute.test(route))) return { status: state.code || 500, body: { ok: false } };
      if (state.hold && (holdOnly || /^(?!.*cohorts)/).test(at)) await state.hold;
      return { ok: true, ...({
        "/trainer/cohorts": { cohorts }, "/auth/list": { you: { id: id(9), owner, cohorts: cohorts.map((c) => c.slug) }, logins: [], revoked: [] },
        "/trainer/overview": { today: state.today, cohort: co, learners: of(learners), counts: {} }, "/trainer/hidden": { hidden }, "/trainer/ticket-counts": { learners: of(tickets) },
        "/trainer/leads/scope-changes": { changes }, "/trainer/leads/escalations": { escalations }, "/trainer/notifications/markers": { markers: [] },
        "/trainer/final-prs": { week: Number((/week=(\d+)/.exec(route) || [])[1]), learners: of(finals) },
        "/trainer/leads/learner": { learner: { cohort: "C-A" }, escalations: escalations.filter((e) => route.includes(e.learner_id)), scopeChanges: changes.filter((c) => route.includes(c.learner_id)) },
      }[at] || {}) };
    },
  });
  page.state = state;
  page.settleAll = async () => { for (let i = 0; i < 40; i++) await page.settle(); };
  await page.settleAll();
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden);
  page.click = async (q) => { const n = page.$(q); assert.ok(page.shown(n) && !n.hasAttribute("disabled"), q + " is there to press"); n.focus(); n.click(); await page.settleAll(); };
  page.set = async (q, value) => { const n = page.$(q); n.value = value; n.dispatch("change", { currentTarget: n, target: n }); await page.settleAll(); };
  page.focused = (q, why) => assert.ok(page.doc.activeElement === page.$(q), why || "focus is on " + q);
  page.needs = () => page.$$(".dk-nd li").map(words);
  page.rows = () => page.$$("#ov-body .rname").map(words);
  page.asked = (part) => page.requests.filter((q) => q.url.includes(part)).length;
  page.note = () => words(page.$(".dk-nd"));
  page.need = (n) => page.$(`.dk-nd [data-open="${id(n)}"]`);
  page.tab = () => words(page.$("#dk-learner [role=tab][aria-selected=true]"));
  page.shut = async () => { page.$("#dk-learner [data-x]").click(); page.$("#dk-learner").dispatch("close"); await page.settleAll(); };
  page.tick = async (q) => { const n = page.$(q); n.checked = true; n.dispatch("change", { currentTarget: n, target: n }); await page.settleAll(); };
  page.day = (date) => page.$$(".dk-col").find((c) => words(c.querySelector(".dk-dh")).endsWith(date));
  page.on = (date) => [...page.day(date).querySelectorAll(".dk-lc")].map((c) => c.getAttribute("data-open")[0]);
  return page;
}

test("AC-DESK-SHELL: one h1 for screen readers, the tabs in the approved order, and the cohort's name with its two buttons", async () => {
  const page = await open();
  assert.deepEqual(page.$$("h1").map(words), ["Trainer desk"]);
  assert.ok(page.$("h1").classList.contains("vh"));
  assert.deepEqual(page.$$(".dk-bar [role=tab]").filter(page.shown).map(words), ["Roster", "Usage", "Working assumptions", "Logins"], "a trainer who is not an admin has no Admin tab");
  assert.deepEqual(["#dk-co", "#dk-sched", "#dk-banner"].map((q) => words(page.$(q))), ["Cohort A", "Configure cohort", "Announce"]);
  assert.ok(page.$("#dk-cohort") === null, "one cohort needs no picker");
  assert.equal(page.$$(".btn-primary").filter(page.shown).length, 0, "nothing on the Roster is solid");
});

test("AC-DESK-SHELL: each tab keeps its id and panel, and the bar stays on every one of them", async () => {
  const page = await open();
  for (const [tab, panel] of [["ai", "ai"], ["facts", "facts"], ["logins", "logins"], ["reports", "reports"]]) {
    await page.click("#tab-" + tab);
    assert.deepEqual(page.$$("[data-panel]").filter(page.shown).map((p) => p.dataset.panel), [panel]);
    assert.ok(page.shown(page.$("#dk-sched")), "Configure cohort on " + tab);
  }
});

test("AC-DESK-SHELL: several cohorts are one picker, and All cohorts puts Configure cohort and Announce away", async () => {
  const page = await open({ cohorts: [COHORT_A, COHORT_B], learners: CLASS.concat(one(7, "Robin Stub", 2, { cohort: "C-B" })) });
  assert.deepEqual(page.$$("#dk-cohort option").map(words), ["All cohorts", "Cohort A", "Cohort B"]);
  await page.set("#dk-cohort", "__all");
  assert.ok(page.$("#dk-sched") === null);
  assert.ok(page.$("#dk-banner") === null);
  assert.deepEqual(page.$$(".dk-boards .dk-wk-h").map(words), ["Cohort A, Week 3", "Cohort B, Week 1"]);
  assert.equal(page.$$(".dk-nd").length, 1, "one list for all of them");
  assert.ok(page.needs().some((w) => w.startsWith("Riley Test Cohort A")), "each name says its cohort");
});

test("AC-DESK-SHELL: while it loads the board and table show their shape, with the cohort's real days", async () => {
  let free;
  const page = await open({ hold: new Promise((resolve) => { free = resolve; }) });
  assert.ok(page.$(".dk-bd-scroll[aria-busy=true]"));
  assert.ok(page.day("Dec 23"), "the real dates are up");
  assert.equal(page.$$(".dk-lc").length, 0);
  assert.equal(page.$$("#ov-body tr").length, 8);
  assert.equal(words(page.$(".dk-nd .vh")), "Loading who needs you.");
  free();
  await page.settleAll();
  assert.ok(page.$("[aria-busy=true]") === null);
  assert.equal(page.rows().length, CLASS.length);
});

test("AC-DESK-SHELL: an error names what failed, and Try again asks the same question again", async () => {
  const page = await open({ fail: /overview/ });
  assert.match(words(page.$("[role=alert]")), /^The learners couldn’t be loaded\./);
  assert.ok(!page.shown(page.$("#ov-tbl")), "no empty table under it");
  assert.ok(page.$(".dk-nd") === null, "and no word on who needs help");
  const asked = () => page.requests.filter((r) => r.url.includes("/trainer/overview")).length, before = asked();
  page.state.fail = null;
  await page.click("[data-again]");
  assert.equal(asked(), before + 1);
  assert.ok(page.$("[role=alert]") === null);
  assert.equal(page.rows().length, CLASS.length);
});

test("AC-DESK-SHELL: when the cohorts fail the error says so, and Try again reads them first", async () => {
  const page = await open({ fail: /cohorts|overview/ });
  assert.match(words(page.$("[role=alert]")), /^The cohorts couldn’t be loaded\./);
  page.state.fail = null;
  await page.click("[data-again]");
  assert.equal(words(page.$("#dk-co")), "Cohort A");
  assert.equal(page.rows().length, CLASS.length);
});

test("AC-DESK-NEEDS: one list, worst first, with the main reason on the row and every reason in its label", async () => {
  const page = await open({
    escalations: [{ esc_id: "e1", learner_id: id(6), week: 3, status: "open", reason: "distress" }],
    changes: [{ change_id: "s1", learner_id: id(2), week: 3, status: "open", summary: "Add a channel" }],
    finals: [{ id: id(1), final: { state: "open", number: 7, late: false, otherMain: 0 }, devPrs: 1 }],
  });
  assert.equal(words(page.$("#dk-nd-h")), "6 need you");
  const list = page.needs();
  assert.deepEqual(list.map((w) => w.split(" ").slice(0, 2).join(" ")), ["Taylor Trial", "Morgan Mock", "Riley Test", "Jordan Sample", "Casey Demo", "Avery Example"]);
  assert.doesNotMatch(list[0], /days behind/, "the main reason only");
  assert.match(page.$(`.dk-nd [data-open="${id(6)}"]`).getAttribute("aria-label"), /days behind/, "the rest is in the label");
  assert.match(list[1], /Hasn’t started$/);
  assert.match(list[2], /Gone 10 class days, at W1 D3$/);
  assert.match(list[3], /Client scope changed$/);
  assert.match(list[4], /2 days behind, at W3 D1$/);
  assert.match(list[5], /Pull request to review$/);
});

test("AC-DESK-NEEDS: the circles and the list agree, and a pull request alone puts no mark on the board", async () => {
  const page = await open({ finals: [{ id: id(1), final: { state: "open", number: 7, late: false, otherMain: 0 }, devPrs: 1 }] });
  const listed = page.$$(".dk-nd [data-open]").map((b) => b.getAttribute("data-open")), marked = page.$$(".dk-lc[data-need]");
  assert.ok(marked.length > 0);
  marked.forEach((c) => assert.ok(listed.includes(c.getAttribute("data-open"))));
  marked.forEach((c) => assert.match(c.getAttribute("aria-label"), /needs you/));
  assert.equal(page.$(`.dk-lc[data-open="${id(1)}"]`).getAttribute("data-need"), null);
});

// Charles, Dec 28: "just have it so that their names are clickable like it is on the table below."
test("AC-DESK-NEEDS: pressing a name opens the learner panel the roster's own names open", async () => {
  const page = await open();
  const name = page.need(4), row = page.$$(".dk-nd li").find((li) => li.querySelector(`[data-open="${id(4)}"]`));
  assert.equal(name.localName, "button");
  assert.equal(name.className, page.$(`#ov-body [data-open="${id(4)}"]`).className, "the same control the table below draws");
  assert.equal(row.localName, "li", "the row itself is not a control");
  assert.doesNotMatch(words(row), /Open Riley|Last active/, "one reason, and no second way in");
  await page.click(`.dk-nd [data-open="${id(4)}"]`);
  assert.match(words(page.$("#dk-learner")), /Riley Test/);
});

test("AC-DESK-NEEDS: nobody waiting is said in words, and unread client leads are not taken for none", async () => {
  const fine = CLASS.map((l) => ({ ...l, furthestDay: 13, lastActive: TODAY }));
  assert.equal(words((await open({ learners: fine })).$("#dk-nd-h")), "No one needs you");
  assert.match(words((await open({ learners: fine, fail: /leads\// })).$(".dk-nd")), /couldn’t be checked just now/);
});

test("AC-DESK-NEEDS: a hidden learner is off the list, the board and the counts", async () => {
  const page = await open({ hidden: [id(4)] });
  assert.ok(!page.needs().some((w) => w.startsWith("Riley")));
  assert.equal(page.$$(`.dk-lc[data-open="${id(4)}"]`).length, 0);
  assert.match(words(page.$(".dk-sum")), /^1 of 5 AI interviews done/);
});

test("AC-DESK-BOARD: each learner is on the furthest day finished, today and the day off are marked in words", async () => {
  const page = await open();
  assert.deepEqual(["Dec 16", "Dec 21", "Dec 22", "Dec 23"].map(page.on), [["6"], ["3"], ["2"], ["1"]]);
  assert.ok(page.day("Dec 23").classList.contains("is-today"));
  assert.match(words(page.day("Dec 23")), /Week 3, Day 3: Today/);
  assert.match(words(page.day("Dec 25")), /^No class/);
  assert.equal(words(page.$(".dk-lc-x")), "+2");
  page.$$(".dk-lc").forEach((c) => assert.match(c.getAttribute("aria-label"), /, (Not started|Inactive \d+ class days|\d+ days behind|On pace|Ahead by \d+), /, "the pace is in words"));
  const level = await open({ learners: CLASS.map((l) => ({ ...l, furthestOpened: l.furthestDay })) });
  assert.equal(level.$$(".dk-lc-x").length, 0, "no +N when nobody opened ahead");
});

test("AC-DESK-BOARD: learners before the board are counted, and one press shows them", async () => {
  const page = await open();
  assert.match(words(page.$(".dk-far")), /^2 further back/);
  await page.click(".dk-far");
  assert.equal(words(page.$(".dk-wk-h")), "Week 2");
  assert.deepEqual(page.on("Dec 9"), ["4"]);
  assert.match(words(page.$(".dk-none")), /Morgan.*No day finished/);
  assert.match(words(page.$(".dk-far")), /^3 further on/);
});

test("AC-DESK-BOARD: the arrows move through past weeks with no request, stop at the current one, and keep focus", async () => {
  const page = await open(), before = page.requests.length;
  assert.equal(page.$('[data-go="1"]').hasAttribute("disabled"), true, "nothing after this week");
  await page.click('[data-go="-1"]');
  assert.equal(words(page.$(".dk-wk-h")), "Week 2");
  assert.equal(words(page.$("#dk-said")), "Showing Weeks 1 and 2.");
  assert.equal(page.$('[data-go="-1"]').hasAttribute("disabled"), true);
  page.focused('[data-go="1"]', "the pressed arrow is off now, so the other one has focus");
  await page.click('[data-go="1"]');
  assert.equal(words(page.$(".dk-wk-h")), "Week 3");
  assert.equal(page.requests.length, before);
});

test("AC-DESK-BOARD: on a day off the board marks that day, and a first week starts at Week 1", async () => {
  const off = await open({ today: "2026-12-25" });
  assert.ok(off.day("Dec 25").classList.contains("is-today"));
  assert.equal(off.$$(".is-today").length, 1);
  const first = await open({ today: "2026-12-08" });
  assert.equal(words(first.$(".dk-wk-h")), "Week 1");
  assert.equal(first.$$("[data-go]").filter((b) => !b.hasAttribute("disabled") && b.classList.contains("icon-btn")).length, 0);
});

test("AC-DESK-BOARD: the table's due day is the cohort's own, holiday weeks included", async () => {
  const page = await open({ cohorts: [{ ...COHORT_B, slug: "C-A", label: "Cohort 2480" }], learners: CLASS.slice(0, 1) });
  assert.match(words(page.$("#ov-body")), /Due Thursday/);
  assert.doesNotMatch(words(page.$("#ov-body")), /Due Friday/);
});

test("AC-DESK-FILTER: the filters sit behind one button; Escape closes them and gives focus back", async () => {
  const page = await open();
  assert.ok(!page.shown(page.$("#ovf-pace")));
  await page.click("#ov-flt");
  assert.ok(["#ovf-pace", "#ovf-act", "#ovf-iv", "#ovf-work", "#ovf-hid"].every((q) => page.shown(page.$(q))));
  assert.equal(page.$("#ov-flt").getAttribute("aria-expanded"), "true");
  page.$("#ovf-pace").focus();
  page.$("#ovf-pace").dispatch("keydown", { key: "Escape" });
  assert.ok(!page.shown(page.$("#ovf-pace")));
  page.focused("#ov-flt");
});

test("AC-DESK-FILTER: the button counts what is on, and one press clears it all", async () => {
  const page = await open({ tickets: [{ id: id(3), reviewed: 3, approved: 2, sentBack: 1 }] });
  assert.ok(!page.shown(page.$("#ov-clear")));
  await page.click("#ov-flt");
  await page.set("#ovf-pace", "behind");
  await page.set("#ovf-work", "back");
  assert.equal(words(page.$("#ov-flt")), "Filter, 2 on");
  assert.deepEqual(page.rows(), ["Casey Demo"]);
  assert.equal(words(page.$("#ov-count")), "Showing 1 of 6");
  await page.click("#ov-clear");
  assert.equal(words(page.$("#ov-flt")), "Filter");
  assert.ok(!page.shown(page.$("#ov-clear")));
  assert.equal(page.rows().length, 6);
  page.focused("#ov-flt", "Clear is gone, so its neighbour has focus");
});

test("AC-DESK-FILTER: the interview count shows who still owes one", async () => {
  const page = await open();
  assert.equal(words(page.$(".dk-sum")), "1 of 6 AI interviews done, show the 5 who still owe this week’s AI interview");
  await page.click(".dk-sum button");
  assert.equal(words(page.$("#ov-flt")), "Filter, 1 on");
  assert.equal(page.rows().length, 5);
  assert.ok(!page.rows().includes("Avery Example"));
});

const FINE = CLASS.map((l) => ({ ...l, furthestDay: 13, lastActive: TODAY, weeklyInterviewDone: true }));
const flag = (n, reason = "distress") => ({ esc_id: id("e"), learner_id: id(n), week: 3, status: "open", reason });
const scope = (n) => ({ change_id: id("c"), learner_id: id(n), week: 3, status: "open", summary: "Add a second intake channel" });
const pull = (n, more = {}) => ({ id: id(n), final: { state: "open", number: 7, late: false, otherMain: 0, ...more }, devPrs: 1 });
const ROBIN = one(7, "Robin Stub", 2, { cohort: "C-B" });
const TWO = { cohorts: [COHORT_A, COHORT_B], learners: CLASS.concat(ROBIN) };
const gate = () => { const g = {}; g.promise = new Promise((resolve) => { g.free = resolve; }); return g; };
const CLEAR = /No one needs you|nothing waiting/;

test("AC-DESK-NEEDS: one failed read is named, and the list never says nobody needs you", async () => {
  for (const [fail, said] of [[/leads\/escalations/, "Client lead flags couldn’t be checked just now."], [/leads\/scope/, "Scope changes couldn’t be checked just now."], [/final-prs/, "Pull requests couldn’t be checked just now."], [/leads\/(scope|esc)|final-prs/, "Client lead flags, scope changes and pull requests couldn’t be checked just now."]]) {
    const page = await open({ learners: FINE, fail });
    assert.ok(page.note().includes(said), page.note());
    assert.doesNotMatch(page.note(), CLEAR);
    const some = await open({ fail });
    assert.match(words(some.$("#dk-nd-h")), /^4 need you$/);
    assert.ok(some.note().includes(said), "said beside the people it did find");
  }
});

test("AC-DESK-NEEDS: one of the two weeks of pull requests failing is a failed check", async () => {
  assert.match((await open({ learners: FINE })).note(), CLEAR, "every read answered, so the list may say so");
  const half = await open({ learners: FINE, failRoute: /final-prs.*week=2/ });
  assert.match(half.note(), /Pull requests couldn’t be checked just now/);
  assert.doesNotMatch(half.note(), CLEAR);
});

test("AC-DESK-NEEDS: while a read is running the list says it is still checking", async () => {
  for (const holdOnly of [/leads\/scope/, /leads\/escalations/, /final-prs/]) {
    const g = gate(), page = await open({ learners: FINE, hold: g.promise, holdOnly });
    assert.match(page.note(), /Still checking/, String(holdOnly));
    assert.doesNotMatch(page.note(), CLEAR);
    g.free();
    await page.settleAll();
    assert.match(page.note(), CLEAR);
    assert.doesNotMatch(page.note(), /Still checking/);
  }
  const g = gate(), some = await open({ hold: g.promise, holdOnly: /leads/ });
  assert.equal(words(some.$("#dk-nd-h")), "4 need you");
  assert.match(some.note(), /Still checking/);
  g.free();
});

test("AC-DESK-NEEDS: All cohorts says pull requests aren't checked, and picking one loads its pull requests and tickets", async () => {
  const page = await open({ ...TWO, picked: "__all", finals: [pull(1)], tickets: [{ id: id(1), reviewed: 3, approved: 3, sentBack: 0 }] });
  assert.match(page.note(), /Pull requests aren’t checked for all cohorts at once\. Pick one cohort/);
  assert.equal(page.asked("final-prs") + page.asked("ticket-counts"), 0);
  await page.set("#dk-cohort", "C-A");
  assert.equal(page.asked("final-prs?cohort=C-A"), 2);
  assert.equal(page.asked("ticket-counts?cohort=C-A"), 1);
  assert.equal(page.asked("/trainer/overview"), 1, "the learners are here already");
  assert.ok(page.needs().some((w) => /Avery Example.*Pull request to review/.test(w)));
  assert.match(words(page.$("#ov-body")), /3 of 3/);
  assert.doesNotMatch(page.note(), /aren’t checked|Still checking/);
  const calm = await open({ ...TWO, learners: FINE.concat({ ...ROBIN, weeklyInterviewDone: true }), picked: "__all" });
  assert.doesNotMatch(calm.note(), CLEAR);
});

test("AC-DESK-NEEDS: one cohort with All cohorts remembered still loads its pull requests", async () => {
  const page = await open({ picked: "__all", finals: [pull(1)] });
  assert.equal(page.asked("final-prs?cohort=C-A"), 2);
  assert.ok(page.needs().some((w) => /pull request to review/i.test(w)));
});

test("AC-DESK-NEEDS: an answer for the cohort before is never read as this one's", async () => {
  const g = gate(), page = await open({ ...TWO, cohorts: [COHORT_A, { ...COHORT_B, start: COHORT_A.start }], finals: [pull(7)], hold: g.promise, holdOnly: /final-prs/ });
  assert.equal(page.$("#dk-cohort").querySelector("[selected]").getAttribute("value"), "C-A");
  page.state.hold = null;
  await page.set("#dk-cohort", "C-B");
  g.free();
  await page.settleAll();
  await page.click('[data-go="-1"]');
  assert.ok(page.$$(".dk-nd [data-open]").some((b) => /pull request to review/i.test(b.getAttribute("aria-label"))));
});

test("AC-DESK-SHELL: picking a cohort loads that cohort", async () => {
  const page = await open(TWO);
  assert.deepEqual(page.rows(), ["Robin Stub"], "it opens on the newest");
  await page.set("#dk-cohort", "C-A");
  assert.equal(page.asked("/trainer/overview?cohort=C-A"), 1);
  assert.equal(page.rows().length, 6);
  assert.equal(words(page.$(".dk-wk-h")), "Week 3");
});

test("AC-DESK-SHELL: when only the cohorts fail the page says so and Try again brings them", async () => {
  const page = await open({ fail: /cohorts/ });
  assert.match(words(page.$("[role=alert]")), /^The cohorts couldn’t be loaded\./);
  assert.doesNotMatch(words(page.$("#tr-app")), /No cohorts yet\. *Add|Add a cohort in Logins to see/);
  assert.equal(words(page.$(".dk-wk-h")), "Roster");
  page.state.fail = null;
  await page.click("[data-again]");
  assert.equal(words(page.$(".dk-wk-h")), "Week 3");
  assert.match(words((await open({ cohorts: [], learners: [] })).$("#dk-week")), /^No cohorts yet/, "none at all is not an error");
});

test("AC-DESK-SHELL: Try again keeps focus on the page, and a second press sends nothing", async () => {
  for (const fail of [/overview/, /cohorts/, /cohorts|overview/]) {
    const page = await open({ fail }), again = page.$("[data-again]"), before = page.requests.length, g = gate();
    page.state.fail = null;
    page.state.hold = g.promise;
    again.focus();
    again.click();
    again.click();
    await page.settleAll();
    const reads = page.requests.slice(before).map((q) => q.url);
    assert.equal(new Set(reads).size, reads.length, "each read once: " + reads);
    page.focused("#tr-desk", "while it loads");
    g.free();
    await page.settleAll();
    page.focused("#tr-desk", "and after");
    assert.ok(page.$("[role=alert]") === null);
  }
});

test("AC-DESK-SHELL: Configure cohort and Announce open their dialogs", async () => {
  const page = await open();
  await page.click("#dk-sched");
  assert.ok(page.$("#dk-sched-dlg").open);
  assert.match(words(page.$("#dk-sched-dlg h2")), /^Configure cohort$/);
  assert.match(words(page.$("#dk-s-sub")), /^Cohort A, \d+ learners$/);
  await page.click("#dk-banner");
  assert.ok(page.$("#dk-banner-dlg").open);
  assert.match(words(page.$("#dk-banner-dlg h2")), /^Announce to Cohort A$/);
});

test("AC-DESK-NEEDS: the first reason named decides what a row opens", async () => {
  const page = await open({ escalations: [flag(4, "other"), { ...flag(6), esc_id: id("f") }], changes: [scope(2)], finals: [pull(1)] });
  const opens = async (n) => { page.need(n).click(); await page.settleAll(); const at = page.tab(), hit = page.$("#tl-focus"); const seen = hit ? words(hit) : ""; await page.shut(); return [at, seen]; };
  assert.match(page.needs().find((w) => /^Riley/.test(w)), /^Riley Test Gone 10 class days, at/);
  assert.deepEqual(await opens(4), ["Overview", ""], "the days come first, so it does not land on the flag");
  const [tab, seen] = await opens(6);
  assert.equal(tab, "Overview");
  assert.match(seen, /A message may show distress/, "at the flag itself");
  assert.match((await opens(2))[1], /Add a second intake channel/);
  assert.equal((await opens(1))[0], "Client work");
  const near = await open({ learners: [one(8, "Alex Placeholder", 8, { lastActive: "2026-12-17" })], escalations: [flag(8, "other")] });
  const circle = near.$(`.dk-lc[data-open="${id(8)}"]`), row = near.need(8);
  assert.match(circle.getAttribute("data-tip"), /^Alex Placeholder: Gone 4 class days/, "the circle names the same reason first as the row");
  assert.match(near.needs().find((w) => /^Alex Placeholder/.test(w)), /^Alex Placeholder Gone 4 class days, at/);
  assert.equal(circle.getAttribute("data-focus"), row.getAttribute("data-focus"));
  assert.equal(circle.getAttribute("data-need"), "urgent");
});

test("AC-DESK-NEEDS: going to All cohorts leaves out the last cohort's pull requests, as the note says", async () => {
  const page = await open({ ...TWO, cohorts: [COHORT_A, { ...COHORT_B, start: COHORT_A.start }], finals: [pull(1)] });
  assert.ok(page.need(1) !== null);
  await page.set("#dk-cohort", "__all");
  assert.ok(page.need(1) === null);
  assert.match(page.note(), /Pull requests aren’t checked for all cohorts/);
});

test("AC-DESK-NEEDS: a lead read that fails later keeps the flags it found, and says it failed", async () => {
  const page = await open({ ...TWO, cohorts: [COHORT_A, { ...COHORT_B, start: COHORT_A.start }], escalations: [flag(6)] });
  page.state.fail = /leads\/escalations/;
  await page.wait(61000);
  await page.set("#dk-cohort", "C-B");
  await page.set("#dk-cohort", "C-A");
  assert.equal(page.asked("leads/escalations"), 2, "read again after a minute");
  assert.ok(page.needs().some((w) => /^Taylor Trial A message may show distress/.test(w)));
  assert.match(page.note(), /Client lead flags couldn’t be checked just now/);
});

test("AC-DESK-SHELL: when the pull request read fails, the older column keeps its marks", async () => {
  const page = await open({ fail: /final-prs/, learners: [one(1, "Avery Example", 13, { weekPrs: { 3: "open" } }), one(2, "Jordan Sample", 13, { weekPrs: { 3: "merged" } })] });
  const last = (n) => { const m = page.$(`#ov-body .rname[data-open="${id(n)}"]`).closest("tr").querySelectorAll(".dk-mk"); return m[m.length - 1].getAttribute("data-m"); };
  assert.deepEqual([last(1), last(2)], ["wait", "done"]);
});

test("AC-DESK-NEEDS: a hidden learner's open lead flag stays in the list, says so, and opens at the flag", async () => {
  const page = await open({ hidden: [id(6), id(4)], escalations: [flag(6)], changes: [scope(4)], finals: [pull(4)] });
  const row = page.needs().find((w) => /^Taylor/.test(w));
  assert.equal(row, "Taylor Trial A message may show distress, hidden from the desk", "the flag and no other reason");
  assert.ok(!page.needs().some((w) => /^Riley/.test(w)), "only lead flags bring a hidden learner back");
  assert.equal(page.$$(`.dk-lc[data-open="${id(6)}"]`).length, 0);
  assert.ok(!page.rows().includes("Taylor Trial"));
  assert.match(words(page.$(".dk-sum")), /^1 of 4 /);
  page.need(6).click();
  await page.settleAll();
  assert.equal(page.tab(), "Overview");
  assert.match(words(page.$("#tl-focus")), /A message may show distress/);
});

test("AC-DESK-NEEDS: a cohort whose learners are all hidden says so, and still lists an open flag", async () => {
  const hidden = CLASS.map((l) => l.id), page = await open({ hidden });
  assert.match(words(page.$(".dk-boards")), /^Everyone in this cohort is hidden\. To see them, open Filter and tick Show hidden learners\.$/);
  assert.doesNotMatch(words(page.$("#panel-reports")), /No learners in this cohort/);
  assert.match(words(page.$("#ov-msg")), /hidden/);
  assert.doesNotMatch(page.note(), /on pace/);
  assert.equal((await open({ hidden, escalations: [flag(6)] })).needs().length, 1);
  const all = await open({ ...TWO, picked: "__all", hidden, escalations: [flag(6)] });
  assert.match(words(all.$(".dk-boards")), /Everyone in Cohort A is hidden/);
  assert.ok(all.needs().some((w) => /^Taylor Trial Cohort A/.test(w)));
  assert.match(words((await open({ learners: [] })).$("#tr-desk")), /No learners in this cohort yet/);
});

test("AC-DESK-NEEDS: everything a circle says is in the list too, further-back learners included", async () => {
  const page = await open({ escalations: [flag(6), { ...flag(6, "other"), esc_id: id("f") }], changes: [scope(4), scope(2)] });
  const circles = page.$$(".dk-lc[data-need]");
  assert.ok(circles.length > 1);
  for (const c of circles) {
    const said = page.$(`.dk-nd [data-open="${c.getAttribute("data-open")}"]`).getAttribute("aria-label");
    c.getAttribute("data-tip").replace(/^[^:]+: /, "").split(". ").forEach((part) => assert.ok(said.toLowerCase().includes(part.replace(/\.$/, "").toLowerCase()), part + " | " + said));
  }
  assert.match(page.need(4).getAttribute("aria-label"), /Add a second intake channel/, "no circle on this board");
  assert.match(page.need(4).getAttribute("data-tip"), /Add a second intake channel/, "and on hover or focus");
  assert.match(page.need(6).getAttribute("aria-label"), /Client lead, week 3, 2 open/);
});

test("AC-DESK-BOARD: a client scope change is marked on the circle, in words too", async () => {
  const page = await open({ changes: [scope(1)] }), c = page.$(`.dk-lc[data-open="${id(1)}"]`);
  assert.equal(c.getAttribute("data-sc"), "1");
  assert.ok(c.querySelector(".dk-lc-nd") !== null, "a scope change needs someone, so it shows as the same mark");
  assert.match(c.getAttribute("aria-label"), /client scope changed/);
});

test("AC-DESK-BOARD: a weekend and the days after the program mark no class day as today", async () => {
  for (const today of ["2026-12-19", "2026-12-20", "2027-03-20", "2027-03-22"]) {
    const page = await open({ today });
    assert.equal(page.$$(".is-today").length, 0, today);
    assert.ok(!page.$$(".dk-dh").some((d) => /Today/.test(words(d))), today);
  }
});

test("AC-DESK-BOARD: a day off between two class weeks is marked as today", async () => {
  const page = await open({ today: "2026-12-21", cohorts: [{ ...COHORT_A, holidays: ["2026-12-21", "2026-12-22"] }] });
  assert.deepEqual(page.$$(".is-today").map((c) => words(c.querySelector(".dk-dh"))), ["Today, No classDec 21 to Dec 22"]);
  const week = page.$$(".dk-week");
  assert.ok(week[week.length - 1].contains(page.$(".is-today")));
});

test("AC-DESK-BOARD: back on the current week, the board follows the class into the next one", async () => {
  const page = await open(TWO);
  await page.set("#dk-cohort", "C-A");
  await page.click('[data-go="-1"]');
  await page.click('[data-go="1"]');
  page.state.today = "2026-12-29";
  await page.set("#dk-cohort", "C-B");
  await page.set("#dk-cohort", "C-A");
  assert.equal(words(page.$(".dk-wk-h")), "Week 4");
  assert.equal(page.$$(".is-today").length, 1);
});

test("AC-DESK-BOARD: after an arrow, focus stays in that cohort", async () => {
  const page = await open({ picked: "__all", today: "2026-12-30", cohorts: [COHORT_A, { ...COHORT_B, start: "2026-12-14" }], learners: TWO.learners });
  await page.click('[data-go="-1"][data-slug="C-B"]');
  assert.ok(page.$('[data-go="-1"][data-slug="C-B"]').hasAttribute("disabled"));
  page.focused('[data-go="1"][data-slug="C-B"]');
});

test("AC-DESK-FILTER: under All cohorts the interview count and its list are the same people", async () => {
  const page = await open({ picked: "__all", cohorts: [COHORT_A, { ...COHORT_B, start: "2027-01-11" }], learners: CLASS.concat(ROBIN, one(8, "Sam Stub", 0, { cohort: "C-B" })) });
  assert.match(words(page.$(".dk-sum")), /^1 of 6 AI interviews done, show the 5 who/);
  await page.click(".dk-sum button");
  assert.equal(page.rows().length, 5);
  assert.ok(!page.rows().some((n) => /Stub/.test(n)));
  page.focused("#ov-part", "at the list it opened");
  const early = await open({ picked: "__all", ...TWO, cohorts: [COHORT_A, { ...COHORT_B, start: "2026-12-23" }] });
  const n = Number(/show the (\d+)/.exec(words(early.$(".dk-sum")))[1]);
  await early.click(".dk-sum button");
  assert.equal(early.rows().length, n);
});

test("AC-DESK-FILTER: a redraw while the interview count has focus gives focus to its new button", async () => {
  const g = gate(), page = await open({ hold: g.promise, holdOnly: /leads/ });
  page.$(".dk-sum button").focus();
  g.free();
  await page.settleAll();
  page.focused(".dk-sum button");
});

test("AC-DESK-NEEDS: closing the panel returns to what opened it, or to the Roster when that is gone", async () => {
  const page = await open(), circle = `.dk-lc[data-open="${id(6)}"]`, press = async (q) => { await page.click(q); };
  const hide = async () => { page.$("#dk-learner [data-do=hide]").click(); await page.settleAll(); };
  const redrawn = async (q) => { await press(q); await hide(); await hide(); await page.shut(); page.focused(q); };
  await redrawn(circle);
  await redrawn(`.dk-nd [data-open="${id(6)}"]`);
  await redrawn(`#ov-body .rname[data-open="${id(6)}"]`);
  await press(circle);
  await hide();
  await page.shut();
  assert.ok(page.doc.activeElement.isConnected);
  page.focused("#tr-desk");
});

test("AC-DESK-SHELL: a late pull request that is still open is marked as waiting, a merged one as done", async () => {
  const page = await open({ finals: [pull(1, { late: true }), pull(2, { late: true, state: "merged" }), pull(3)] });
  const markOf = (n) => { const m = page.$(`#ov-body .fp-cell[data-open="${id(n)}"]`).parentNode.querySelector(".dk-mk"); return m && m.getAttribute("data-m"); };
  assert.deepEqual([1, 2, 3].map(markOf), ["wait", "done", "wait"]);
  assert.ok(page.needs().some((w) => /Avery.*Pull request to review/.test(w)));
});

test("AC-DESK-FILTER: Show hidden learners counts, and Clear unticks it", async () => {
  const page = await open({ hidden: [id(4)] });
  assert.equal(page.rows().length, 5);
  await page.click("#ov-flt");
  await page.tick("#ovf-hid");
  assert.equal(words(page.$("#ov-flt")), "Filter, 1 on");
  assert.equal(page.rows().length, 6);
  await page.click("#ov-clear");
  assert.equal(page.$("#ovf-hid").checked, false);
  assert.equal(page.rows().length, 5);
});

test("AC-DESK-FILTER: pressing outside closes it, pressing inside doesn't", async () => {
  const page = await open();
  await page.click("#ov-flt");
  const press = (q) => page.doc.dispatch("click", { target: page.$(q) });
  press("#ovf-pace");
  assert.ok(page.shown(page.$("#ov-pop")));
  press("#tr-desk");
  assert.ok(!page.shown(page.$("#ov-pop")));
  assert.equal(page.$("#ov-flt").getAttribute("aria-expanded"), "false");
});

test("AC-ROSTER-NEED: a long list comes in pages, with no request, and a new cohort starts on the first one", async () => {
  const late = Array.from({ length: 9 }, (_, i) => one(i, "Late Learner " + (i + 1), 2, { lastActive: "2026-12-10" }));
  const page = await open({ cohorts: [COHORT_A, COHORT_B], learners: late.concat(one(12, "Robin Stub", 2, { cohort: "C-B" })) });
  await page.set("#dk-cohort", "C-A");
  assert.equal(words(page.$("#dk-nd-h")), "9 need you");
  assert.equal(words(page.$(".dk-nd .pg")), "1 to 8 of 9");
  const first = page.needs(), asked = page.requests.length;
  await page.click('.dk-nd [data-pg="1"]');
  assert.equal(words(page.$(".dk-nd .pg")), "9 to 9 of 9");
  assert.equal(new Set([...first, ...page.needs()]).size, 9, "every learner is on one page, once");
  page.focused('.dk-nd [data-pg="1"]', "the focus stays on the button");
  assert.equal(page.requests.length, asked);
  await page.click(".dk-nd [data-open]");
  assert.ok(page.$("#dk-learner").hasAttribute("open"), "a name on a later page still opens its learner");
  await page.shut();
  await page.set("#dk-cohort", "__all");
  assert.match(words(page.$(".dk-nd .pg")), /^1 to 8 of/);
});

// Dec 28: the list had 44px rows on a mouse and the chart a fixed height, so half the top row was blank.
test("AC-ROSTER-NEED: the top row is only as tall as its content, and a long list comes in pages", () => {
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "../next/trainer.css"), "utf8");
  const rule = (name) => (css.match(new RegExp("^ *" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\{([^}]*)\\}", "m")) || [])[1] || "";
  assert.match(rule(".dk-nd-r"), /min-height: 28px;/, "list rows sit close on a mouse");
  assert.match(css, /@media \(pointer: coarse\) \{ \.dk-nd-r \{ min-height: 44px; \}/, "and stay finger sized on touch");
  assert.match(rule(".dk-boards > .dk-bd-scroll"), /display: grid;/);
  assert.doesNotMatch(rule(".dk-boards > .dk-bd-scroll"), /height/, "the chart has no height of its own");
  assert.doesNotMatch(css, /\.dk-nd[^{]*\{[^}]*(overflow-y|position: sticky)/, "a long list has pages, so nothing scrolls inside the block");
});
