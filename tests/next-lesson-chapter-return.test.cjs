"use strict";
// next/lesson.js: going back to finish a missed chapter (Charles, Dec 6: "if I had to go back to complete a single
// chapter for some reason the platform doesn't really push me there and if I click next after going back to that
// chapter it resets the progress of the chapter I go to next").
// Cause: the stepper drew the chapter you are on with its number even when it was finished before (next/lesson.js,
// the stepper loop in followStep), so a finished chapter looked reset the moment Next landed on it; and nothing
// pointed back to a missed chapter or forward past finished ones. The stored lesson state (reached, check) was never
// lost and does not change shape. These tests run the real helpers lesson.js exposes as window.FDE_CHAPTER_NAV.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const src = fs.readFileSync(path.join(__dirname, "..", "next", "lesson.js"), "utf8");
function nav() {
  const win = { FDE: { esc: (s) => String(s) } };
  win.window = win;
  vm.runInNewContext(src, win);              // no window.LESSON: lesson.js defines its helpers and stops
  assert.ok(win.FDE_CHAPTER_NAV, "lesson.js exposes FDE_CHAPTER_NAV");
  return win.FDE_CHAPTER_NAV;
}
// Day 1's stepper: 7 items, 0-6; 6 is "Checks and sources". He skipped chapter 2 (the third) and went on.
const ORDER = [0, 1, 2, 3, 4, 5, 6];
const open = (m) => (n) => m[n] || 0;

test("AC-RETURN-1: a chapter finished before keeps its check mark when Next lands on it again", () => {
  const N = nav();
  assert.equal(N.dotShowsCheck(true, true, 3, 3), true, "back on a finished chapter: still checked");
  assert.equal(N.dotShowsCheck(false, true, 3, 3), false, "first arrival: the chapter shows its number");
  assert.equal(N.dotShowsCheck(true, true, 2, 3), true, "other finished chapters stay checked");
  assert.equal(N.dotShowsCheck(false, false, 4, 3), false, "not reached: its number");
});

test("AC-RETURN-2: before finishing, the lesson names the chapter that was skipped", () => {
  const N = nav();
  const st = N.state(ORDER, [0, 1, 3, 4, 5, 6], open({}));
  assert.deepEqual(N.missedBefore(st, 6).map((r) => r.n), [2]);
  assert.equal(N.missedBefore(st, 6)[0].reached, false);
});

test("AC-RETURN-3: a chapter opened but with a check left unanswered also counts as missed", () => {
  const N = nav();
  const st = N.state(ORDER, [0, 1, 2, 3, 4, 5, 6], open({ 2: 1 }));
  const missed = N.missedBefore(st, 6);
  assert.deepEqual(missed.map((r) => [r.n, r.reached, r.open]), [[2, true, 1]]);
});

test("AC-RETURN-4: nothing is missed when the learner simply has not got there yet", () => {
  const N = nav();
  const st = N.state(ORDER, [0, 1], open({}));
  assert.deepEqual(N.missedBefore(st, 1), []);
});

test("AC-RETURN-5: after finishing the missed chapter, a skip goes past the finished ones to what is still open", () => {
  const N = nav();
  // back on chapter 2 and finished it; 3, 4 and 5 were finished earlier; the last step (6) still has a check open
  const st = N.state(ORDER, [0, 1, 2, 3, 4, 5, 6], open({ 6: 1 }));
  assert.equal(N.skipTo(st, 2, 3), 6);
  // everything after is finished: the skip goes to the last step, where the day is finished
  const all = N.state(ORDER, [0, 1, 2, 3, 4, 5, 6], open({}));
  assert.equal(N.skipTo(all, 2, 3), 6);
});

test("AC-RETURN-6: no skip when the next chapter still needs the learner, or when Next already goes there", () => {
  const N = nav();
  const st = N.state(ORDER, [0, 1, 3, 4, 5, 6], open({}));
  assert.equal(N.skipTo(st, 1, 2), null, "chapter 2 not reached: Next is the way");
  const near = N.state(ORDER, [0, 1, 2, 3, 4, 5], open({}));
  assert.equal(N.skipTo(near, 4, 5), 6, "chapter 5 finished: the skip goes on to 6");
  assert.equal(N.skipTo(near, 5, 6), null, "Next already goes to the open one");
});

test("AC-RETURN-7: the lesson wires the helpers into the stepper, the step's nav row and the Notes finish", () => {
  assert.match(src, /dotShowsCheck\(wasReached, done, n, coreN\)/, "stepper dot keeps a finished chapter's check");
  assert.match(src, /id="still-open"/, "Notes finish names what is still open from earlier");
  assert.match(src, /data-go="skip"/, "a step's nav row can skip past finished chapters");
  assert.doesNotMatch(src, /st\.(missed|open|finished)\b/, "nothing new is written into the stored lesson state");
});
