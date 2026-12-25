// The lead page's notes column, shorter (Charles, Dec 9: "definitely put the code review and the tickets up there";
// "I would say deadline should stay"; "The coded review should be at the top"; "Just put the date ... Friday 12/11,
// Tuesday 12/8"). Order: Code review, Tickets with the deadlines, Decisions and questions, People, the foot.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const src = read("next/client-lead.js");
const css = read("next/client-lead.css");
function lead() { const box = {}; vm.runInNewContext(src, box); return box.FDELeadWorkspace._test; }
const plain = (x) => JSON.parse(JSON.stringify(x));
const side = src.slice(src.indexOf("  function drawSide() {"), src.indexOf("/* ======================================================================== views and selection"));

test("NOTES-1: Code review comes first, then Tickets, then Decisions and questions, then People", () => {
  const at = (s) => { const i = side.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at("cur ? codexBox() : null") < at('id: "sim-tix-h"'));
  assert.ok(at('id: "sim-tix-h"') < at('id: "sim-dq-h"'));
  assert.ok(at('id: "sim-dq-h"') < at('id: "sim-people"'));
});

test("NOTES-2: This week, Your task list, Ticket reviews and the Sign-off card are no longer in the column", () => {
  for (const gone of ['text: "This week"', "Your task list", "Ticket reviews", 'text: "Sign-off"', "Your questions this week"]) {
    assert.ok(!side.includes(gone), gone);
  }
});

test("NOTES-3: deadlines are short dates with no time: Tue 12/8 style", () => {
  const t = lead();
  const s = t.shortDay(new Date(2026, 11, 11, 23, 59).getTime());
  assert.match(s, /^\S+ 12\/11$/);
  assert.doesNotMatch(s, /:|AM|PM|December/);
});

test("NOTES-4: the deadlines are tickets to the approver, the pull request at noon, Codex fixes by about 2 PM, and Monday's 10:30 AM demo", () => {
  const t = lead();
  const ask = new Date(2026, 11, 7, 9).getTime(), check = ask + 864e5, due = new Date(2026, 11, 11, 12).getTime();
  const fix = new Date(2026, 11, 11, 14).getTime(), demo = new Date(2026, 11, 14, 10, 30).getTime();
  const r = { ask, check, due, fix, demo, step: "check" };
  let d = plain(t.deadlines(r, "Dana", check - 3600e3));
  assert.deepEqual(d.map((x) => x.label), ["Tickets to Dana", "Pull request", "Codex fixes", "Demo"]);
  assert.equal(d[3].at, demo, "the demo is the next Monday at 10:30 AM");
  assert.deepEqual(d.map((x) => x.s), ["now", "next", "next", "next"]);
  d = plain(t.deadlines({ ...r, step: "due" }, "Dana", check + 864e5));
  assert.deepEqual(d.map((x) => x.s), ["past", "now", "next", "next"]);
  d = plain(t.deadlines({ ...r, step: "due" }, "Dana", due + 3600e3));
  assert.deepEqual(d.map((x) => x.s), ["past", "past", "now", "next"], "between noon and 2 PM the Codex fixes are next up");
  d = plain(t.deadlines({ ...r, step: "due" }, "Dana", fix + 3600e3));
  assert.deepEqual(d.map((x) => x.s), ["past", "past", "past", "now"], "after 2 PM Friday the demo is next up");
});

test("NOTES-5: tickets come from state.tickets by number, else the newest verdict per ticket from ticketReviews", () => {
  const t = lead();
  const rows = [{ key: "T1", title: "Cite", verdict: "approved" }, { key: "T3", title: "Summary", verdict: null }];
  assert.deepEqual(plain(t.ticketRows({ tickets: rows })), rows);
  assert.deepEqual(plain(t.ticketRows({ tickets: [] })), []);
  const old = plain(t.ticketRows({ ticketReviews: [
    { ticket: "docs/tickets/T2-x.md", verdict: "changes_requested", note: "Add a check", at: 1 },
    { ticket: "docs/tickets/T2-x.md", verdict: "approved", note: "", at: 2 }] }));
  assert.equal(old.length, 1);
  assert.equal(old[0].verdict, "approved");
  assert.equal(old[0].title, "docs/tickets/T2-x.md");
});

test("NOTES-6: the Tickets card's one button emails this week's approver", () => {
  assert.match(side, /"data-email-tickets": true, disabled: paused \? true : null, "aria-label": wait \? null : "Email your tickets to " \+ who, text: "Email your tickets"/);
  assert.match(side, /"Put your tickets in ", h\("code", \{ text: "docs\/tickets\/" \}\), " in your fork\."/);
});

test("NOTES-7: Codex review uses codex-review.js on #pg-codex, as two buttons it draws once", () => {
  assert.match(src, /h\("section", \{ class: "sim-card nc", id: "pg-codex", "data-card": "codex", "data-name": "Codex review", "data-picker": true, "aria-labelledby": "pg-codex-h" \}/);
  for (const id of ["pg-codex-list", "pg-codex-note"]) assert.ok(src.includes('id: "' + id + '"'), id);
  assert.match(read("next/codex-review.js"), /No open pull requests in your fork yet\./);
  // Charles, Dec 9: the label reads Codex review.
  assert.match(src, /foldBtn\("codex", "Codex review", ""\)/);
  assert.doesNotMatch(src, /text: "Code review"/);
  assert.match(src, /root\.FDE_CODEX_REVIEW\.boot\(\);/);
  assert.doesNotMatch(css + src, /sim-cx|cx-row/, "no row per pull request in this column");
  const html = read("next/client-lead.html");
  const a = html.indexOf('<script src="codex-review.js"></script>'), b = html.indexOf('<script src="client-lead.js"></script>');
  assert.ok(a > 0 && a < b, "codex-review.js loads before client-lead.js, so it waits for the column to boot it");
});

test("NOTES-8: the new column styles use no opacity fades and no rules between rows", () => {
  const block = css.slice(css.indexOf("/* The notes column's Codex review"), css.indexOf(".sim-tnote"));
  assert.ok(block.length > 1000, "the block is there to check");
  assert.doesNotMatch(block, /opacity|border-top|gradient|text-transform|font-style: italic/);
});
