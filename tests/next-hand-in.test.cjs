"use strict";
// The hand-in line on each lesson's start step: the learner sees the deliverable exists before chapter 1, and its count
// matches the Today's deliverable list the Progress tab shows (both come from the same list).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "next");
const lessons = fs.readdirSync(dir).filter((f) => /^w\d\dd\d\.html$/.test(f));

test("every lesson with a deliverable shows the hand-in line in its start step, with the matching count", () => {
  assert.ok(lessons.length >= 25);
  for (const f of lessons) {
    const h = fs.readFileSync(path.join(dir, f), "utf8");
    const list = h.match(/<ul class="deliv">([\s\S]*?)<\/ul>/);
    const n = list ? (list[1].match(/<li>/g) || []).length : 0;
    const start = h.match(/<section class="step" id="start"[\s\S]*?<\/section>/)[0];
    const line = start.match(/<p class="hand-in"><strong>Before you start:<\/strong> today&rsquo;s deliverable has (\d+) lines?\. Open the Progress tab to read them\.<\/p>/);
    if (n) assert.ok(line && +line[1] === n, `${f}: hand-in line says ${line && line[1]}, deliverable has ${n}`);
    else assert.equal(line, null, `${f}: no deliverable, so no hand-in line`);
  }
});

test("the Progress tab is still where the deliverable lives, so the line points somewhere real", () => {
  const js = fs.readFileSync(path.join(dir, "lesson.js"), "utf8");
  assert.match(js, /<summary>Today’s deliverable <span class="hint num">' \+ L\.deliverable\.length/);
  assert.match(fs.readFileSync(path.join(dir, "w02d2.html"), "utf8"), /data-tab="notes">Progress</);
});
