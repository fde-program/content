"use strict";
// AC-DROP: the weekly survey and the persona practice are gone (program owner, Dec 31). Nothing the site serves
// links to either, the four addresses people may have bookmarked forward instead of dead-ending, and no code
// touches what a learner already saved.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const under = (dir, re) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => re.test(f)).map((f) => (dir === "." ? f : dir + "/" + f));

// Every file a browser is served: the new pages with their scripts and styles, the old pages, and the shared scripts.
const SERVED = [...under("next", /\.(html|js|css)$/), ...under("next/board", /\.js$/), ...under("assets/js", /\.js$/),
  ...under("assets/css", /\.css$/), ...under(".", /\.html$/),
  ...fs.readdirSync(path.join(ROOT, "weeks")).flatMap((w) => under("weeks/" + w, /\.html$/))];

// address -> where it forwards, relative to the page itself
const FORWARDS = {
  "next/survey.html": "index.html",
  "weeks/w01/survey.html": "../../next/index.html",
  "next/persona-communications.html": "client-lead.html",
  "persona-communications.html": "next/client-lead.html",
};
const GONE = /(?:\b|\/)(survey|persona-communications)\.html/;

test("AC-DROP-1: no served page, script or menu links to the weekly survey or the persona practice", () => {
  assert.ok(SERVED.length > 100, "found the served files");
  const links = [];
  for (const f of SERVED) {
    const src = read(f);
    // the forwarders name their own address in a comment and in <title>, never in a link
    for (const m of src.matchAll(/(?:href|src|action)\s*=\s*["']([^"']+)["']|["']([^"']*\.html)["']/g)) {
      const target = m[1] || m[2];
      if (GONE.test(target)) links.push(f + " -> " + target);
    }
  }
  assert.deepEqual(links, []);
});

test("AC-DROP-2: neither page is in the search list, the top bar or Ask's page index", () => {
  for (const f of ["next/pages.js", "next/topnav.js", "next/ask-context.js", "next/hub.js", "next/hub-core.js", "next/shell.js", "next/viz/registry.json"]) {
    assert.doesNotMatch(read(f), /survey|persona-communications|Weekly survey|Persona communications/i, f);
  }
  // and no file of either page is left to load
  for (const f of ["next/persona.css", "assets/js/persona-communications.js", "assets/js/persona-communications-fixtures.js", "assets/js/survey.js"]) {
    assert.equal(fs.existsSync(path.join(ROOT, f)), false, f + " is gone");
  }
  assert.doesNotMatch(read("next/practice.js"), /function survey\(|survey: survey/, "the survey runner is gone");
});

test("AC-DROP-3: all four old addresses forward, keeping ?query and #hash", () => {
  for (const [page, to] of Object.entries(FORWARDS)) {
    const html = read(page);
    assert.ok(html.length < 1600, page + " is only a forwarder");
    assert.ok(html.includes('l.replace("' + to + '" + (l.search || "") + (l.hash || '), page + " forwards to " + to);
    assert.match(html, /<noscript><meta http-equiv="refresh"/, page + " forwards without JavaScript too");
    assert.ok(fs.existsSync(path.join(path.dirname(path.join(ROOT, page)), to)), page + " -> " + to + " exists");
    assert.match(html, new RegExp('<a href="' + to.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + '">'), page + " says where it went");
  }
});

test("AC-DROP-4: nothing the site serves names a saved survey answer or persona record, so none can be cleared", () => {
  // The keys a learner's answers sit under. Both runtimes are gone, so nothing can read them either.
  const KEYS = /fde_surveys|fde-d:pr-survey|fde_local_synthetic_persona/;
  for (const f of SERVED) assert.doesNotMatch(read(f), KEYS, f + " still names a stored answer");
  // The sign-in card no longer promises to connect surveys, because none are taken now.
  assert.doesNotMatch(read("assets/js/auth.js"), /checks, and surveys/);
});
