// AC-SIGNINCSS-1..2: every page in next/ that shows the sign-in card also loads its styles.
// The card, the name badge, the privacy notice and the batch bar are styled in learner.css;
// without it they render as bare text under the page (seen live on client-lead.html, Dec 7).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "..", "next");
const pages = fs.readdirSync(dir).filter((f) => f.endsWith(".html"));
const sheets = (html) => [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);

test("AC-SIGNINCSS-1: each next page that loads auth.js loads learner.css", () => {
  const gated = pages.filter((f) => fs.readFileSync(path.join(dir, f), "utf8").includes("assets/js/auth.js"));
  assert.ok(gated.includes("client-lead.html"), "client lead page is gated");
  for (const f of gated) {
    assert.ok(sheets(fs.readFileSync(path.join(dir, f), "utf8")).includes("learner.css"), f + " loads learner.css");
  }
});

test("AC-SIGNINCSS-2: the client lead's signed-out text promises nothing the sign-in card blocks", () => {
  const js = fs.readFileSync(path.join(dir, "client-lead.js"), "utf8");
  assert.ok(!/work without signing in/.test(js), "the sign-in card makes the whole page inert, so nothing works signed out");
});
