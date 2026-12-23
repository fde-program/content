"use strict";
// New work under next/ takes its colors, sizes, radii and timings from next/shell.css (DESIGN.md), and no page
// starts to use the old stylesheet. Today's uses are counted in tools/design-tokens-baseline.json and only go down.
const test = require("node:test");
const assert = require("node:assert/strict");
const { scan, audit, compare, readBaseline } = require("../tools/design-tokens.cjs");
const { RAISED } = require("../tools/baseline-guard.cjs");

const kinds = (name, source) => scan(name, source).map((h) => h.kind).sort();

test("AC-TOKENS-1: no file under next/ bypasses the tokens more than the baseline says, and no page joins the old stylesheet", () => {
  const now = audit();
  const { raised, lowered } = compare(now, readBaseline());
  const files = new Set(raised.map((r) => r.split(":")[0]));
  const places = [...files].flatMap((f) => (now.places[f] || []).map((h) => `  ${f}:${h.line} ${h.kind} ${h.text}`));
  assert.deepEqual(raised, [], "Use a token from next/shell.css (DESIGN.md). Every use in these files:\n" + places.join("\n"));
  assert.deepEqual(lowered, [], "Fewer uses than the baseline. Record it: node tools/design-tokens.cjs --lower");
});

test("AC-TOKENS-2: each way around the tokens is counted, and token uses are not", () => {
  const cases = [
    [".a { color: #e8590c; }", ["color"]],
    [".a { background: color-mix(in srgb, var(--bg) 50%, white); }", ["color"]],
    [".a { box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); }", ["color"]],
    [".a { --mine: #123456; }", ["color"]],
    ["@media (max-width: 559px) { .a { font-size: 13px } }", ["font-size"]],
    [".a { font-family: Inter, sans-serif; }", ["font-family"]],
    [".a { border-radius: 9px; }", ["radius"]],
    [".a { transition: opacity 200ms var(--ease-out); }", ["motion"]],
    [".a { transition: all var(--dur-ui); }", ["motion"]],
    [".a { text-transform: uppercase; }", ["uppercase"]],
    [".a { color: var(--text); font-size: var(--t-small); border-radius: 999px; transition: transform var(--dur-ui) var(--ease-out); }", []],
    ["/* #fff */ .a { background: url(#fff); }", []],
  ];
  for (const [css, expected] of cases) assert.deepEqual(kinds("next/new.css", css), expected, css);
  assert.deepEqual(kinds("next/shell.css", ":root { --new: #123456; } .a { color: #123456; }"), ["color"], "only the token blocks of shell.css may hold values");
  assert.deepEqual(kinds("next/new.html", '<meta name="theme-color" content="#f5f6f8"><p style="color: red">x</p><style>p{}</style><i style="--w: 40%"></i><i style="--a: 1; --b: 2"></i><i style="--a: 1; top: 2px"></i>'), ["inline-style", "inline-style", "inline-style"]);
  assert.deepEqual(kinds("next/new.js", 'var c = "#1c7ed6"; // issue #276'), ["color"]);
});

test("AC-TOKENS-3: a new file starts at zero and a new page can't load the old stylesheet", () => {
  const base = { styles: { "next/a.css": { color: 2 } }, oldStylesheetPages: ["weeks/w06/w06d1.html"] };
  const now = { styles: { "next/a.css": { color: 1 }, "next/b.css": { radius: 1 } }, oldStylesheetPages: ["weeks/w06/w06d1.html", "new.html"] };
  assert.deepEqual(compare(now, base), { raised: ["next/b.css: radius 0 -> 1", "new.html: loads assets/css/style.css"], lowered: ["next/a.css: color 2 -> 1"] });
});

test("AC-BASELINE-1: a pull request can't raise a baseline to get green", () => {
  const lint = RAISED["tools/lint/baseline.json"], known = RAISED["tests/known_failures.txt"];
  const base = JSON.stringify({ eslint: { "next/a.js": { "no-undef": 1 } } });
  assert.deepEqual(lint(JSON.stringify({ eslint: { "next/a.js": { "no-undef": 2 } } }), base), ["next/a.js: no-undef 1 -> 2"]);
  assert.deepEqual(lint(JSON.stringify({ eslint: {} }), base), []);
  assert.deepEqual(known("# note\nt.old\nt.new", "t.old"), ["t.new"]);
  assert.deepEqual(known("", "t.old"), []);
});
