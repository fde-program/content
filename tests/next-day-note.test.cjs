"use strict";
// A one-day trainer note (aside.day-note in a lesson's lede) shows on the start card, above the project line.
// First use: Week 2 Day 1, Mon Dec 14 (Charles: plan today, the model gateway goes live Tuesday, Dec 15).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("day note: Week 2 Day 1 carries today's plan once, above the project line", () => {
  const html = read("next/w02d1.html");
  const at = html.indexOf('<aside class="mindset day-note" role="note"><p class="mindset-k">Today, Monday, Dec 14</p>');
  assert.ok(at > 0, "the note is on the start card");
  assert.equal(html.split("Spend this afternoon learning the week").length, 2, "shown once");
  assert.ok(at < html.indexOf('<p class="mindset-k">Project 1'), "above the project line");
  assert.match(html, /The model gateway goes live Tuesday, Dec 15\./);
});
