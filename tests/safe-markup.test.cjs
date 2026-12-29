"use strict";
// The patterns the code scan flagged (Dec 29), kept from coming back.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const lib = require("../next/tools/lesson-lib.cjs");
const { Document } = require("./support/page-model.cjs");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const under = (dir, re, deep = true) => fs.readdirSync(path.join(ROOT, dir), { recursive: deep }).map((f) => path.join(dir, String(f)))
  .filter((f) => re.test(f) && !/[\\/]vendor[\\/]/.test(f));
const scripts = [...under("next", /\.c?js$/), ...under("assets/js", /\.js$/)];

test("AC-MARKUP-1: no script takes tags out of markup with a pattern; next/tools/lesson-lib.cjs plain() reads the words", () => {
  const found = scripts.filter((f) => /\.replace\(\/<\[\^>\][*+]>\//.test(read(f)));
  assert.deepEqual(found, []);
});

test("AC-MARKUP-2: a script that writes escaped text into an attribute escapes double quotes", () => {
  const weak = scripts.filter((f) => {
    const s = read(f), own = /\besc = \(s\) => [^\n]*/.exec(s);
    return own && !own[0].includes("&quot;") && /="\$\{esc\([^}]*\)\}/.test(s);
  });
  assert.deepEqual(weak, []);
});

test("AC-MARKUP-3: plain() keeps the words, drops scripts, and leaves no tag that could open", () => {
  assert.equal(lib.plain("<b>Two</b> <i>words</i>"), "Two words");
  assert.equal(lib.plain("<b>a</b><script>x()</script><i>b</i>"), "ab");
  assert.equal(lib.plain("L2 <-> and <scr<b>ipt"), "L2 &lt;-> and &lt;script");
  assert.equal(lib.plain("L2 <-> here", { draw: true }), "L2 <-> here");
});

test("AC-MARKUP-4: the page reader takes a long broken tag in its stride", () => {
  const t = process.hrtime.bigint();
  lib.parse("<a\t!=" + '""\t!='.repeat(5000));
  assert.ok(Number(process.hrtime.bigint() - t) / 1e6 < 1000);
});

test("AC-MARKUP-5: every tag in the lessons is well formed, so no answer is cut short by a loose quote", () => {
  const tag = /<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>][^\s>]*))?)*)\s*(\/?)>/y;
  const bad = [];
  for (const f of [...under("weeks", /\.html$/), ...under("next", /\.html$/, false)]) {
    const s = read(f), open = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\b[^>]*>|<[a-zA-Z]/gi;
    for (let m; (m = open.exec(s));) {
      if (m[0].length > 2) continue;
      tag.lastIndex = m.index;
      if (tag.test(s)) open.lastIndex = tag.lastIndex;
      else bad.push(f + ":" + s.slice(0, m.index).split("\n").length);
    }
  }
  assert.deepEqual(bad, []);
});

for (const [file, cls, answer] of [["assets/js/interactive.js", "ix-predict", ".ix-a"], ["next/demos.js", "ix-predict", ".demo-a"]]) {
  test("AC-MARKUP-6: " + file + " keeps an answer's bold and code, and shows any other tag as text", () => {
    const document = new Document("<html><body><div class=\"" + cls + "\" data-q=\"Q\" data-a=\"&lt;b&gt;Put it in&lt;/b&gt; &lt;code&gt;x&lt;/code&gt; &lt;document&gt; &lt;img src=x onerror=1&gt; &amp;rarr; done\"></div></body></html>");
    const box = { document, window: {}, console, setTimeout, matchMedia: () => ({ matches: false }) };
    const ready = [], on = document.addEventListener;
    document.addEventListener = function (type, fn) { if (type === "DOMContentLoaded") ready.push(fn); else if (on) on.apply(document, arguments); };
    box.window.document = document;
    vm.runInNewContext(read(file), box);
    ready.forEach((fn) => fn());
    const a = document.querySelector(answer);
    assert.ok(a, "the answer is drawn");
    assert.ok(a.querySelector("b") && a.querySelector("code"));
    assert.equal(a.querySelector("img"), null);
    assert.match(a.textContent, /<document>/);
    assert.match(a.textContent, /→/);
  });
}

test("AC-MARKUP-7: Ask puts a learner's own question on the page as text, never through innerHTML", () => {
  const ask = read("next/ask.js"), mine = /function addMine\(q\) \{[\s\S]*?\n  \}/.exec(ask);
  assert.ok(mine && /textContent = q;/.test(mine[0]) && !/innerHTML/.test(mine[0]));
  assert.ok(ask.includes("addMine(q);"));
});
