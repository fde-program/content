"use strict";
// Charles, Dec 7: "can we make sure the client ask and weeks material sections the card for client matches to the
// size of all the material cards and are align together". The curriculum page's selected week: the client card and
// the five day cards share rows on wide screens, so they start and end on the same lines.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", "next", f), "utf8");

test("AC-HUBCARD-1: the client heading sits above its card, like the material heading above the day cards", () => {
  const js = read("hub.js");
  assert.match(js, /<h3 class="cl-h" id="w' \+ w \+ '-cl">This week with the client<\/h3><div class="cl-card">/);
  assert.equal((js.match(/<\/div><\/section>/g) || []).length >= 2, true, "both ways out of clientCol close the card");
  const css = read("hub.css");
  assert.match(css, /\.cl-card \{\n  padding: 16px 20px 20px; border-radius: var\(--r-panel\);/, "the panel look moved from the section to the card");
  assert.doesNotMatch(css, /^\.cl \{/m, "the section itself has no panel");
});

test("AC-HUBCARD-2: on wide screens both columns share three rows, and the day cards split the card's height", () => {
  const css = read("hub.css");
  const wide = css.slice(css.indexOf("@media (min-width: 1024px)"), css.indexOf("/* ---------- this week with the client"));
  assert.match(wide, /grid-template-rows: auto 1fr auto;/);
  assert.match(wide, /\.cl, \.mat \{ grid-row: 1 \/ span 3; display: grid; grid-template-rows: subgrid;/);
  assert.match(wide, /\.cl-card \{ grid-row: 2; \}/);
  assert.match(wide, /\.mat \.days \{ grid-row: 2; grid-auto-rows: 1fr; \}/);
  assert.match(wide, /\.day-link \{ height: 100%; \}/);
});
