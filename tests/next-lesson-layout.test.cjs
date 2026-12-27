"use strict";
// next/ lesson layout (Charles, Dec 3): text meets the side panel on wide screens, the Notes panel is the day's home
// (goals, deliverable, Finish), the last chapter is checks, notes and sources, Atlas pointers sit side by side.
// These pin the source; how it looks is proven in a browser (verify-content), not here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const css = read("lesson.css");
const js = read("lesson.js");
const lessons = fs.readdirSync(dir).filter((f) => /^w\d\dd\d\.html$/.test(f));
// the last @media (min-width: 1024px) block that sets the lesson grid
const wide = (css.match(/@media \(min-width: 1024px\) \{\s*\.lesson \{ grid-template-columns:[^]*?\n\}/g) || []).pop() || "";

test("AC-LAYOUT-1: from 1024px the reading column is at most 58rem and the side panel takes the rest", () => {
  assert.match(wide, /\.lesson \{ grid-template-columns: minmax\(0, 58rem\) minmax\(var\(--wb-w\), 1fr\); \}/);
  assert.match(wide, /\.read \{ --measure: none; \}/, "prose is not capped inside the column");
  assert.match(wide, /\.step \.prose,[^{]*\.deeper[^{]*\{ max-width: none; \}/, "paragraphs and Go deeper fill the column");
});

test("AC-LAYOUT-2: a Notes ring shows its count on one line and an empty ring shows no dot", () => {
  assert.match(css, /\.ring-n \{ display: flex; align-items: center; justify-content: center; \}/);
  assert.match(css, /\.ring-fg\[stroke-dasharray\^="0\.0 "\] \{ display: none; \}/);
});

test("AC-LAYOUT-3: the Progress panel (draft 3, Dec 9) holds rings and checks, then how far into the day and the next lesson", () => {
  const panel = (js.match(/notesPanel\.innerHTML = ([^;]+);/) || [])[1] || "";
  const order = ['id="notes-top"', 'id="notes-bottom"', 'class="notes-finish"', 'id="finish-row"'].map((k) => panel.indexOf(k));
  assert.ok(order.every((i, n) => i >= 0 && (n === 0 || i > order[n - 1])), "Progress panel order: top, bottom, finish line; got " + order);
  assert.match(js, /notesTop\.innerHTML = "<h2>Progress<\/h2>"/);
  assert.match(js, /'<div class="rings rings-2">' \+ ring\(reachedN, chN, "Chapters", "reached"\) \+ ring\(cs\.done, cs\.total, "Checks", "answered"\)/);
  assert.doesNotMatch(js.replace(/\/\*[\s\S]*?\*\//g, ""), /Mark done|Finish Day|lsum|Dictate/, "no Finish button, summary or Dictate outside comments");
  assert.match(js, /<details class="deliv-once"/, "the deliverable opens in place, one click");
  assert.match(js, /counts as finished at 80%/);
  assert.match(css, /\.rings\.rings-2 \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
});

test("AC-LAYOUT-4: every lesson's last chapter is checks (notes) and sources, with goals and deliverable for no-JS only", () => {
  assert.ok(lessons.length >= 25, "found " + lessons.length + " lesson pages");
  for (const f of lessons) {
    const s = read(f);
    // the board layout ends every day in one order, under one title; Weeks 1 and 2 have no cloud cert check and no project page
    if (/<body class="[^"]*lesson-board/.test(s)) {
      const end = s.slice(s.indexOf('id="finish"'), s.indexOf('id="wb"')), early = /^w0[12]/.test(f);
      assert.ok(!early || !/Your cloud cert check|id="project"/.test(s), f + ": neither of them");
      const at = ['>Finish the day</h2>', '>Checks</h3>', ...(early ? ['class="deliv-now" id="deliverable"'] : ['>Your cloud cert check, about', 'class="deliv-now"', 'id="project"']), '>Sources and further reading</h3>', 'class="next"'].map((x) => end.indexOf(x));
      assert.ok(at.every((x) => x > -1) && at.join() === at.slice().sort((a, b) => a - b).join(), f + ": last page order " + at);
    } else assert.match(s, /Checks, notes and sources|Checks and sources/, f + ": last chapter title");
    assert.doesNotMatch(s, /class="finish js-only"/, f + ": no second Finish in the last chapter");
    if (/finish-grid/.test(s)) assert.match(s, /class="finish-grid nojs-only"/, f + ": goals and deliverable only without JavaScript");
  }
  assert.match(css, /html\.js \.finish-grid\.nojs-only \{ display: none; \}/);
});

test("AC-LAYOUT-5: Mindset Atlas pointers in a chapter sit side by side", () => {
  assert.match(css, /\.step \.atlas-link \{ display: inline-block; vertical-align: top; margin-right: 12px; \}/);
});

test("the no-script legend's 'How it fails:' label is off while scripts run, back in print", () => {
  assert.match(css, /html\.js \.nojs-only \.legend-fails::before \{ content: none; \}/);
  const print = (css.match(/@media print \{[^]*?\n\}/) || [""])[0];
  assert.match(print, /html\.js \.nojs-only \.legend-fails::before \{ content: "How it fails: "; \}/);
  assert.ok(lessons.some((f) => read(f).includes('class="nojs-only board-legend"') && read(f).includes('class="legend-fails"')), "lessons still carry the fallback legend");
});
