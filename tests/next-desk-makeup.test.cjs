"use strict";
process.env.TZ = "America/New_York";
// Crunch or shift in Configure cohort, on the real page scripts; the service is a stub. Names are made up.
// The rule itself is tested in makeup-days.test.cjs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage } = require("./support/page-model.cjs");

const OLD = ["trainer-ui.js", "trainer-leads.js", "trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "trainer-cohort.js", "trainer-desk.js"];
const RUN = ["makeup-days.js", ...OLD];
const SETUP = `window.URLSearchParams = function (q) { return new URL("https://desk.test/?" + String(q || "").replace(/^\\?/, "")).searchParams; };\n`;
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const SCHEDULE = "/trainer/cohort/schedule";
const M = { slug: "C-M", label: "Cohort M", start: "2027-01-04", holidays: [], shiftedDays: [] }; // Week 7 starts Mon, Feb 15
const FEB15 = "2027-02-15";

// today and clock are this browser's; service is the day the service answers with.
async function config({ cohort = {}, today = "2027-02-01", service = today, clock = "17:00", over = {}, run = RUN } = {}) {
  const live = { over, cohorts: [structuredClone({ ...M, ...cohort })] };
  const page = await openPage("next/trainer.html", {
    run, identity: { id: id(9), role: "trainer", name: "Trainer One" }, now: Date.parse(today + "T" + clock + ":00Z"), // 17:00Z is noon here
    files: { "trainer-ui.js": SETUP + fs.readFileSync(path.join(__dirname, "../assets/js/trainer-ui.js"), "utf8") },
    async answer(route, init) {
      const at = route.split("?")[0], body = init.body ? JSON.parse(init.body) : null;
      if (live.over[at]) return live.over[at](body);
      return { ok: true, ...({
        "/trainer/cohorts": { cohorts: structuredClone(live.cohorts) }, "/auth/list": { you: { id: id(9), owner: true, cohorts: ["C-M"] }, logins: [], revoked: [] },
        "/trainer/overview": { today: service, learners: [], counts: { "C-M": 6 } }, "/trainer/hidden": { hidden: [] }, "/trainer/ticket-counts": { learners: [] },
        "/trainer/final-prs": { week: 3, learners: [] }, "/trainer/leads/scope-changes": { changes: [] }, "/trainer/leads/escalations": { escalations: [] },
        "/trainer/notifications/markers": { markers: [] }, [SCHEDULE]: {},
      }[at] || {}) };
    },
  });
  page.live = live;
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.settleAll = async () => { for (let i = 0; i < 30; i++) await page.settle(); };
  page.shown = (q) => { const n = page.$(q); return !!n && [n, ...n.ancestors()].every((e) => !e.hidden); };
  page.click = async (q, more = {}) => { assert.ok(page.shown(q) && !page.$(q).disabled, q + " is there to press"); page.$(q).focus(); page.$(q).dispatch("click", more); await page.settleAll(); };
  page.fill = async (q, value) => { const n = page.$(q); n.focus(); n.value = value; n.dispatch("input"); n.dispatch("change"); await page.settleAll(); };
  page.say = (q) => words(page.$(q));
  page.day = (s) => page.$(`[data-d="${s}"]`);
  page.label = (s) => page.day(s).getAttribute("aria-label");
  page.press = async (s, more) => { if (!page.day(s)) await page.click(`[data-m="${s.slice(0, 7)}"]`); await page.click(`[data-d="${s}"]`, more); };
  page.off = async (...days) => { await page.press(days[0]); for (const s of days.slice(1)) await page.press(s, { ctrlKey: true }); await page.click('[data-t="off"]'); };
  page.choose = (k) => page.click(`[data-mk="${k}"]`);
  page.picked = () => page.$$('[data-mk][aria-pressed="true"]').map(words);
  page.table = () => page.$$(".dk-cf-mu table tr").map((r) => r.children.map(words));
  page.save = async () => { page.$("#dk-s-form").dispatch("submit", { preventDefault() {} }); await page.settleAll(); };
  page.sent = () => page.requests.filter((q) => q.url.includes(SCHEDULE)).map((q) => JSON.parse(q.init.body));
  page.until = (iso) => page.wait(Date.parse(iso) - new page.window.Date().getTime());
  page.at = (q) => assert.ok(page.doc.activeElement === page.$(q), "focus is on " + q);
  await page.settleAll();
  await page.click("#dk-sched");
  return page;
}

/* ---- AC-MAKEUP-SHOW ---- */
test("AC-MAKEUP-SHOW: No class opens Make up the day with Crunch picked, its sentence, both columns and the deadline", async () => {
  const page = await config();
  assert.ok(!page.shown(".dk-cf-mu") && page.shown(".dk-cf-ty"));
  await page.off(FEB15);
  assert.equal(page.say("#dk-cf-mu-h"), "Make up the day");
  assert.deepEqual(page.$$("[data-mk]").map(words), ["Crunch", "Shift"]);
  assert.deepEqual(page.picked(), ["Crunch"]);
  assert.equal(page.say(".dk-cf-mu-say"), "Two lessons on Tue, Feb 16. The rest of Week 7 keeps its days.");
  assert.deepEqual(page.table(), [
    ["Dates", "Crunch", "Shift"],
    ["Tickets due", "Tue, Feb 16", "Wed, Feb 17"],
    ["Pull request due", "Fri, Feb 19", "Mon, Feb 22"],
    ["Week 7 demo", "Mon, Feb 22", "Tue, Feb 23"],
    ["Week 6 demo", "Tue, Feb 16", "Tue, Feb 16"],
  ]);
  assert.equal(page.say("#dk-cf-mu-by"), "You can change this until noon on Thu, Feb 11.");
  assert.equal(page.say("#dk-s-line"), "The last class day stays Fri, Mar 12.");
  assert.equal(page.say(".dk-cf-r"), "", "the old sentence about later lessons is gone");
  assert.deepEqual(page.sent(), []);
});

test("AC-MAKEUP-SHOW: Shift changes the sentence, the dark column and the calendar, and the end date holds", async () => {
  const page = await config();
  await page.off(FEB15);
  assert.equal(page.label("2027-02-16"), "Tuesday, Feb 16. Week 7, Day 1 and Day 2, two lessons");
  assert.match(words(page.day("2027-02-16")), /2 lessons/);
  assert.match(page.label("2027-02-19"), /pull request due at noon/);
  assert.match(words(page.day("2027-02-22")), /Week 8/);
  await page.choose("shift");
  assert.equal(page.say(".dk-cf-mu-say"), "Everything after Feb 15 moves one class day. Week 10 gives up a day, with 3 spare days left.");
  assert.deepEqual(page.$$(".dk-cf-mu thead [data-on]").map(words), ["Shift"]);
  assert.deepEqual(page.$$(".dk-cf-mu td[data-on]").map(words), ["Wed, Feb 17", "Mon, Feb 22", "Tue, Feb 23", "Tue, Feb 16"]);
  assert.doesNotMatch(words(page.day("2027-02-16")), /2 lessons/);
  assert.doesNotMatch(page.label("2027-02-19"), /pull request/);
  assert.equal(page.label("2027-02-22"), "Monday, Feb 22. Week 7, Day 5, pull request due at noon");
  assert.match(words(page.day("2027-02-23")), /Week 8/);
  assert.equal(page.say("#dk-s-line"), "The last class day stays Fri, Mar 12.");
  assert.match(page.say(".dk-cf-key"), /Two lessons/);
  await page.press("2027-03-09");
  assert.equal(page.say(".dk-cf-now p"), "Week 10, spare day");
  assert.equal(page.label("2027-03-12"), "Friday, Mar 12. Week 10, final delivery, pull request due at noon");
});

test("AC-MAKEUP-SHOW: Or type dates steps aside for an open day off and comes back on a class day", async () => {
  const page = await config();
  await page.off(FEB15);
  assert.ok(!page.shown(".dk-cf-ty"));
  await page.press("2027-02-17");
  assert.ok(page.shown(".dk-cf-ty") && !page.shown(".dk-cf-mu"));
  await page.press(FEB15);
  assert.ok(page.shown(".dk-cf-mu"));
  await page.click('[data-t="off"]');
  assert.ok(page.shown(".dk-cf-ty") && !page.shown(".dk-cf-mu"));
  assert.equal(page.label("2027-02-16"), "Tuesday, Feb 16. Week 7, Day 2", "undone, the first plan is back");
});

test("AC-MAKEUP-SHOW: words still in the dates box keep it on screen, so Save never stops for a box no one can see", async () => {
  const page = await config({ cohort: { holidays: [FEB15] } });
  await page.fill("#dk-type", "Feb 40");
  await page.press(FEB15);
  assert.ok(page.shown(".dk-cf-ty") && page.shown(".dk-cf-mu"));
  await page.save();
  page.at("#dk-type");
  assert.deepEqual(page.sent(), []);
  await page.fill("#dk-type", "Feb 15");
  await page.click("[data-pick]");
  assert.ok(!page.shown(".dk-cf-ty"));
  page.at('[data-t="off"]');
});

test("AC-MAKEUP-SHOW: the table has a name, the picked column says so in words, and only that column is dark", async () => {
  const page = await config();
  const marks = () => page.$$(".dk-cf-mu thead th").slice(1).map((n) => [n.getAttribute("aria-label") || words(n), n.hasAttribute("data-on")]);
  await page.off(FEB15);
  assert.equal(page.$(".dk-cf-mu table").getAttribute("aria-label"), "Dates for each choice");
  assert.deepEqual(marks(), [["Crunch, picked", true], ["Shift", false]]);
  assert.deepEqual(page.$$(".dk-cf-mu td[data-on]").map(words), ["Tue, Feb 16", "Fri, Feb 19", "Mon, Feb 22", "Tue, Feb 16"]);
  await page.choose("shift");
  assert.deepEqual(marks(), [["Crunch", false], ["Shift, picked", true]]);
});

test("AC-MAKEUP-SHOW: marking a day off scrolls the new choice into view", async () => {
  const page = await config();
  const seen = [];
  page.$(".dk-cf-mu").scrollIntoView = () => seen.push(page.shown(".dk-cf-mu"));
  await page.press(FEB15);
  assert.deepEqual(seen, []);
  await page.click('[data-t="off"]');
  assert.deepEqual(seen, [true]);
});

/* ---- AC-MAKEUP-TOLD ---- */
test("AC-MAKEUP-TOLD: a saved Shift that can't stand any more is named with its reason by Save, open choice or closed", async () => {
  for (const today of ["2027-02-01", "2027-02-05"]) { // Feb 9's choice closes at noon on Feb 4
    const page = await config({ today, cohort: { holidays: ["2027-02-09"], shiftedDays: ["2027-02-09"] } });
    assert.equal(page.say("#dk-s-line"), "The last class day stays Fri, Mar 12.");
    await page.off("2027-02-08");
    assert.equal(page.say("#dk-s-line"), "Feb 9 is now crunched, because Shift opens after Wed, Feb 10. The last class day stays Fri, Mar 12.");
    await page.click('[data-t="off"]');
    assert.equal(page.say("#dk-s-line"), "The last class day stays Fri, Mar 12.", "undone, the Shift is back");
    await page.click('[data-t="off"]');
    await page.save();
    assert.deepEqual(page.sent()[0].shiftedDays, []);
  }
});

test("AC-MAKEUP-TOLD: a moved first class day names every Shift it undoes, and moving it back restores them", async () => {
  const both = [FEB15, "2027-02-17"], page = await config({ cohort: { holidays: both, shiftedDays: both } });
  await page.fill("#dk-start", "2027-01-18");
  assert.match(page.say("#dk-s-line"), /^Feb 15 and Feb 17 are now crunched, because Shift opens after Mon, Feb 22\. This cohort has started, .*The first class day moves from Mon, Jan 4 to Mon, Jan 18/);
  await page.fill("#dk-start", "2027-01-04");
  assert.equal(page.say("#dk-s-line"), "The last class day stays Fri, Mar 12.");
  await page.press(FEB15);
  assert.deepEqual(page.picked(), ["Shift"]);
});

test("AC-MAKEUP-TOLD: a Shift that loses its spare day, or no longer needs one, is named too", async () => {
  const four = [FEB15, "2027-02-16", "2027-02-22", "2027-03-01"], page = await config({ cohort: { holidays: four, shiftedDays: four } });
  await page.press("2027-03-01");
  await page.click('[data-t="off"]');
  await page.off("2027-03-02");
  await page.choose("shift");
  assert.equal(page.say("#dk-s-line"), "The last class day stays Fri, Mar 12.");
  await page.off("2027-03-01");
  assert.equal(page.say("#dk-s-line"), "Mar 2 is now crunched, because Week 10 has no spare days left. The last class day stays Fri, Mar 12.");

  const two = [FEB15, "2027-03-08"], freed = await config({ cohort: { holidays: two, shiftedDays: two } });
  await freed.press(FEB15);
  await freed.click('[data-t="off"]');
  assert.equal(freed.say("#dk-s-line"), "Mar 8 is now covered by Week 10’s spare days, because no lesson falls then. The last class day stays Fri, Mar 12.");
});

test("AC-MAKEUP-TOLD: a spare day in Week 10 that a Shift gives a lesson is named as crunched, until it is saved that way", async () => {
  const page = await config({ cohort: { holidays: ["2027-03-08"] } });
  await page.off(FEB15);
  assert.equal(page.say("#dk-s-line"), "The last class day stays Fri, Mar 12.");
  await page.choose("shift");
  assert.equal(page.say("#dk-s-line"), "Mar 8 is now crunched, because a Week 9 lesson falls then. The last class day stays Fri, Mar 12.");
  const saved = await config({ cohort: { holidays: [FEB15, "2027-03-08"], shiftedDays: [FEB15] } });
  assert.equal(saved.say("#dk-s-line"), "The last class day stays Fri, Mar 12.");
});

/* ---- AC-MAKEUP-NOON ---- */
const NOON = "2027-02-11T17:00:00Z", SHUT = "The choice for Feb 15 closed at noon on Thu, Feb 11.";
test("AC-MAKEUP-NOON: the switch pressed after noon on a page left open only says it closed, and focus goes to No class", async () => {
  const page = await config({ today: "2027-02-11", clock: "16:50" });
  await page.off(FEB15);
  await page.until(NOON);
  await page.choose("shift");
  assert.equal(page.say("#dk-s-err"), SHUT);
  assert.equal(page.say(".dk-cf-mu-say"), "Two lessons on Tue, Feb 16. The rest of Week 7 keeps its days.");
  assert.equal(page.say("#dk-cf-mu-by"), "This choice closed at noon on Thu, Feb 11, so Week 7 is crunched.");
  assert.ok(!page.shown('[data-mk="shift"]'));
  page.at('[data-t="off"]');
  await page.save();
  assert.deepEqual(page.sent()[0].shiftedDays, []);
});

test("AC-MAKEUP-NOON: a Shift picked before noon and saved after it stops Save once, then goes out as Crunch", async () => {
  const page = await config({ today: "2027-02-11", clock: "16:50" });
  await page.off(FEB15);
  await page.choose("shift");
  await page.until(NOON);
  await page.save();
  assert.deepEqual(page.sent(), []);
  assert.equal(page.say("#dk-s-err"), SHUT + " Two lessons on Tue, Feb 16. The rest of Week 7 keeps its days. Press Save again to send that.");
  assert.match(words(page.day("2027-02-16")), /2 lessons/, "the calendar agrees");
  await page.save();
  assert.deepEqual(page.sent(), [{ cohort: "C-M", holidays: [FEB15], start: "2027-01-04", shiftedDays: [] }]);

  const back = await config({ today: "2027-02-11", clock: "16:50", cohort: { holidays: [FEB15], shiftedDays: [FEB15] } });
  await back.press(FEB15);
  await back.choose("crunch");
  await back.until(NOON);
  await back.save();
  assert.deepEqual(back.sent(), []);
  assert.match(back.say("#dk-s-err"), /^The choice for Feb 15 closed at noon on Thu, Feb 11\. Everything after Feb 15 moves one class day\./, "a saved Shift stays, the same way");
  await back.save();
  assert.deepEqual(back.sent(), [{ cohort: "C-M", holidays: [FEB15], start: "2027-01-04" }]);
});

test("AC-MAKEUP-NOON: left open overnight, the next press anywhere says so, and Save then sends what it said", async () => {
  const page = await config({ today: "2027-02-11", clock: "14:00" });
  await page.off(FEB15);
  await page.choose("shift");
  await page.until("2027-02-12T14:00:00Z");
  await page.press("2027-02-24");
  assert.equal(page.say("#dk-s-err"), SHUT + " Two lessons on Tue, Feb 16. The rest of Week 7 keeps its days.");
  page.at('[data-d="2027-02-24"]');
  await page.save();
  assert.deepEqual(page.sent()[0].shiftedDays, []);

  const plain = await config({ today: "2027-02-11", clock: "14:00" });
  await plain.off(FEB15);
  await plain.until("2027-02-12T14:00:00Z");
  await plain.click('[data-m="2027-03"]');
  assert.equal(plain.say("#dk-s-err"), SHUT, "said even when nothing has to change");
  const same = await config({ today: "2027-02-11", clock: "14:00" });
  await same.off(FEB15);
  await same.until("2027-02-12T14:00:00Z");
  await same.save();
  assert.equal(same.sent().length, 1, "Save doesn't stop when the closed choice is what it sends");
  const later = await config({ today: "2027-02-11", clock: "14:00" });
  await later.until("2027-02-12T14:00:00Z");
  await later.off(FEB15);
  assert.equal(later.say("#dk-cf-mu-by"), "This choice closed at noon on Thu, Feb 11, so Week 7 is crunched.");
  assert.ok(!later.shown('[data-mk="shift"]'));
});

test("AC-MAKEUP-NOON: day and hour are both this browser's, whatever day the service is on", async () => {
  const ahead = await config({ service: "2027-02-12", today: "2027-02-11", clock: "16:30" });
  await ahead.off(FEB15);
  assert.ok(ahead.shown('[data-mk="shift"]'), "11:30 on Thursday here");
  const behind = await config({ service: "2027-02-11", today: "2027-02-12", clock: "14:00" });
  await behind.off(FEB15);
  assert.ok(!behind.shown('[data-mk="shift"]'), "9:00 on Friday here");
});

test("AC-MAKEUP-NOON: an unconfirmed Shift sent before noon goes out again as it was", async () => {
  const page = await config({ today: "2027-02-11", clock: "16:50", over: { [SCHEDULE]: () => { throw new Error("dropped"); } } });
  await page.off(FEB15);
  await page.choose("shift");
  await page.save();
  await page.until(NOON);
  await page.save();
  assert.equal(page.sent().length, 2);
  assert.deepEqual(page.sent()[1], page.sent()[0]);
});

/* ---- AC-MAKEUP-EDGE ---- */
test("AC-MAKEUP-EDGE: before Project 1 is delivered Shift is greyed out, with the reason and only Crunch's dates", async () => {
  const page = await config({ today: "2027-01-12" });
  await page.off("2027-02-03");
  const shift = page.$('[data-mk="shift"]');
  assert.equal(shift.getAttribute("aria-disabled"), "true");
  assert.equal(shift.getAttribute("aria-describedby"), "dk-cf-mu-by");
  assert.equal(page.say("#dk-cf-mu-by"), "Shift opens for days after Mon, Feb 8, when Project 1 is delivered. A shift before then would push work past that date.");
  assert.deepEqual(page.table()[0], ["Dates", "Crunch"]);
  shift.click();
  await page.settleAll();
  assert.deepEqual(page.picked(), ["Crunch"], "a press does nothing");
});

test("AC-MAKEUP-EDGE: three days off in a week never draw a third lesson, and Shift makes room when it can", async () => {
  const page = await config();
  await page.off("2027-02-15", "2027-02-16");
  assert.equal(page.say(".dk-cf-mu-say"), "Two lessons on Wed, Feb 17 and Thu, Feb 18. The rest of Week 7 keeps its days.");
  await page.off("2027-02-17");
  assert.equal(page.say(".dk-cf-mu-say"), "Week 7 has 2 class days left. At two lessons a day, 1 of its 5 lessons doesn’t fit. Shift makes room.");
  assert.deepEqual(page.table()[0], ["Dates", "Shift"], "no dates for a week that can't work");
  assert.equal(page.say("#dk-s-line"), "Week 7 can’t hold all its lessons. The last class day stays Fri, Mar 12.");
  await page.choose("shift");
  assert.match(page.say(".dk-cf-mu-say"), /^Everything after Feb 17 moves one class day\..* Another day off still puts two lessons on Thu, Feb 18 and Fri, Feb 19\.$/);

  const early = await config({ today: "2027-01-05" });
  await early.off("2027-01-25", "2027-01-26", "2027-01-27");
  assert.match(early.say(".dk-cf-mu-say"), /1 of its 5 lessons doesn’t fit\. You have to decide what to drop or move\.$/);
  assert.deepEqual(early.table(), []);
  await early.save();
  assert.deepEqual(early.sent()[0].holidays, ["2027-01-25", "2027-01-26", "2027-01-27"], "the days off still save");
});

test("AC-MAKEUP-EDGE: a day off in Week 10 takes a spare day with nothing to choose; the final day is named, never moved", async () => {
  const page = await config();
  await page.off("2027-03-10");
  assert.equal(page.say(".dk-cf-mu-say"), "Week 10 gives up a day, with 3 spare days left. There are no lessons to make up.");
  assert.ok(!page.shown('[data-mk="shift"]'));
  await page.off("2027-03-08");
  assert.match(page.say(".dk-cf-mu-say"), /with 2 spare days left\..* Week 9’s demo moves to Tue, Mar 9\.$/);
  await page.off("2027-03-12");
  assert.equal(page.say(".dk-cf-mu-say"), "Fri, Mar 12 is the final delivery day, and this page can’t pick another. Agree one with the client, or keep it a class day.");
  assert.equal(page.say("#dk-s-line"), "The end date stays Fri, Mar 12, but that final delivery day is marked off.");
  assert.ok(!page.shown('[data-mk="shift"]') && !page.$(".dk-cf-mu table"));
});

test("AC-MAKEUP-EDGE: with no spare days left, or too few for the days picked, Shift is greyed out and says so", async () => {
  const used = ["2027-03-08", "2027-03-09", "2027-03-10", "2027-03-11"];
  const none = await config({ cohort: { holidays: used } });
  await none.off(FEB15);
  assert.equal(none.$('[data-mk="shift"]').getAttribute("aria-disabled"), "true");
  assert.equal(none.say("#dk-cf-mu-by"), "Week 10 has no spare days left, so a shift would move the end date.");
  const few = await config({ cohort: { holidays: used.slice(1) } });
  await few.off(FEB15, "2027-02-24");
  assert.equal(few.say("#dk-cf-mu-by"), "Shift needs 2 spare days and Week 10 has 1. Pick fewer days to shift them.");
  for (const page of [none, few]) {
    const said = page.say(".dk-cf-mu-say");
    await page.choose("shift");
    assert.deepEqual([page.picked(), page.say(".dk-cf-mu-say")], [["Crunch"], said], "a press on the greyed side changes nothing");
    await page.save();
    assert.deepEqual(page.sent()[0].shiftedDays, []);
  }
});

test("AC-MAKEUP-EDGE: from noon on the Thursday before, the choice is closed, shown in words with no switch", async () => {
  const before = await config({ today: "2027-02-11", clock: "16:59" });
  await before.off(FEB15);
  assert.ok(before.shown('[data-mk="shift"]'));

  const page = await config({ today: "2027-02-11", clock: "17:00" });
  await page.off(FEB15);
  assert.ok(!page.shown('[data-mk="crunch"]') && !page.shown('[data-mk="shift"]'));
  assert.equal(page.say("#dk-cf-mu-by"), "This choice closed at noon on Thu, Feb 11, so Week 7 is crunched.");
  assert.deepEqual(page.table()[0], ["Dates", "Crunch"]);

  const kept = await config({ today: "2027-02-12", cohort: { holidays: [FEB15], shiftedDays: [FEB15] } });
  await kept.press(FEB15);
  assert.equal(kept.say("#dk-cf-mu-by"), "This choice closed at noon on Thu, Feb 11.");
  assert.deepEqual(kept.table()[0], ["Dates", "Shift"]);
  await kept.click('[data-t="off"]');
  await kept.press(FEB15);
  await kept.click('[data-t="off"]');
  assert.deepEqual(kept.table()[0], ["Dates", "Shift"], "off and on again leaves the saved choice");
  await kept.save();
  assert.deepEqual(kept.sent()[0], { cohort: "C-M", holidays: [FEB15], start: "2027-01-04" }, "and nothing changed, so no choice is sent");
});

test("AC-MAKEUP-EDGE: marked so late that its two-lesson day has passed, it says so and draws nothing on that day", async () => {
  const page = await config({ today: "2027-02-17" });
  await page.off("2027-02-19");
  assert.equal(page.say(".dk-cf-mu-say"), "Mon, Feb 15 would take two lessons, but it’s too late to change that day. You have to decide where the extra lesson goes.");
  assert.equal(page.label(FEB15), "Monday, Feb 15. Week 7, Day 1, passed");
  assert.doesNotMatch(words(page.day(FEB15)), /2 lessons/);
  assert.deepEqual(page.table(), []);
});

test("AC-MAKEUP-EDGE: several days get one choice, or the reason they can't", async () => {
  const page = await config();
  await page.off(FEB15, "2027-02-24");
  assert.match(page.say(".dk-cf-mu-say"), /^Two lessons on Tue, Feb 16 and Mon, Feb 22\. The rest of Week 7 and Week 8 keep their days\.$/);
  assert.deepEqual(page.table().map((r) => r[0]), ["Dates", "Week 7 tickets", "Week 7 pull request", "Week 7 demo", "Week 8 tickets", "Week 8 pull request", "Week 8 demo", "Week 6 demo", "Week 9 demo"], "Shift moves Week 9's demo too");
  await page.choose("shift");
  assert.match(page.say(".dk-cf-mu-say"), /moves 2 class days\. Week 10 gives up 2 days, with 2 spare days left\.$/);
  await page.press(FEB15);
  await page.choose("crunch");
  await page.press(FEB15);
  await page.press("2027-02-24", { ctrlKey: true });
  assert.match(page.say(".dk-cf-mu-say"), /^These days are made up in different ways\. Pick one way to set them all\.$/);
  assert.deepEqual(page.picked(), []);
  await page.press(FEB15);
  await page.press("2027-03-10", { ctrlKey: true });
  await page.click('[data-t="off"]');
  assert.equal(page.say(".dk-cf-mu-say"), "These days can’t share one choice: Feb 15 can still change and Mar 10 takes from Week 10’s spare days. Pick them separately.");
  assert.ok(!page.shown('[data-mk="shift"]'));
});

test("AC-MAKEUP-EDGE: Thanksgiving and the Friday after are one choice, and either way saves and opens again", async () => {
  const off = ["2027-11-25", "2027-11-26"], fall = { start: "2027-10-04" };
  const page = await config({ cohort: fall, today: "2027-11-01" });
  await page.off(...off);
  assert.equal(page.say(".dk-cf-mu-say"), "Two lessons on Mon, Nov 22 and Tue, Nov 23. The rest of Week 8 keeps its days.");
  assert.deepEqual(page.table().slice(0, 4), [
    ["Dates", "Crunch", "Shift"],
    ["Tickets due", "Mon, Nov 22", "Tue, Nov 23"],
    ["Pull request due", "Wed, Nov 24", "Tue, Nov 30"],
    ["Week 8 demo", "Mon, Nov 29", "Wed, Dec 1"],
  ]);
  await page.choose("shift");
  assert.match(page.say(".dk-cf-mu-say"), /Week 10 gives up 2 days, with 2 spare days left\.$/);
  assert.equal(page.say("#dk-s-line"), "The last class day stays Fri, Dec 10.");
  await page.save();
  assert.deepEqual([page.sent()[0].holidays, page.sent()[0].shiftedDays], [off, off]);
  const again = await config({ cohort: { ...fall, holidays: off, shiftedDays: off }, today: "2027-11-01" });
  await again.press(off[0]);
  await again.press(off[1], { ctrlKey: true });
  assert.deepEqual(again.picked(), ["Shift"]);
});

test("AC-MAKEUP-EDGE: a Week 10 date that holds a Week 9 lesson after a shift is a normal day off", async () => {
  const page = await config({ cohort: { holidays: [FEB15], shiftedDays: [FEB15] } });
  await page.off("2027-03-08");
  assert.equal(page.say(".dk-cf-mu-say"), "Two lessons on Tue, Mar 2. The rest of Week 9 keeps its days.");
  assert.deepEqual(page.picked(), ["Crunch"]);
  assert.deepEqual(page.table(), [
    ["Dates", "Crunch", "Shift"],
    ["Tickets due", "Tue, Mar 2", "Wed, Mar 3"],
    ["Pull request due", "Fri, Mar 5", "Tue, Mar 9"],
    ["Week 9 demo", "Tue, Mar 9", "Wed, Mar 10"],
    ["Week 8 demo", "Tue, Mar 2", "Tue, Mar 2"],
  ]);
  await page.choose("shift");
  assert.match(page.say(".dk-cf-mu-say"), /with 2 spare days left\.$/);
  await page.save();
  assert.deepEqual(page.sent()[0].shiftedDays, [FEB15, "2027-03-08"]);
});

test("AC-MAKEUP-EDGE: a week that can't hold its lessons shows no due flag, no 2 lessons and no lesson names", async () => {
  const page = await config({ cohort: { holidays: [FEB15, "2027-02-16", "2027-02-17"] } });
  await page.press("2027-02-19");
  assert.deepEqual([page.label("2027-02-18"), page.label("2027-02-19")], ["Thursday, Feb 18. Week 7", "Friday, Feb 19. Week 7"]);
  for (const s of ["2027-02-18", "2027-02-19"]) assert.doesNotMatch(words(page.day(s)), /2 lessons|PR due/);
  assert.match(words(page.day("2027-02-26")), /PR due/, "the weeks around it keep theirs");
});

test("AC-MAKEUP-EDGE: this day's result comes first, and another week's problem stays by Save", async () => {
  const page = await config({ cohort: { holidays: [FEB15, "2027-02-16", "2027-02-17"] } });
  await page.press("2027-02-18");
  await page.off("2027-02-24");
  assert.equal(page.say(".dk-cf-mu-say"), "Two lessons on Mon, Feb 22. The rest of Week 8 keeps its days.");
  assert.equal(page.table().at(-1).join(), "Week 7 demo,Not set,Not set", "no date for the week that can't work");
  assert.equal(page.say("#dk-s-line"), "Week 7 can’t hold all its lessons. The last class day stays Fri, Mar 12.");
  await page.choose("shift");
  assert.match(page.say(".dk-cf-mu-say"), /^Everything after Feb 24 moves one class day\..*spare days left\.$/);
  await page.press(FEB15);
  await page.choose("shift");
  assert.match(page.say(".dk-cf-mu-say"), /^Everything after Feb 15 moves one class day\./);
});

test("AC-MAKEUP-EDGE: a crunched day given back midweek leaves the taught days alone and names no lesson twice", async () => {
  const page = await config({ today: "2027-02-17", cohort: { holidays: ["2027-02-19"] } });
  assert.equal(page.label("2027-02-18"), "Thursday, Feb 18. Week 7, Day 5, pull request due at noon");
  await page.press("2027-02-19");
  await page.click('[data-t="off"]');
  assert.equal(page.label("2027-02-17"), "Wednesday, Feb 17. Week 7, Day 4, today");
  assert.equal(page.label("2027-02-18"), "Thursday, Feb 18. Week 7");
  assert.equal(page.label("2027-02-19"), "Friday, Feb 19. Week 7, pull request due at noon");
  assert.equal(page.say(".dk-cf-r"), "A normal class day. The days already taught this week don’t change.");
  await page.press("2027-02-22");
  assert.equal(page.say(".dk-cf-now p"), "Week 8, Day 1");
  assert.equal(page.say(".dk-cf-r"), "A normal class day.");
});

test("AC-MAKEUP-EDGE: a two-lesson day that is today is too late to change", async () => {
  const page = await config({ today: FEB15 });
  await page.off("2027-02-19");
  assert.match(page.say(".dk-cf-mu-say"), /^Mon, Feb 15 would take two lessons, but it’s too late to change that day\./);
  assert.equal(page.label(FEB15), "Monday, Feb 15. Week 7, Day 1, today");
  assert.deepEqual(page.table(), []);
});

test("AC-MAKEUP-EDGE: days in weeks apart show the earliest deadline and every demo that moves, once each", async () => {
  const page = await config();
  await page.off(FEB15, "2027-03-01");
  assert.equal(page.say("#dk-cf-mu-by"), "You can change this until noon on Thu, Feb 11.");
  const demos = page.table().filter((r) => / demo$/.test(r[0]));
  assert.deepEqual(demos, [
    ["Week 7 demo", "Mon, Feb 22", "Tue, Feb 23"],
    ["Week 9 demo", "Mon, Mar 8", "Wed, Mar 10"],
    ["Week 6 demo", "Tue, Feb 16", "Tue, Feb 16"],
    ["Week 8 demo", "Tue, Mar 2", "Wed, Mar 3"],
  ]);
});

/* ---- AC-MAKEUP-KEYS ---- */
test("AC-MAKEUP-KEYS: focus stays on the switch as it changes, and the sentence is announced", async () => {
  const page = await config();
  await page.off(FEB15);
  page.at('[data-t="off"]');
  await page.choose("shift");
  page.at('[data-mk="shift"]');
  await page.choose("crunch");
  page.at('[data-mk="crunch"]');
  assert.ok(page.$$("[data-mk]").every((b) => b.localName === "button" && b.getAttribute("type") === "button"));
  assert.equal(page.$(".dk-cf-mu-say").getAttribute("role"), "status");
  assert.equal(page.$(".dk-cf-mu").getAttribute("aria-labelledby"), "dk-cf-mu-h");
});

/* ---- AC-MAKEUP-SAVE ---- */
test("AC-MAKEUP-SAVE: the choice goes with the days off on the one Save, and opens again as saved", async () => {
  const page = await config();
  await page.off(FEB15);
  await page.choose("shift");
  assert.deepEqual(page.sent(), [], "nothing before Save");
  page.live.cohorts[0] = { ...M, holidays: [FEB15], shiftedDays: [FEB15] };
  await page.save();
  assert.deepEqual(page.sent(), [{ cohort: "C-M", holidays: [FEB15], start: "2027-01-04", shiftedDays: [FEB15] }]);
  await page.click("#dk-sched");
  await page.press(FEB15);
  assert.deepEqual(page.picked(), ["Shift"]);
  await page.click('[data-t="off"]');
  await page.save();
  assert.deepEqual(page.sent()[1], { cohort: "C-M", holidays: [], start: "2027-01-04", shiftedDays: [] }, "a day that's back takes its choice with it");
});

test("AC-MAKEUP-SAVE: Crunch goes out as no shifted days, and a shift that no longer stands isn't sent", async () => {
  const page = await config();
  await page.off(FEB15);
  await page.save();
  assert.deepEqual(page.sent()[0].shiftedDays, []);
  const moved = await config();
  await moved.off(FEB15);
  await moved.choose("shift");
  await moved.fill("#dk-start", "2027-01-18");
  await moved.press(FEB15);
  assert.deepEqual(moved.picked(), ["Crunch"], "Project 1 is delivered later now");
  assert.match(moved.say("#dk-s-line"), /^Feb 15 is now crunched, because Shift opens after Mon, Feb 22\. /);
  await moved.save();
  assert.deepEqual(moved.sent()[0].shiftedDays, []);
});

test("AC-MAKEUP-SAVE: only changing the choice counts for the close question, and a dropped save keeps it", async () => {
  const page = await config({ cohort: { holidays: [FEB15] }, over: { [SCHEDULE]: () => { throw new Error("dropped"); } } });
  await page.press(FEB15);
  await page.choose("shift");
  await page.click('#dk-sched-dlg [aria-label="Close"]');
  assert.ok(page.shown(".dk-cf-ask"));
  await page.click("[data-keep]");
  await page.save();
  await page.click('#dk-sched-dlg [aria-label="Close"]');
  page.live.over = {};
  await page.click("#dk-sched");
  await page.press(FEB15);
  assert.deepEqual(page.picked(), ["Shift"]);
  await page.save();
  assert.deepEqual(page.sent()[1], page.sent()[0]);
});

test("AC-MAKEUP-SAVE: the desk keeps the choice when the service confirms without a cohort and the list can't be read again", async () => {
  const page = await config();
  await page.off(FEB15);
  await page.choose("shift");
  page.live.over = { "/trainer/cohorts": () => ({ ok: false }) };
  await page.save();
  await page.click("#dk-sched");
  await page.press(FEB15);
  assert.deepEqual(page.picked(), ["Shift"]);
});

test("AC-MAKEUP-SAVE: the choices go out only when the days off or the choices changed", async () => {
  const held = { holidays: [FEB15], shiftedDays: [FEB15] }, zoom = "https://example.zoom.us/j/9";
  const page = await config({ cohort: held });
  await page.fill("#dk-zoom", zoom);
  await page.save();
  assert.deepEqual(page.sent()[0], { cohort: "C-M", holidays: [FEB15], start: "2027-01-04", zoom });
  const more = await config({ cohort: held });
  await more.off("2027-02-24");
  await more.save();
  assert.deepEqual(more.sent()[0].shiftedDays, [FEB15]);

  // The first answer is lost, so the choice may have been saved: changing it back has to be sent.
  const lost = await config({ cohort: { holidays: [FEB15] }, over: { [SCHEDULE]: () => { throw new Error("dropped"); } } });
  await lost.press(FEB15);
  await lost.choose("shift");
  await lost.save();
  await lost.choose("crunch");
  await lost.save();
  assert.deepEqual(lost.sent().map((b) => b.shiftedDays), [[FEB15], []]);
  // A lost save that never carried the choices opens again with them.
  const link = await config({ cohort: held, over: { [SCHEDULE]: () => { throw new Error("dropped"); } } });
  await link.fill("#dk-zoom", zoom);
  await link.save();
  await link.click('#dk-sched-dlg [aria-label="Close"]');
  await link.click("#dk-sched");
  await link.press(FEB15);
  assert.deepEqual(link.picked(), ["Shift"]);
  await link.save();
  assert.deepEqual(link.sent()[1], link.sent()[0]);
});

/* ---- AC-MAKEUP-OFF ---- */
test("AC-MAKEUP-OFF: without the field, or with a page that lacks the rule, the pop-up is the one from before", async () => {
  const { shiftedDays, ...plain } = M;
  const look = async (cohort, run) => {
    const page = await config({ cohort, run });
    await page.off(FEB15);
    const seen = [page.say("#dk-sched-dlg"), page.$("#dk-sched-dlg").querySelectorAll("*").map((n) => n.localName + "." + (n.getAttribute("class") || "")).join(" "), page.label("2027-02-16"), page.label("2027-02-19")];
    await page.save();
    return { page, seen, sent: page.sent() };
  };
  const without = await look({ ...plain, shiftedDays: undefined }, RUN), old = await look({}, OLD);
  assert.deepEqual(without.seen, old.seen);
  assert.deepEqual(without.sent, old.sent);
  assert.deepEqual(without.sent, [{ cohort: "C-M", holidays: [FEB15], start: "2027-01-04" }]);
  assert.match(without.seen[0], /Lessons after it move one class day later\..*The last class day moves from Fri, Mar 12 to Mon, Mar 15\./);
  assert.doesNotMatch(without.seen[0], /Crunch|Shift\b(?!, to pick)|2 lessons/);
});

/* Charles, Dec 30: "the last working day should be February 12th, not what's showing as the 16th". */
test("AC-CRUNCH-2480: two days off keep February 12, and 2480's Week 4 pull request sits on January 4", async () => {
  const base = { slug: "2480", label: "2480", start: "2026-12-07", holidays: ["2026-12-25", "2027-01-01"] };
  const crunched = await config({ today: "2026-12-30", cohort: { ...base, shiftedDays: [] } });
  assert.equal(crunched.say("#dk-s-line"), "The last class day stays Fri, Feb 12.");
  const D = crunched.window.FDETrainerDesk._test, days = D.schedOf({ ...base, shiftedDays: [] });
  assert.equal(days.length, 50);
  assert.equal(days[49], "2027-02-12");
  assert.deepEqual([days[10], days[11], days[15], days[16], days[20]], ["2026-12-21", "2026-12-21", "2026-12-28", "2026-12-28", "2027-01-04"]);
  assert.equal(D.todayDay(days), 19);
  assert.match(crunched.$('[data-d="2026-12-31"]').getAttribute("aria-label"), /^(?!.*pull request)/);
  assert.equal(D.schedOf(base)[49], "2027-02-16", "a record without the setting keeps its dates");
});
