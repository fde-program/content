/* Week 4 Day 1's downloads: the bytes that were approved, linked from both copies of the page. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p));
const FILES = {
  "juniper-week-4-v0.4.zip": "06c8eb245eac4433eaa07c65a81a9e27b1a586883f683a2ee3ef5b5b88d56506",
  "juniper-week-4-addon-v1.2.zip": "3c9f4d1530cd652468e77758a7e8bdd28efb472852b8959044031b62a4347cf1",
  "JVM-GUIDE-FRAUD-2026.md": "cde1a245c7a2076fae07bffe2182ae4b00845cb01c30d1b2e308bc91442378fc",
};
const NOTE = "A company guideline, not a customer&rsquo;s policy. It has no policy number, so a search by policy number won&rsquo;t find it. Open it as a file. A separate search collection is optional.";

test("each Week 4 download is the approved file, linked from the lesson and its source", () => {
  for (const [name, sha] of Object.entries(FILES)) {
    assert.equal(crypto.createHash("sha256").update(read("next/packs/" + name)).digest("hex"), sha, name);
    assert.ok(read("next/w04d1.html").includes(`href="packs/${name}"`), name + " on the lesson");
    assert.ok(read("weeks/w04/w04d1.html").includes(`href="../../next/packs/${name}"`), name + " in the source");
  }
});

test("the fraud guideline saves as a file, and the page says how to use it", () => {
  const page = read("next/w04d1.html").toString();
  assert.match(page, /<a href="packs\/JVM-GUIDE-FRAUD-2026\.md" download>/);
  assert.ok(page.includes(NOTE));
  assert.ok(page.indexOf("juniper-week-4-addon-v1.2.zip") < page.indexOf("JVM-GUIDE-FRAUD-2026.md"), "right after the add-on pack");
});

test("the guideline works for any group: no calendar date or weekday in it", () => {
  const text = read("next/packs/JVM-GUIDE-FRAUD-2026.md").toString();
  assert.doesNotMatch(text, /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:january|february|march|april|june|july|august|september|october|november|december)\b|\b(?:jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\.? \d|\b\d{1,2}\/\d{1,2}\b/i);
});
