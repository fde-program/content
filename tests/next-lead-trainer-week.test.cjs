// AC-TRAINERWEEK-1..2 (Charles, Dec 14: "why isn't week 2 viewable as a trainer it pops up for a second then vanishes").
// The page opens on the newest open week, then takes the server's week. A trainer login has no cohort first class
// day, so the server gave week 1 and the switcher shrank to Week 1. The page now sends the newest open week with
// every call; fde-backend src/leads/index.js:82 reads it only for trainers and practice testers.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const SRC = fs.readFileSync(path.join(__dirname, "..", "next", "client-lead.js"), "utf8");
function lead() { const box = {}; vm.runInNewContext(SRC, box); return box.FDELeadWorkspace._test; }

test("AC-TRAINERWEEK-1: calls carry the newest open week once the page knows it", () => {
  const t = lead();
  assert.equal(t.weekParam("/leads/state"), "", "nothing before the page has read the open weeks");
  t.state.ask = 2;
  assert.equal(t.weekParam("/leads/state"), "?week=2");
  assert.equal(t.weekParam("/leads/x?y=1"), "&week=2");
});

test("AC-TRAINERWEEK-2: the page sets the week it sends from the open weeks, and every call goes through it", () => {
  assert.match(SRC, /S\.ask = Math\.max\.apply\(null, ow\)/);
  assert.match(SRC, /root\.fetch\(run\(\) \+ path \+ weekParam\(path\)/);
  assert.equal((SRC.match(/root\.fetch\(/g) || []).length, 1, "one fetch, so no call skips the week");
});
