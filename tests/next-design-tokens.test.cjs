"use strict";
// New work under next/ takes its colors, sizes, radii and timings from next/shell.css (DESIGN.md), and no page
// starts to use the old stylesheet. Today's uses are counted in tools/design-tokens-baseline.json and only go down.
const test = require("node:test");
const assert = require("node:assert/strict");
const { scan, shapeProblems, audit, compare, readBaseline } = require("../tools/design-tokens.cjs");
const { BASELINES, refused } = require("../tools/baseline-guard.cjs");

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
    [".a { border-radius: 999px; }", ["radius"]],
    [".a { transition: opacity 200ms var(--ease-out); }", ["motion"]],
    [".a { transition: all var(--dur-ui); }", ["motion"]],
    [".a { text-transform: uppercase; }", ["uppercase"]],
    [".a { color: var(--text); font-size: var(--t-small); border-radius: var(--r-pill); transition: transform var(--dur-ui) var(--ease-out); }", []],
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

test("AC-TOKENS-4: a comment mark inside a string, a regular expression or an attribute hides nothing", () => {
  const forkLink = 't = t.replace(/^[a-z]+:\\/*/i, "").replace(/^(www\\.)?github\\.com\\//i, "");';
  assert.deepEqual(kinds("next/new.js", `${forkLink}\nvar c = "#ff0000"; /* "#00ff00" */`), ["color"]);
  assert.deepEqual(kinds("next/new.js", 'var all = "image/*";\nvar c = "#ff0000"; // "#00ff00"\nvar end = "*/";'), ["color"]);
  assert.deepEqual(kinds("next/new.html", '<input accept="image/*"><script>var c = "#ff0000"; /* "#00ff00" */</script><!-- #0000ff --><input accept="*/*">'), ["color"]);
  assert.deepEqual(kinds("next/new.js", 'import x from "./x.js";\n// "#00ff00"\nexport default "#ff0000";'), ["color"]);
  assert.throws(() => kinds("next/new.js", "var = ;"), /next\/new\.js can't be read/);
});

test("AC-BASELINE-1: a pull request can't raise a baseline to get green", () => {
  const lint = (rules) => ({ eslint: { "next/a.js": rules } });
  assert.deepEqual(refused(lint({ "no-undef": 2 }), lint({ "no-undef": 1 }), () => lint({ "no-undef": 1 })), ["next/a.js: no-undef 1 -> 2"]);
  assert.deepEqual(refused({ eslint: {} }, lint({ "no-undef": 1 })), []);
  const known = (now, base) => refused(...[now, base].map(BASELINES["tests/known_failures.txt"].parse));
  assert.deepEqual(known("# note\nt.old\nt.new", "t.old"), ["t.new: known failure 0 -> 1"]);
  assert.deepEqual(known("", "t.old"), []);
});

test("AC-BASELINE-2: a new rule may record what the base branch's files already have, and nothing more", () => {
  const counts = (rule, files) => ({ "one-owner": Object.fromEntries(Object.entries(files).map(([f, n]) => [f, { [rule]: n }])) });
  const base = counts("other", { "next/a.js": 1 });
  const onBase = () => counts("new", { "next/a.js": 2 });
  assert.deepEqual(refused(counts("new", { "next/a.js": 2 }), base, onBase), []);
  assert.deepEqual(refused(counts("new", { "next/a.js": 3 }), base, onBase), ["next/a.js: new 2 -> 3"]);
  assert.deepEqual(refused(counts("new", { "next/a.js": 1, "next/b.js": 1 }), base, onBase), ["next/b.js: new 0 -> 1"]);
  assert.deepEqual(refused(counts("other", { "next/a.js": 1 }), base, () => assert.fail("nothing went up, so nothing is recounted")), []);
});

test("AC-SHAPE-1: no tightened letters, no corner above 12px, and only listed buttons and tracks are pills", () => {
  const { shapes, unusedPills } = audit();
  assert.deepEqual(shapes, [], "DESIGN.md, Type and Shapes. These rules have no baseline");
  assert.deepEqual(unusedPills, [], "Listed in tools/design-tokens.cjs but no longer a pill. Take it off the list");
});

test("AC-SHAPE-2: each shape rule catches what it names and passes what is allowed", () => {
  const caught = (css, name = "next/new.css") => shapeProblems(name, css).length;
  for (const css of [
    ".a { letter-spacing: -0.02em; }", ".a { letter-spacing: -.5px }", ".a { border-radius: 16px; }", ".a { border-radius: 1rem; }",
    ".a { border-top-left-radius: 13px; }", ".a { border-radius: 999px; }", ".a { border-radius: var(--r-pill); }", ".a { --r-mine: 20px; }",
  ]) assert.equal(caught(css), 1, css);
  for (const css of [".a { letter-spacing: 0.02em; }", ".a { border-radius: 12px; }", ".a { border-radius: 50%; }", ".a { border-radius: var(--r-panel) 4px; }", "/* 999px */ .a { margin: -1px; }"]) {
    assert.equal(caught(css), 0, css);
  }
  assert.equal(caught(".btn { border-radius: var(--r-pill); }", "next/shell.css"), 0);
  assert.equal(caught(".btn, .tag { border-radius: var(--r-pill); }", "next/shell.css"), 1, "every selector in the rule must be listed");
  assert.equal(caught('<p style="letter-spacing:-0.03em">x</p><style>.a { border-radius: 20px; }</style>', "next/new.html"), 2);
});
