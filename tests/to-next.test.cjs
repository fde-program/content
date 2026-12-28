"use strict";
// assets/js/to-next.js: every page in the old design sends its visitor to the page under next/ that replaced it.
// Runs the real script with a fake page and records where it sends the visitor.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "assets", "js", "to-next.js"), "utf8");

function visit({ to = "../../next/w01d1.html", search = "", hash = "", protocol = "https:" } = {}) {
  let went = null;
  const ctx = {
    document: { currentScript: { getAttribute: (k) => (k === "data-to" ? to : null) } },
    location: { protocol, search, hash, replace: (u) => { went = u; } },
  };
  vm.runInNewContext(src, ctx);
  return went;
}

test("AC-SWITCH-1: an old page sends its visitor to the new page, keeping ?query and #section", () => {
  assert.equal(visit({ hash: "#budget-math" }), "../../next/w01d1.html#budget-math");
  assert.equal(visit({ search: "?w=5", hash: "#a" }), "../../next/w01d1.html?w=5#a");
  assert.equal(visit(), "../../next/w01d1.html");
});

test("AC-SWITCH-2: only ?classic or a file opened from disk shows the old page", () => {
  assert.equal(visit({ search: "?classic" }), null);
  assert.equal(visit({ protocol: "file:" }), null);
});

test("AC-SWITCH-3: a week with no new page goes to its place on the home page, whatever section was asked for", () => {
  assert.equal(visit({ to: "../../next/index.html#week-6", hash: "#kafka" }), "../../next/index.html#week-6");
});

test("AC-SWITCH-4: the forwarder reads and writes nothing saved in the browser, so progress and sign-in are untouched", () => {
  assert.doesNotMatch(src, /localStorage|sessionStorage|cookie|indexedDB/);
});

test("AC-SWITCH-5: only a relative page path is followed", () => {
  for (const to of ["https://example.com/x.html", "/next/w01d1.html", "javascript:alert(1)", "next/w01d1.html?x=1"]) assert.equal(visit({ to }), null, to);
});

test("AC-SWITCH-6: every page that loads the old stylesheet forwards first thing in <head>, to the page that replaced it", () => {
  const pages = { "market-brief.html": "next/news.html", "system-blueprint.html": "next/index.html", "weeks/w01/survey.html": "../../next/survey.html" };
  for (let w = 1; w <= 10; w++) for (let d = 1; d <= 5; d++) {
    const ww = "w" + String(w).padStart(2, "0");
    pages["weeks/" + ww + "/" + (w === 1 ? "" : ww) + "d" + d + ".html"] = "../../next/" + (w <= 5 ? ww + "d" + d + ".html" : "index.html#week-" + w);
  }
  // Week 1's old two-part days are only redirects to d2, d3 and d4, which forward from there.
  const parts = ["d2a", "d2b", "d3a", "d3b", "d4a", "d4b"].map((p) => "weeks/w01/" + p + ".html");
  const old = [".", ...fs.readdirSync(path.join(root, "weeks")).map((w) => "weeks/" + w), "atlas"].flatMap((dir) =>
    fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".html")).map((f) => path.posix.join(dir, f)))
    .filter((f) => fs.readFileSync(path.join(root, f), "utf8").includes("assets/css/style.css") && !parts.includes(f));
  assert.deepEqual(old.sort(), Object.keys(pages).sort());
  for (const [page, to] of Object.entries(pages)) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    const js = page.startsWith("weeks/") ? "../../assets/js/to-next.js" : "assets/js/to-next.js";
    assert.ok(/<head>\s*(<script[^>]*><\/script>)/.exec(html)?.[1] === '<script src="' + js + '" data-to="' + to + '"></script>', page + " forwards to " + to);
    assert.ok(fs.existsSync(path.join(root, path.dirname(page), to.split("#")[0])), page + " -> " + to + " exists");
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
  // these forward too (AC-SWITCH-6), but keep their content: next/tools/ builds from the lessons, and Weeks 6 to 10 exist nowhere else
  for (const page of ["market-brief.html", "system-blueprint.html", "weeks/w06/w06d1.html"]) {
    assert.ok(fs.readFileSync(path.join(root, page), "utf8").length > 3000, page + " is still a full page");
  }
});
