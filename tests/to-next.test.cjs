"use strict";
// assets/js/to-next.js: the home page and Week 1 lessons send learners to their page under next/ (Monday Dec 7 switch).
// Runs the real script with a fake page and records where it sends the visitor.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "assets", "js", "to-next.js"), "utf8");

function visit({ to = "../../next/w01d1.html", search = "", hash = "", referrer = "", identity = null } = {}) {
  let went = null;
  const store = new Map(identity ? [["fde_identity", JSON.stringify(identity)]] : []);
  const ctx = {
    document: { currentScript: { getAttribute: (k) => (k === "data-to" ? to : null) }, referrer },
    location: { search, hash, replace: (u) => { went = u; } },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null) },
    JSON,
  };
  vm.runInNewContext(src, ctx);
  return went;
}

test("AC-SWITCH-1: a learner on a Week 1 lesson goes to its next/ page, keeping the #section", () => {
  assert.equal(visit({ hash: "#budget-math", identity: { role: "learner" } }), "../../next/w01d1.html#budget-math");
  assert.equal(visit(), "../../next/w01d1.html", "signed out too");
});

test("AC-SWITCH-2: ?classic keeps anyone on the current page", () => {
  assert.equal(visit({ search: "?classic" }), null);
});

test("AC-SWITCH-3: a visitor who came from a next/ page stays (its links reach live widgets only the current lessons have)", () => {
  assert.equal(visit({ referrer: "https://fde-program.github.io/content/next/w01d1.html" }), null);
});

test("AC-SWITCH-4: a trainer keeps the current site", () => {
  assert.equal(visit({ identity: { role: "trainer" } }), null);
});

test("AC-SWITCH-5: only a relative page path is followed", () => {
  for (const to of ["https://example.com/x.html", "/next/w01d1.html", "javascript:alert(1)", "next/w01d1.html?x=1"]) assert.equal(visit({ to }), null, to);
});

test("AC-SWITCH-6: all five Week 1 lessons load it first in <head>, each pointing at its own next/ page", () => {
  const pages = {};
  for (let d = 1; d <= 5; d++) pages["weeks/w01/d" + d + ".html"] = "../../next/w01d" + d + ".html";
  for (const [page, to] of Object.entries(pages)) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    const head = html.slice(html.indexOf("<head>"), html.indexOf("<head>") + 120);
    assert.match(head, new RegExp('^<head>\\s*<script src="[./]*assets/js/to-next\\.js" data-to="' + to.replace(/[./]/g, "\\$&") + '"></script>'), page);
    assert.ok(fs.existsSync(path.join(path.dirname(path.join(root, page)), to)), page + " -> " + to + " exists");
  }
});

test("AC-SWITCH-7: a locked week's page shows learners only the notice, and its video can't open over it", () => {
  const ow = fs.readFileSync(path.join(root, "next", "open-weeks.js"), "utf8");
  assert.match(ow, /\["dv", "dv-fab"\]\.forEach[^\n]*removeChild/);
  assert.match(ow, /classList\.add\("week-locked"\)/);
  assert.ok(ow.indexOf("\n  gateThisPage();") > ow.indexOf("function gateThisPage"), "the gate runs as the file loads, before dayvideo.js");
  const css = fs.readFileSync(path.join(root, "next", "learner.css"), "utf8");
  assert.match(css, /html\.week-locked body > \*:not\(\.topbar\):not\(\.lock-gate\)[^{]*\{ display: none !important; \}/);
});

test("retired old pages forward to their new page, keeping ?query and #hash", () => {
  const forwards = {
    "index.html": "next/index.html", "alt-research.html": "next/alt-research.html",
    "alt-research-example.html": "next/alt-research-example.html", "certifications.html": "next/certifications.html",
    "client-delivery.html": "next/client-lead.html", "client-lead.html": "next/client-lead.html",
    "coding-prep.html": "next/coding-prep.html", "delivery-track.html": "next/delivery-track.html",
    "estimating-delivery.html": "next/estimating-delivery.html", "fde-insights.html": "next/index.html",
    "gauntlet.html": "next/ai-interview.html", "persona-communications.html": "next/persona-communications.html",
    "system-design.html": "next/system-design.html", "atlas/index.html": "../next/atlas.html",
    "trainer.html": "next/trainer.html",
  };
  for (const [page, to] of Object.entries(forwards)) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    assert.ok(html.length < 1600, page + " is only a forwarder");
    assert.ok(html.includes('l.replace("' + to + '" + (l.search || "") + (l.hash || '), page + " forwards to " + to);
    assert.match(html, /<noscript><meta http-equiv="refresh"/, page + " forwards without JavaScript too");
    assert.ok(fs.existsSync(path.join(path.dirname(path.join(root, page)), to)), page + " -> " + to + " exists");
  }
  for (const page of ["client-delivery.html", "fde-insights.html"]) {
    assert.match(fs.readFileSync(path.join(root, page), "utf8"), /\(l\.hash \|\| "#(requirements|resources)"\)/, page + " opens the right section");
  }
  // kept until they have a new home: the market brief, the system blueprint and the old lessons
  for (const page of ["market-brief.html", "system-blueprint.html", "weeks/w06/w06d1.html"]) {
    assert.ok(fs.readFileSync(path.join(root, page), "utf8").length > 3000, page + " is still a full page");
  }
});
