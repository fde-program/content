/* The rewritten lessons' words fit the new design: next/tools/content-check.cjs holds the rules.
   Only rewritten days (a note in next/tools/rewritten/) fail here; the rest are reported by `node next/tools/content-check.cjs`. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const check = require("../next/tools/content-check.cjs");

test("AC-CHECK-1: content check runs on every lesson page", () => {
  for (const id of check.lessonIds()) {
    const r = check.checkDay(id);
    assert.ok(r.stats.chapters > 0, id + ": no required chapters found");
  }
});

for (const id of check.REWRITTEN) {
  test("AC-CHECK-2: " + id + " (rewritten) has 0 content-check errors: chapter size, one click to go deeper, quiz counts", () => {
    const r = check.checkDay(id);
    assert.deepStrictEqual(r.errors, [], id + " has content errors:\n" + r.errors.join("\n"));
  });
}

test("AC-CHECK-3: one click to go deeper: a chapter's deep dives and collapsed blocks become one Go deeper, open inside", () => {
  const lib = require("../next/tools/lesson-lib.cjs");
  const dd = (id, t) => '<details class="deep-dive" id="' + id + '" data-fig="1.2"><summary><span class="dd-t">' + t +
    '</span><span class="dd-m">Go deeper, <span class="num">about 2 min</span></span></summary><div class="dd-body"><div class="prose"><p>' + t +
    ' body.</p><details class="more"><summary>Inner</summary><div class="more-body"><p>Inner text.</p></div></details></div></div></details>';
  const html = '<section class="step core" id="ch" data-fig="1.1" data-path aria-labelledby="ch-h"><h2 id="ch-h" class="step-h">Ch</h2>' +
    '<div class="prose"><p>Text.</p><details class="more"><summary>Deeper practice: try it</summary><div class="more-body"><div class="ix-spot" data-q="Q"></div></div></details>' +
    '<details class="reveal"><summary>Reveal</summary><div>A</div></details></div>' +
    '<div class="deeper"><h3 class="deeper-h">Go deeper, optional</h3>' + dd("a", "Alpha") + dd("b", "Beta") + "</div></section>";
  const out = lib.oneClick(html);
  assert.strictEqual((out.match(/<details class="deep-dive"/g) || []).length, 1, "one Go deeper");
  assert.strictEqual((out.match(/<details class="more"/g) || []).length, 0, "nothing collapses inside it, nothing else to open in the chapter");
  assert.match(out, /<details class="reveal">/, "an answer reveal stays");
  assert.match(out, /<details class="deep-dive" id="a"/, "the first topic keeps its id on the Go deeper");
  assert.match(out, /<h3 class="dd-sub" id="b">Beta<\/h3>/, "later topics keep theirs on their heading");
  assert.match(out, /Go deeper, 2 topics/, "the practice is no longer one of the Go deeper topics (Charles, Dec 9)");
  assert.match(out, /class="ix-spot"/, "the practice moved, not dropped");
  assert.ok(out.indexOf("Alpha body") < out.indexOf("ix-spot"), "deep dives first, then the chapter's practice");
  // Charles, Dec 9: the practice comes out of Go deeper into its own step, right after its chapter, on the Next path
  const step = out.slice(out.indexOf("</section>") + "</section>".length);
  assert.match(step, /^<section class="step try" id="ch-try" [^>]*data-path[^>]*>/, "its own step, right after the chapter, on the Next path");
  assert.doesNotMatch(step, /class="step[^"]*\bcore\b|data-core/, "not a chapter: the stepper and the chapter count stay as they are");
  assert.match(step, /<h2 id="ch-try-h" class="step-h">Try it<\/h2>/, "headed by the practice's own title, less its Deeper practice prefix");
  assert.ok(out.indexOf('<div class="deeper">') < out.indexOf('<section class="step try"'), "the chapter keeps its Go deeper");
});

test("practice out of Go deeper: a long topic keeps its reading, the interactive moves with the line that sets it up", () => {
  const lib = require("../next/tools/lesson-lib.cjs");
  const long = "Reading that stays in Go deeper. ".repeat(12);
  const dd = (id, t, inner) => '<details class="deep-dive" id="' + id + '" data-fig="1.2"><summary><span class="dd-t">' + t +
    '</span><span class="dd-m">Go deeper, <span class="num">about 2 min</span></span></summary><div class="dd-body"><div class="prose">' + inner + "</div></div></details>";
  const html = '<section class="step core" id="c1" data-zone="window" data-fig="1.1" data-core="0" data-path aria-labelledby="c1-h"><h2 id="c1-h" class="step-h">One</h2><div class="prose"><p>T.</p></div>' +
    '<div class="deeper">' + dd("a", "Alpha", "<p>" + long + "</p><p>Try it yourself now.</p><div class=\"ix-predict\" data-q=\"Q1\" data-a=\"A1\"></div><p>After.</p>") + "</div></section>" +
    '<section class="step core" id="c2" data-zone="window" data-fig="1.3" data-core="1" data-path aria-labelledby="c2-h"><h2 id="c2-h" class="step-h">Two</h2><div class="prose"><p>T.</p></div>' +
    '<div class="deeper">' + dd("b", "Beta", "<p>" + long + " Run it and watch:</p><div class=\"ix-predict\" data-q=\"Q2\" data-a=\"A2\"></div>") + "</div></section>";
  const out = lib.oneClick(html);
  const deep = (id) => out.slice(out.indexOf('id="' + id + '"'), out.indexOf("</details>", out.indexOf('id="' + id + '"')));
  assert.match(deep("a"), /Reading that stays/, "the reading stays in Go deeper");
  assert.match(deep("a"), /After\./);
  assert.doesNotMatch(deep("a"), /ix-predict|Try it yourself/, "the interactive and its set-up line left");
  assert.match(out, /<section class="step try" id="c1-try"[^>]*data-zone="window" data-fig="1.1"[^>]*><h2 id="c1-try-h" class="step-h">Make the call: One<\/h2>/,
    "a generic heading used twice in a day takes its chapter's title");
  assert.match(out, /<h2 id="c2-try-h" class="step-h">Make the call: Two<\/h2>/);
  assert.match(out, /<p>Try it yourself now\.<\/p><div class="ix-predict" data-q="Q1"/, "the set-up line moves with it");
  assert.match(deep("b"), /stays in Go deeper\.<\/p>/, "a paragraph that ended by introducing it now ends on its last full sentence");
  assert.match(out, /<p>Run it and watch:<\/p><div class="ix-predict" data-q="Q2"/, "and that introducing sentence moves with the practice");
  assert.ok(out.indexOf('id="c1-try"') < out.indexOf('id="c2"'), "each practice sits right after its own chapter");
});
