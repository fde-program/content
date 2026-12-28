"use strict";
// The old designs are gone, and lint fails if one comes back (tools/lint/retired.cjs, run by tools/lint/run.cjs).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { retired } = require("../tools/lint/retired.cjs");

const site = (files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "retired-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  return retired(root);
};

test("AC-RETIRED: nothing from a removed design is in the site", () => {
  assert.deepEqual(retired(path.join(__dirname, "..")), []);
});

test("AC-RETIRED: a removed file or folder that comes back is named, with what replaced it", () => {
  assert.deepEqual(site({ "next/client-delivery.js": "" }), ["next/client-delivery.js: retired file. The client's asks are in next/client-lead.html."]);
  assert.match(site({ "atlas/assets/atlas.css": "" }).join(), /^atlas\/assets: retired file\./);
});

test("AC-RETIRED: a removed style that comes back is named with its file and line, in any stylesheet", () => {
  const css = "/* .cal-main\n was here */\n.ok { top: 0; }\n@media print { .btn, .page .cal-main:hover { top: 0; } }\n";
  assert.deepEqual(site({ "next/viz/new.css": css }), ["next/viz/new.css:4: retired style .cal-main"]);
  assert.deepEqual(site({ "assets/css/style.css": ".cert-card{top:0}" }), ["assets/css/style.css:1: retired style .cert-card"]);
});

test("AC-RETIRED: it can't come back through a page's own style, another folder or an attribute match", () => {
  const page = '<p class="cal-main">old</p>\n<style>\n.a{top:0}\n.cal-main{top:0}</style>\n<p>.cert-card</p>\n<style>.cert-card{top:0}</style>';
  assert.deepEqual(site({ "market-brief.html": page }), ["market-brief.html:4: retired style .cal-main", "market-brief.html:6: retired style .cert-card"]);
  assert.deepEqual(site({ "weeks/w06/x.css": '[class~="cal-main"]{top:0}' }), ["weeks/w06/x.css:1: retired style .cal-main"]);
});

test("AC-RETIRED: a longer name, a comment and a script that only mentions one pass", () => {
  assert.deepEqual(site({ "next/a.css": ".cal-main-new, .my-cert-card { top: 0; } /* .cert-card */", "next/a.js": '".cert-card"' }), []);
});
