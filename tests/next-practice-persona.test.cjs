"use strict";
// AC-PP: the practice and persona pages use the shared title, switch, tabs and note from next/shell.css,
// and the text that is stored or sent with a learner's answers stays as it was.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "next", f), "utf8");
const PAGES = ["ai-interview.html", "coding-prep.html", "survey.html", "persona-communications.html"];

test("AC-PP-1: practice and persona pages use the shared title, switch, tabs and notes, with no copies of their own", () => {
  for (const f of PAGES) assert.match(read(f), /<div class="page-head is-work">\s*<div>\s*<h1>/, f + " uses the work-page title");
  const coding = read("coding-prep.html"), persona = read("persona-communications.html");
  assert.match(coding, /class="switcher cd-tiers" role="tablist"/);
  assert.equal((coding.match(/<nav class="cd-mods" aria-label="Modules, [^"]+">/g) || []).length, 3);
  assert.equal((coding.match(/<details class="cd-bar" id="cd-bar">[\s\S]*?<\/details>/)[0].match(/<h2>The (bar|method|platform)<\/h2>/g) || []).length, 3);
  assert.match(persona, /class="switcher is-tall pcs-proj" role="tablist"/);
  assert.match(persona, /class="tabrow pcs-tabs" role="tablist"/);
  const css = read("practice.css") + read("persona.css");
  assert.doesNotMatch(css, /\.(cd-tier|cd-mod-pill|pcs-proj-tab|pcs-tab)\b/, "no second copy of the switch or the tabs");
  assert.doesNotMatch(css, /\.(pr-pips ol|cd-mods|pcs-tabs)[^{]*\{[^}]*overflow-x/, "no step or tab is hidden in a sideways strip");
});

test("AC-PP-2: what a survey stores and sends is worded exactly as before", () => {
  const html = read("survey.html");
  for (const o of ["Often — it slowed me down", "Hard blocker — could not finish work"]) assert.ok(html.includes("<option>" + o + "</option>"), o);
  assert.match(html, /"Mon · LLM fundamentals \(context, tokens, sampling, hallucination\)"/, "topic names are part of the record");
});

test("AC-PP-3: every coding problem keeps its row, its checkbox id and a label around the checkbox", () => {
  const html = read("coding-prep.html");
  const slugs = [...html.matchAll(/<li class="cd-prob" data-slug="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(slugs.length, 67);
  for (const s of slugs) assert.ok(html.includes('<label class="cd-check"><input type="checkbox" id="cb-' + s + '"'), s);
});
