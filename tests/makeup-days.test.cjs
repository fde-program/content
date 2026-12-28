"use strict";
// The make-up rule (assets/js/makeup-days.js) with no page: one worked example by hand, then generated calendars.
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/makeup-days.js");

const { plan, RULES } = globalThis.FDEMakeUp;
const LTM = RULES.ltm, START = "2027-01-04"; // a Monday; weekday 50 is Fri, Mar 12
const make = (off = [], shifted = [], start = START) => plan(start, off, shifted, LTM);
const step = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
const weekday = (s) => new Date(s).getUTCDay();
const dates = (p, w) => { const { tickets, pr, demo } = p.weeks[w]; return { tickets, pr, demo }; };

test("AC-MAKEUP-RULE: the worked example, Monday Feb 15 of Week 7 off", () => {
  const crunch = make(["2027-02-15"]), shift = make(["2027-02-15"], ["2027-02-15"]);
  assert.deepEqual(dates(crunch, 7), { tickets: "2027-02-16", pr: "2027-02-19", demo: "2027-02-22" });
  assert.deepEqual(dates(shift, 7), { tickets: "2027-02-17", pr: "2027-02-22", demo: "2027-02-23" });
  assert.equal(crunch.weeks[6].demo, "2027-02-16");
  assert.equal(shift.weeks[6].demo, "2027-02-16");
  assert.deepEqual(crunch.on["2027-02-16"], [31, 32]);
  assert.deepEqual([crunch.spare, shift.spare], [4, 3]);
  assert.deepEqual([crunch.last, shift.last], ["2027-03-12", "2027-03-12"]);
  assert.deepEqual([crunch.closes["2027-02-15"], shift.closes["2027-02-15"]], ["2027-02-11", "2027-02-11"]);
  assert.equal(crunch.opens, "2027-02-08", "Week 5's demo is when Project 1 is delivered");
});

test("AC-MAKEUP-RULE: with no day off, tickets are Tuesday, the pull request Friday and the demo Monday", () => {
  const p = make();
  assert.deepEqual(dates(p, 1), { tickets: "2027-01-05", pr: "2027-01-08", demo: "2027-01-11" });
  assert.deepEqual(dates(p, 9), { tickets: "2027-03-02", pr: "2027-03-05", demo: "2027-03-08" });
  assert.deepEqual([p.first, p.final, p.spare], [START, "2027-03-12", 4]);
});

test("AC-MAKEUP-RULE: a Friday off gives tickets on Monday and the pull request on Thursday", () => {
  const p = make(["2027-02-26"]);
  assert.deepEqual(dates(p, 8), { tickets: "2027-02-22", pr: "2027-02-25", demo: "2027-03-01" });
  assert.equal(p.closes["2027-02-26"], "2027-02-18", "its two-lesson day is Monday, so the choice ends the Thursday before that");
});

test("AC-MAKEUP-RULE: Shift is only for days after Project 1 is delivered, and that delivery rolls past a day off", () => {
  assert.equal(make(["2027-02-08"], ["2027-02-08"]).how["2027-02-08"], "crunch");
  assert.equal(make(["2027-02-09"], ["2027-02-09"]).how["2027-02-09"], "shift");
  const rolled = make(["2027-02-08", "2027-02-09"], ["2027-02-09"]);
  assert.equal(rolled.opens, "2027-02-10");
  assert.equal(rolled.how["2027-02-09"], "crunch");
});

test("AC-MAKEUP-RULE: two days off with different choices, and a crunched week that starts on a Tuesday", () => {
  const both = make(["2027-02-15", "2027-02-17"], ["2027-02-17"]);
  assert.deepEqual(both.weeks[7], { days: ["2027-02-16", "2027-02-18", "2027-02-19", "2027-02-22"], two: ["2027-02-16"], left: 0, tickets: "2027-02-16", pr: "2027-02-22", demo: "2027-02-23" });
  const later = make(["2027-02-15", "2027-02-25"], ["2027-02-15"]);
  assert.deepEqual(later.weeks[8].days, ["2027-02-23", "2027-02-24", "2027-02-26", "2027-03-01"], "Week 8 keeps the dates it had");
  assert.deepEqual(later.weeks[8].two, ["2027-02-23"]);
});

test("AC-MAKEUP-RULE: Thanksgiving, a Thursday and Friday off in a row, crunched, shifted and one of each", () => {
  const off = ["2027-11-25", "2027-11-26"], week8 = (shifted) => make(off, shifted, "2027-10-04");
  const crunch = week8([]), shift = week8(off), each = week8(["2027-11-26"]);
  assert.deepEqual(dates(crunch, 8), { tickets: "2027-11-22", pr: "2027-11-24", demo: "2027-11-29" });
  assert.deepEqual(crunch.weeks[8].two, ["2027-11-22", "2027-11-23"]);
  assert.deepEqual(crunch.weeks[8].days.flatMap((d) => crunch.on[d]), [36, 37, 38, 39, 40], "all five lessons fit before the holiday");
  assert.deepEqual(dates(shift, 8), { tickets: "2027-11-23", pr: "2027-11-30", demo: "2027-12-01" });
  assert.deepEqual(shift.weeks[8].two, []);
  assert.deepEqual(dates(each, 8), { tickets: "2027-11-22", pr: "2027-11-29", demo: "2027-11-30" });
  assert.deepEqual([crunch, shift, each].map((p) => [p.spare, p.last, p.final]), [4, 2, 3].map((n) => [n, "2027-12-10", "2027-12-10"]));
  for (const p of [crunch, shift]) assert.deepEqual(off.map((d) => p.closes[d]), ["2027-11-18", "2027-11-18"]);
});

test("AC-MAKEUP-RULE: three days off in a week don't fit two lessons a day, and one shift makes room", () => {
  const off = ["2027-02-15", "2027-02-16", "2027-02-17"], tight = make(off.slice(0, 2)), full = make(off);
  assert.deepEqual([tight.weeks[7].two.length, tight.weeks[7].left], [2, 0]);
  assert.equal(full.weeks[7].left, 1);
  assert.equal(full.on["2027-02-18"].length, 2, "never three");
  assert.equal(make(off, ["2027-02-17"]).weeks[7].left, 0);
  assert.equal(make(["2027-02-15", "2027-02-16", "2027-02-17", "2027-02-18", "2027-02-19"]).weeks[7].left, 5);
});

test("AC-MAKEUP-RULE: a day off in Week 10 takes a spare day, and the final delivery day is never guessed", () => {
  const spare = make(["2027-03-10"]);
  assert.deepEqual([spare.how["2027-03-10"], spare.spare, spare.final], ["spare", 3, "2027-03-12"]);
  assert.deepEqual(spare.weeks[9], make().weeks[9]);
  assert.equal(make(["2027-03-08"]).weeks[9].demo, "2027-03-09", "a demo on a day off goes to the next class day");
  const final = make(["2027-03-12"]);
  assert.deepEqual([final.how["2027-03-12"], final.final, final.last, final.weeks[10].pr, final.spare], ["final", "", "2027-03-12", "", 4]);
});

test("AC-MAKEUP-RULE: a Week 10 date is treated by the lesson week it holds after the shifts before it", () => {
  const off = ["2027-02-15", "2027-03-08"], crunch = make(off, off.slice(0, 1)), shift = make(off, off);
  assert.deepEqual([crunch.how["2027-03-08"], crunch.weekOf["2027-03-08"], crunch.spare], ["crunch", 9, 3]);
  assert.deepEqual(crunch.weeks[9].two, ["2027-03-02"]);
  assert.deepEqual([shift.how["2027-03-08"], shift.spare, shift.weeks[9].pr], ["shift", 2, "2027-03-09"]);
  assert.equal(make(["2027-02-15", "2027-03-09"], off).how["2027-03-09"], "spare", "no lesson falls on the next day");
  assert.equal(make(off).how["2027-03-08"], "spare", "without the shift it holds none either");
});

test("AC-MAKEUP-RULE: with the four spare days used, the next day off is crunched whatever was asked", () => {
  const off = ["2027-02-15", "2027-02-16", "2027-02-22", "2027-02-23", "2027-03-01"], p = make(off, off);
  assert.deepEqual(off.map((d) => p.how[d]), ["shift", "shift", "shift", "shift", "crunch"]);
  assert.deepEqual([p.spare, p.final], [0, "2027-03-12"]);
  assert.equal(make([...off.slice(0, 4), "2027-03-09"], off).how["2027-03-09"], "crunch", "Week 9 is taught on that day by then");
});

test("AC-MAKEUP-RULE: over 4,000 made-up calendars the promises hold", () => {
  let seed = 20270104;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  let shifts = 0, stuck = 0;
  for (let i = 0; i < 4000; i++) {
    const at = seed, start = step(START, random(28)), end = make([], [], start).last;
    const from = random(3) ? 0 : random(56), span = from ? 12 : 68; // a third of them bunch their days off
    const off = [...new Set(Array.from({ length: random(9) }, () => step(start, from + random(span))))].filter((d) => d <= end), asked = off.filter(() => random(2));
    const p = make(off, asked, start), why = `seed ${at}: ${start} off ${off} shift ${asked}`;
    const order = p.days.flatMap((d) => p.on[d]), left = Object.values(p.weeks).reduce((n, w) => n + w.left, 0);
    assert.equal(p.last, end, "the end date holds, " + why);
    assert.ok(p.days.every((d) => weekday(d) % 6 && !off.includes(d) && p.on[d].length <= 2), "class days only, two lessons at most, " + why);
    assert.ok(order.every((n, k) => !k || n > order[k - 1]), "in order, " + why);
    assert.equal(order.length + left, 45, "every lesson is taught once or named as not fitting, " + why);
    const spent = Object.values(p.how).filter((h) => h === "shift" || h === "spare").length;
    assert.equal(p.spare, 4 - spent, "spare days, " + why);
    assert.ok(p.spare >= 0);
    for (let w = 1; w < 10; w++) {
      const { days, tickets, pr, demo, left: over } = p.weeks[w];
      assert.equal(over > 0, days.length < 3, why);
      if (over) continue;
      assert.ok(p.on[tickets].includes(w * 5 - 3) && p.on[pr].includes(w * 5) && (demo > pr || !demo), "week " + w + ", " + why);
    }
    assert.deepEqual(make(off, off.filter((d) => p.how[d] === "shift"), start), p, "a choice that can't stand reads as none, " + why);
    if (off.length) {
      const [gone, ...rest] = off;
      assert.deepEqual(make([...rest, gone], asked, start), p, "the order they were marked in doesn't matter, " + why);
      const before = p.days.filter((d) => off.every((x) => d < x) && p.weekOf[d] < Math.min(...off.map((x) => p.weekOf[x] || 99)));
      const none = make([], [], start);
      before.forEach((d) => assert.deepEqual(p.on[d], none.on[d], "earlier weeks stay, " + why));
    }
    shifts += spent; stuck += left;
  }
  assert.ok(shifts > 500 && stuck > 50, "the calendars reach shifts and weeks that don't fit");
});
