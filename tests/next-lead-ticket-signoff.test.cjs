// The lead page's sign-off card (Charles, Dec 9: "sign offs aren't on the PR it's on the tickets on the user stories &
// acceptance criteria, friday pr is codex final adversarial & my own review of the PR"). A learner pressed the old
// "Ask for sign-off" button after emailing tickets and got "not ready" for a missing PR and Codex review. The button is
// gone; the card says tickets are signed off by email and the Friday PR goes to Codex and the trainer.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const src = fs.readFileSync(path.join(__dirname, "..", "next", "client-lead.js"), "utf8");

test("SIGNOFF-1: no Ask for sign-off or appeal button, and the page never calls /leads/signoff", () => {
  assert.doesNotMatch(src, /Ask for sign-off|Appeal the decision|data-signoff|data-appeal/);
  assert.doesNotMatch(src, /call\("\/leads\/signoff"/);
  assert.doesNotMatch(src, /Decisions on record/);
});

test("SIGNOFF-2: the card says tickets are signed off by email, and the Friday PR goes to Codex and the trainer", () => {
  assert.match(src, /Sign-off is on your tickets\. Email them to /);
  assert.match(src, /Your Friday pull request goes to the Codex review and your trainer’s review\. Nobody at the client signs it off\./);
  assert.match(src, /Tickets are signed off by email\./);
});

test("SIGNOFF-3: who approves tickets comes from state.ticketsBy, else the lead", () => {
  assert.match(src, /function ticketsByName\(l\) \{ return \(S\.data && typeof S\.data\.ticketsBy === "string" && S\.data\.ticketsBy\) \|\| l\.name; \}/);
});
