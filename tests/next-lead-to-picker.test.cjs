// AC-TOPICK-1..7: the email To picker and stakeholder threads from Week 2 (Charles, Dec 9, "Draft the To picker";
// spec: stakeholder-site-spec.md, backend fde-backend PR 63). Week 1 stays as it was: email goes to the lead, no `to`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const dir = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const plain = (x) => JSON.parse(JSON.stringify(x));
function lead() { const box = {}; vm.runInNewContext(read("client-lead.js"), box); return box.FDELeadWorkspace._test; }

const ROSTER = [
  { key: "main", name: "Ada Main", title: "Head of Claims", approver: false, main: true },
  { key: "ops", name: "Bo Ops", title: "Evidence Operations Lead", approver: true, main: false },
  { key: "adj", name: "Cy Adj", title: "Claims Adjuster", approver: false, main: false }
];

test("AC-TOPICK-1: the roster shows only when state says email goes to stakeholders", () => {
  const t = lead();
  assert.deepEqual(plain(t.mailRoster({ week: 1, contact: { chat: "lead", email: "lead" }, stakeholders: [] })), [], "Week 1: no picker");
  assert.deepEqual(plain(t.mailRoster({ week: 2, stakeholders: ROSTER })), [], "no contact field (older backend): no picker");
  assert.equal(t.mailRoster({ week: 2, contact: { chat: "lead", email: "stakeholders" }, stakeholders: ROSTER }).length, 3);
  assert.equal(t.mailRoster({ contact: { email: "stakeholders" }, stakeholders: [{ key: "", name: "x" }, null, { key: "k" }] }).length, 0, "entries without a key and a name are dropped");
});

test("AC-TOPICK-2: each option reads Name, Title, with the main stakeholder and the approver marked", () => {
  const t = lead();
  assert.equal(t.personLabel(ROSTER[0]), "Ada Main, Head of Claims (main stakeholder)");
  assert.equal(t.personLabel(ROSTER[1]), "Bo Ops, Evidence Operations Lead (approves tickets)");
  assert.equal(t.personLabel(ROSTER[2]), "Cy Adj, Claims Adjuster");
});

test("AC-TOPICK-3: the picker is required, starts empty, and the send carries `to` only when there is a roster", () => {
  const src = read("client-lead.js");
  assert.match(src, /h\("select", \{ id: "sim-to", required: true, "aria-describedby": "sim-err" \}/);
  assert.match(src, /h\("option", \{ value: "", selected: want \? null : true, text: "Choose who this is for" \}\)/, "no default choice");
  assert.match(src, /if \(ros\.length && !to\) \{ err\.textContent = "Choose who this email is for\."/);
  assert.match(src, /var payload = \{ subject: subj\.slice\(0, 200\), body: bodyT\.slice\(0, MAX_EMAIL\) \};\n    if \(to\) payload\.to = to;/, "Week 1 sends no to (the backend refuses one)");
  assert.match(src, /var r = await call\("\/leads\/email", payload\);/);
});

test("AC-TOPICK-4: a 400 shows the service's message and refreshes the picker from the roster it returns", () => {
  const t = lead();
  assert.equal(t.failWords({ ok: false, status: 400, body: { error: "pick_stakeholder", message: "Gareth is on chat. Pick who this email is for." } }, "x"), "Gareth is on chat. Pick who this email is for.");
  assert.match(read("client-lead.js"), /if \(r\.body && Array\.isArray\(r\.body\.stakeholders\) && S\.data\) \{\n        S\.data\.stakeholders = r\.body\.stakeholders;/);
});

test("AC-TOPICK-5: one thread per person and subject; the writer's name comes from `from`", () => {
  const t = lead();
  const msgs = [
    { id: 1, channel: "email", sender: "learner", to: "ops", from: null, subject: "Tickets", body: "a", at: 1 },
    { id: 2, channel: "email", sender: "lead", to: "ops", from: "Bo Ops", subject: "Re: Tickets", body: "b", at: 2 },
    { id: 3, channel: "email", sender: "learner", to: "main", from: null, subject: "Tickets", body: "c", at: 3 },
    { id: 4, channel: "email", sender: "lead", to: null, from: "Dana Lead", subject: "Week 1 kickoff", body: "d", at: 0 }
  ];
  const th = t.groupThreads(msgs);
  assert.deepEqual(plain(th.map((x) => x.key)), ["main:tickets", "ops:tickets", "week 1 kickoff"]);
  assert.equal(th[1].from, "Bo Ops");
  assert.equal(th[1].msgs.length, 2);
  assert.equal(th[0].to, "main");
  assert.equal(t.mailKey(null, "Re: Week 1 kickoff"), t.threadKey("Week 1 kickoff"), "Week 1 keys are unchanged, so saved drafts still match");
});

test("AC-TOPICK-6: ticket reviews keep each file's newest verdict and read as one line", () => {
  const t = lead();
  const r = t.latestTickets([
    { ticket: "docs/tickets/01-a.md", verdict: "changes_requested", note: "Say who it helps.", by: "Bo Ops", at: 1 },
    { ticket: "docs/tickets/01-a.md", verdict: "approved", note: "", by: "Bo Ops", at: 5 },
    { ticket: "docs/tickets/02-b.md", verdict: "changes_requested", note: "No acceptance criteria.", by: "Bo Ops", at: 3 }
  ]);
  assert.deepEqual(plain(r.map((x) => x.ticket + " " + x.verdict)), ["docs/tickets/01-a.md approved", "docs/tickets/02-b.md changes_requested"]);
  assert.equal(t.reviewLine(r[1]), "Bo Ops sent back docs/tickets/02-b.md: No acceptance criteria.");
  assert.equal(t.reviewLine(r[0]), "Bo Ops approved docs/tickets/01-a.md.");
  assert.deepEqual(plain(t.latestTickets(undefined)), []);
});

test("AC-TOPICK-7: names come from the service only; no cast or brief text in this repository", () => {
  const src = read("client-lead.js") + read("client-lead.html") + read("client-lead-data.js");
  ["Gareth", "Holloway", "Tomás", "Reyes", "must-have", "could-do-without", "vision_conflict", "MAIN_SCHEMA"].forEach((w) => assert.doesNotMatch(src, new RegExp(w), w + " must not be in the site"));
  assert.match(read("client-lead.js"), /cur && approver\(\) \? h\("span", \{ text: "Approves tickets by email: " \+ approver\(\)\.name \}\) : null/);
  assert.doesNotMatch(read("client-lead.js"), /Signs off Friday|off your pull request on Friday/, "no lead sign-off on the Friday PR (Charles, Dec 9)");
  assert.match(read("client-lead.js"), /Names come from \/leads\/state only, never from this repository\./);
});
