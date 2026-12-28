// Week 1's daily deliverables follow the week's rhythm and the client's ask (Charles, Dec 7):
// Monday plan and break the ask down, tickets to Dana by email by Tuesday (Week 1 is light: her read is a
// first pass, approval optional; stakeholders start in Week 2), Wednesday and Thursday build, Friday the
// pull request to the fork's main by noon, Codex fixes by about 2 PM, demoed on Monday at 10:30 AM (Charles, Dec 10). Dana answers in chat right away; her
// emails arrive 5 to 30 minutes later, the first of the day slowest (fde-backend src/leads/email-wait.js, Dec 22).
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
const projectLine = (d) => {
  const items = lesson(d).deliverable.filter((s) => s.startsWith("<b>Project:</b>"));
  assert.equal(items.length, 1, `w01d${d} has one Project line in its deliverables`);
  return items[0];
};

test("AC-W1RHY-1: each Week 1 day's Notes deliverables carry one Project line, in source and built page", () => {
  for (const d of [1, 2, 3, 4, 5]) {
    const src = read(`weeks/w01/d${d}.html`);
    assert.equal((src.match(/<li><b>Project:<\/b>/g) || []).length, 1, `weeks/w01/d${d}.html`);
    projectLine(d);
  }
});

test("AC-W1RHY-2: the Project lines land on the right days of the rhythm", () => {
  const l1 = projectLine(1), l2 = projectLine(2), l3 = projectLine(3), l4 = projectLine(4), l5 = projectLine(5);
  assert.match(l1, /Dana's ask/);
  assert.match(l1, /spec, user stories and tickets/);
  assert.match(l2, /email your tickets to Dana today/);
  assert.match(l2, /approval is optional/);
  assert.match(l3, /build the quick demo/);
  assert.match(l4, /honest read of the system/);
  assert.match(l5, /pull request to your fork's main by noon/);
  assert.match(l5, /your fixes are due by about 2 PM/);
  assert.match(l5, /demo it on Monday at 10:30 AM/);
  // nothing the client never asked for, and no ticket step outside Monday-Tuesday
  for (const l of [l3, l4, l5]) assert.doesNotMatch(l, /email your tickets/);
});

test("AC-W1RHY-3: reply-time lines name their channel: chat right away, email 5 to 30 minutes", () => {
  assert.match(projectLine(1), /chat replies come right away/);
  assert.match(projectLine(2), /first email reply of the day takes 20 to 30 minutes and later ones come faster/);
  for (const p of ["next/client-delivery-data.js"]) {
    const s = read(p);
    assert.doesNotMatch(s, /15 to 30|15–30|15-30/, `${p} has no old 15 to 30 minute line`);
    assert.doesNotMatch(s, /deterministic/i, `${p} no longer calls the personas deterministic`);
    assert.match(s, /answers in chat right away/, p);
    assert.match(s, /email replies arrive 5 to 30 minutes later/i, p);
  }
});

test("AC-W1RHY-4: Week 1 names Dana as the only contact; stakeholders review tickets from Week 2", () => {
  for (const p of ["next/client-delivery-data.js"]) {
    const s = read(p);
    assert.match(s, /In Week 1 the lead is your only contact/, p);
    assert.match(s, /stakeholders review tickets from Week 2/, p);
    assert.doesNotMatch(s, /stakeholder inbox/i, p);
  }
});

test("AC-W1RHY-5: the lead page's week strip says Monday plan, Tuesday tickets, and the rhythm's check is Tuesday", () => {
  const html = read("next/client-lead.html");
  assert.doesNotMatch(html, /Mid-week check-in/);
  assert.equal((html.match(/<li data-step="check"><span class="cl-dates-d num">Tuesday<\/span><span><b>Email your user stories and tickets to your lead</g) || []).length, 1, "Week 1 sends tickets to the lead");
  assert.ok((html.match(/<li data-step="check"><span class="cl-dates-d num">Tuesday<\/span><span><b>Email your tickets to your stakeholders</g) || []).length === 9, "Weeks 2-10 send tickets to stakeholders");
  const js = read("next/client-lead.js");
  const box = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, "next/client-lead.js"), "utf8"), box);
  const r = box.FDELeadWorkspace._test.rhythm(new Date(2026, 11, 7, 10, 0).getTime());
  assert.equal(new Date(r.check).toDateString(), "Tue Dec 08 2026", "tickets are due Tuesday");
  assert.match(js, /\["check", "Tickets to " \+ who, r\.check\]/);
});

test("AC-W1RHY-6: Week 1 is solo, so Day 5's code review is the Codex review of the end-of-week PR (Charles, Dec 7)", () => {
  const items = lesson(5).deliverable.join(" ");
  assert.match(items, /Codex review run on your pull request to your fork's main/);
  for (const p of ["weeks/w01/d5.html", "next/w01d5.html", "next/w01d5-data.js"]) {
    assert.doesNotMatch(read(p), /partner's client|your partner's\)/, p);
  }
});
