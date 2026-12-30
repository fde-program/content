"use strict";
// Cohort 2480's holiday weeks on the Client page: tickets Monday, pull request Thursday at noon, the same as the
// curriculum page. Both read next/cohort-days.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", "next", f), "utf8");
function lead(cohort, week, days = true) {
  const box = {};
  if (days) vm.runInNewContext(read("cohort-days.js"), box);
  vm.runInNewContext(read("client-lead.js"), box);
  const t = box.FDELeadWorkspace._test;
  t.state.data = { week }; t.state.cohort = cohort;
  return t;
}
const at = (m, d, h, min = 0) => new Date(m === 1 ? 2027 : 2026, m - 1, d, h, min).getTime();
const day = (ms) => new Date(ms).toString().slice(0, 21);

test("AC-LEADHOL-1: in the Dec 21 week 2480 sees Monday tickets, a Thursday noon pull request and 2 PM fixes", () => {
  for (const [w, mon] of [[3, 21]]) {
    const r = lead("2480", w).rhythm(at(12, mon, 10));
    assert.equal(day(r.check), `Mon Dec ${mon} 2026 09:00`);
    assert.equal(day(r.due), `Thu Dec ${mon + 3} 2026 12:00`);
    assert.equal(day(r.fix), `Thu Dec ${mon + 3} 2026 14:00`);
    assert.deepEqual([r.on.ticketsDay, r.on.prDay], ["Monday", "Thursday"]);
  }
});

test("AC-LEADHOL-2: the step moves from tickets on Monday to the pull request on Tuesday", () => {
  const t = lead("Cohort 2480", 4);
  assert.equal(t.rhythm(at(12, 28, 8)).step, "check");
  assert.equal(t.rhythm(at(12, 28, 23, 59)).step, "check");
  assert.equal(t.rhythm(at(12, 29, 0, 1)).step, "due");
  const r = lead("2480", 3).rhythm(at(12, 24, 12, 30));
  assert.deepEqual(Array.from(t.deadlines(r, "the approver", at(12, 24, 12, 30)), (x) => x.s), ["past", "past", "now", "next"]);
});

test("AC-LEADHOL-3: looking at another week from a holiday week uses that week's own days", () => {
  const t = lead("2480", 4), now = at(12, 29, 10);
  assert.equal(day(t.rhythm(now, 3).due), "Thu Dec 24 2026 12:00");
  assert.equal(day(t.rhythm(now, 5).check), "Wed Jan 06 2027 09:00");
  assert.equal(day(t.rhythm(now, 6).check), "Tue Jan 12 2027 09:00");
  assert.equal(day(t.rhythm(now, 5).due), "Fri Jan 08 2027 12:00");
  assert.equal(day(t.rhythm(now, 2).due), "Fri Dec 18 2026 12:00");
});

test("AC-LEADHOL-4: every other cohort, no cohort yet, and an older cached page keep Tuesday and Friday", () => {
  for (const c of ["2567", "24801", "", null, undefined]) {
    const r = lead(c, 4).rhythm(at(12, 28, 10));
    assert.deepEqual([day(r.check), day(r.due)], ["Tue Dec 29 2026 09:00", "Fri Jan 01 2027 12:00"], String(c));
  }
  assert.equal(day(lead("2480", 4, false).rhythm(at(12, 28, 10)).due), "Fri Jan 01 2027 12:00");
});

// Charles, Dec 30, for 2480 only: "they can have a PR as late as Monday", the demo is Tuesday.
test("AC-MORETIME-1: 2480's Week 4 pull request is due at the end of Monday, January 4, and its demo is Tuesday", () => {
  const t = lead("2480", 4), r = t.rhythm(at(12, 31, 13));
  assert.deepEqual([day(r.check), day(r.due), day(r.fix), day(r.demo)], ["Mon Dec 28 2026 09:00", "Mon Jan 04 2027 23:59", "Mon Jan 04 2027 23:59", "Tue Jan 05 2027 10:30"]);
  const s = (now) => Array.from(t.deadlines(t.rhythm(now, 4), "Bea", now), (x) => x.s);
  assert.deepEqual(s(at(12, 31, 13)), ["past", "now", "next", "next"], "after the old Thursday noon, nothing is late");
  assert.deepEqual(s(at(1, 3, 20)), ["past", "now", "next", "next"]);
  const monday = lead("2480", 5), w4 = monday.rhythm(at(1, 4, 20), 4);
  assert.equal(day(w4.due), "Mon Jan 04 2027 23:59", "still shown on the Monday, when the client is on Week 5");
  assert.deepEqual([day(monday.rhythm(at(1, 4, 20)).check), day(monday.rhythm(at(1, 4, 20)).due)], ["Wed Jan 06 2027 09:00", "Fri Jan 08 2027 12:00"]);
});

test("AC-MORETIME-2: a made-up later batch and one with no exceptions keep the usual days in all three weeks", () => {
  const box = {}; vm.runInNewContext(read("cohort-days.js"), box);
  for (const c of ["2463", "2567", "Cohort 2567", "12480", "24801", "", null]) for (const m of [new Date(2026, 11, 28), new Date(2027, 0, 4), new Date(2027, 0, 11)]) {
    assert.deepEqual({ ...box.FDE_COHORT_DAYS.days(c, m) }, { tickets: 1, pr: 4, ticketsDay: "Tuesday", prDay: "Friday", last: 4, lastDay: "Friday" }, c + " " + m);
  }
  assert.deepEqual({ ...box.FDE_COHORT_DAYS.days("2480", new Date(2027, 0, 11)) }, { tickets: 1, pr: 4, ticketsDay: "Tuesday", prDay: "Friday", last: 4, lastDay: "Friday" }, "2480 is back to normal after Week 5");
});

test("AC-LEADHOL-5: both pages load the one rule before their own script, and neither keeps a copy", () => {
  for (const [page, script] of [["index.html", "hub.js"], ["client-lead.html", "client-lead.js"]]) {
    const html = read(page);
    assert.ok(html.indexOf('<script src="cohort-days.js"></script>') > 0, page);
    assert.ok(html.indexOf('src="cohort-days.js"') < html.indexOf(`src="${script}"`), page);
    assert.doesNotMatch(read(script), /2026-12-2[18]|2027-01-0|January [456]/, script);
  }
});

test("the Client menu's due date follows the cohort: the next deadline, then nothing once the pull request is past", () => {
  const box = {};
  vm.runInNewContext(read("cohort-days.js"), box);
  const due = (cohort, y, m, d, h) => box.FDE_COHORT_DAYS.due(cohort, new Date(y, m - 1, d, h).getTime());
  assert.equal(due("2480", 2026, 12, 21, 10), "Mon 12/21");
  assert.equal(due("2480", 2026, 12, 22, 10), "Thu 12/24", "holiday week: tickets were Monday");
  assert.equal(due("2480", 2026, 12, 24, 13), "", "past noon Thursday");
  assert.equal(due("2510", 2026, 12, 22, 10), "Tue 12/22", "another cohort keeps the usual days");
  assert.equal(due("2510", 2026, 12, 23, 10), "Fri 12/25");
});
