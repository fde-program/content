"use strict";
// Cohort 2480 is off Monday, January 18, 2027: Week 6's demo is Tuesday, January 19, and Week 7 starts that day
// (Charles, Dec 26). Nothing else on the Client page or the curriculum page moves.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", "next", f), "utf8");
function lead(cohort, week, days = read("cohort-days.js")) {
  const box = {};
  if (days) vm.runInNewContext(days, box);
  vm.runInNewContext(read("client-lead.js"), box);
  const t = box.FDELeadWorkspace._test;
  t.state.data = { week }; t.state.cohort = cohort;
  return t;
}
const at = (m, d, h) => new Date(m === 1 ? 2027 : 2026, m - 1, d, h).getTime();
const dates = (r) => [r.asked, r.check, r.due, r.fix, r.demo].map((ms) => new Date(ms).toString().slice(0, 21));
const usual = (mon) => { // mon is a day in January; the normal week from that Monday
  const d = (n, t) => new Date(2027, 0, mon + n).toString().slice(0, 16) + t;
  return [d(0, "09:00"), d(1, "09:00"), d(4, "12:00"), d(4, "14:00"), d(7, "10:30")];
};

test("AC-MOVEDEMO-1: 2480's Week 6 and Week 7 dates, from any day of the two weeks", () => {
  const six = usual(11), seven = usual(18);
  six[4] = "Tue Jan 19 2027 10:30";
  seven[0] = "Tue Jan 19 2027 09:00";
  for (const [d, w] of [[11, 6], [14, 6], [15, 6], [18, 7], [19, 7], [22, 7]]) {
    assert.deepEqual(dates(lead("2480", w).rhythm(at(1, d, 10), 6)), six, `Week 6 seen on January ${d}`);
    assert.deepEqual(dates(lead("Cohort 2480", w).rhythm(at(1, d, 10), 7)), seven, `Week 7 seen on January ${d}`);
  }
});

test("AC-MOVEDEMO-2: 2480's weeks either side, and every other cohort, keep the usual dates", () => {
  assert.deepEqual(dates(lead("2480", 6).rhythm(at(1, 11, 10), 5)), usual(4));
  assert.deepEqual(dates(lead("2480", 6).rhythm(at(1, 11, 10), 8)), usual(25));
  for (const c of ["2567", "24801", "", null, undefined]) {
    assert.deepEqual(dates(lead(c, 6).rhythm(at(1, 14, 10), 6)), usual(11), String(c));
    assert.deepEqual(dates(lead(c, 7).rhythm(at(1, 18, 10), 7)), usual(18), String(c));
  }
});

test("AC-MOVEDEMO-3: the next step on the day off is still the ask, and tickets are Tuesday", () => {
  const t = lead("2480", 7);
  assert.equal(t.rhythm(at(1, 18, 10)).step, "ask");
  assert.equal(t.rhythm(at(1, 19, 10)).step, "check");
  assert.deepEqual([6, 7].map((w) => t.rhythm(at(1, 19, 10), w).on.demoDay), ["Tuesday", "Monday"], "the day the suggested questions name");
});

test("AC-MOVEDEMO-4: a browser holding an older cohort-days.js, or none, keeps the usual dates and doesn't break", () => {
  const older = '(function (r) { r.FDE_COHORT_DAYS = { days: function () { return { tickets: 1, pr: 4, ticketsDay: "Tuesday", prDay: "Friday" }; } }; })(globalThis);';
  for (const days of [older, ""]) assert.deepEqual(dates(lead("2480", 6, days).rhythm(at(1, 14, 10), 6)), usual(11));
});

test("AC-MOVEDEMO-5: only cohort-days.js knows the moved date", () => {
  for (const f of ["client-lead.js", "client-lead.html", "hub.js"]) assert.doesNotMatch(read(f), /2027-01-1[89]|January 19/, f);
});
