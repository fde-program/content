// A reader must never see entity text such as "&rsquo;" on a page (Dec 17: Week 3 Day 1 title and stepper).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const lib = require("../next/tools/lesson-lib.cjs");

const NEXT = path.join(__dirname, "..", "next");

test("decode turns the typographic entities the sources use into characters", () => {
  assert.strictEqual(lib.decode("The week&rsquo;s tech"), "The week\u2019s tech");
  assert.strictEqual(lib.decode("&ldquo;a&rdquo; &lsquo;b&rsquo; c&mdash;d e&ndash;f&hellip;"), "\u201ca\u201d \u2018b\u2019 c\u2014d e\u2013f\u2026");
  assert.strictEqual(lib.decode("R&amp;D"), "R&D");
});

test("entityLeaks finds entity text a reader would see", () => {
  assert.deepStrictEqual(lib.entityLeaks("<h1>The week&amp;rsquo;s tech</h1>").map((l) => l.text), ["&amp;rsquo;"]);
  assert.strictEqual(lib.entityLeaks('<meta name="description" content="A &amp;mdash; B">').length, 1);
  assert.strictEqual(lib.entityLeaks('<button data-q="Q&amp;amp;rsquo;s">x</button>').length, 1);
});

test("entityLeaks leaves correct markup alone", () => {
  assert.strictEqual(lib.entityLeaks("<h1>The week&rsquo;s tech &amp; more</h1>").length, 0);
  assert.strictEqual(lib.entityLeaks('<button data-q="Q&amp;rsquo;s">x</button>').length, 0);
  assert.strictEqual(lib.entityLeaks("<pre>write &amp;amp; for an ampersand</pre>").length, 0);
  assert.strictEqual(lib.entityLeaks("<script>const s = '&amp;rsquo;';</script>").length, 0);
});

test("no built page under next/ shows entity text", () => {
  const files = fs.readdirSync(NEXT).filter((f) => f.endsWith(".html"));
  assert.ok(files.length > 20, "expected the built pages under next/");
  const found = [];
  for (const f of files) for (const l of lib.entityLeaks(fs.readFileSync(path.join(NEXT, f), "utf8"))) found.push(f + ":" + l.line + " " + l.text);
  assert.deepStrictEqual(found, []);
});
