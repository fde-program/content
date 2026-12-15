// AC-PASTLEAD-1..3 (Charles, Dec 15: Week 1's chat showed the Week 2 lead once Week 2 began).
// Each week of a client can have its own chat lead. A past week's chat is named after the lead who spoke in it, from
// the name fde-backend sends on each lead message (src/leads/index.js:130, :153), not after this week's lead.
// Names below are placeholders; real lead names come from /leads/state only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const SRC = fs.readFileSync(path.join(__dirname, "..", "next", "client-lead.js"), "utf8");
function lead() { const box = {}; vm.runInNewContext(SRC, box); return box.FDELeadWorkspace._test; }
const W2 = (messages) => ({ week: 2, lead: { name: "Week Two Lead", title: "Week two title" }, messages });
const msg = (week, sender, from, channel) => ({ id: "m" + week + sender, channel: channel || "chat", sender, from, week, at: 1 });

test("AC-PASTLEAD-1: Week 1 keeps the lead who spoke in Week 1 once Week 2 begins", () => {
  const t = lead();
  t.state.open = [1, 2];
  t.state.data = W2([msg(1, "lead", "Week One Lead"), msg(1, "learner", null), msg(2, "lead", "Week Two Lead")]);
  assert.equal(t.leadFor(1).name, "Week One Lead");
  assert.equal(t.leadFor(2).name, "Week Two Lead");
  assert.equal(t.leadFor(2).title, "Week two title", "this week keeps the full lead card");
});

test("AC-PASTLEAD-2: email senders and other weeks never name a past week's chat", () => {
  const t = lead();
  t.state.open = [1, 2];
  t.state.data = W2([msg(1, "lead", "Email Approver", "email"), msg(2, "lead", "Week Two Lead")]);
  assert.equal(t.leadFor(1).name, "Client lead", "no Week 1 chat from a lead: a plain label, not this week's lead");
});

test("AC-PASTLEAD-3: the page reads the name per week, not one lead for the whole client", () => {
  assert.doesNotMatch(SRC, /function leadFor\(w\) \{ return projOf\(w\) === projOf\(curWeek\(\)\) \? lead\(\)/);
  assert.match(SRC, /if \(isCur\(w\)\) return lead\(\);/);
});
