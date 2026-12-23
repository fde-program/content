// The notes column's Codex review card keeps its rows inside the card (Charles, Dec 18: "little bit of a
// visualization bug with the codex on the client chat"). A long pull request title once widened the list's implicit
// grid column past the 300px column, so the Ask Codex buttons sat outside the card and the column scrolled sideways.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const css = fs.readFileSync(path.join(__dirname, "..", "next", "client-lead.css"), "utf8");
const rule = (sel) => {
  const m = css.match(new RegExp("(^|\\n)" + sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\{([^}]*)\\}"));
  assert.ok(m, "rule " + sel);
  return m[2];
};

test("CXFIT-1: the pull request list is one column that can shrink below its longest title", () => {
  assert.match(rule(".cx-l"), /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
});

test("CXFIT-2: a row and its title may shrink, so the button stays in the card", () => {
  assert.match(rule(".cx-row"), /min-width:\s*0/);
  assert.match(rule(".cx-t"), /min-width:\s*0/);
  assert.match(rule(".cx-t"), /flex:\s*1 1 auto/);
  assert.match(rule(".cx-row .btn"), /flex:\s*none/);
});

test("CXFIT-3: a long title gets two lines in the card before it is cut, never a sideways scroll", () => {
  const a = rule(".cx-t a, .cx-t > span:first-child");
  assert.match(a, /-webkit-line-clamp:\s*2/);
  assert.match(a, /overflow:\s*hidden/);
  assert.match(a, /overflow-wrap:\s*anywhere/);
  assert.doesNotMatch(a, /nowrap/);
});
