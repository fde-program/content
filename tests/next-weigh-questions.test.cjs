// Charles, Dec 10: the daily deliverable lists become 2 or 3 guidance questions, what a good FDE would weigh, with
// no count and nothing to hand in. Week 2 first (his yes at 11:10 AM UTC), then every lesson day the same way.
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
const DAYS = fs.readdirSync(NEXT).filter((f) => /^w\d\dd\d-data\.js$/.test(f)).map((f) => f.slice(0, 5)).sort();
const ORDERS = /\b(commit|submit|hand[- ]in|add (an? )?\w*\.md|NOTES\.md|EVAL\.md|deliverable)\b/i;

test("Every lesson day has 2 or 3 questions and no deliverable list", () => {
  assert.equal(DAYS.length, 25, "Weeks 1 to 5, five days each");
  for (const id of DAYS) {
    const L = lesson(id);
    assert.equal(L.deliverable.length, 0, id + ": no deliverable lines");
    assert.ok(Array.isArray(L.weigh) && L.weigh.length >= 2 && L.weigh.length <= 3, id + ": 2 or 3 questions");
    for (const q of L.weigh) {
      assert.match(q, /\?/, id + ": each item asks something: " + q);
      assert.doesNotMatch(q, ORDERS, id + ": no hand-in wording: " + q);
    }
  }
});

test("Every lesson page: the no-JavaScript grid shows the questions, not a deliverable", () => {
  for (const id of DAYS) {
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

test("Week 1 questions keep the schedule facts the old Project lines carried", () => {
  assert.match(lesson("w01d2").weigh.join(" "), /email today, and her replies take 30 to 60 minutes/);
  assert.match(lesson("w01d5").weigh.join(" "), /by noon/);
  assert.match(lesson("w01d5").weigh.join(" "), /Monday at 10:30 AM/);
});
