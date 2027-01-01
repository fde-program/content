/* A lesson page may not lose a piece of its approved draft without the owner's answer.
   Why: on Dec 17 the Week 3 move left out the draft's five daily flows, nobody asked, and every test passed.
   The lists come from next/tools/draft-pieces.cjs, which says how to add a week and how to record a piece left out. */
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const T = require("../next/tools/draft-pieces.cjs");
const NEXT = path.join(__dirname, "../next");
const FIRST = 3; // Weeks 1 and 2 opened before drafts were kept, and their pages stay as they are for the batch that has them.
const BEFORE = ["w03", "w04", "w05"]; // moved before this check. What they left out still shows here until the owner answers. Add no week.

const weeks = T.weeks();

test("every open week from Week 3 on has its approved draft's list", () => {
  const open = JSON.parse(fs.readFileSync(path.join(NEXT, "open-weeks.js"), "utf8").match(/FDE_OPEN_WEEKS = (\[[^\]]*\])/)[1]);
  for (const n of open.filter((n) => n >= FIRST)) { const w = "w" + String(n).padStart(2, "0"); const k = weeks.find((x) => x.week === w);
    assert.ok(k, w + " is open with no list. Run: node next/tools/draft-pieces.cjs <approved draft folder> " + w);
    assert.ok(T.moved(k), w + " is open, but its pages hold less than half of its approved draft"); }
});

for (const k of weeks) test(k.week + ": the pages hold every piece of the approved draft, or the owner said to leave it out", (t) => {
  if (!T.moved(k)) return t.skip("not moved onto its pages yet");
  const gone = T.report(k), line = (x) => "  " + x.day + "  " + x.piece;
  const silent = gone.filter((x) => !x.leftOut || !x.leftOut.why);
  assert.deepStrictEqual(silent.map(line), [], "in the approved draft, not on the page, and nobody asked the owner");
  const waiting = gone.filter((x) => !(x.leftOut.asked && x.leftOut.answer));
  if (waiting.length && BEFORE.includes(k.week)) return t.todo(waiting.length + " piece(s) wait on the owner's answer:\n" + waiting.map(line).join("\n"));
  assert.deepStrictEqual(waiting.map(line), [], "left out, but the owner has not answered yet");
});
