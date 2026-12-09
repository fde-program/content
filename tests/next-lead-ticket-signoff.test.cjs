// The lead page's sign-off card (Charles, Dec 9: "sign offs aren't on the PR it's on the tickets on the user stories &
// acceptance criteria, friday pr is codex final adversarial & my own review of the PR"). A learner pressed the old
// "Ask for sign-off" button after emailing tickets and got "not ready" for a missing PR and Codex review. That request is
// gone; the button now opens a new email to whoever approves this week's tickets (Charles, Dec 9: "redirect it so that
// it can help direct them to emails"), and the card says the Friday PR goes to Codex and the trainer.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "..", "next", "client-lead.js"), "utf8");
function lead() { const box = {}; vm.runInNewContext(src, box); return box.FDELeadWorkspace._test; }
const plain = (x) => JSON.parse(JSON.stringify(x));

test("SIGNOFF-1: no Ask for sign-off or appeal button, and the page never calls /leads/signoff", () => {
  assert.doesNotMatch(src, /Ask for sign-off|Appeal the decision|data-signoff|data-appeal/);
  assert.doesNotMatch(src, /call\("\/leads\/signoff"/);
  assert.doesNotMatch(src, /Decisions on record/);
});

test("SIGNOFF-2: the card says tickets are signed off by email, and the Friday PR goes to Codex and the trainer", () => {
  assert.match(src, /Sign-off is on your tickets: your user stories and acceptance criteria\. Email them to /);
  assert.match(src, /"data-email-tickets": true, disabled: paused \? true : null, text: "Email your tickets to " \+ firstName\(ticketsByName\(l\)\)/);
  assert.match(src, /Your Friday pull request goes to the Codex review and your trainer’s review\. Nobody at the client signs it off\./);
  assert.match(src, /Tickets are signed off by email\./);
});

test("SIGNOFF-3: who approves tickets comes from state.ticketsBy, else the lead", () => {
  assert.match(src, /function ticketsByName\(l\) \{ return \(S\.data && typeof S\.data\.ticketsBy === "string" && S\.data\.ticketsBy\) \|\| l\.name; \}/);
});

test("SIGNOFF-4: the button's email goes to this week's approver with a subject, and keeps a draft already started", () => {
  const t = lead();
  // Week 1: no stakeholders, so the To stays the lead.
  assert.deepEqual(plain(t.ticketsDraft(1, [], null)).to, "");
  assert.equal(t.ticketsDraft(1, [], null).subj, "Week 1 tickets for sign-off");
  // Week 2: the approver stakeholder is picked.
  const ros = [{ key: "main", approver: false }, { key: "ops", approver: true }, { key: "adj", approver: false }];
  assert.equal(t.ticketsDraft(2, ros, null).to, "ops");
  assert.equal(t.ticketsDraft(2, ros, null).body, "");
  // A draft the learner started stays as it was.
  const mine = { body: "My tickets", subj: "", to: "main", at: 1 };
  assert.equal(t.ticketsDraft(2, ros, mine), mine);
  // An empty leftover draft is replaced.
  assert.equal(t.ticketsDraft(2, ros, { body: "", subj: "", to: "", at: 1 }).to, "ops");
});

test("SIGNOFF-5: the button is wired on the notes column and opens the email compose", () => {
  assert.match(src, /side\.addEventListener\("click", function \(e\) \{[\s\S]{0,200}\[data-email-tickets\]"\)\) \{ emailTickets\(\); return; \}/);
  assert.match(src, /function emailTickets\(\) \{\n    if \(S\.data && S\.data\.paused\) return;\n    DRAFTS\["new"\] = ticketsDraft\(S\.sel, roster\(\), DRAFTS\["new"\]\);\n    startCompose\(\);/);
});
