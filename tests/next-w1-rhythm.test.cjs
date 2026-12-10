// Week 1's daily questions (deliverables until Dec 10) follow the week's rhythm and the client's ask (Charles, Dec 7):
// Monday plan and break the ask down, tickets to Dana by email by Tuesday (Week 1 is light: her read is a
// first pass, approval optional; stakeholders start in Week 2), Wednesday and Thursday build, Friday the
// pull request to the fork's main by noon, Codex fixes by about 2 PM, demoed on Monday at 10:30 AM (Charles, Dec 10). Dana answers in chat right away; her
// emails arrive 30 to 60 minutes later (fde-backend src/leads/graph.js:131-133).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\s+/g, " ");
const lesson = (d) => {
  const c = { window: {} };
  vm.runInNewContext(read(`next/w01d${d}-data.js`), c);
  return c.window.LESSON;
};
// Dec 10 (Charles): the daily lists became questions to weigh, so the rhythm's facts now ride in the questions.
const asks = (d) => {
  const q = lesson(d).weigh || [];
  assert.ok(q.length >= 2 && q.length <= 3, `w01d${d} has 2 or 3 questions`);
  return q.join(" ");
};

test("AC-W1RHY-1: each Week 1 day has questions and no Project line, in source and built page", () => {
  for (const d of [1, 2, 3, 4, 5]) {
    const src = read(`weeks/w01/d${d}.html`);
    assert.equal((src.match(/<li><b>Project:<\/b>/g) || []).length, 0, `weeks/w01/d${d}.html`);
    assert.equal(lesson(d).deliverable.length, 0, `w01d${d} has no deliverable list`);
    asks(d);
  }
});

test("AC-W1RHY-2: the rhythm's facts land on the right days", () => {
  const l1 = asks(1), l2 = asks(2), l3 = asks(3), l4 = asks(4), l5 = asks(5);
  assert.match(l1, /spec, user stories and tickets/);
  assert.match(l2, /tickets go to Dana by email today/);
  assert.match(l2, /first pass/);
  assert.match(l3, /quick demo/);
  assert.match(l4, /honest read of the system/);
  assert.match(l5, /pull request is due to your fork's main by noon/);
  assert.match(l5, /Codex's review by about 2 PM/);
  assert.match(l5, /demo on Monday at 10:30 AM/);
  // no ticket step outside Monday-Tuesday
  for (const l of [l3, l4, l5]) assert.doesNotMatch(l, /email today/);
});

test("AC-W1RHY-3: reply-time lines name their channel: chat right away, email 30 to 60 minutes", () => {
  assert.match(asks(1), /answers chat right away/);
  assert.match(asks(2), /her replies take 30 to 60 minutes/);
  for (const p of ["next/client-delivery-data.js", "next/client-delivery.html"]) {
    const s = read(p);
    assert.doesNotMatch(s, /15 to 30|15–30|15-30/, `${p} has no old 15 to 30 minute line`);
    assert.doesNotMatch(s, /deterministic/i, `${p} no longer calls the personas deterministic`);
    assert.match(s, /answers in chat right away/, p);
    assert.match(s, /email replies arrive 30 to 60 minutes later/i, p);
  }
});

test("AC-W1RHY-4: Week 1 names Dana as the only contact; stakeholders review tickets from Week 2", () => {
  for (const p of ["next/client-delivery-data.js", "next/client-delivery.html"]) {
    const s = read(p);
    assert.match(s, /In Week 1 the lead is your only contact/, p);
    assert.match(s, /stakeholders review tickets from Week 2/, p);
    assert.doesNotMatch(s, /stakeholder inbox/i, p);
  }
});

test("AC-W1RHY-5: the lead page's week strip says Monday plan, Tuesday tickets, and the rhythm's check is Tuesday", () => {
  const html = read("next/client-lead.html");
  assert.doesNotMatch(html, /Mid-week check-in/);
  assert.equal((html.match(/Tickets to your lead by email/g) || []).length, 1, "Week 1 sends tickets to the lead");
  assert.ok((html.match(/Tickets to your stakeholders by email/g) || []).length >= 9, "Weeks 2-10 send tickets to stakeholders");
  const js = read("next/client-lead.js");
  assert.match(js, /check = ask \+ 864e5/);
  assert.match(js, /\["check", "Tickets to " \+ who, r\.check\]/);
});

test("AC-W1RHY-6: Week 1 is solo, so Day 5's code review is the Codex review of the end-of-week PR (Charles, Dec 7)", () => {
  assert.match(asks(5), /Codex's review/);
  for (const p of ["weeks/w01/d5.html", "next/w01d5.html", "next/w01d5-data.js"]) {
    assert.doesNotMatch(read(p), /partner's client|your partner's\)/, p);
  }
});
