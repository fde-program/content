/* The six reading guides use the shared parts (next/shell.css) for notes, tabs and tags, and keep the ids learners' links and saved work depend on. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "next", f), "utf8");
const GUIDES = ["alt-research", "alt-research-example", "certifications", "delivery-track", "estimating-delivery", "system-design"];

test("AC-RD-1 the guides use the shared note, and no local copy of it is left", () => {
  const old = /class="(rd-callout|rx-rule|rx-warn|rx-verdict|rx-scenario|rx-scen)"/;
  for (const g of GUIDES) assert.doesNotMatch(read(g + ".html"), old, g);
  assert.doesNotMatch(read("reading.css"), /\.(rd-callout|rx-rule|rx-verdict|rx-scenario|rd-pill|rx-pill)\b/);
  for (const g of ["alt-research", "alt-research-example", "delivery-track", "estimating-delivery", "system-design"]) assert.match(read(g + ".html"), /class="callout( is-plain)?/, g);
});

test("AC-RD-2 a guide's tabs are the shared tab row; the atlas keeps its own", () => {
  assert.match(read("reading.js"), /bar\.className = root\.closest\("\.rd-guide"\) \? "tabrow" : "rd-tablist";/);
  assert.match(read("atlas.html"), /class="rd-atlas" data-atlas/);
  assert.doesNotMatch(read("atlas.html"), /class="rd-guide"/);
});

test("AC-RD-3 no small label sits above a heading, and no label is joined by a middle dot", () => {
  for (const g of GUIDES) {
    const html = read(g + ".html");
    assert.doesNotMatch(html, /class="(rd-k|rx-k|rd-layer-h|rx-lhead|rx-wkchip|rx-hn)"/, g);
    assert.doesNotMatch(html, /\u00b7/, g);
  }
  assert.doesNotMatch(read("reading.css"), /\\00b7|\u00b7/);
});

test("AC-RD-4 the week each part of Delivery track starts in is still said", () => {
  const html = read("delivery-track.html");
  assert.match(html, /<h2>Four habits under the score<\/h2>\s*<p class="rx-lede">Adds in Week 8\. /);
  assert.match(html, /<h3>4\. The golden path<\/h3>\s*<p class="rx-note">Adds in Week 8\. /);
  assert.match(html, /<h3>5\. The claims audit<\/h3>\s*<p class="rx-note">Adds in Week 9\. /);
  assert.match(html, /<h3>6\. The one question I hope they don't ask<\/h3>\s*<p class="rx-note">Adds in Week 10\.<\/p>/);
  for (const w of [7, 8, 9, 10]) assert.match(html, new RegExp("<h3>Week " + w + ": "));
});

test("AC-RD-5 each form that names its saved answers also has the bar that saves them", () => {
  const html = read("delivery-track.html");
  const forms = html.split(/(?=<div class="rd-sec")/).filter((s) => /^<div class="rd-sec" data-form="/.test(s));
  assert.equal(forms.length, 2, "the pre-mortem and the blocker card");
  for (const f of forms) assert.match(f, /<div class="rd-formbar js-only" data-formbar><\/div>/);
});

test("AC-RD-6 guide text and controls stay at readable, tappable sizes", () => {
  const css = read("reading.css").replace(/\.rd-src \{[^}]*\}/, "");   // the atlas's own source marks are parked with it
  assert.doesNotMatch(css, /font-size: 0\.[0-7]\d*rem/);
  for (const sel of [".rd-copy", ".rd-fb-acts .btn", ".rd-seg span"]) {
    const rule = css.slice(css.indexOf(sel + " {")).split("}")[0];
    assert.match(rule, /min-height: 44px/, sel);
  }
});
