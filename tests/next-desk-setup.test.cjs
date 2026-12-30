"use strict";
process.env.TZ = "America/New_York";
// Configure cohort, New cohort and Edit cohorts on the real page scripts; the service is a stub. Names are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["trainer-ui.js", "trainer-leads.js", "trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "trainer-cohort.js", "trainer-desk.js"];
const SETUP = `window.URLSearchParams = function (q) { return new URL("https://desk.test/?" + String(q || "").replace(/^\\?/, "")).searchParams; };\n`;
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const TODAY = "2026-12-23"; // Week 3, Day 3 of Cohort A
const ZOOM = "https://example.zoom.us/j/1";
const A = { slug: "C-A", label: "Cohort A", start: "2026-12-07", holidays: ["2026-12-25", "2027-01-01"], zoom: ZOOM };
const B = { slug: "C-B", label: "Cohort B", start: "2027-01-11", holidays: [] };
const SCHEDULE = "/trainer/cohort/schedule", ADD = "/trainer/cohort/add";
const drop = () => { throw new Error("dropped"); };
const refuse = (status, error) => () => ({ status, body: { ok: false, error } });
const UNSURE = /couldn’t be confirmed/, CLAIMS = /Nothing changed|not saved/;

async function open({ cohorts = [A, B], owner = true, over = {}, counts = { "C-A": 6 }, today = TODAY, serverToday = today, now = Date.parse(today + "T17:00:00Z") } = {}) {
  const live = { over, cohorts: structuredClone(cohorts) };
  const page = await openPage("next/trainer.html", {
    run: RUN, identity: { id: id(9), role: "trainer", name: "Trainer One" }, now,
    files: { "trainer-ui.js": SETUP + fs.readFileSync(path.join(__dirname, "../assets/js/trainer-ui.js"), "utf8") },
    async answer(route, init) {
      const at = route.split("?")[0], body = init.body ? JSON.parse(init.body) : null;
      if (live.over[at]) return live.over[at](body);
      return { ok: true, ...({
        "/trainer/cohorts": { cohorts: structuredClone(live.cohorts) }, "/auth/list": { you: { id: id(9), owner, cohorts: ["C-A", "C-B"] }, logins: [], revoked: [] },
        "/trainer/overview": { today: serverToday, learners: [{ id: id(1), name: "Avery Example", role: "learner", cohort: "C-A", furthestDay: 12, furthestOpened: 12, daysOpened: [], dayPct: {}, lastActive: today }], counts },
        "/trainer/hidden": { hidden: [] }, "/trainer/ticket-counts": { learners: [] }, "/trainer/final-prs": { week: 3, learners: [] },
        "/trainer/leads/scope-changes": { changes: [] }, "/trainer/leads/escalations": { escalations: [] }, "/trainer/notifications/markers": { markers: [] },
        [ADD]: { cohort: { slug: "C-" + (body && body.cohort), label: "Cohort " + (body && body.cohort) } }, [SCHEDULE]: {},
      }[at] || {}) };
    },
  });
  page.live = live;
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  // A browser fires "close" once a dialog has closed; the page model leaves that to the test.
  let up = [];
  page.closed = () => { const now = page.$$("dialog").filter((d) => d.open), gone = up.filter((d) => !d.open); up = now; gone.forEach((d) => d.dispatch("close")); if (gone.length) page.closed(); };
  page.settleAll = async () => { for (let i = 0; i < 30; i++) await page.settle(); page.closed(); };
  await page.settleAll();
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden);
  page.click = async (q, more = {}) => { const n = page.$(q); assert.ok(page.shown(n) && !n.disabled && !n.hasAttribute("disabled"), q + " is there to press"); n.focus(); n.dispatch("click", more); await page.settleAll(); };
  page.fill = async (q, value) => { const n = page.$(q); n.focus(); n.value = value; n.dispatch("input"); n.dispatch("change"); await page.settleAll(); };
  page.tick = async (q, on = true) => { const n = page.$(q); assert.ok(page.shown(n), q + " is there to tick"); n.checked = on; n.dispatch("change"); await page.settleAll(); };
  page.key = async (key, more = {}) => { const e = { key, prevented: false, preventDefault() { e.prevented = true; }, ...more }; page.doc.activeElement.dispatch("keydown", e); await page.settleAll(); };
  page.escape = async (q = "#dk-sched-dlg") => { let stop = false; page.$(q).dispatch("cancel", { preventDefault() { stop = true; } }); if (!stop) page.$(q).close(); await page.settleAll(); };
  page.save = async () => { page.$("#dk-s-form").dispatch("submit", { preventDefault() {} }); await page.settleAll(); };
  page.say = (q) => words(page.$(q));
  page.sent = () => page.requests.filter((q) => /\/trainer\/cohort\//.test(q.url)).map((q) => [new URL(q.url).pathname, JSON.parse(q.init.body)]);
  page.day = (s) => page.$(`#dk-sched-dlg [data-d="${s}"]`);
  page.press = (s, more) => page.click(`#dk-sched-dlg [data-d="${s}"]`, more);
  page.kind = (k) => page.click(`#dk-sched-dlg [data-t="${k}"]`);
  page.month = (m) => page.click(`#dk-sched-dlg [data-m="${m}"]`);
  page.picked = () => page.$$('#dk-sched-dlg td[aria-selected="true"] [data-d]').map((b) => b.getAttribute("data-d"));
  page.at = (q, why) => assert.ok(page.doc.activeElement === page.$(q), why || "focus is on " + q);
  page.states = () => page.$$("#dk-sched-dlg [data-st]").map(words);
  page.up = () => page.$$("dialog").filter((d) => d.open).map((d) => d.id);
  page.x = () => page.click('#dk-sched-dlg [aria-label="Close"]');
  // Closes, answering the question if it is asked.
  page.leave = async () => { await page.x(); if (page.up().includes("dk-sched-dlg")) await page.click("[data-drop]"); };
  page.box = (q) => page.$(q).getAttribute("value"); // what a box holds as the pop-up opens
  page.list = async () => { await page.click("#tab-logins"); await page.click('[data-lg-open="lg-cohorts"]'); };
  page.fresh = async () => { await page.list(); await page.click("#c-new"); };
  page.filled = async (num = "1234") => { await page.fresh(); await page.fill("#dk-num", num); await page.fill("#dk-start", "2027-01-04"); await page.tick("#dk-none"); };
  return page;
}
const config = async (more) => { const page = await open(more); await page.click("#dk-sched"); return page; };
const only = (c) => ({ cohorts: [{ ...A, ...c }] });
function gate() { let free; const wait = new Promise((r) => { free = r; }); return { wait, free }; }

/* ---- AC-SETUP-ENTRIES ---- */
test("AC-SETUP-ENTRIES: three entries and the days off each say in words whether they're filled in", async () => {
  const page = await config();
  assert.deepEqual(page.$$("#dk-sched-dlg .dk-cf-e .dk-cf-l").map((l) => words(l.children[0])), ["Cohort number", "First class day", "Class Zoom link"]);
  assert.deepEqual(page.states(), ["Filled in", "Filled in", "Filled in", "2 marked"]);
  assert.ok(page.$$("#dk-sched-dlg [data-st]").every((s) => s.querySelector("svg")), "each has an icon beside its words");
  assert.equal(page.say("#dk-s-sub"), "Cohort A, 6 learners");
  assert.equal(page.say("#dk-off-h"), "Days off");
  assert.equal(page.say("#dk-s-line"), "The last class day stays Tue, Feb 16.");
  await page.fill("#dk-zoom", "");
  assert.equal(page.states()[2], "Optional");
  assert.match(page.say("#dk-zoom-h"), /Join class button\. Empty hides it/);
  await page.fill("#dk-zoom", "http://zoom.us/j/1");
  assert.equal(page.states()[2], "Check the link");
  assert.equal(page.say("#dk-s-line"), "Before you save: Zoom link.");
});

test("AC-SETUP-ENTRIES: an existing cohort's number is words, for owners too, and nothing else can be picked", async () => {
  for (const owner of [true, false]) {
    const page = await config({ owner });
    assert.equal(page.$("#dk-num").localName, "p");
    assert.equal(page.say("#dk-num"), "Cohort A");
    assert.doesNotMatch(page.say("#dk-sched-dlg"), /QC|Portfolio|Meeting|Special dates|Time\b/i);
    assert.deepEqual(page.$$("#dk-sched-dlg [data-t]").map(words), ["No class"], "no Class day mark, and no timed marks without an events list (Charles, Dec 28)");
    assert.equal(page.$$("#dk-sched-dlg input").length, 4, "start, Zoom, the tick and typed dates");
    assert.ok(!page.shown(page.$("#dk-none")), "the reminder tick is for new cohorts");
  }
});

test("AC-SETUP-ENTRIES: with no days off an existing cohort is complete; with no first day the calendar waits", async () => {
  const bare = await config(only({ holidays: [] }));
  assert.equal(bare.states()[3], "None marked");
  await bare.save();
  assert.deepEqual(bare.sent(), [[SCHEDULE, { cohort: "C-A", holidays: [], start: "2026-12-07" }]]);

  const page = await config(only({ start: "", zoom: "", holidays: ["2027-01-01"] }));
  assert.equal(page.states()[1], "Needs an entry");
  assert.ok(page.shown(page.$(".dk-cf-first")) && !page.shown(page.$(".dk-cf-cols")));
  assert.match(page.say(".dk-cf-first"), /^Pick the first class day first\./);
  assert.match(page.say("#dk-left"), /1 day off is marked: Jan 1/);
  assert.match(page.say("#dk-s-line"), /first class day is still missing/);
  await page.fill("#dk-start", "2026-12-28");
  assert.ok(!page.shown(page.$(".dk-cf-first")) && page.shown(page.$(".dk-cf-cols")), "the calendar opens once the day is in");
  assert.equal(page.states()[1], "Filled in");
  assert.match(page.say("#dk-s-line"), /^The last class day will be /);
});

test("AC-SETUP-ENTRIES: a year still being typed doesn't close the calendar until focus leaves", async () => {
  const page = await config();
  await page.fill("#dk-start", "0002-12-07");
  assert.ok(page.shown(page.$(".dk-cf-cols")));
  assert.equal(page.states()[1], "Needs an entry");
  page.$("#dk-start").dispatch("focusout");
  assert.ok(!page.shown(page.$(".dk-cf-cols")));
  await page.save();
  assert.equal(page.say("#dk-start-x"), "Pick a valid first class day.");
  page.at("#dk-start");
  assert.deepEqual(page.sent(), []);
});

/* ---- AC-SETUP-CALENDAR ---- */
test("AC-SETUP-CALENDAR: one month, Monday first, with marked counts, weeks, today, due days and plain weekends", async () => {
  const page = await config();
  assert.deepEqual(page.$$("#dk-sched-dlg [data-m]").map(words), ["December1 marked", "January1 marked", "FebruaryNone marked"]);
  assert.deepEqual(page.$$("#dk-sched-dlg th").map(words), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  assert.ok(page.$$("#dk-sched-dlg [data-d]").every((b) => b.getAttribute("data-d").startsWith("2026-12") && b.closest("td").parentNode.children.indexOf(b.closest("td")) < 5), "no weekend can be pressed");
  assert.equal(page.day("2026-12-04"), null, "a weekday before the first class day is plain");
  const say = (s) => page.day(s).getAttribute("aria-label");
  assert.equal(say("2026-12-23"), "Wednesday, Dec 23. Week 3, Day 3, today");
  assert.equal(say("2026-12-11"), "Friday, Dec 11. Week 1, Day 5, pull request due at noon, passed");
  assert.equal(say("2026-12-25"), "Friday, Dec 25. No class, pull request due at noon");
  assert.deepEqual(page.$$("#dk-sched-dlg .dk-cf-w").map(words), ["Week 1", "Week 2", "Week 3", "Week 4"]);
  assert.equal(words(page.day("2026-12-29")), "29Week 4", "after the day off, Week 4 starts on Tuesday");
  await page.month("2027-01");
  assert.match(page.$("#dk-sched-dlg table").getAttribute("aria-label"), /January 2027/);
  assert.equal(say("2027-01-01"), "Friday, Jan 1. No class, pull request due at noon");
  page.at('[data-m="2027-01"]');
});

test("AC-SETUP-CALENDAR: the due day comes from the desk's own rule, cohort by cohort", async () => {
  const page = await config({ cohorts: [{ slug: "C-2480", label: "2480", start: "2026-12-07", holidays: [] }] });
  assert.match(page.day("2026-12-24").getAttribute("aria-label"), /pull request due at noon/);
  assert.doesNotMatch(page.day("2026-12-25").getAttribute("aria-label"), /pull request/);
});

test("AC-SETUP-CALENDAR: a day off says what it moves, and turning it back undoes that", async () => {
  const page = await config();
  await page.press("2026-12-30");
  assert.equal(page.say(".dk-cf-now"), "Wednesday, Dec 30Week 4, Day 2");
  await page.kind("off");
  assert.equal(page.say(".dk-cf-r"), "Lessons after it move one class day later.");
  assert.equal(page.say("#dk-s-line"), "The last class day moves from Tue, Feb 16 to Wed, Feb 17.");
  assert.equal(page.states()[3], "3 marked");
  assert.equal(words(page.$('#dk-sched-dlg [data-m="2026-12"] span')), "2 marked");
  assert.equal(page.$('#dk-sched-dlg [data-t="off"]').getAttribute("aria-pressed"), "true");
  await page.kind("off");
  assert.equal(page.say("#dk-s-line"), "The last class day stays Tue, Feb 16.");
  await page.month("2027-01");
  await page.press("2027-01-22");
  await page.kind("off");
  assert.match(page.say(".dk-cf-r"), /The pull request is still due that day at noon\.$/);
});

test("AC-SETUP-CALENDAR: passed days and today are shown but can't change", async () => {
  const page = await config(only({ holidays: ["2026-12-10", "2026-12-25"] }));
  await page.press("2026-12-10");
  assert.equal(page.say(".dk-cf-r"), "This day has passed, so it can’t change.");
  assert.ok(page.$$("#dk-sched-dlg [data-t]").every((b) => b.disabled));
  await page.press("2026-12-23");
  assert.equal(page.say(".dk-cf-r"), "Only days after today can change.");
  page.$('#dk-sched-dlg [data-t="off"]').click();
  await page.press("2026-12-22", { shiftKey: false });
  await page.press("2026-12-29", { shiftKey: true });
  assert.deepEqual(page.picked(), ["2026-12-24", "2026-12-25", "2026-12-28", "2026-12-29"], "a range leaves out what can't change");
  await page.kind("off");
  await page.save();
  assert.deepEqual(page.sent()[0][1].holidays, ["2026-12-10", "2026-12-24", "2026-12-25", "2026-12-28", "2026-12-29"], "saved past days go back as they were");
});

test("AC-SETUP-CALENDAR: Shift, a drag, Pick several and the command key each pick more than one day", async () => {
  const page = await config();
  await page.month("2027-01");
  await page.press("2027-01-14");
  await page.press("2027-01-18", { shiftKey: true });
  assert.deepEqual(page.picked(), ["2027-01-14", "2027-01-15", "2027-01-18"], "weekends are skipped");
  assert.equal(page.say(".dk-cf-now"), "3 days pickedJan 14 to Jan 18");
  await page.press("2027-01-05");
  assert.deepEqual(page.picked(), ["2027-01-05"]);
  await page.press("2027-01-07", { ctrlKey: true });
  await page.press("2027-01-12", { metaKey: true });
  assert.deepEqual(page.picked(), ["2027-01-05", "2027-01-07", "2027-01-12"]);
  await page.press("2027-01-07", { ctrlKey: true });
  assert.equal(page.say(".dk-cf-now"), "2 days pickedJan 5, Jan 12");

  page.day("2027-01-19").dispatch("pointerdown", { pointerType: "mouse" });
  page.day("2027-01-21").dispatch("pointerover", { buttons: 1 });
  page.day("2027-01-21").dispatch("click", { detail: 1 });
  assert.deepEqual(page.picked(), ["2027-01-19", "2027-01-20", "2027-01-21"], "the click that ends a drag keeps it");
  await page.press("2027-01-25", { detail: 1 });
  assert.deepEqual(page.picked(), ["2027-01-25"]);
  page.day("2027-01-26").dispatch("pointerdown", { pointerType: "touch" });
  page.day("2027-01-28").dispatch("pointerover", { buttons: 1 });
  assert.deepEqual(page.picked(), ["2027-01-25"], "a finger scrolls, it doesn't drag");

  await page.click("[data-several]");
  await page.press("2027-01-06");
  await page.press("2027-01-08");
  assert.deepEqual(page.picked(), ["2027-01-06", "2027-01-08", "2027-01-25"]);
  await page.kind("off");
  await page.press("2027-01-11");
  assert.deepEqual(page.picked(), ["2027-01-11"], "after a kind is set the next pick starts over");
  await page.press("2027-01-11");
  assert.equal(page.say(".dk-cf-now"), "No days pickedPick them in the calendar.");
  assert.ok(page.$('#dk-sched-dlg [data-t="off"]').disabled);
});

test("AC-SETUP-CALENDAR: days marked differently say so, and one press sets them all", async () => {
  const page = await config();
  await page.month("2027-01");
  await page.press("2027-01-01");
  await page.press("2027-01-05", { shiftKey: true });
  assert.match(page.say(".dk-cf-r"), /^These days are marked differently\. Pick one mark to set them all\./);
  assert.ok(page.$$("#dk-sched-dlg [data-t]").every((b) => b.getAttribute("aria-pressed") === "false"));
  await page.kind("off");
  assert.equal(page.states()[3], "4 marked", "one press sets them all");
  await page.kind("off");
  assert.equal(page.states()[3], "1 marked", "the same press again clears them (Charles, Dec 28)");
});

test("AC-SETUP-CALENDAR: typed dates and ranges are picked in the right year, and what can't be used is named", async () => {
  const page = await config();
  await page.fill("#dk-type", "Dec 31, January 18, Feb 2 to 4, feb 9 – Feb 10");
  await page.click("[data-pick]");
  assert.equal(page.say(".dk-cf-now"), "7 days pickedDec 31, Jan 18, Feb 2 to Feb 4, Feb 9 to Feb 10");
  assert.equal(page.say("#dk-type-x"), "");
  page.at("#dk-type");
  await page.kind("off");
  await page.fill("#dk-type", "Jan 19, Jan 32, Dec 9, Jan 23, hello");
  await page.key("Enter");
  assert.equal(page.say(".dk-cf-now"), "Tuesday, Jan 19Week 6, Day 3");
  assert.match(page.say("#dk-type-x"), /^Couldn’t use Jan 32, Dec 9, Jan 23, hello\. Type weekdays after today, up to Feb 2\d, like Jan 18\.$/);
  assert.equal(page.$("#dk-type").value, "Jan 19, Jan 32, Dec 9, Jan 23, hello", "what was typed stays to be fixed");
  assert.deepEqual(page.sent(), [], "Enter in the dates box doesn't save");
  await page.fill("#dk-type", "");
  await page.press("2027-01-20");
  await page.save();
  assert.deepEqual(page.sent()[0][1].holidays, ["2026-12-25", "2026-12-31", "2027-01-01", "2027-01-18", "2027-02-02", "2027-02-03", "2027-02-04", "2027-02-09", "2027-02-10"]);
});

test("AC-SETUP-CALENDAR: days off outside the class days are named, kept, and removed only when asked", async () => {
  const saved = ["2026-11-26", "2026-12-25", "2026-12-26", "2027-05-31"];
  const kept = await config(only({ holidays: saved }));
  assert.match(kept.say("#dk-left"), /2 days off aren’t on a class weekday.*: Dec 26, May 31\. Saving keeps them/);
  assert.match(kept.say("#dk-left"), /1 earlier day off outside the class days stays marked: Nov 26/);
  assert.equal(kept.states()[3], "1 marked");
  await kept.save();
  assert.deepEqual(kept.sent()[0][1].holidays, saved);

  const page = await config(only({ holidays: saved }));
  await page.click("[data-clear]");
  assert.doesNotMatch(page.say("#dk-left"), /May 31/);
  page.at("#dk-off-h");
  await page.save();
  assert.deepEqual(page.sent()[0][1].holidays, ["2026-11-26", "2026-12-25"], "a passed one stays");
});

test("AC-SETUP-CALENDAR: moving a started cohort's first day says what moves, and leaves its days off saved", async () => {
  const page = await config();
  await page.fill("#dk-start", "2027-01-04");
  assert.match(page.say("#dk-s-line"), /^This cohort has started, so saving moves its lessons and pull request dates\. The first class day moves from Mon, Dec 7 to Mon, Jan 4, and the last class day moves from Tue, Feb 16 to Fri, Mar 12\.$/);
  assert.match(page.say("#dk-left"), /Dec 25, Jan 1/);
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, { cohort: "C-A", holidays: ["2026-12-25", "2027-01-01"], start: "2027-01-04" }]], "one press, as before");
});

/* ---- AC-SETUP-KEYS ---- */
test("AC-SETUP-KEYS: the grid is one Tab stop, and the keys move by day, week, week end and month", async () => {
  const page = await config();
  const stop = () => page.$$('#dk-sched-dlg [data-d][tabindex="0"]').map((b) => b.getAttribute("data-d"));
  const go = async (key, to, more) => { await page.key(key, more); page.at(`[data-d="${to}"]`, key + " goes to " + to); assert.deepEqual(stop(), [to]); };
  assert.deepEqual(stop(), ["2026-12-24"]);
  await page.press("2026-12-24");
  await go("ArrowRight", "2026-12-25");
  await go("ArrowRight", "2026-12-28");
  await go("ArrowLeft", "2026-12-25");
  await go("ArrowUp", "2026-12-18");
  await go("Home", "2026-12-14");
  await go("End", "2026-12-18");
  await go("ArrowDown", "2026-12-25");
  await go("ArrowDown", "2027-01-01");
  assert.equal(page.$('#dk-sched-dlg [data-m="2027-01"]').getAttribute("aria-pressed"), "true", "the month follows");
  await go("PageDown", "2027-02-05");
  await go("PageUp", "2027-01-08");
  await go("PageDown", "2027-02-05");
  await go("PageDown", "2027-02-16");
  await go("ArrowRight", "2027-02-16");
  for (let i = 0; i < 4; i++) await page.key("PageUp");
  page.at('[data-d="2026-12-07"]', "it stops at the first class day");
  assert.deepEqual(page.picked(), ["2026-12-24"], "moving picks nothing new");
});

test("AC-SETUP-KEYS: Shift extends from where the keys stand, and other shortcuts are left alone", async () => {
  const page = await config();
  await page.press("2026-12-24");
  await page.key("ArrowDown");
  await page.key("ArrowRight", { shiftKey: true });
  await page.key("ArrowRight", { shiftKey: true });
  assert.equal(page.say(".dk-cf-now"), "3 days pickedDec 31 to Jan 4");
  page.at('[data-d="2027-01-04"]');
  await page.key("ArrowLeft", { shiftKey: true });
  assert.equal(page.say(".dk-cf-now"), "2 days pickedDec 31 to Jan 1", "and back again");
  for (const more of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) { await page.key("ArrowRight", more); page.at('[data-d="2027-01-01"]'); }
});

/* ---- AC-SETUP-SAVE ---- */
test("AC-SETUP-SAVE: the request is the one the desk always sent, and Zoom goes only when it changed", async () => {
  const same = await config();
  await same.save();
  assert.deepEqual(same.sent(), [[SCHEDULE, { cohort: "C-A", holidays: ["2026-12-25", "2027-01-01"], start: "2026-12-07" }]]);
  assert.deepEqual(same.up(), []);
  same.at("#dk-sched", "focus goes back to Configure cohort");
  assert.match(same.say("#dk-said"), /Cohort A saved/);

  const page = await config();
  await page.fill("#dk-zoom", " https://example.zoom.us/j/2 ");
  await page.press("2026-12-30");
  await page.kind("off");
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, { cohort: "C-A", holidays: ["2026-12-25", "2026-12-30", "2027-01-01"], start: "2026-12-07", zoom: "https://example.zoom.us/j/2" }]]);

  const off = await config();
  await off.fill("#dk-zoom", "");
  await off.save();
  assert.equal(off.sent()[0][1].zoom, "", "an empty box takes the link away");

  const none = await config(only({ start: "", holidays: [], zoom: "" }));
  await none.save();
  assert.deepEqual(none.sent(), [[SCHEDULE, { cohort: "C-A", holidays: [] }]], "no start goes out as no start");
});

test("AC-SETUP-SAVE: one press sends once, and everything waits for the answer", async () => {
  const g = gate(), page = await config({ over: { [SCHEDULE]: async () => { await g.wait; return { ok: true }; } } });
  const lists = () => page.requests.filter((q) => q.url.endsWith("/trainer/cohorts")).length, before = lists();
  await page.save();
  await page.save();
  assert.equal(page.say("#dk-s-err"), "Saving…");
  assert.equal(page.$('#dk-s-form [type="submit"]').getAttribute("aria-disabled"), "true");
  assert.ok(page.$(".dk-cf-b").hasAttribute("inert"), "nothing can change under a save");
  page.at('#dk-s-form [type="submit"]');
  let held = 0;
  for (let i = 0; i < 2; i++) page.doc.activeElement.dispatch("keydown", { key: "Escape", preventDefault() { held++; } });
  assert.equal(held, 2, "the key is held each time, not only the first");
  await page.escape();
  page.$("#dk-s-form [data-x]").click();
  await page.settleAll();
  assert.deepEqual(page.up(), ["dk-sched-dlg"], "it can't be closed until the answer is in");
  g.free();
  await page.settleAll();
  assert.equal(page.sent().length, 1);
  assert.equal(lists(), before + 1, "and the second press did nothing after it either");
  assert.deepEqual(page.up(), []);
});

test("AC-SETUP-SAVE: each refusal says nothing changed and why, and keeps what was typed", async () => {
  for (const [over, says] of [
    [refuse(403, "forbidden"), /^You can only change cohorts you train\. Nothing changed\.$/],
    [refuse(400, "bad_zoom"), /^That Zoom link wasn't accepted\. Nothing changed\.$/],
    [refuse(409, "stub_error"), /^Could not save the dates\. Nothing changed\. The answer was stub_error\.$/],
  ]) {
    const page = await config({ over: { [SCHEDULE]: over } });
    await page.fill("#dk-zoom", "https://example.zoom.us/j/2");
    await page.press("2026-12-30");
    await page.kind("off");
    await page.save();
    assert.match(page.say("#dk-s-err"), says);
    assert.equal(page.$("#dk-s-err").getAttribute("role"), "status");
    assert.deepEqual(page.up(), ["dk-sched-dlg"]);
    assert.equal(page.states()[3], "3 marked");
    page.live.over = {};
    await page.save();
    const sent = page.sent();
    assert.deepEqual(sent[1], sent[0], "the next press sends the same words");
    assert.deepEqual(page.up(), []);
  }
});

test("AC-SETUP-SAVE: a dropped connection couldn't be confirmed, and claims nothing else", async () => {
  const page = await config({ over: { [SCHEDULE]: drop } });
  await page.save();
  assert.match(page.say("#dk-s-err"), UNSURE);
  assert.doesNotMatch(page.say("#dk-s-err"), CLAIMS);
  assert.equal(page.$('#dk-s-form [type="submit"]').getAttribute("aria-disabled"), null);
  await page.save();
  assert.equal(page.sent().length, 2, "Save works again");
});

test("AC-SETUP-SAVE: a bad Zoom link or a cleared first day is stopped before anything is sent", async () => {
  const page = await config();
  await page.fill("#dk-zoom", "https://example.com/j/1");
  await page.save();
  assert.equal(page.say("#dk-zoom-x"), "Paste the class link from Zoom. It starts with https:// and is on zoom.us.");
  assert.equal(page.$("#dk-zoom").getAttribute("aria-invalid"), "true");
  page.at("#dk-zoom");
  await page.fill("#dk-zoom", ZOOM);
  assert.equal(page.say("#dk-zoom-x"), "");
  await page.fill("#dk-start", "");
  await page.save();
  assert.equal(page.say("#dk-start-x"), "Pick the first class day.");
  assert.deepEqual(page.sent(), []);
});

test("AC-SETUP-SAVE: the answer's own record is kept, and the bar's pick stays", async () => {
  const page = await config({ over: { [SCHEDULE]: () => ({ ok: true, cohort: { ...A, start: "2026-12-14" } }) } });
  page.live.cohorts[0].start = "2026-12-14";
  await page.save();
  await page.click("#dk-sched");
  assert.match(page.say("#dk-s-line"), /last class day stays Tue, Feb 23/);
});

test("AC-SETUP-SAVE: Escape asks once when something changed, and just closes when nothing did", async () => {
  const page = await config();
  await page.escape();
  assert.deepEqual(page.up(), []);
  page.at("#dk-sched");
  await page.click("#dk-sched");
  await page.press("2026-12-30");
  await page.kind("off");
  await page.escape();
  assert.deepEqual(page.up(), ["dk-sched-dlg"]);
  page.at("[data-keep]");
  assert.match(page.say(".dk-cf-ask"), /Close without saving\?/);
  await page.click("[data-keep]");
  assert.equal(page.states()[3], "3 marked");
  await page.escape();
  await page.escape();
  assert.deepEqual(page.up(), [], "a second Escape closes");
  await page.click("#dk-sched");
  assert.equal(page.states()[3], "2 marked", "what wasn't saved is gone");
  assert.deepEqual(page.sent(), []);
});

/* ---- AC-SETUP-NEW ---- */
test("AC-SETUP-NEW: it opens blank, says what is missing, and needs a day off or the tick", async () => {
  const page = await open();
  await page.fresh();
  assert.deepEqual(page.up(), ["dk-sched-dlg"], "one pop-up at a time");
  page.at("#dk-num");
  assert.equal(page.say("#dk-s-sub"), "New cohort");
  assert.deepEqual(page.states(), ["Needs an entry", "Needs an entry", "Optional", "Needs an entry"]);
  assert.equal(page.say("#dk-s-line"), "Before you save: cohort number, first class day and days off.");
  await page.fill("#dk-num", "   ");
  await page.save();
  assert.equal(page.say("#dk-num-x"), "Enter a cohort number.");
  assert.ok(page.$("#dk-num").getAttribute("aria-describedby").split(" ").includes("dk-num-x"));
  await page.fill("#dk-num", "1234");
  assert.equal(page.say("#dk-num-x"), "");
  await page.fill("#dk-start", "2027-01-04");
  await page.save();
  assert.equal(page.say("#dk-off-x"), "Mark at least one day, or tick “No days off”.");
  page.at("#dk-none");
  assert.deepEqual(page.sent(), []);
  await page.press("2027-01-18");
  await page.kind("off");
  assert.ok(!page.shown(page.$("#dk-none")), "a marked day answers it");
  assert.deepEqual(page.states(), ["Filled in", "Filled in", "Optional", "1 marked"]);
  await page.kind("off");
  await page.tick("#dk-none");
  assert.equal(page.states()[3], "None this time");
  assert.equal(page.say("#dk-s-line"), "The last class day will be Fri, Mar 12.");
});

test("AC-SETUP-NEW: Save adds the cohort, then sends its dates; the tick is never sent", async () => {
  const page = await open();
  await page.filled(" 1234 ");
  await page.fill("#dk-zoom", ZOOM);
  await page.save();
  assert.deepEqual(page.sent(), [[ADD, { cohort: "1234" }], [SCHEDULE, { cohort: "C-1234", holidays: [], start: "2027-01-04", zoom: ZOOM }]]);
  assert.deepEqual(page.up(), ["lg-cohorts"], "back on Edit cohorts");
  assert.match(page.say("#c-list"), /Cohort 1234.*starts Mon, Jan 4\. Zoom link set/);
  assert.equal(page.say("#c-msg"), "Cohort 1234 saved.");
  page.at('[data-cohort-cfg="C-1234"]');
});

test("AC-SETUP-NEW: added but not dated says so, keeps the words, and the next Save sends only the dates", async () => {
  for (const [over, says] of [[refuse(409, "stub_error"), /^Cohort 1234 was added, but its dates were not saved \(stub_error\)\. Save sends only the dates again\.$/], [refuse(400, "bad_zoom"), /not saved\. That Zoom link wasn't accepted\. Save sends only/], [drop, /was added, but its dates couldn’t be confirmed/], [refuse(500, "stub_error"), /was added, but its dates couldn’t be confirmed/]]) {
    const page = await open({ over: { [SCHEDULE]: over } });
    await page.filled();
    await page.fill("#dk-zoom", ZOOM);
    await page.save();
    assert.match(page.say("#dk-s-err"), says);
    assert.equal(page.$("#dk-num").localName, "p", "its number is set now");
    assert.equal(page.$("#dk-zoom").value, ZOOM);
    page.live.over = {};
    await page.save();
    assert.deepEqual(page.sent().map(([at]) => at), [ADD, SCHEDULE, SCHEDULE]);
    assert.deepEqual(page.sent()[2], page.sent()[1]);
  }
});

test("AC-SETUP-NEW: closing after it was added keeps it on the list, with its dates unconfirmed", async () => {
  const page = await open({ over: { [SCHEDULE]: refuse(500, "stub_error") } });
  await page.filled();
  await page.save();
  await page.leave();
  assert.match(page.say("#c-list"), /Cohort 1234.*no start date yet/i);
  assert.match(page.say("#c-msg"), /^Cohort 1234 was added\. Its dates aren’t confirmed/);
});

test("AC-SETUP-NEW: a refused add changes nothing and says why", async () => {
  for (const [over, says] of [[refuse(403, "forbidden"), /^Trainer session required\. Nothing changed\.$/], [refuse(400, "bad_cohort"), /^Could not add cohort \(bad_cohort\)\. Nothing changed\.$/], [() => ({ status: 404, body: null }), /^Could not add cohort \(404\)\. Nothing changed\.$/]]) {
    const page = await open({ over: { [ADD]: over } });
    await page.filled();
    await page.save();
    assert.match(page.say("#dk-s-err"), says);
    assert.deepEqual(page.sent().map(([at]) => at), [ADD], "no dates go out for a cohort that isn't there");
    assert.equal(page.$("#dk-num").value, "1234");
  }
});

test("AC-SETUP-NEW: a dropped add is looked up before anything is sent again, and is never added twice by itself", async () => {
  const page = await open({ over: { [ADD]: drop } });
  await page.filled();
  await page.save();
  assert.match(page.say("#dk-s-err"), /couldn’t be confirmed, so Cohort 1234 may have been added/);
  assert.doesNotMatch(page.say("#dk-s-err"), /Nothing changed/);
  page.live.over = { "/trainer/cohorts": refuse(500, "stub_error") };
  await page.save();
  assert.match(page.say("#dk-s-err"), /list of cohorts couldn’t be loaded, so nothing was sent/);
  page.live.over = {};
  await page.save();
  assert.match(page.say("#dk-s-err"), /isn’t in the list yet/);
  assert.deepEqual(page.sent().map(([at]) => at), [ADD], "still one add");
  page.live.cohorts.push({ slug: "C-1234", label: "Cohort 1234" });
  await page.save();
  assert.deepEqual(page.sent().map(([at]) => at), [ADD, SCHEDULE]);
  assert.equal(page.sent()[1][1].cohort, "C-1234");
});

test("AC-SETUP-NEW: only a press on Add it again repeats a dropped add, and a new number starts over", async () => {
  const page = await open({ over: { [ADD]: drop } });
  await page.filled();
  assert.ok(!page.shown(page.$("[data-again]")));
  await page.save();
  await page.save();
  page.live.over = {};
  await page.click("[data-again]");
  assert.deepEqual(page.sent().map(([at]) => at), [ADD, ADD, SCHEDULE]);

  const other = await open({ over: { [ADD]: drop } });
  await other.filled();
  await other.save();
  await other.save();
  other.live.over = {};
  await other.fill("#dk-num", "1235");
  assert.ok(!other.shown(other.$("[data-again]")));
  await other.save();
  assert.deepEqual(other.sent().slice(1).map(([, b]) => b.cohort), ["1235", "C-1235"]);
});

test("AC-SETUP-NEW: a cohort that is already here is never overwritten", async () => {
  const page = await open();
  await page.filled("a");
  assert.equal(page.states()[0], "Already here");
  await page.save();
  assert.match(page.say("#dk-num-x"), /^Cohort a is already here\. Change it with Configure in Edit cohorts\.$/);
  assert.deepEqual(page.sent(), []);

  const back = await open({ over: { [ADD]: () => ({ ok: true, cohort: { slug: "C-77", label: "Cohort 77", start: "2026-10-05", holidays: [] } }) } });
  await back.filled("77");
  await back.save();
  assert.match(back.say("#dk-s-err"), /^Cohort 77 was already here\. Its dates weren’t changed/);
  assert.deepEqual(back.sent().map(([at]) => at), [ADD]);
});

test("AC-SETUP-NEW: the + beside a cohort select brings the new cohort back picked, and loses nothing typed", async () => {
  for (const [dlg, k, field] of [["lg-add", "f", "#f-name"], ["lg-invite", "ei", "#ei-list"]]) {
    const page = await open();
    await page.click("#tab-logins");
    page.$(`[data-lg-open="${dlg}"]`).click();
    if (page.$("#ei-card")) page.$("#ei-card").hidden = false;
    await page.fill(field, "Avery Example");
    await page.click(`[data-newco="${k}"]`);
    assert.deepEqual(page.up(), ["dk-sched-dlg"], "one pop-up at a time");
    await page.click("#dk-sched-dlg [data-x]");
    assert.deepEqual(page.up(), [dlg]);
    page.at(`[data-newco="${k}"]`);
    await page.click(`[data-newco="${k}"]`);
    await page.fill("#dk-num", "1234");
    await page.fill("#dk-start", "2027-01-04");
    await page.tick("#dk-none");
    await page.save();
    assert.deepEqual(page.up(), [dlg]);
    assert.equal(page.$(`#${k}-cohort`).value, "C-1234");
    assert.ok(page.$(`#${k}-cohort`).querySelector('option[value="C-1234"]'));
    page.at(`#${k}-cohort`);
    assert.equal(page.$(field).value, "Avery Example");
  }
});

/* ---- AC-SETUP-COHORTS ---- */
test("AC-SETUP-COHORTS: each cohort has its learners, start and Zoom link in words, then the test logins", async () => {
  const page = await open({ counts: { "C-A": 6, UAT: 2 } });
  await page.list();
  assert.equal(words(page.$('[data-lg-open="lg-cohorts"]')), "Edit cohorts");
  assert.deepEqual(page.$$("#c-list li").map(words), [
    "Cohort A6 learners, started Mon, Dec 7. Zoom link setConfigureRemove",
    "Cohort BNo learners yet, starts Mon, Jan 11. No Zoom linkConfigureRemove",
    "Test logins (UAT)2 logins, not in a cohort",
  ]);
  assert.deepEqual(page.$$("#lg-cohorts .btn.go").map(words), ["New cohort"], "one solid button");
  assert.match(page.say("#lg-cohorts .ce-note"), /turns its learners into test logins and keeps their work/);
  await page.escape("#lg-cohorts");
  page.at('[data-lg-open="lg-cohorts"]');
});

test("AC-SETUP-COHORTS: Configure works for any cohort, leaves the bar's pick, and comes back to its button", async () => {
  const page = await open();
  await page.list();
  await page.click('[data-cohort-cfg="C-B"]');
  assert.deepEqual(page.up(), ["dk-sched-dlg"]);
  assert.match(page.say("#dk-s-sub"), /^Cohort B/);
  await page.fill("#dk-zoom", ZOOM);
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, { cohort: "C-B", holidays: [], start: "2027-01-11", zoom: ZOOM }]]);
  assert.deepEqual(page.up(), ["lg-cohorts"]);
  page.at('[data-cohort-cfg="C-B"]');
  assert.equal(page.say("#c-msg"), "Cohort B saved.");
  assert.equal(page.window.FDETrainerDesk.cohort(), "C-A");
  await page.click('[data-cohort-cfg="C-A"]');
  await page.click("#dk-sched-dlg [data-x]");
  assert.equal(page.say("#c-msg"), "", "closing without saving claims nothing");
  page.at('[data-cohort-cfg="C-A"]');
});

test("AC-SETUP-COHORTS: Remove only opens the owner's typed step in Admin; it deletes nothing here", async () => {
  const page = await open();
  await page.list();
  await page.click('[data-cohort-rm="C-A"]');
  assert.deepEqual(page.up(), ["lg-bulk"], "Edit cohorts has closed, and only the delete pop-up is up");
  assert.equal(page.$("#tab-admin").getAttribute("aria-selected"), "true");
  assert.deepEqual([page.say("#bk-h"), page.$("#bk-cohort").value], ["Delete Cohort A", "C-A"]);
  page.at("#bk-cohort");
  assert.ok(page.$("#bk-step").hidden && page.$("#bk-hold").hidden && page.$("#bk-hold").disabled, "nothing is started");
  assert.deepEqual(page.sent(), []);
  assert.ok(!page.requests.some((q) => /\/owner\/confirm/.test(q.url)), "and nothing is asked for");
});

test("AC-SETUP-COHORTS: a trainer who isn't an owner can configure, but not add or remove", async () => {
  const page = await open({ owner: false });
  await page.list();
  assert.equal(page.$$("[data-cohort-cfg]").length, 2);
  assert.equal(page.$$("[data-cohort-rm]").length, 0);
  assert.ok(!page.shown(page.$("#c-new")));
  assert.ok(page.$$("[data-newco]").every((b) => !page.shown(b)));
});

/* ---- AC-SETUP-STATES ---- */
test("AC-SETUP-STATES: days off cross a year end, and a weekend start says when class begins", async () => {
  const page = await config(only({ start: "2026-12-26", holidays: ["2026-12-28", "2026-12-31", "2027-01-01"] }));
  assert.equal(page.say("#dk-start-h"), "No class that day, so class starts Tue, Dec 29.");
  assert.deepEqual(page.$$("#dk-sched-dlg [data-m]").map(words), ["December2 marked", "January1 marked", "FebruaryNone marked", "MarchNone marked"]);
  assert.equal(page.say("#dk-s-line"), "The last class day stays Wed, Mar 10.");
  await page.save();
  assert.equal(page.sent()[0][1].start, "2026-12-26", "the day the trainer picked goes out as it is");
});

test("AC-SETUP-STATES: an ended cohort can be read but its days can't change; a future one can change from day one", async () => {
  const ended = await config(only({ start: "2026-03-02", holidays: ["2026-04-03"] }));
  assert.deepEqual(ended.picked(), ["2026-05-11"], "it opens on its last class day");
  assert.ok(ended.$$("#dk-sched-dlg [data-t]").every((b) => b.disabled));
  const future = await config(only({ start: "2027-01-11", holidays: [] }));
  assert.deepEqual(future.picked(), ["2027-01-11"]);
  await future.kind("off");
  assert.match(future.say("#dk-start-h"), /class starts Tue, Jan 12/);
});

test("AC-SETUP-STATES: near midnight the desk goes by the local day, in any time zone", async () => {
  const was = process.env.TZ;
  try {
    for (const [zone, at] of [["America/Los_Angeles", "2026-12-24T07:30:00Z"], ["Pacific/Auckland", "2026-12-22T11:30:00Z"], ["America/New_York", "2026-12-24T04:59:00Z"]]) {
      process.env.TZ = zone;
      const page = await config({ now: Date.parse(at), serverToday: "" });
      assert.match(page.day("2026-12-23").getAttribute("aria-label"), /^Wednesday, Dec 23\. Week 3, Day 3, today$/, zone);
      assert.deepEqual(page.picked(), ["2026-12-24"], zone);
      await page.kind("off");
      await page.save();
      assert.deepEqual(page.sent()[0][1], { cohort: "C-A", holidays: ["2026-12-24", "2026-12-25", "2027-01-01"], start: "2026-12-07" }, zone);
    }
    process.env.TZ = "America/New_York";
    const starts = await open({ now: Date.parse("2026-12-24T03:30:00Z"), serverToday: "", cohorts: [{ ...A, start: "2026-12-24" }] });
    await starts.list();
    assert.match(starts.say("#c-list"), /starts Thu, Dec 24/, "it hasn't started yet here, though it is Dec 24 in UTC");
  } finally { process.env.TZ = was; }
});

test("AC-SETUP-STATES: twenty cohorts, a long name, none, and a list that failed", async () => {
  const LONG = "The Very Long Cohort Name <b>Typed</b> In Full For The Winter Intake 2027";
  const many = await open({ cohorts: Array.from({ length: 20 }, (_, i) => ({ slug: "C-" + (i + 10), label: i === 3 ? LONG : "Cohort " + (i + 10), start: "2026-12-07", holidays: [] })) });
  await many.list();
  assert.equal(many.$$("[data-cohort-cfg]").length, 20);
  await many.click('[data-cohort-cfg="C-13"]');
  assert.equal(many.say("#dk-num"), LONG, "a name is text, never markup");

  const none = await open({ cohorts: [], counts: { UAT: 2 } });
  await none.list();
  assert.match(none.say("#c-list"), /^No cohorts yet\. Add one with New cohort\.Test logins/);

  const failed = await open({ over: { "/trainer/cohorts": refuse(500, "stub_error") } });
  await failed.list();
  assert.match(failed.say("#c-list"), /couldn’t be loaded/);
  assert.doesNotMatch(failed.say("#c-list"), /No cohorts yet/);
});

test("AC-SETUP-STATES: the 20-day list and its styles are gone", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  assert.doesNotMatch(read("assets/css/trainer-desk.css") + read("next/trainer.css"), /\.dk-hd\b|\.dk-hd-d|\.dk-eff/);
  assert.doesNotMatch(read("assets/js/trainer-desk.js"), /upcoming\(/);
  assert.match(read("next/trainer.html"), /trainer-cohort\.js"><\/script>[\s\S]*trainer-desk\.js"><\/script>/);
});

/* ---- AC-SETUP-UNSURE: an answer that never came ---- */
const paths = (page) => page.sent().map(([at]) => at);
const LISTED = { slug: "C-1234", label: "Cohort 1234" };
async function droppedAdd(num) {
  const page = await open({ over: { [ADD]: drop } });
  await page.filled(num);
  await page.save();
  assert.match(page.say("#dk-s-err"), UNSURE);
  page.live.over = {};
  return page;
}
const again = async (page, num) => { await page.click("#c-new"); await page.fill("#dk-num", num); await page.fill("#dk-start", "2027-01-04"); await page.tick("#dk-none"); };

test("AC-SETUP-UNSURE 1: a dropped add is looked up first when its number is typed over and back, however it's written", async () => {
  for (const back of ["1234", " 12-34 ", "cohort 1234", "C-1234"]) {
    const page = await droppedAdd();
    await page.fill("#dk-num", "12345");
    await page.fill("#dk-num", back);
    await page.save();
    assert.deepEqual(paths(page), [ADD], back + " sends no second add");
    assert.match(page.say("#dk-s-err"), /isn’t in the list yet/);
    page.live.cohorts.push(LISTED);
    await page.save();
    assert.deepEqual(paths(page), [ADD, SCHEDULE]);
    assert.equal(page.sent()[1][1].cohort, "C-1234");
  }
});

test("AC-SETUP-UNSURE 1: closing says the add isn't confirmed, and a reopened pop-up looks it up before sending", async () => {
  const page = await droppedAdd();
  await page.leave();
  assert.deepEqual(page.up(), ["lg-cohorts"]);
  assert.match(page.say("#c-msg"), /Cohort 1234/);
  assert.match(page.say("#c-msg"), UNSURE);
  await again(page, "1234");
  await page.save();
  assert.deepEqual(paths(page), [ADD]);
  page.live.over = { "/trainer/cohorts": refuse(500, "stub_error") };
  await page.save();
  assert.match(page.say("#dk-s-err"), /list of cohorts couldn’t be loaded, so nothing was sent/);
  assert.deepEqual(paths(page), [ADD]);
  page.live.over = {};
  page.live.cohorts.push(LISTED);
  await page.save();
  assert.deepEqual(page.sent()[1], [SCHEDULE, { cohort: "C-1234", holidays: [], start: "2027-01-04" }], "found with no dates, so only the dates go");
  assert.equal(page.say("#c-msg"), "Cohort 1234 saved.");
});

test("AC-SETUP-UNSURE 1: a dropped add found with its own dates is left alone, and is then an ordinary cohort", async () => {
  const page = await droppedAdd();
  await page.leave();
  page.live.cohorts.push({ ...LISTED, start: "2027-02-01", holidays: [] });
  await again(page, "1234");
  await page.save();
  assert.match(page.say("#dk-s-err"), /^Cohort 1234 is already here with its own dates\. Nothing was changed\.$/);
  assert.deepEqual(paths(page), [ADD]);
  assert.equal(page.states()[0], "Already here");
  await page.leave();
  assert.equal(page.say("#c-msg"), "", "nothing is unconfirmed any more");
});

test("AC-SETUP-UNSURE 1: after a reopen only Add it again sends another add, a confirmed one is forgotten, and a refusal proves nothing about the first", async () => {
  for (const [answer, sent] of [[null, [ADD, ADD, SCHEDULE]], [refuse(400, "bad_cohort"), [ADD, ADD]]]) {
    const page = await droppedAdd();
    await page.leave();
    await again(page, "1234");
    assert.ok(!page.shown(page.$("[data-again]")), "not offered before the list was read");
    await page.save();
    if (answer) page.live.over = { [ADD]: answer };
    await page.click("[data-again]");
    assert.deepEqual(paths(page), sent);
    if (answer) {
      assert.equal(page.say("#dk-s-err"), "Could not add cohort (bad_cohort). The first try still couldn’t be confirmed. Press Save to check.");
      page.live.over = {};
      await page.save();
      assert.deepEqual(paths(page), sent, "the next Save reads the list first");
      assert.match(page.say("#dk-s-err"), /isn’t in the list yet/);
      await page.leave();
      assert.match(page.say("#c-msg"), UNSURE);
    } else {
      assert.doesNotMatch(page.say("#c-msg"), UNSURE);
      await again(page, "1234");
      assert.equal(page.states()[0], "Already here", "an ordinary cohort from here on");
    }
  }
});

test("AC-SETUP-UNSURE 1: two dropped numbers are each remembered, named, and looked up", async () => {
  const page = await droppedAdd();
  page.live.over = { [ADD]: drop };
  await page.fill("#dk-num", "5678");
  await page.save();
  page.live.over = {};
  await page.leave();
  assert.match(page.say("#c-msg"), /Cohort 1234 and Cohort 5678/);
  for (const num of ["1234", "5678"]) {
    await again(page, num);
    await page.save();
    assert.match(page.say("#dk-s-err"), new RegExp("Cohort " + num + " isn’t in the list yet"));
    await page.leave();
  }
  assert.deepEqual(page.sent(), [[ADD, { cohort: "1234" }], [ADD, { cohort: "5678" }]]);
  await again(page, "9999");
  await page.save();
  assert.deepEqual(page.sent().slice(2).map(([, b]) => b.cohort), ["9999", "C-9999"], "a new number goes straight out");
  assert.match(page.say("#c-msg"), /^Cohort 9999 saved\. .*Cohort 1234 and Cohort 5678/);
});

test("AC-SETUP-UNSURE 1: from the + beside a select, the form's own error line says it", async () => {
  for (const [dlg, k] of [["lg-add", "f"], ["lg-invite", "ei"]]) {
    const page = await open({ over: { [ADD]: drop } });
    await page.click("#tab-logins");
    page.$(`[data-lg-open="${dlg}"]`).click();
    if (page.$("#ei-card")) page.$("#ei-card").hidden = false;
    await page.click(`[data-newco="${k}"]`);
    await page.fill("#dk-num", "1234");
    await page.fill("#dk-start", "2027-01-04");
    await page.tick("#dk-none");
    await page.save();
    await page.leave();
    assert.deepEqual(page.up(), [dlg]);
    assert.match(page.say(`#${k}-err`), /Cohort 1234/);
    assert.match(page.say(`#${k}-err`), UNSURE);
    page.live.over = {};
    page.live.cohorts.push(LISTED);
    await page.click(`[data-newco="${k}"]`);
    await page.fill("#dk-num", "1234");
    await page.fill("#dk-start", "2027-01-04");
    await page.tick("#dk-none");
    await page.save();
    assert.deepEqual(paths(page), [ADD, SCHEDULE]);
    assert.equal(page.say(`#${k}-err`), "", "and stops once it's known");
    assert.equal(page.$(`#${k}-cohort`).value, "C-1234");
  }
});

test("AC-SETUP-UNSURE 2: a dropped save of an existing cohort opens again with what was sent, and goes out the same", async () => {
  const page = await open({ over: { [SCHEDULE]: drop } });
  await page.list();
  await page.click('[data-cohort-cfg="C-A"]');
  await page.fill("#dk-zoom", "https://example.zoom.us/j/2");
  await page.press("2026-12-30");
  await page.kind("off");
  await page.save();
  await page.x();
  assert.deepEqual(page.up(), ["lg-cohorts"], "what was sent is kept, so there is nothing to ask");
  page.live.over = {};
  for (let i = 0; i < 2; i++) {
    await page.click('[data-cohort-cfg="C-A"]');
    assert.match(page.say("#dk-s-err"), /last save couldn’t be confirmed.*Save sends it again/);
    assert.equal(page.box("#dk-zoom"), "https://example.zoom.us/j/2");
    assert.equal(page.states()[3], "3 marked");
    if (!i) { await page.x(); assert.deepEqual(page.up(), ["lg-cohorts"], "opened and closed, nothing asked"); }
  }
  await page.save();
  assert.deepEqual(page.sent()[1], page.sent()[0]);
  assert.equal(page.sent()[1][1].zoom, "https://example.zoom.us/j/2");
  await page.click('[data-cohort-cfg="C-A"]');
  assert.equal(page.say("#dk-s-err"), "", "a confirmed save is forgotten");
  assert.equal(page.box("#dk-zoom"), ZOOM, "and the list's own record is back");
});

test("AC-SETUP-UNSURE 2: until it's confirmed the list and the desk show what the service last said", async () => {
  const page = await config({ over: { [SCHEDULE]: drop } });
  await page.fill("#dk-start", "2026-12-14");
  await page.fill("#dk-zoom", "");
  await page.save();
  await page.x();
  page.live.over = {};
  await page.click("#dk-sched");
  assert.equal(page.box("#dk-start"), "2026-12-14");
  assert.equal(page.box("#dk-zoom"), "");
  await page.fill("#dk-zoom", " ");
  assert.match(page.say("#dk-s-line"), /moves from Mon, Dec 7 to Mon, Dec 14/, "it's measured from the confirmed dates");
  await page.leave();
  await page.list();
  assert.match(page.say("#c-list"), /Cohort A6 learners, started Mon, Dec 7\. Zoom link set/);
});

test("AC-SETUP-UNSURE 2: a new cohort's dropped dates come back with Configure, days off and Zoom included", async () => {
  const page = await open({ over: { [SCHEDULE]: drop } });
  await page.fresh();
  await page.fill("#dk-num", "1234");
  await page.fill("#dk-start", "2027-01-04");
  await page.fill("#dk-zoom", ZOOM);
  await page.press("2027-01-18");
  await page.kind("off");
  await page.save();
  await page.x();
  assert.match(page.say("#c-msg"), /^Cohort 1234 was added\. Its dates aren’t confirmed/);
  assert.match(page.say("#c-list"), /Cohort 1234.*no start date yet/i);
  page.live.over = {};
  await page.click('[data-cohort-cfg="C-1234"]');
  assert.deepEqual([page.box("#dk-start"), page.box("#dk-zoom"), page.states()[3]], ["2027-01-04", ZOOM, "1 marked"]);
  await page.save();
  assert.deepEqual(page.sent().slice(1), [0, 1].map(() => [SCHEDULE, { cohort: "C-1234", holidays: ["2027-01-18"], start: "2027-01-04", zoom: ZOOM }]));
});

test("AC-SETUP-UNSURE 2: a link cleared after a dropped save goes out as cleared, here or after a reopen", async () => {
  for (const reopen of [false, true]) {
    const page = await open({ over: { [SCHEDULE]: drop } });
    await page.filled();
    await page.fill("#dk-zoom", ZOOM);
    await page.save();
    page.live.over = {};
    if (reopen) { await page.x(); await page.click('[data-cohort-cfg="C-1234"]'); }
    await page.fill("#dk-zoom", "");
    await page.save();
    assert.equal(page.sent()[2][1].zoom, "");
  }
  const plain = await config({ over: { [SCHEDULE]: drop } });
  await plain.save();
  await plain.save();
  assert.ok(plain.sent().every(([, b]) => !("zoom" in b)), "a link that was never sent still isn't");
});

test("AC-SETUP-UNSURE 2: a refused try after a dropped one keeps the dropped one, and a refusal alone is not kept", async () => {
  const page = await config({ over: { [SCHEDULE]: drop } });
  await page.fill("#dk-zoom", "https://example.zoom.us/j/2");
  await page.save();
  page.live.over = { [SCHEDULE]: refuse(400, "bad_zoom") };
  await page.fill("#dk-zoom", "https://example.zoom.us/j/3");
  await page.save();
  await page.leave();
  await page.click("#dk-sched");
  assert.equal(page.box("#dk-zoom"), "https://example.zoom.us/j/2");

  const refused = await config({ over: { [SCHEDULE]: refuse(400, "bad_zoom") } });
  await refused.fill("#dk-zoom", "https://example.zoom.us/j/3");
  await refused.save();
  await refused.leave();
  await refused.click("#dk-sched");
  assert.equal(refused.box("#dk-zoom"), ZOOM);
  assert.equal(refused.say("#dk-s-err"), "");
});

test("AC-SETUP-UNSURE 6: a server error proves nothing, for the add and for the dates", async () => {
  for (const status of [500, 502, 504]) {
    const page = await open({ over: { [ADD]: () => ({ status, body: null }) } });
    await page.filled();
    await page.save();
    assert.match(page.say("#dk-s-err"), UNSURE);
    assert.doesNotMatch(page.say("#dk-s-err"), /Nothing changed/);
    page.live.over = {};
    await page.save();
    assert.deepEqual(paths(page), [ADD], "it's looked up, not sent again");

    const dates = await config({ over: { [SCHEDULE]: refuse(status, "stub_error") } });
    await dates.fill("#dk-zoom", "");
    await dates.save();
    assert.match(dates.say("#dk-s-err"), UNSURE);
    assert.doesNotMatch(dates.say("#dk-s-err"), CLAIMS);
    await dates.x();
    await dates.click("#dk-sched");
    assert.equal(dates.box("#dk-zoom"), "", "and it's remembered like a dropped one");
  }
});

/* ---- AC-SETUP-TYPED ---- */
test("AC-SETUP-TYPED 3: Save with dates still in the box picks them, stops, and asks which kind they are", async () => {
  const page = await config();
  await page.fill("#dk-type", "Jan 18, Feb 2 to Feb 4");
  await page.save();
  assert.deepEqual(page.sent(), []);
  assert.equal(page.say("#dk-type-x"), "Pick a mark for Jan 18, Feb 2 to Feb 4, then save.");
  assert.equal(page.$("#dk-type").value, "");
  page.at('[data-t="off"]');
  await page.kind("off");
  assert.equal(page.say("#dk-type-x"), "");
  await page.save();
  assert.deepEqual(page.sent()[0][1].holidays, ["2026-12-25", "2027-01-01", "2027-01-18", "2027-02-02", "2027-02-03", "2027-02-04"]);
});

test("AC-SETUP-TYPED 3: a new cohort's typed dates come before the days off it still needs", async () => {
  const page = await open();
  await page.fresh();
  await page.fill("#dk-num", "1234");
  await page.fill("#dk-start", "2027-01-04");
  await page.fill("#dk-type", "Jan 18");
  await page.save();
  assert.match(page.say("#dk-type-x"), /^Pick a mark for Jan 18/);
  await page.kind("off");
  await page.save();
  assert.deepEqual(page.sent()[1][1].holidays, ["2027-01-18"]);
});

test("AC-SETUP-TYPED 3: dates that can't be used are named, stay in the box, and hold Save until they're fixed", async () => {
  const page = await config();
  await page.fill("#dk-type", "Jan 18, Jan 40");
  for (let i = 0; i < 2; i++) {
    await page.save();
    assert.match(page.say("#dk-type-x"), /^Couldn’t use Jan 40\..*clear/);
    page.at("#dk-type");
    assert.equal(page.$("#dk-type").value, "Jan 18, Jan 40");
  }
  assert.deepEqual(page.sent(), []);
  await page.fill("#dk-type", "");
  await page.kind("off");
  await page.save();
  assert.deepEqual(page.sent()[0][1].holidays, ["2026-12-25", "2027-01-01", "2027-01-18"]);
});

test("AC-SETUP-TYPED 3: days picked by typing but given no kind stop Save once; days only clicked never do", async () => {
  const page = await config();
  await page.fill("#dk-type", "Jan 18, Jan 19");
  await page.click("[data-pick]");
  await page.save();
  assert.deepEqual(page.sent(), []);
  assert.equal(page.say("#dk-type-x"), "Pick a mark for Jan 18 to Jan 19, then save.");
  page.at('[data-t="off"]');
  await page.save();
  assert.equal(page.sent().length, 1, "said once, then it's the trainer's call");

  const clicked = await config();
  await clicked.fill("#dk-type", "Jan 18");
  await clicked.click("[data-pick]");
  await clicked.press("2027-01-20");
  await clicked.save();
  assert.equal(clicked.sent().length, 1, "a click in the calendar replaces them");
});

test("AC-SETUP-TYPED 3: text with no date in it asks for one, and typed days picked off again don't hold Save", async () => {
  const page = await config();
  await page.fill("#dk-type", ",");
  await page.save();
  assert.match(page.say("#dk-type-x"), /^Type a date first/);
  await page.fill("#dk-type", "Jan 18");
  await page.click("[data-pick]");
  await page.click("[data-several]");
  await page.press("2027-01-18");
  assert.deepEqual(page.picked(), []);
  await page.save();
  assert.equal(page.sent().length, 1);
});

test("AC-SETUP-TYPED 3: typed dates survive a new first class day, and count for the close question", async () => {
  const page = await config();
  await page.fill("#dk-type", "Jan 18");
  await page.escape();
  assert.ok(page.shown(page.$(".dk-cf-ask")), "words in the box are a change");
  await page.click("[data-keep]");
  await page.click("[data-pick]");
  await page.escape();
  assert.ok(page.shown(page.$(".dk-cf-ask")), "so are picked days with no kind yet");
  await page.click("[data-keep]");
  await page.fill("#dk-start", "2026-12-14");
  assert.deepEqual([page.say(".dk-cf-now").slice(0, 14), page.$('[data-m="2027-01"]').getAttribute("aria-pressed")], ["Monday, Jan 18", "true"]);
  await page.save();
  assert.deepEqual(page.sent(), []);
});

/* ---- AC-SETUP-CLOSE ---- */
test("AC-SETUP-CLOSE 4: starting a save hides the close question, and nothing closes the pop-up under it", async () => {
  const g = gate(), page = await open({ over: { [ADD]: async () => { await g.wait; return { ok: true, cohort: { ...LISTED } }; } } });
  await page.filled();
  await page.escape();
  assert.ok(page.shown(page.$(".dk-cf-ask")));
  await page.save();
  assert.ok(!page.shown(page.$(".dk-cf-ask")));
  assert.ok(page.shown(page.$('#dk-s-form [type="submit"]')));
  for (const q of ["[data-drop]", "[data-keep]", '[aria-label="Close"]', ".dk-cf-f [data-x]"]) { page.$("#dk-sched-dlg " + q).click(); await page.settleAll(); }
  await page.escape();
  assert.deepEqual(page.up(), ["dk-sched-dlg"]);
  assert.ok(!page.shown(page.$(".dk-cf-ask")), "nor asks while it saves");
  g.free();
  await page.settleAll();
  assert.deepEqual(paths(page), [ADD, SCHEDULE]);
  assert.deepEqual(page.up(), ["lg-cohorts"]);
});

test("AC-SETUP-CLOSE 4: an answer that lands late never closes the next pop-up", async () => {
  const g = gate(), page = await open({ over: { [SCHEDULE]: async () => { await g.wait; return { ok: true }; } } });
  await page.list();
  await page.click('[data-cohort-cfg="C-B"]');
  await page.save();
  page.$("#dk-sched-dlg").close(); // the browser itself can still close a dialog
  await page.settleAll();
  await page.click("#c-new");
  await page.fill("#dk-num", "5678");
  g.free();
  await page.settleAll();
  assert.deepEqual(page.up(), ["dk-sched-dlg"]);
  assert.equal(page.$("#dk-num").value, "5678");
});

test("AC-SETUP-CLOSE 8: the cross, Cancel and Escape close when nothing changed and ask once when something did", async () => {
  const ways = [(p) => p.x(), (p) => p.click("#dk-sched-dlg .dk-cf-f [data-x]"), (p) => p.escape()];
  for (const way of ways) {
    const page = await config();
    await way(page);
    assert.deepEqual(page.up(), []);
    await page.click("#dk-sched");
    await page.fill("#dk-zoom", "https://example.zoom.us/j/9");
    await way(page);
    assert.deepEqual(page.up(), ["dk-sched-dlg"]);
    page.at("[data-keep]");
    assert.match(page.say(".dk-cf-ask"), /Close without saving\?/);
    await page.click("[data-drop]");
    assert.deepEqual([page.up(), page.sent()], [[], []]);
    page.at("#dk-sched");
  }
  const page = await config();
  await page.fill("#dk-zoom", "");
  await page.x();
  await page.x();
  assert.deepEqual(page.up(), [], "asked once: a second press closes");
});

test("AC-SETUP-CLOSE 8: the second press of a double click doesn't answer the question", async () => {
  const page = await config();
  await page.fill("#dk-zoom", "");
  await page.click("#dk-sched-dlg .dk-cf-f [data-x]", { detail: 1 });
  page.$("[data-drop]").dispatch("click", { detail: 2 });
  page.$('#dk-sched-dlg [aria-label="Close"]').dispatch("click", { detail: 2 });
  await page.settleAll();
  assert.deepEqual(page.up(), ["dk-sched-dlg"]);
  assert.ok(page.shown(page.$(".dk-cf-ask")));
});

test("AC-SETUP-CLOSE 8: any edit after the question hides it, so the next close asks again", async () => {
  const edits = {
    zoom: (p) => p.fill("#dk-zoom", "https://example.zoom.us/j/9"), start: (p) => p.fill("#dk-start", "2026-12-14"), typed: (p) => p.fill("#dk-type", "Jan 18"),
    kind: async (p) => { await p.press("2026-12-31"); await p.kind("off"); }, leftovers: (p) => p.click("[data-clear]"),
  };
  for (const [name, edit] of Object.entries(edits)) {
    const page = await config(only({ holidays: ["2026-12-25", "2027-05-31"] }));
    await page.press("2026-12-30");
    await page.kind("off");
    await page.escape();
    assert.ok(page.shown(page.$(".dk-cf-ask")), name);
    await edit(page);
    assert.ok(!page.shown(page.$(".dk-cf-ask")), name + " hides it");
    assert.ok(page.shown(page.$('#dk-s-form [type="submit"]')));
    assert.ok(page.doc.activeElement !== page.$('#dk-s-form [type="submit"]'), "and focus stays with the edit");
    await page.escape();
    assert.deepEqual(page.up(), ["dk-sched-dlg"], name + ", then asks again");
    assert.ok(page.shown(page.$(".dk-cf-ask")));
  }
});

test("AC-SETUP-CLOSE 8: Keep editing puts focus back where it was", async () => {
  const page = await config();
  await page.fill("#dk-zoom", "");
  await page.escape();
  await page.click("[data-keep]");
  page.at("#dk-zoom");
  await page.press("2026-12-30");
  await page.escape();
  await page.click("[data-keep]");
  page.at('[data-d="2026-12-30"]');
});

/* ---- AC-SETUP-LAG ---- */
test("AC-SETUP-LAG 5: a new cohort stays on the desk while the list lags, until the list has it", async () => {
  const page = await open();
  await page.filled();
  await page.save();
  assert.match(page.say("#c-list"), /Cohort 1234.*starts Mon, Jan 4\. No Zoom link/);
  await page.click('[data-cohort-cfg="C-1234"]');
  await page.fill("#dk-zoom", ZOOM);
  await page.save();
  assert.equal(page.say("#c-msg"), "Cohort 1234 saved.");
  page.at('[data-cohort-cfg="C-1234"]');
  assert.match(page.say("#c-list"), /Cohort 1234.*starts Mon, Jan 4\. Zoom link set/, "with what was saved here");
  await page.click('[data-cohort-cfg="C-B"]');
  await page.save();
  assert.equal(page.say("#c-msg"), "Cohort B saved.");
  assert.match(page.say("#c-list"), /Cohort 1234/, "saving another cohort keeps it too");

  page.live.cohorts.push(LISTED);
  await page.click('[data-cohort-cfg="C-B"]');
  await page.save();
  assert.match(page.say("#c-list"), /Cohort 1234.*starts Mon, Jan 4\. Zoom link set/, "a list with the cohort but not its dates is still behind");
  assert.equal(page.$$('[data-cohort-cfg="C-1234"]').length, 1);

  page.live.cohorts[2] = { ...LISTED, start: "2027-01-11", holidays: [] };
  await page.click('[data-cohort-cfg="C-B"]');
  await page.save();
  assert.match(page.say("#c-list"), /Cohort 1234.*starts Mon, Jan 11/, "the list has it, so the list is right");
  page.live.cohorts.pop();
  await page.click('[data-cohort-cfg="C-B"]');
  await page.save();
  assert.doesNotMatch(page.say("#c-list"), /1234/, "and gone from the list is gone");
});

test("AC-SETUP-LAG 5: a new cohort removed in Admin doesn't come back with the next list", async () => {
  const page = await open();
  await page.filled();
  await page.save();
  await page.click('[data-cohort-rm="C-1234"]');
  page.live.over = { "/owner/confirm": () => ({ ok: true, confirmId: "stub", phrase: "delete it", notBefore: 0 }), "/trainer/cohort/delete": () => ({ ok: true }) };
  await page.click("#bk-start");
  await page.fill("#bk-typed", "delete it");
  page.$("#bk-hold").dispatch("pointerdown");
  await page.wait(10000);
  await page.settleAll();
  assert.deepEqual(page.up(), []);
  assert.match(page.say("#bk-said"), /^Cohort 1234 deleted/);
  assert.doesNotMatch(page.say("#c-list"), /1234/);
  await page.list();
  await page.click('[data-cohort-cfg="C-B"]');
  await page.save();
  assert.doesNotMatch(page.say("#c-list"), /1234/);
});

test("AC-SETUP-LAG 5: the message names the cohort that was saved, whatever the list says", async () => {
  const page = await open();
  await page.list();
  await page.click('[data-cohort-cfg="C-B"]');
  page.live.cohorts.pop();
  await page.save();
  assert.equal(page.say("#c-msg"), "Cohort B saved.");
});

/* ---- AC-SETUP-WORDS ---- */
test("AC-SETUP-WORDS 7: a new cohort's leftover days are marked, not saved, and the tick takes them out and back", async () => {
  const page = await open();
  await page.fresh();
  await page.fill("#dk-num", "1234");
  await page.fill("#dk-start", "2027-01-04");
  await page.press("2027-01-18");
  await page.kind("off");
  await page.fill("#dk-start", "");
  page.$("#dk-start").dispatch("focusout");
  assert.equal(page.say("#dk-left"), "1 day off is marked: Jan 18.");
  await page.fill("#dk-start", "2027-03-01");
  assert.match(page.say("#dk-left"), /Jan 18\. Saving keeps it/);
  await page.tick("#dk-none");
  assert.ok(!page.shown(page.$("#dk-left")));
  assert.equal(page.states()[3], "None this time");
  await page.tick("#dk-none", false);
  assert.match(page.say("#dk-left"), /Jan 18/);
  await page.tick("#dk-none");
  await page.save();
  assert.deepEqual(page.sent()[1][1].holidays, [], "none means none");
});

test("AC-SETUP-WORDS 7: marking a day after the tick unticks it, and the leftovers come back too", async () => {
  const page = await open();
  await page.fresh();
  await page.fill("#dk-num", "1234");
  await page.fill("#dk-start", "2027-01-04");
  await page.press("2027-01-18");
  await page.kind("off");
  await page.fill("#dk-start", "2027-03-01");
  await page.tick("#dk-none");
  await page.press("2027-03-05");
  await page.kind("off");
  assert.equal(page.$("#dk-none").checked, false);
  assert.match(page.say("#dk-left"), /Jan 18/);
  assert.equal(page.states()[3], "1 marked");
});

test("AC-SETUP-KEYS 9: with Pick several on, Shift and an arrow add to the picked days", async () => {
  const page = await config();
  await page.month("2027-01");
  await page.click("[data-several]");
  await page.press("2027-01-05");
  await page.press("2027-01-07");
  await page.key("ArrowRight", { shiftKey: true });
  assert.deepEqual(page.picked(), ["2027-01-05", "2027-01-07", "2027-01-08"]);
  page.at('[data-d="2027-01-08"]');
});

/* ---- AC-SETUP-EVENTS ----
   Charles, Dec 28: "have like an event where we can mark. So we can put like the QC and the portfolio and just
   kind of like any meeting or like additional meeting outside of our daily classroom link". The marks show only
   for a cohort record that carries an events list, the way shiftedDays works. */
const EV = (over) => ({ cohorts: [{ ...A, events: [], ...over }] });

test("AC-SETUP-EVENTS: with an events list the panel marks QC, portfolio and meeting days, each with a time", async () => {
  const page = await config(EV());
  assert.equal(page.say("#dk-off-h"), "Special dates");
  assert.equal(page.say("#dk-off-help"), "Days off, plus the QC, portfolio and meeting days learners see on Home.");
  assert.deepEqual(page.$$("#dk-sched-dlg [data-t]").map(words), ["No class", "QC", "Portfolio", "Meeting"]);
  await page.press("2026-12-30");
  assert.ok(!page.shown(page.$(".dk-cf-tm")), "no time until a timed mark is picked");
  await page.kind("qc");
  assert.ok(page.shown(page.$(".dk-cf-tm")), "QC takes a time");
  assert.equal(words(page.$('label[for="dk-time"]')), "Time, US Eastern");
  assert.equal(page.say(".dk-cf-r"), "Still a class day, so lessons and due dates stay where they are.");
  await page.fill("#dk-time", "10:30");
  assert.match(words(page.day("2026-12-30")), /QC10:30 AM/);
  assert.equal(page.day("2026-12-30").getAttribute("aria-label"), "Wednesday, Dec 30. Week 4, Day 2, QC at 10:30 AM US Eastern");
  assert.equal(page.states()[3], "3 marked", "the days off and the marked days together");
  await page.kind("meeting");
  assert.equal(page.say(".dk-cf-r"), "An extra meeting outside the daily class link. Still a class day, so lessons and due dates stay where they are.");
  assert.equal(page.$("#dk-time").value, "10:30", "the time it already had stays");
});

test("AC-SETUP-EVENTS: saving keeps the days off, sends the whole list, and leaves entries it never touched alone", async () => {
  const kept = { date: "2027-01-20", kind: "portfolio", time: "14:00", zone: "America/New_York", note: "from the service" };
  const page = await config(EV({ events: [kept] }));
  await page.press("2026-12-30");
  await page.kind("qc");
  await page.fill("#dk-time", "10:30");
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, {
    cohort: "C-A", holidays: ["2026-12-25", "2027-01-01"], start: "2026-12-07",
    events: [{ date: "2026-12-30", kind: "qc", time: "10:30", zone: "America/New_York" }, kept],
  }]], "the holidays already saved are still there, and the untouched entry goes back as it came");
});

test("AC-SETUP-EVENTS: a mark pressed again clears it, and a mark with no time stops Save", async () => {
  const page = await config(EV());
  await page.press("2026-12-30");
  await page.kind("portfolio");
  assert.equal(page.states()[3], "Needs a time");
  await page.save();
  assert.deepEqual(page.sent(), [], "nothing goes without the time");
  page.at("#dk-time");
  assert.equal(page.say("#dk-s-line"), "Before you save: a time.");
  assert.equal(page.say("#dk-off-x"), "Set a time for Dec 30.");
  await page.kind("portfolio");
  assert.equal(page.states()[3], "2 marked", "the same mark again clears the day");
  assert.ok(!page.shown(page.$(".dk-cf-tm")));
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, { cohort: "C-A", holidays: ["2026-12-25", "2027-01-01"], start: "2026-12-07" }]], "nothing changed, so no events go");
});

test("AC-SETUP-EVENTS: a record with no events list saves exactly as it always did", async () => {
  const page = await config();
  assert.ok(!page.$(".dk-cf-tm"), "no time box");
  await page.press("2026-12-30");
  await page.kind("off");
  await page.kind("off");
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, { cohort: "C-A", holidays: ["2026-12-25", "2027-01-01"], start: "2026-12-07" }]], "a day off cleared again, and no events key");
});

/* ---- AC-SETUP-TIMES: Charles, Dec 28: "the trainer can just mark and then let it know that it's been Eastern times".
   Shown only for a cohort record that carries a classTimes list. ---- */
const Z = "America/New_York";
const CT = (classTimes) => ({ cohorts: [{ ...A, classTimes }] });
const SAME = { cohort: "C-A", holidays: ["2026-12-25", "2027-01-01"], start: "2026-12-07" };
const boxes = (page) => page.$$(".dk-cf-times input").map((n) => n.value || n.getAttribute("value"));

test("AC-SETUP-TIMES: class times are added, changed and taken off, and go as one sorted list in US Eastern", async () => {
  const kept = { time: "13:30", zone: Z, note: "from the service" };
  const page = await config(CT([{ time: "10:30", zone: Z }, kept]));
  assert.match(page.say(".dk-cf-times"), /^Class times ?Add a time ?Eastern time ?Learners see their own time zone\.$/);
  assert.deepEqual(boxes(page), ["10:30", "13:30"]);
  await page.click("[data-ct-add]");
  page.at('[data-ct="2"]', "a new box is ready to type in");
  await page.fill('[data-ct="2"]', "09:15");
  await page.click('[data-ct-no="0"]');
  assert.deepEqual(boxes(page), ["13:30", "09:15"]);
  page.at("[data-ct-add]");
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, { ...SAME, classTimes: [{ time: "09:15", zone: Z }, kept] }]], "the one it never touched goes back as it came");
});

test("AC-SETUP-TIMES: an empty box or the same time twice is not saved, and nothing changed sends no list", async () => {
  const page = await config(CT([{ time: "10:30", zone: Z }]));
  await page.click("[data-ct-add]");
  await page.click("[data-ct-add]");
  await page.fill('[data-ct="2"]', "10:30");
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, SAME]]);
  const off = await config(CT([{ time: "10:30", zone: Z }]));
  await off.click('[data-ct-no="0"]');
  await off.save();
  assert.deepEqual(off.sent(), [[SCHEDULE, { ...SAME, classTimes: [] }]], "the last one off clears them");
});

test("AC-SETUP-TIMES: four times at most, a change asks before it is lost, and a record with no list shows none", async () => {
  const page = await config(CT([]));
  for (let i = 0; i < 4; i++) await page.click("[data-ct-add]");
  assert.ok(!page.shown(page.$("[data-ct-add]")));
  await page.fill('[data-ct="0"]', "10:30");
  await page.x();
  assert.ok(page.up().includes("dk-sched-dlg"), "it asks first");
  const old = await config();
  assert.equal(old.$(".dk-cf-times"), null);
  await old.save();
  assert.deepEqual(old.sent(), [[SCHEDULE, SAME]]);
});

test("AC-SETUP-TIMES: times that couldn't be confirmed are still there, and go again", async () => {
  const page = await config({ ...CT([]), over: { [SCHEDULE]: drop } });
  await page.click("[data-ct-add]");
  await page.fill('[data-ct="0"]', "10:30");
  await page.save();
  assert.match(page.say("#dk-s-err"), UNSURE);
  page.live.over = {};
  await page.save();
  const list = [{ time: "10:30", zone: Z }];
  assert.deepEqual(page.sent().map((q) => q[1].classTimes), [list, list]);
});

test("AC-SETUP-EVENTS: a mark still without a time never goes, also when the first class day moves past it", async () => {
  const kept = { date: "2027-01-20", kind: "qc", time: "11:00", zone: Z, note: "from the service" };
  const page = await config({ cohorts: [{ ...A, events: [kept] }] });
  await page.press("2026-12-30");
  await page.kind("meeting");
  await page.fill("#dk-start", "2027-01-04");
  await page.save();
  assert.equal(page.sent().length, 1, "the day is no longer a class day, so Save goes");
  assert.deepEqual(page.sent()[0][1].events || [kept], [kept]);
});

/* ---- AC-SETUP-CHANGES: Charles, Dec 29: "Moving a class, build it as drawn." One class on one day gets a new start
   or is cancelled. Shown only for a cohort record that carries a classChanges list beside its class times. ---- */
const TWO = [{ time: "10:30", zone: Z }, { time: "13:30", zone: Z }];
const CH = (classChanges, over) => ({ cohorts: [{ ...A, classTimes: TWO, classChanges, ...over }] });
const change = (date, time, to) => ({ date, time, to, zone: Z });
const row = (page, time) => {
  const input = page.$(`[data-mv="${time}"]`), at = input.parentNode;
  return { time: input.hidden ? "" : input.value, says: words(at.querySelector("p")), button: words(at.querySelector("button")) };
};

test("AC-SETUP-CHANGES: a class moves to a new time for one day, the calendar and counts say so, and it is saved", async () => {
  const page = await config(CH([]));
  await page.press("2026-12-30");
  assert.equal(page.say("#dk-mv-h"), "Classes this day, US Eastern");
  assert.deepEqual([row(page, "10:30"), row(page, "13:30")], [{ time: "10:30", says: "", button: "" }, { time: "13:30", says: "", button: "" }]);
  await page.fill('[data-mv="13:30"]', "15:00");
  page.at('[data-mv="13:30"]', "the box being typed in keeps focus");
  assert.deepEqual(row(page, "13:30"), { time: "15:00", says: "Moved from 1:30 PM", button: "Undo" });
  assert.equal(page.say(".dk-cf-r"), "Learners see the new time in their own time zone.");
  assert.match(page.say('[data-d="2026-12-30"]'), /Moved ?3:00 PM/);
  assert.match(page.$('[data-d="2026-12-30"]').getAttribute("aria-label"), /1:30 PM class moved to 3:00 PM, US Eastern/);
  assert.equal(page.states()[3], "3 marked");
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, { ...SAME, classChanges: [change("2026-12-30", "13:30", "15:00")] }]]);
});

test("AC-SETUP-CHANGES: a class is cancelled and undone in place, and an undone one sends nothing", async () => {
  const page = await config(CH([]));
  await page.press("2026-12-30");
  await page.click('[data-mv-x="13:30"]');
  page.at('[data-mv-x="13:30"]', "Undo is under the finger that cancelled");
  assert.deepEqual(row(page, "13:30"), { time: "", says: "Cancelled for this day", button: "Undo" });
  assert.equal(page.say(".dk-cf-r"), "Learners see that this class is off.");
  assert.match(page.say('[data-d="2026-12-30"]'), /Cancelled ?1:30 PM/);
  await page.click('[data-mv-x="10:30"]');
  assert.equal(page.say(".dk-cf-r"), "Learners see that these classes are off.");
  assert.match(page.say('[data-d="2026-12-30"]'), /2 cancelled/);
  await page.click('[data-mv-x="10:30"]');
  await page.click('[data-mv-x="13:30"]');
  assert.equal(page.states()[3], "2 marked");
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, SAME]]);
});

test("AC-SETUP-CHANGES: an emptied box never cancels a class, and its usual time typed back is no change", async () => {
  const page = await config(CH([]));
  await page.press("2026-12-30");
  await page.fill('[data-mv="13:30"]', "");
  assert.equal(row(page, "13:30").says, "");
  page.$('[data-mv="13:30"]').dispatch("focusout");
  assert.equal(row(page, "13:30").time, "13:30", "its time is back once focus leaves");
  await page.fill('[data-mv="13:30"]', "15:00");
  await page.fill('[data-mv="13:30"]', "13:30");
  await page.save();
  assert.deepEqual(page.sent(), [[SCHEDULE, SAME]]);
});

test("AC-SETUP-CHANGES: a saved change opens again, and keeps every field the service sent", async () => {
  const kept = { ...change("2026-12-30", "13:30", "15:00"), note: "from the service" }, past = change("2026-12-08", "09:00", "");
  const page = await config(CH([past, kept]));
  await page.press("2026-12-30");
  assert.equal(row(page, "13:30").says, "Moved from 1:30 PM");
  await page.click('[data-mv-x="10:30"]');
  await page.save();
  assert.deepEqual(page.sent()[0][1].classChanges, [past, kept, change("2026-12-30", "10:30", "")]);
});

test("AC-SETUP-CHANGES: a change goes with its class: a day off or a class time taken away drops it", async () => {
  const list = [change("2026-12-30", "13:30", "15:00"), change("2026-12-31", "10:30", "")];
  const off = await config(CH(list));
  await off.press("2026-12-30");
  await off.kind("off");
  assert.ok(!off.shown(off.$(".dk-cf-mv")), "no classes to change on a day off");
  await off.save();
  assert.deepEqual(off.sent()[0][1].classChanges, [list[1]]);
  const gone = await config(CH(list));
  await gone.click('[data-ct-no="1"]');
  assert.equal(gone.$('[data-mv="13:30"]'), null);
  await gone.save();
  assert.deepEqual(gone.sent()[0][1].classChanges, [list[1]]);
});

test("AC-SETUP-CHANGES: only one day at a time, never a passed one, and never without the list", async () => {
  const page = await config(CH([]));
  await page.press("2026-12-30");
  await page.press("2026-12-31", { shiftKey: true });
  assert.ok(!page.shown(page.$(".dk-cf-mv")), "two days");
  await page.press("2026-12-08");
  assert.ok(!page.shown(page.$(".dk-cf-mv")), "a passed day");
  const old = await config(CT(TWO));
  await old.press("2026-12-30");
  assert.ok(!old.shown(old.$(".dk-cf-mv")), "a record with no list");
  await old.save();
  assert.deepEqual(old.sent(), [[SCHEDULE, SAME]]);
});

test("AC-SETUP-CHANGES: a change that couldn't be confirmed is still there, and goes again", async () => {
  const page = await config({ ...CH([]), over: { [SCHEDULE]: drop } });
  await page.press("2026-12-30");
  await page.click('[data-mv-x="13:30"]');
  await page.save();
  page.live.over = {};
  await page.save();
  const list = [change("2026-12-30", "13:30", "")];
  assert.deepEqual(page.sent().map((q) => q[1].classChanges), [list, list]);
});
