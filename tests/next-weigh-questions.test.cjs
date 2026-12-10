// Week 2 (Charles, Dec 10): the daily deliverable lists become 2 or 3 guidance questions, what a good FDE would
// weigh, with no count and nothing to hand in. Other weeks keep their lists until he has seen Week 2.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const NEXT = path.join(__dirname, "..", "next");
function lesson(id) {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(NEXT, id + "-data.js"), "utf8"), ctx);
  return ctx.window.LESSON;
}
const W2 = ["w02d1", "w02d2", "w02d3", "w02d4", "w02d5"];
const ORDERS = /\b(commit|submit|hand[- ]in|add (an? )?\w*\.md|NOTES\.md|EVAL\.md|deliverable)\b/i;

test("Week 2: each day has 2 or 3 questions and no deliverable list", () => {
  for (const id of W2) {
    const L = lesson(id);
    assert.equal(L.deliverable.length, 0, id + ": no deliverable lines");
    assert.ok(Array.isArray(L.weigh) && L.weigh.length >= 2 && L.weigh.length <= 3, id + ": 2 or 3 questions");
    for (const q of L.weigh) {
      assert.match(q, /\?/, id + ": each item asks something: " + q);
      assert.doesNotMatch(q, ORDERS, id + ": no hand-in wording: " + q);
    }
  }
});

test("Week 2 pages: the no-JavaScript grid shows the questions, not a deliverable", () => {
  for (const id of W2) {
    const s = fs.readFileSync(path.join(NEXT, id + ".html"), "utf8");
    assert.match(s, /<h3 class="sub-h">Worth weighing today<\/h3>/, id);
    assert.doesNotMatch(s, /Today’s deliverable|Commit this to your project repo/, id);
  }
});

test("Progress tab: questions show with no count and say there is nothing to hand in", () => {
  const js = fs.readFileSync(path.join(NEXT, "lesson.js"), "utf8");
  assert.match(js, /<summary>Worth weighing today <span class="hint">Questions to think through\. Nothing to hand in\.<\/span><\/summary>/);
  assert.match(js, /L\.weigh && L\.weigh\.length \?/, "questions come first when a day has them");
});

test("Other weeks are unchanged until Week 2 is approved", () => {
  for (const id of ["w01d2", "w03d1", "w04d1", "w05d1"]) {
    const L = lesson(id);
    assert.ok(L.deliverable.length > 0, id + " keeps its list");
    assert.equal(L.weigh, undefined, id + " has no questions yet");
  }
});
