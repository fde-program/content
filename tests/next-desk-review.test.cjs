"use strict";
// Client work in the learner panel: one pull request read, commented on and sent, on the real page scripts. The service
// is a stub and names are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["trainer-ui.js", "trainer-leads.js", "trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "trainer-cohort.js", "trainer-desk.js"];
const words = (n) => n.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const TODAY = "2026-12-23", ME = id(9), A = id(1), B = id(2), SHA = "abc1234def";
const GH = "https://github.com/fde-program/avery-fork", PR = GH + "/pull/7", KEY = "fde_fp_draft:" + A + ":3", C1 = "2026-12-23T15:00:00Z|c1";
const GET = "/trainer/learner/final-pr", FILE = GET + "/file", REV = GET + "/review", ASK = GET + "/questions", CX = "/trainer/learner/codex-final";
const person = (n, name) => ({ id: id(n), name, role: "learner", cohort: "C-A", furthestDay: 13, daysCompleted: 13, furthestOpened: 13, daysOpened: [], dayPct: {}, lastActive: TODAY, weeklyInterviewDone: true });
const CLASS = [person(1, "Avery Example"), person(2, "Jordan Sample")];

const file = (path, tickets, more = {}) => ({ path, status: "modified", additions: 2, deletions: 0, why: [], tickets, hasPatch: true, url: GH + "/blob/" + SHA + "/" + path, prUrl: PR + "/files", ...more });
const FORM = ["def save(form):", "    policy = form.get('policy')", "    if not policy:", "        raise ValueError('Policy number is missing')", "    return store.put(policy)"];
const PATCH = "@@ -1,3 +1,5 @@\n " + FORM[0] + "\n " + FORM[1] + "\n+" + FORM[2] + "\n+" + FORM[3] + "\n " + FORM[4];
const sug = (sid, path, line, body) => ({ id: sid, path, line, side: "RIGHT", body, why: "The adjuster sees this text.", over: "Picked over the test gap", quote: [{ n: 4, t: FORM[3] }], ties: { metric: "Error handling", ticket: 1 } });
const SCORES = [["Tickets met", 8, "Every ticket is in the change"], ["Error handling", 6, "The text is a system error"], ["Tests", 4, "Only the happy path has a test"], ["Readable code", 8, "Names say what they hold"], ["Security", 7, "One log line holds a claim number"]].map(([metric, score, why]) => ({ metric, score, why }));
const RUNNING = { dueAt: "2026-12-24T17:00:00Z", prLate: false, fixLate: false, round: 1, roundsUsed: 1, roundsMax: 2, open: true };
const pull = () => ({
  ok: true, week: 3, client: { key: "juniper", name: "Juniper Vale" }, fork: { repo: "fde-program/avery-fork", reason: null }, sha: SHA,
  pr: { state: "open", late: false, number: 7, title: "Intake form", url: PR, createdAt: "2026-12-22T16:00:00Z", otherMain: 0 },
  files: { review: [file("src/intake/form.py", [1]), file("src/intake/errors.py", [2]), file("src/audit/log.py", [3])], lookFirst: [], also: [file("README.md", [])], skipped: [file("package-lock.json", [], { why: ["lock file"] })], total: 5 },
  tickets: [{ title: "Check the policy number" }, { title: "Show a clear message" }, { title: "Write an audit line" }],
  questions: { items: [
    { kind: "client", text: "Which fields can be blank?", source: { kind: "ticket", ref: 1 }, why: "One field stops the save." },
    { kind: "technical", text: "Why does save() raise?", source: { kind: "file", ref: "src/intake/form.py", line: 4 }, why: "No handler." },
    { kind: "technical", text: "What would a second test cover?", source: { kind: "score", ref: "Tests" }, why: "" }] },
  codex: { status: "reviewed", counts: { major: 1, minor: 1, unrated: 0 }, url: PR + "#pullrequestreview-500", findings: [{ severity: "major", path: "src/intake/form.py", line: 4, text: "Adjusters would see a system error" }, { severity: "minor", path: "src/audit/log.py", line: 4, text: "The audit line drops the time zone" }] },
  codexChecks: [{ path: "src/intake/form.py", line: 4, severity: "major", text: "Adjusters would see a system error", status: "untouched", why: "The text names no field" }, { path: "src/audit/log.py", line: 4, severity: "minor", text: "The audit line drops the time zone", status: "addressed", why: "It writes UTC" }],
  quality: { scores: SCORES }, suggested: { writtenAt: "2026-12-23T15:00:00Z", items: [sug("c1", "src/intake/form.py", 4, "Could the message say which field to fix?"), sug("c2", "src/intake/errors.py", 3, "What would an adjuster read here?")] },
  run: { ...RUNNING },
});
const unscored = (run) => (d) => { d.quality = d.questions = d.suggested = null; Object.assign(d.run, { roundsUsed: 0, open: false, ...run }); };
const noCodex = (d) => { d.codex = { status: "none", counts: null, findings: [] }; d.codexChecks = null; };
const early = (d) => { unscored({ waitingOn: "cutoff", canScoreNow: true })(d); noCodex(d); };
const gate = () => { let free; const until = new Promise((r) => { free = r; }); return { until, free }; };
const draft = (more = {}) => ({ [KEY]: JSON.stringify({ comments: [{ path: "src/intake/form.py", key: "RIGHT:3", side: "RIGHT", line: 3, body: "Right check." }], body: "", event: "COMMENT", sha: SHA, sg: {}, approvedAt: null, approvedSha: "", ...more }) });
const fail = (status, error, more = {}) => ({ status, body: { ok: false, error, ...more } });

/* set(d, learner, week) changes one pull request; on[path](route, init) answers a path itself. */
async function open({ set = () => {}, on = {}, stored = {}, tab = "work", who = 1 } = {}) {
  const state = { set, on };
  const page = await openPage("next/trainer.html", {
    run: RUN, stored, identity: { id: ME, role: "trainer", name: "Trainer One" }, now: Date.parse(TODAY + "T17:00:00Z"),
    async answer(route) {
      const at = route.split("?")[0], q = new URLSearchParams(route.split("?")[1]);
      const init = page_requests()?.at(-1)?.init || {};
      if (state.on[at]) { const own = await state.on[at](q, init); if (own !== undefined) return own; }
      if (at === GET) {
        const d = pull(), week = Number(q.get("week"));
        d.week = week;
        if (q.get("id") === B) { d.pr.number = 20 + week; d.pr.url = "https://github.com/fde-program/jordan-fork/pull/" + d.pr.number; }
        if (week !== 3) { d.pr.number += 100; d.pr.url = d.pr.url.replace(/\d+$/, d.pr.number); }
        state.set(d, q.get("id"), week);
        return d;
      }
      if (at === FILE) return { ok: true, path: q.get("path"), text: q.get("view") === "whole" ? FORM.join("\n") + "\n" : PATCH };
      if (at === REV) return { ok: true, review: { id: 501, url: PR + "#pullrequestreview-501" } };
      if (at === ASK) { const d = pull(); return { ok: true, questions: d.questions, tickets: d.tickets, quality: d.quality, suggested: { items: [] }, run: d.run }; }
      if (at === CX) return { ok: true, week: 3, configured: true, pulls: [{ number: 7 }] };
      return { ok: true, ...({
        "/trainer/cohorts": { cohorts: [{ slug: "C-A", label: "Cohort A", start: "2026-12-07", holidays: [] }] },
        "/auth/list": { you: { id: ME, owner: false, cohorts: ["C-A"] }, logins: CLASS.map((l) => ({ id: l.id, name: l.name, role: l.role, cohort: l.cohort })), revoked: [] },
        "/trainer/overview": { today: TODAY, cohort: "C-A", learners: CLASS, counts: {} }, "/trainer/hidden": { hidden: [] }, "/trainer/ticket-counts": { learners: [] },
        "/trainer/leads/scope-changes": { changes: [] }, "/trainer/leads/escalations": { escalations: [] }, "/trainer/notifications/markers": { markers: [] },
        "/trainer/final-prs": { learners: CLASS.map((l) => ({ id: l.id, final: { state: "open", number: 7 }, devPrs: 0 })) },
        "/trainer/leads/learner": { learner: { cohort: "C-A" }, paused: false, messageCounts: [], flags: [], signoffs: [], notes: [], items: [], escalations: [], scopeChanges: [] },
        "/trainer/learner/progress": { week: 3, weeks: [], ai: {} }, "/trainer/burn": { metered: false, learners: [], events: [] }, "/trainer/attempts": { kinds: [] }, "/trainer/report": { report: null },
      }[at] || {}) };
    },
  });
  // The window the panel sizes itself against. page.win fires one of its events.
  const heard = [];
  page.doc.defaultView = { innerWidth: 1280, innerHeight: 600, addEventListener: (type, run) => heard.push([type, run]) };
  page.win = (type, e) => heard.forEach(([t, run]) => { if (t === type) run(e); });
  function page_requests() { return live && live.requests; }
  var live = page;
  page.state = state;
  page.settleAll = async () => { for (let i = 0; i < 40; i++) await page.settle(); };
  page.$ = (s) => page.doc.querySelector("#dk-final " + s);
  page.$$ = (s) => [...page.doc.querySelectorAll("#dk-final " + s)];
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden);
  page.say = (s) => { const n = page.$(s); assert.ok(n, s + " is on the page"); return words(n); };
  page.press = async (s, init) => { const n = typeof s === "string" ? page.$(s) : s; assert.ok(page.shown(n) && !n.disabled, s + " is there to press"); n.focus(); n.dispatch("click", init); await page.settleAll(); };
  page.write = async (text, s = "#fp-rv-body") => { const n = page.$(s); n.value = text; n.dispatch("input"); await page.settleAll(); };
  page.open = async (n) => { const r = page.doc.querySelector(`#ov-body .rname[data-open="${id(n)}"]`); r.focus(); r.click(); await page.settleAll(); };
  page.work = async () => { page.doc.querySelector("#dk-tb-work").click(); await page.settleAll(); };
  page.shut = async () => { page.doc.querySelector("#dk-learner [data-x]").click(); page.doc.querySelector("#dk-learner").dispatch("close"); await page.settleAll(); };
  page.week = (w) => page.press(`[data-fp-wk="${w}"]`);
  page.kept = (k = KEY) => JSON.parse(page.window.localStorage.getItem(k) || "null");
  page.posts = (path = REV) => page.requests.filter((r) => r.init.method === "POST" && new URL(r.url).pathname === path).map((r) => ({ q: new URL(r.url).search, body: r.init.body ? JSON.parse(r.init.body) : null }));
  page.arm = (ev) => page.press(`[data-rv-send="${ev}"]`);
  page.send = async (ev) => { await page.arm(ev); await page.wait(450); await page.arm(ev); };
  page.armed = () => page.$$("[data-rv-send]").filter((b) => b.classList.contains("go")).map((b) => b.dataset.rvSend);
  page.bar = () => page.say("#fp-rv-say");
  page.hasFocus = (n, why) => assert.ok(!!n && page.doc.activeElement === n, why);
  page.key = async (n, key, more) => { const e = page.doc.dispatch("keydown", n.dispatch("keydown", { key, ...more })); await page.settleAll(); return e; };
  page.file = () => page.$$(".rv-file .fv").filter(page.shown).map((n) => n.getAttribute("aria-label"));
  await page.settleAll();
  if (tab) { await page.open(who); if (tab === "work") await page.work(); }
  return page;
}

/* ---- AC-REVIEW-READ ---- */
test("AC-REVIEW-READ: the top line names the pull request, its branches and when it is due; a press on a score says why", async () => {
  const page = await open();
  assert.match(page.say(".rv-top"), /#7 Intake form/);
  assert.match(page.say(".rv-top"), /dev into main/);
  assert.match(page.say(".rv-top"), /Due/);
  assert.ok(page.$$(".rv-top a").some((a) => a.href === PR), "the number opens GitHub");
  const s = page.$$(".score");
  assert.deepEqual(s.map((b) => b.dataset.metric), SCORES.map((x) => x.metric));
  s.forEach((b, i) => assert.match(words(b), new RegExp("^" + SCORES[i].score + "\\D"), "the number is in words, not only a color"));
  assert.match(page.say(".fp-qa"), /Out of 10/i);
  await page.press(s[2]);
  assert.equal(page.say(".why1"), "Tests: Only the happy path has a test.");
  assert.equal(s[2].getAttribute("aria-expanded"), "true");
  await page.press(s[4]);
  assert.match(page.say(".why1"), /^Security: /);
  assert.equal(s[2].getAttribute("aria-expanded"), "false", "one reason at a time");
});

test("AC-REVIEW-READ: the list holds Codex first, then the tickets worth a comment, then the rest, and every other file", async () => {
  const page = await open();
  assert.match(page.say(".rv-cx"), /Final Codex.*1 major not fixed, 1 minor fixed/);
  assert.ok(!page.shown(page.$(".fnd")), "one line until it is opened");
  await page.press("[data-cx-open]");
  assert.ok(page.shown(page.$(".fnd")));
  assert.match(page.say(".rv-cx"), /Adjusters would see a system error.*form\.py 4 ?Untouched: The text names no field/);
  assert.match(page.say(".rv-cx"), /The audit line drops the time zone.*log\.py 4 ?Addressed: It writes UTC/);
  const list = page.$(".rv-list");
  assert.ok(list.descendants().indexOf(page.$(".rv-cx")) < list.descendants().indexOf(page.$("[data-rv-nav]")), "Codex comes first");
  assert.match(page.say("[data-rv-nav]"), /Needs your comment.*T1.*Check the policy number.*T2.*Show a clear message.*Nothing to add.*T3.*Write an audit line/);
  await page.press('[data-rv-tab="f"]');
  await page.press('[data-fd=""]');
  for (const f of ["README.md", "package-lock.json"]) {
    await page.press(`.fl[data-path="${f}"]`);
    assert.deepEqual(page.file(), [f + " at their commit"], f + " opens here too");
    assert.ok(page.$$(".fv-gh a").some(page.shown), "with its GitHub link");
    assert.ok(!page.$$(".mark").some(page.shown), "and is not one of the files to review");
  }
});

test("AC-REVIEW-READ: a ticket shows its change and nothing else, a finding goes to its line, and Mark reviewed moves on", async () => {
  const page = await open();
  assert.deepEqual(page.file(), ["src/intake/form.py at their commit"], "the first ticket's file is open");
  await page.press('[data-tk="2"]');
  assert.deepEqual(page.file(), ["src/intake/errors.py at their commit"]);
  assert.equal(page.$('[data-tk="2"]').getAttribute("aria-current"), "true");
  const before = page.requests.length;
  await page.press('[data-tk="1"]');
  assert.equal(page.requests.length, before, "a file that was read is not read again");
  await page.press('[data-tk="3"]');
  await page.press("[data-cx-open]");
  await page.press(page.$$(".fnd [data-fp-jump]")[0]);
  assert.deepEqual(page.file(), ["src/intake/form.py at their commit"]);
  page.hasFocus(page.$$('.ln[data-ck="RIGHT:4"] .lnb').find(page.shown), "focus is on the finding's line");
  await page.press(page.$$(".mark").find(page.shown));
  assert.deepEqual(page.file(), ["src/intake/errors.py at their commit"], "the next file opens");
  assert.match(page.say('.fl[data-path="src/intake/form.py"]'), /Reviewed/, "its row under Files is ticked");
  assert.deepEqual(page.kept("fde_fp_seen:" + A + ":3:" + SHA), ["src/intake/form.py"]);
});

test("AC-REVIEW-READ: a ticket with several files lists them, one with none says so, and a file no ticket names is under its own heading", async () => {
  const page = await open({ set: (d) => { d.files.review.push(file("src/intake/fields.py", [1]), file("scripts/seed.py", [])); d.tickets.push({ title: "Name the owner" }); } });
  assert.match(page.say("[data-rv-nav]"), /T4.*Name the owner ?No files/);
  await page.press('[data-chip="src/intake/fields.py"]');
  page.hasFocus(page.$('[data-chip="src/intake/fields.py"]'), "focus stays on the file's button");
  assert.deepEqual(page.file(), ["src/intake/fields.py at their commit"]);
  await page.press('[data-rv-tab="f"]');
  await page.press('.fl[data-path="src/intake/fields.py"]');
  assert.deepEqual(page.file(), ["src/intake/fields.py at their commit"]);
  await page.press('[data-rv-tab="t"]');
  await page.press('[data-tk="4"]');
  assert.match(page.say("[data-rv-none]"), /^No changed file names this ticket/);
  assert.deepEqual(page.file(), []);
  await page.press('[data-rv-tab="f"]');
  await page.press('[data-fd="scripts"]');
  await page.press('.fl[data-path="scripts/seed.py"]');
  assert.deepEqual(page.file(), ["scripts/seed.py at their commit"]);
});

test("AC-REVIEW-READ: the questions come with their source, split by who asks", async () => {
  const page = await open();
  await page.press('[data-rv-tab="q"]');
  assert.ok(page.shown(page.$("#fp-rv-body")), "the review stays in reach");
  assert.match(page.say("#fp-q"), /Client.*Which fields can be blank\?.*Technical.*Why does save\(\) raise\?.*What would a second test cover\?/);
  for (const b of page.$$("#fp-q [data-mq]")) await page.press(b);
  assert.match(page.say("#fp-q"), /From Tests score, 4/);
  await page.press("#fp-q [data-fp-jump]");
  page.hasFocus(page.$$('.ln[data-ck="RIGHT:4"] .lnb').find(page.shown), "a source goes to its line");
  await page.key(page.$('[data-rv-tab="q"]'), "ArrowLeft");
  page.hasFocus(page.$('[data-rv-tab="f"]'), "arrow keys walk the tabs");
  await page.key(page.$('[data-rv-tab="f"]'), "Home");
  page.hasFocus(page.$('[data-rv-tab="t"]'));
  assert.ok(page.shown(page.$("[data-rv-nav]")) && !page.shown(page.$("#fp-q")));
});

test("AC-REVIEW-READ: a file that did not load says so and can be read again", async () => {
  let down = true;
  const page = await open({ on: { [FILE]: () => (down ? fail(500, "stub_error") : undefined) } });
  assert.match(page.say(".fv-foot"), /Couldn’t load it \(stub_error\)\. ?Try again/);
  assert.equal(page.$$(".ln").length, 0);
  down = false;
  await page.press(".fv-foot button");
  assert.equal(page.$$(".ln[data-ck]").length, 5);
});

/* ---- AC-REVIEW-LINE ---- */
test("AC-REVIEW-LINE: a press anywhere on a line opens the words under it, and Save keeps them in this browser only", async () => {
  const page = await open();
  await page.press('.ln[data-ck="RIGHT:3"] .tx');
  const ta = page.$(".cmt.edit textarea");
  page.hasFocus(ta, "ready to type");
  await page.write("Is a blank string caught?", ".cmt.edit textarea");
  await page.press("[data-lc-save]");
  assert.match(page.$$(".cmt").map(words).join(" "), /Not on GitHub yet ?Is a blank string caught\?/);
  assert.deepEqual(page.kept().comments, [{ path: "src/intake/form.py", key: "RIGHT:3", side: "RIGHT", line: 3, body: "Is a blank string caught?" }]);
  assert.match(page.say("[data-rv-lc]"), /^1 line comment not on GitHub yet/);
  assert.deepEqual(page.posts(), []);
  page.hasFocus(page.$('.lnb[data-ck="RIGHT:3"]'), "focus goes back to the line");
});

test("AC-REVIEW-LINE: a suggestion can be added as it is, edited first, or dismissed and brought back", async () => {
  const page = await open(), sugs = () => page.$$(".cmt.sug").map(words).join(" ");
  assert.match(sugs(), /Suggested ?Could the message say which field to fix\?/);
  assert.match(page.say("[data-sg-ok]"), /^Add to line 4$/);
  await page.press("[data-sg-why]");
  assert.equal(page.$("[data-sg-why]").getAttribute("aria-expanded"), "true");
  for (const t of [/The lines it read/, /Why it matters.*The adjuster sees this text/, /Error handling score|Errors? score|score, 6 of 10/i]) assert.match(page.say(".sw"), t);
  const esc = await page.key(page.$("[data-sg-why]"), "Escape");
  assert.ok(esc.defaultPrevented, "Escape closes the proof, not the panel");
  assert.equal(page.$("[data-sg-why]").getAttribute("aria-expanded"), "false");
  await page.press("[data-sg-no]");
  assert.equal(sugs(), "");
  assert.deepEqual(page.kept().sg, { [C1]: "no" });
  await page.press("[data-lc-list]");
  await page.press("[data-sg-back]");
  assert.match(sugs(), /Could the message/);
  await page.press("[data-sg-edit]");
  await page.write("Which field, though?", ".cmt.edit textarea");
  await page.press("[data-lc-save]");
  assert.deepEqual(page.kept().comments.map((c) => [c.body, c.from]), [["Which field, though?", C1]]);
  await page.press("[data-lc-del]");
  assert.match(sugs(), /Could the message/, "taking the comment off offers the suggestion again");
  await page.press("[data-sg-ok]");
  assert.deepEqual(page.kept().comments.map((c) => c.body), ["Could the message say which field to fix?"], "word for word");
  assert.match(page.say("[data-rv-nav]"), /Nothing to add.*T1.*Comment ready/);
});

test("AC-REVIEW-LINE: every unsent line comment is listed, can be reached and removed, and says when they pushed since", async () => {
  const page = await open({ stored: draft({ sha: "old1234" }) });
  assert.match(page.say("[data-rv-lc]"), /1 line comment not on GitHub yet.*They pushed since you wrote these/);
  await page.press("[data-lc-list]");
  await page.press('[data-tk="2"]');
  await page.press("#fp-lcs [data-fp-jump]");
  page.hasFocus(page.$$('.ln[data-ck="RIGHT:3"] .lnb').find(page.shown), "it goes to the line");
  await page.press("[data-lc-gone]");
  assert.equal(page.kept(), null, "nothing left to keep");
  assert.doesNotMatch(page.say("[data-rv-lc]"), /pushed since/);
  const gone = await open({ stored: draft({ comments: [{ path: "src/old/gone.py", key: "RIGHT:9", side: "RIGHT", line: 9, body: "This file left the change." }] }) });
  await gone.press("[data-lc-list]");
  assert.match(gone.say("#fp-lcs"), /gone\.py 9.*This file left the change/);
  assert.equal(gone.$$("#fp-lcs [data-fp-jump]").filter((b) => b.dataset.fpJump.includes("gone")).length, 0, "no link to a line that isn't there");
});

/* ---- AC-REVIEW-JUMP: Charles, Dec 28: "something that lets us jump to the next comment in there" ---- */
const barOf = (page) => page.$$(".fv").find(page.shown).querySelector(".fv-jump");
const arrow = (page, step) => barOf(page).querySelector(`[data-cj="${step}"]`);
const stopAt = (page) => [words(barOf(page).querySelector("span")), page.file()[0].replace(" at their commit", "")];
test("AC-REVIEW-JUMP: the arrows go through every comment, one file into the next, and round at the end", async () => {
  const page = await open({ stored: draft({ comments: [{ path: "src/intake/form.py", key: "RIGHT:3", side: "RIGHT", line: 3, body: "Right check." }, { path: "src/audit/log.py", key: "RIGHT:3", side: "RIGHT", line: 3, body: "Say who." }] }) });
  assert.deepEqual(stopAt(page), ["4 comments", "src/intake/form.py"], "two written and two suggested, none visited yet");
  const seen = [];
  for (let i = 0; i < 5; i++) { await page.press(arrow(page, 1)); seen.push(stopAt(page).join(" ")); page.hasFocus(arrow(page, 1), "focus stays on the arrow"); }
  assert.deepEqual(seen, ["Comment 1 of 4 src/intake/form.py", "Comment 2 of 4 src/intake/form.py", "Comment 3 of 4 src/intake/errors.py", "Comment 4 of 4 src/audit/log.py", "Comment 1 of 4 src/intake/form.py"]);
  assert.equal(page.$$(".cmt[data-at]").length, 1);
  assert.match(page.say(".cmt[data-at]"), /Right check\./, "the comment it stopped at is marked");
  await page.press(arrow(page, -1));
  assert.deepEqual(stopAt(page), ["Comment 4 of 4", "src/audit/log.py"], "back from the first is the last");
  assert.deepEqual(page.posts(), [], "nothing is sent");
});
test("AC-REVIEW-JUMP: from a file opened by hand it goes on from there, and the count follows what is added and dismissed", async () => {
  const page = await open();
  await page.press('[data-tk="2"]');
  assert.deepEqual(stopAt(page), ["2 comments", "src/intake/errors.py"]);
  await page.press(arrow(page, -1));
  assert.deepEqual(stopAt(page), ["Comment 1 of 2", "src/intake/form.py"], "the one before that file");
  await page.press("[data-sg-ok]");
  assert.deepEqual(stopAt(page), ["Comment 1 of 2", "src/intake/form.py"], "a suggestion added is the same stop");
  await page.press("[data-lc-del]");
  await page.press("[data-sg-no]");
  assert.deepEqual(stopAt(page), ["1 comment", "src/intake/form.py"]);
  await page.press(arrow(page, 1));
  assert.deepEqual(stopAt(page), ["Comment 1 of 1", "src/intake/errors.py"]);
  await page.press(page.$$("[data-sg-no]").find(page.shown));
  assert.ok(!page.shown(barOf(page)), "no comments, no arrows");
});

/* ---- AC-REVIEW-SEND ---- */
// Charles, Dec 28: "write your comment here before you can click comment or change. This is good."
test("AC-REVIEW-SEND: a press without words goes to the box, says to write there first and sends nothing", async () => {
  const page = await open(), off = () => page.$$("[data-rv-send]").filter((b) => b.getAttribute("aria-disabled") === "true").map((b) => b.dataset.rvSend);
  const bad = () => page.$("#fp-rv-body").getAttribute("aria-invalid");
  assert.deepEqual(page.$$("[data-rv-send]").map(words), ["Comment", "Request changes", "Approve"]);
  assert.equal(page.bar(), "", "nothing is said until a press");
  assert.deepEqual(off(), [], "every button takes a press, so the empty box is told about");
  assert.equal(page.$("#fp-rv-say").getAttribute("role"), "status", "and the words are read out");
  await page.send("REQUEST_CHANGES");
  page.hasFocus(page.$("#fp-rv-body"), "it takes the trainer to the words");
  assert.equal(page.bar(), "Write what to change here first.");
  assert.equal(bad(), "true", "the box is marked");
  await page.write("Fix the text.");
  assert.equal(page.bar(), "", "typing clears it");
  assert.equal(bad(), null);
  await page.write("");
  await page.send("COMMENT");
  page.hasFocus(page.$("#fp-rv-body"));
  assert.equal(page.bar(), "Write your comment here first.");
  assert.equal(bad(), "true");
  await page.press("[data-sg-ok]");
  assert.equal(bad(), null, "a line comment clears the mark too");
  await page.write("   ");
  await page.send("REQUEST_CHANGES");
  assert.equal(page.bar(), "Write what to change here first.", "spaces are not words");
  assert.deepEqual(page.posts(), []);
});

test("AC-REVIEW-SEND: the first press arms and says exactly what goes, the second sends it", async () => {
  const page = await open();
  await page.press("[data-sg-ok]");
  await page.write("Fix the error text first.");
  await page.arm("REQUEST_CHANGES");
  assert.deepEqual(page.armed(), ["REQUEST_CHANGES"]);
  assert.equal(page.say('[data-rv-send="REQUEST_CHANGES"]'), "Confirm request");
  assert.equal(page.bar(), "Not sent yet. Press again to send this request for changes on #7, with 1 line comment. Not included: 1 suggestion.");
  assert.deepEqual(page.posts(), []);
  await page.wait(450);
  await page.arm("REQUEST_CHANGES");
  assert.deepEqual(page.posts(), [{ q: "?id=" + A + "&week=3", body: { event: "REQUEST_CHANGES", body: "Fix the error text first.", comments: [{ path: "src/intake/form.py", line: 4, side: "RIGHT", body: "Could the message say which field to fix?" }], pr: 7, sha: SHA, suggestedOffered: 2, suggestedKept: 1, suggestedEdited: 0 } }]);
  assert.match(page.say("[data-rv-last]"), /^You asked for changes on #7\. Waiting on Avery’s update\. Open it on GitHub$/);
  assert.equal(page.$("[data-rv-last] a").href, PR + "#pullrequestreview-501");
  page.hasFocus(page.$("[data-rv-last]"), "the result is read out");
  assert.ok(!page.shown(page.$("[data-merge]")), "nothing to merge yet");
  await page.press("[data-rv-more]");
  page.hasFocus(page.$("#fp-rv-body"));
});

for (const [name, act] of Object.entries({
  "a second press right after the first": (page) => page.arm("APPROVE"),
  "the second click of a double-click, however slow": async (page) => { await page.wait(900); await page.press('[data-rv-send="APPROVE"]', { detail: 2 }); },
  "a held Enter": async (page) => { await page.wait(900); const e = await page.key(page.$('[data-rv-send="APPROVE"]'), "Enter", { repeat: true }); assert.ok(e.defaultPrevented, "the browser makes no click of it"); },
})) test("AC-REVIEW-SEND: " + name + " sends nothing", async () => {
  const page = await open();
  await page.arm("APPROVE");
  await act(page);
  assert.deepEqual(page.posts(), []);
  assert.deepEqual(page.armed(), ["APPROVE"], "it still waits for a real second press");
});

for (const [name, act] of Object.entries({
  "clicking away": (page) => page.doc.dispatch("pointerdown", { target: page.$('[data-tk="2"]') }),
  "Escape": async (page) => { const e = await page.key(page.$('[data-rv-send="APPROVE"]'), "Escape"); assert.ok(e.defaultPrevented, "the panel stays open"); },
  "leaving the button": (page) => page.$('[data-rv-send="APPROVE"]').dispatch("blur"),
  "changing the words": (page) => page.write("One more thing"),
  "adding a line comment": (page) => page.press("[data-sg-ok]"),
  "arming another button": async (page) => { await page.write("Words"); await page.arm("APPROVE"); await page.arm("COMMENT"); assert.deepEqual(page.armed(), ["COMMENT"]); page.doc.dispatch("pointerdown", { target: page.doc.body }); },
})) test("AC-REVIEW-SEND: " + name + " disarms, and the next press only arms", async () => {
  const page = await open();
  await page.arm("APPROVE");
  await page.wait(450);
  await act(page);
  await page.settleAll();
  assert.deepEqual(page.armed(), []);
  await page.arm("APPROVE");
  assert.deepEqual(page.posts(), []);
  assert.deepEqual(page.armed(), ["APPROVE"]);
});

test("AC-REVIEW-SEND: Approve needs no words, and then the merge link shows", async () => {
  const page = await open();
  assert.equal(page.$$("[data-merge]").length, 0);
  await page.send("APPROVE");
  assert.deepEqual(page.posts().map((p) => [p.body.event, p.body.body, p.body.comments.length]), [["APPROVE", "", 0]]);
  assert.match(page.say("[data-rv-last]"), /^Approved #7 just now\./);
  assert.equal(page.$$("[data-merge]").filter(page.shown).map((a) => a.href)[0], PR);
});

test("AC-REVIEW-SEND: a comment leaves the form open for more", async () => {
  const page = await open();
  await page.write("Good shape.");
  await page.send("COMMENT");
  assert.match(page.say("[data-rv-last]"), /^Commented on #7 just now\. You can still add more\./);
  assert.ok(page.shown(page.$("#fp-rv-body")));
  assert.equal(page.$("#fp-rv-body").textContent, "");
});

for (const [name, answer, says] of [
  ["pr_moved", fail(409, "pr_moved"), /They pushed or opened a new pull request.*Nothing was sent/],
  ["github_rejected", fail(422, "github_rejected", { why: "Can not approve your own pull request" }), /GitHub turned it down: Can not approve your own pull request/],
  ["bad_line", fail(422, "bad_line"), /a line GitHub can’t place/], ["not_in_pr", fail(422, "not_in_pr"), /a file this pull request doesn’t change/],
  ["review_not_configured", fail(503, "review_not_configured"), /isn’t switched on yet/], ["token_refused", fail(502, "token_refused"), /refused the review key/],
  ["rate_limited", fail(429, "rate_limited"), /GitHub is busy/], ["another cohort", fail(403, "forbidden"), /isn’t in your cohorts/], ["an unknown refusal", fail(400, "stub_error"), /Couldn’t post it \(stub_error\)/],
]) test("AC-REVIEW-SEND: refused with " + name + " says why and keeps every word", async () => {
  const page = await open({ on: { [REV]: () => answer } });
  await page.press("[data-sg-ok]");
  await page.write("Fix the error text first.");
  const before = page.kept();
  await page.send("REQUEST_CHANGES");
  assert.match(page.bar(), says);
  assert.doesNotMatch(page.bar(), /may have posted/);
  assert.deepEqual(page.kept(), before);
  assert.deepEqual(page.armed(), []);
  page.hasFocus(page.$('[data-rv-send="REQUEST_CHANGES"]'), "back on the button that was pressed");
  assert.equal(page.$$("[data-rv-unsure]").length, 0);
});

for (const [name, answer] of [["a dropped connection", () => { throw new Error("dropped"); }], ["a failing service", () => fail(500, "stub_error")], ["no answer from GitHub", () => fail(502, "github_unavailable")]])
  test("AC-REVIEW-SEND: " + name + " says to check GitHub first, never that nothing was sent", async () => {
    const page = await open({ on: { [REV]: answer } });
    await page.write("Fix the error text first.");
    await page.send("COMMENT");
    assert.match(page.bar(), /Check the pull request on GitHub before you send it again/);
    assert.doesNotMatch(page.say("#fp-rv"), /Nothing was sent/i);
    assert.equal(page.kept().body, "Fix the error text first.");
    await page.write("Fix the error text first, please.");
    assert.match(page.say("[data-rv-unsure]"), /may have posted\. Check #7/, "the warning outlives the next edit");
  });

test("AC-REVIEW-SEND: a review on its way stays locked through a week switch, a close and a reopen, and its answer is drawn once it is in", async () => {
  const g = gate(), page = await open({ on: { [REV]: () => g.until.then(() => undefined) } });
  await page.write("Fix the error text first.");
  await page.send("REQUEST_CHANGES");
  const locked = async (when) => {
    assert.match(page.bar(), /^Sending your request for changes to GitHub/, when);
    assert.ok(page.$("#fp-rv-body").disabled, when);
    for (const ev of ["COMMENT", "REQUEST_CHANGES", "APPROVE"]) await page.send(ev);
    assert.equal(page.posts().length, 1, when);
  };
  await locked("while it is out");
  await page.week(2);
  await page.write("Week 2 words");
  await page.week(3);
  await locked("after a week switch");
  await page.shut(); await page.open(1); await page.work();
  await locked("after a reopen");
  await page.shut(); await page.open(2); await page.work();
  g.free(); await page.settleAll();
  assert.equal(page.$$("[data-rv-last]").length, 0, "the answer never lands on another learner");
  await page.shut(); await page.open(1); await page.work();
  assert.match(page.say("[data-rv-last]"), /You asked for changes on #7/);
  assert.deepEqual([page.kept().body, page.kept().comments], ["", []], "the sent draft is gone");
  assert.equal(page.kept("fde_fp_draft:" + A + ":2").body, "Week 2 words");
});

test("AC-REVIEW-SEND: asking Codex keeps its confirm step, its one post, and its lock", async () => {
  const g = gate(), page = await open({ set: early, on: { [CX]: (q, init) => (init.method === "POST" ? g.until.then(() => ({ ok: true })) : undefined) } });
  assert.match(page.say(".rv-cx"), /No final Codex review yet/);
  await page.press("[data-cx-go]");
  assert.match(page.say("[data-cxc-confirm]"), /Ask Codex for the final review of #7\? This uses up Avery’s one final review this week/);
  assert.ok(!page.$("[data-cx-now]").checked && !page.$("[data-cx-now]").hasAttribute("checked"), "scoring right away is off");
  assert.deepEqual(page.posts(CX), []);
  await page.press("[data-cx-post]");
  await page.shut(); await page.open(1); await page.work();
  assert.match(page.say("[data-cxc-out]"), /Asking Codex to review #7/);
  assert.ok(page.$("[data-cx-go]").disabled);
  g.free(); await page.settleAll();
  assert.match(page.say("[data-cxc-out]"), /Codex is reviewing #7/);
  assert.deepEqual(page.posts(CX), [{ q: "?id=" + A, body: { pr: 7 } }]);
  assert.deepEqual(page.posts(ASK), [], "no paid scoring came with it");
});

/* ---- AC-REVIEW-SCORE ---- */
test("AC-REVIEW-SCORE: Overview never scores; Client work asks once, by itself, only while the run is open", async () => {
  const page = await open({ tab: "overview", set: (d, who, w) => { if (w === 3) unscored({ open: true })(d); } });
  assert.deepEqual(page.posts(ASK), []);
  await page.work();
  assert.deepEqual(page.posts(ASK), [{ q: "?id=" + A + "&week=3", body: null }]);
  assert.equal(page.$$(".score").length, 5, "the scores are drawn where they belong");
  assert.match(page.say("[data-rv-nav]"), /Nothing to add/);
  for (const run of [{ waitingOn: "cutoff" }, { waitingOn: "fix" }]) assert.deepEqual((await open({ set: unscored(run) })).posts(ASK), []);
});

test("AC-REVIEW-SCORE: nothing is called clear of comments until a run that offers them answered for this commit", async () => {
  const none = /Nothing to add|Needs your comment/;
  for (const [why, set] of Object.entries({
    "before a run": unscored({ waitingOn: "cutoff" }), "no suggestions in the answer": (d) => { d.suggested = null; }, "a run on an earlier commit": (d) => { d.run.briefOnEarlierCommit = true; d.run.open = false; },
  })) assert.doesNotMatch((await open({ set })).say("[data-rv-nav]"), none, why);
  const failed = await open({ set: unscored({ open: true }), on: { [ASK]: () => fail(500, "stub_error") } });
  assert.doesNotMatch(failed.say("[data-rv-nav]"), none);
  assert.match(failed.say(".fp-qa"), /Couldn’t score it this time/);
});

test("AC-REVIEW-SCORE: each scoring button asks first, says what it costs, and sends its own request once", async () => {
  const now = await open({ set: early });
  await now.press("[data-fp-now-go]");
  assert.match(now.say("[data-fp-now-confirm]"), /Score #7 now\?.*uses round 1 of 2/);
  assert.deepEqual(now.posts(ASK), []);
  await now.press("[data-fp-now-post]");
  assert.deepEqual(now.posts(ASK).map((p) => p.q), ["?id=" + A + "&week=3&now=1"]);
  const again = await open();
  await again.press("[data-fp-re-go]");
  assert.match(again.say("[data-fp-re-confirm]"), /doesn’t use a round, but it counts toward the AI limit/);
  assert.deepEqual(again.posts(ASK), []);
  await again.press("[data-fp-re-post]");
  assert.deepEqual(again.posts(ASK).map((p) => p.q), ["?id=" + A + "&week=3&fresh=1"]);
  const moved = await open({ set: (d) => { unscored({ canScoreMoved: true, roundsUsed: 1 })(d); d.run.moved = { fromPr: 5 }; } });
  await moved.press("[data-skip-go]");
  assert.match(moved.say("[data-skip-confirm]"), /This uses the last of the 2 Sonnet runs this week/);
  await moved.press("[data-skip-post]");
  assert.deepEqual(moved.posts(ASK).map((p) => p.q), ["?id=" + A + "&week=3&skip=1&moved=1&pr=7"]);
});

test("AC-REVIEW-SCORE: a failed second run keeps the scores, and one run is out at a time", async () => {
  const g = gate(), page = await open({ on: { [ASK]: () => g.until.then(() => fail(429, "ai_paused")) } });
  await page.press("[data-fp-re-go]");
  await page.press("[data-fp-re-post]");
  assert.equal(page.$$(".score").length, 5);
  assert.ok(page.$("[data-fp-re-go]").disabled);
  await page.week(2); await page.week(3);
  assert.ok(page.$("[data-fp-re-go]").disabled, "still out after a week switch");
  await page.shut(); await page.open(1); await page.work();
  assert.ok(page.$("[data-fp-re-go]").disabled, "and after a reopen");
  g.free(); await page.settleAll();
  assert.equal(page.posts(ASK).length, 1);
  assert.ok(!page.$("[data-fp-re-go]").disabled);
  assert.match(page.say("[data-fp-re-msg]"), /AI limit is reached.*The scores shown are from the last run/);
  assert.equal(page.$$(".score").length, 5);
});

test("AC-REVIEW-SCORE: a run whose panel was closed and opened again is drawn in the open one", async () => {
  const g = gate(), page = await open({ on: { [ASK]: () => g.until.then(() => fail(500, "stub_error")) } });
  await page.press("[data-fp-re-go]");
  await page.press("[data-fp-re-post]");
  await page.shut(); await page.open(1); await page.work();
  assert.ok(page.$("[data-fp-re-go]").disabled);
  g.free(); await page.settleAll();
  assert.ok(!page.$("[data-fp-re-go]").disabled, "the button works again");
  assert.match(page.say("[data-fp-re-msg]"), /Couldn’t score it this time/);
});

/* ---- AC-REVIEW-KEEP ---- */
const V1 = ["approvedAt", "approvedSha", "body", "comments", "event", "sg", "sha"];
test("AC-REVIEW-KEEP: a draft saved before this change opens whole, and one saved now has the same name and shape", async () => {
  const was = { comments: [{ path: "src/intake/form.py", key: "RIGHT:3", side: "RIGHT", line: 3, body: "Right check." }], body: "Half a thought", event: "REQUEST_CHANGES", sha: SHA, sg: { c2: "no" }, approvedAt: null, approvedSha: "" };
  const page = await open({ stored: { [KEY]: JSON.stringify(was) } });
  assert.deepEqual(page.kept(), was, "opening changes nothing");
  assert.equal(page.$("#fp-rv-body").textContent, "Half a thought");
  assert.match(page.$$(".cmt").map(words).join(" "), /Right check\./);
  await page.write("Half a thought, finished");
  assert.deepEqual(page.kept(), { ...was, body: "Half a thought, finished" });
  assert.deepEqual(Object.keys(page.kept()).sort(), V1);
  for (const c of page.kept().comments) assert.deepEqual(Object.keys(c).sort(), ["body", "key", "line", "path", "side"]);
});

test("AC-REVIEW-KEEP: words, and a line comment still open, outlive a week switch, a close, a failed send and a reload", async () => {
  const page = await open({ on: { [REV]: () => fail(500, "stub_error") } });
  await page.write("Fix the error text first.");
  await page.press('.lnb[data-ck="RIGHT:3"]');
  await page.write("Half a line comm", ".cmt.edit textarea");
  const same = (p, why) => {
    assert.equal(p.kept().body, "Fix the error text first.", why);
    assert.equal(p.$("#fp-rv-body").textContent, "Fix the error text first.", why);
    assert.match(p.say("[data-rv-lc]"), /1 not saved/, why);
    assert.ok(p.$(".cmt.edit textarea"), why);
  };
  await page.week(2); await page.week(3); same(page, "week switch");
  await page.shut(); await page.open(1); await page.work(); same(page, "close and reopen");
  await page.send("COMMENT"); same(page, "failed send");
  assert.match(page.say("[data-rv-lc]"), /1 not saved/);
  const again = await open({ stored: { [KEY]: page.window.localStorage.getItem(KEY) } });
  same(again, "reload");
  await again.press("[data-lc-cancel]");
  assert.deepEqual(Object.keys(again.kept()).sort(), [...V1, "unsure"], "the extra field goes with the open comment; the send that failed is still unsure");
});

test("AC-REVIEW-KEEP: a scoring answer that lands while the trainer types keeps the words, the place and the caret", async () => {
  const g = gate(), page = await open({ on: { [ASK]: () => g.until.then(() => undefined) } });
  await page.press("[data-fp-re-go]");
  await page.press("[data-fp-re-post]");
  await page.press('[data-tk="3"]');
  await page.press("#fp-rv-body");
  await page.write("Fix the error te");
  page.$("#fp-rv-body").setSelectionRange(3, 3);
  g.free(); await page.settleAll();
  page.hasFocus(page.$("#fp-rv-body"), "still typing");
  assert.equal(page.$("#fp-rv-body").selectionStart, 3);
  assert.equal(page.$("#fp-rv-body").textContent, "Fix the error te");
  assert.deepEqual(page.file(), ["src/audit/log.py at their commit"]);
});

test("AC-REVIEW-KEEP: a late read for one week or learner never lands in another", async () => {
  const g = gate(), page = await open({ on: { [GET]: (q) => (q.get("week") === "2" ? g.until.then(() => undefined) : undefined) } });
  await page.week(2);
  assert.match(page.say(".fp-load"), /Loading their pull request/);
  await page.week(3);
  g.free(); await page.settleAll();
  assert.match(page.say(".rv-top"), /#7 Intake form/);
  await page.write("For Avery");
  await page.shut(); await page.open(2); await page.work();
  assert.match(page.say(".rv-top"), /#23 /);
  assert.equal(page.$("#fp-rv-body").textContent, "");
  assert.equal(page.kept("fde_fp_draft:" + B + ":3"), null);
});

test("AC-REVIEW-KEEP: a slow read for a closed panel leaves the open one's armed button working", async () => {
  const g = gate(), page = await open({ on: { [GET]: (q) => (q.get("id") === A && q.get("week") === "2" ? g.until.then(() => undefined) : undefined) } });
  await page.week(2);
  await page.shut(); await page.open(2); await page.work();
  g.free(); await page.settleAll();
  await page.arm("APPROVE");
  page.doc.dispatch("pointerdown", { target: page.doc.body });
  assert.deepEqual(page.armed(), [], "clicking away still disarms");
});

test("AC-REVIEW-KEEP: nothing else in this browser's storage is touched", async () => {
  const kept = { "fde-theme": "dark", "fde_fp_draft:old:1": "not json", "fde_fp_seen:someone": "[\"a\"]", other: "1" };
  const page = await open({ stored: kept });
  await page.write("Words"); await page.send("APPROVE"); await page.week(2);
  for (const [k, v] of Object.entries(kept)) assert.equal(page.window.localStorage.getItem(k), v, k);
});

/* ---- AC-REVIEW-STATES ---- */
const STATES = {
  "no pull request yet": [(d) => Object.assign(d, { pr: null, files: null, tickets: [], quality: null, questions: null, suggested: null, codex: null, sha: null }), /No pull request yet this week/],
  "late": [(d) => { d.run.prLate = true; d.pr.late = true; }, /Opened after the noon deadline/],
  "another pull request into main": [(d) => { d.pr.otherMain = 1; }, /1 other/],
  "no commit yet": [(d) => { unscored()(d); d.sha = null; d.files = null; }, /Reviews open once GitHub has/],
  "waiting for 2 PM Friday": [unscored({ waitingOn: "cutoff" }), /2 PM/], "waiting for a fix": [unscored({ waitingOn: "fix" }), /waits for their fix commit/],
  "a fork that isn't linked": [(d) => { d.fork = { repo: null, reason: "not_linked" }; d.files = { error: "not_linked" }; d.codex = null; }, /linked/],
  "a different pull request than the one scored": [(d) => { unscored({ canScoreMoved: true, roundsUsed: 1 })(d); d.run.moved = { fromPr: 5 }; }, /Not scored yet/],
  "a pull request into dev": [(d) => Object.assign(d, { view: "dev", devPr: { number: 12, title: "Draft", state: "merged", url: GH + "/pull/12" }, devPrs: [{ number: 12, state: "merged" }] }), /needs no review/],
  "changes asked, no push since": [(d) => { d.codex.changesRequestedAt = "2026-12-22T15:00:00Z"; d.codex.headAt = "2026-12-21T15:00:00Z"; }, /Waiting on Avery’s update/],
  "pushed after an approval": [(d) => { d.codex.approvedAt = "2026-12-22T15:00:00Z"; d.codex.headAt = "2026-12-23T15:00:00Z"; }, /pushed again/],
  "no tickets": [(d) => { d.tickets = []; }, /No ticket signed off/],
};
for (const [name, [set, says]] of Object.entries(STATES)) test("AC-REVIEW-STATES: " + name + " says so, and sends nothing", async () => {
  const page = await open({ set });
  assert.match(page.say(".fp8"), says);
  assert.deepEqual([...page.posts(), ...page.posts(CX), ...page.posts(ASK)], []);
});

test("AC-REVIEW-STATES: pull requests into dev are in a picker, and picking one reads that one", async () => {
  const page = await open({ set: (d) => { d.devPrs = [{ number: 12, state: "merged" }]; } }), pick = page.$("[data-fp-pr]");
  assert.match(page.say(".fp-pick"), /#7 into main.*#12/);
  pick.value = "12";
  pick.dispatch("change");
  await page.settleAll();
  assert.match(page.requests.filter((r) => r.url.includes(GET + "?")).at(-1).url, /&week=3&pr=12$/);
  assert.deepEqual([...page.posts(), ...page.posts(ASK)], []);
});

test("AC-REVIEW-STATES: a merged or closed pull request keeps the questions; a line comment brings back Comment alone", async () => {
  for (const state of ["merged", "closed"]) {
    const page = await open({ set: (d) => { d.pr.state = state; } });
    assert.match(page.say(".rv-top"), state === "merged" ? /Merged/ : /Closed/);
    assert.ok(!page.shown(page.$("#fp-rv")), "nothing to review");
    assert.equal(page.$$("#fp-q [data-mq]").length, 3, "the questions stay");
    assert.equal(page.$$("[data-rv-send]").length, 0);
    await page.press("[data-sg-ok]");
    assert.deepEqual(page.$$("[data-rv-send]").map((b) => b.dataset.rvSend), ["COMMENT"]);
    assert.match(page.bar(), /so only a comment fits/);
  }
});

test("AC-REVIEW-STATES: a read that failed says so where it belongs, and never says there is none", async () => {
  const none = /No pull request|no findings|No final Codex|No changed file/i;
  let down = true;
  const page = await open({ on: { [GET]: () => (down ? fail(500, "stub_error") : undefined) } });
  assert.match(page.say(".fp8"), /Couldn’t load their pull request \(stub_error\)\. ?Try again/);
  assert.doesNotMatch(page.say(".fp8"), none);
  down = false;
  await page.press("[data-fp-again]");
  assert.match(page.say(".rv-top"), /#7 Intake form/);
  const files = await open({ set: (d) => { d.files = { error: "rate_limited" }; } });
  assert.match(files.say(".rv-file"), /GitHub is busy/);
  assert.doesNotMatch(files.say("[data-rv-nav]"), none);
  const codex = await open({ set: (d) => { d.codex = { error: "rate_limited" }; d.codexChecks = null; } });
  assert.doesNotMatch(codex.say(".rv-cx"), none);
  const clear = await open({ set: (d) => { d.codex = { status: "reviewed", counts: { major: 0, minor: 0, unrated: 0 }, findings: [], url: PR }; d.codexChecks = null; } });
  assert.match(clear.say(".rv-cx"), /no findings/i, "a read that came back empty can say so");
});

test("AC-REVIEW-STATES: a third round is said before the send", async () => {
  const page = await open({ set: (d) => { d.codex.changesRequestedAt = "2026-12-21T15:00:00Z"; d.codex.headAt = "2026-12-22T15:00:00Z"; d.run.round = 2; d.run.roundsUsed = 2; } });
  assert.equal(page.$$(".round").length, 0);
  assert.match(page.say("[data-rv-stand]"), /Approval needed\. Avery pushed their update/);
  await page.write("Still two gaps.");
  await page.arm("REQUEST_CHANGES");
  assert.match(page.bar(), /It would add a third round\.$/);
});

test("AC-REVIEW-STATES: Codex already used says who and when, and offers no button", async () => {
  const page = await open({ set: (d) => { noCodex(d); }, on: { [CX]: () => ({ ok: true, week: 3, configured: true, finalUsed: true, final: { at: "2026-12-22T15:00:00Z", pr: 7, byTrainer: false }, pulls: [{ number: 7 }] }) } });
  assert.match(page.say(".rv-cx"), /Codex final review: Avery asked on .*, on #7\./);
  assert.equal(page.$$("[data-cx-go]").length, 0);
  const down = await open({ set: noCodex, on: { [CX]: () => fail(500, "stub_error") } });
  assert.match(down.say(".rv-cx"), /Couldn’t check if you can ask for it/);
});

/* ---- AC-REVIEW-LATE: an answer that comes back after the trainer moved on ---- */
test("AC-REVIEW-LATE: a send answered on another week changes nothing in that week's code", async () => {
  const g = gate(), page = await open({ on: { [REV]: () => g.until.then(() => undefined) } });
  await page.press('.lnb[data-ck="RIGHT:3"]');
  await page.write("Half a week 3 thought", ".cmt.edit textarea");
  await page.write("Week 3 words");
  await page.send("COMMENT");
  await page.week(2);
  const code = () => page.$$(".code-in").map(words).join("|"), before = code();
  assert.match(before, /def save/);
  g.free(); await page.settleAll();
  assert.equal(code(), before);
  assert.equal(page.$$(".cmt.edit").length, 0, "week 3's open comment stays in week 3");
  await page.week(3);
  assert.match(page.say("[data-rv-last]"), /Commented on #7/);
  assert.equal(page.$(".cmt.edit textarea").value, "Half a week 3 thought");
});

const newer = (d) => { d.pr.number = 8; d.pr.url = GH + "/pull/8"; d.sha = "new8888"; };
test("AC-REVIEW-LATE: words written for a newer pull request outlive the older send, and sent words do not come back", async () => {
  const g = gate(), page = await open({ on: { [REV]: () => g.until.then(() => undefined) } });
  await page.write("For 7");
  await page.send("COMMENT");
  page.state.set = newer;
  await page.shut(); await page.open(1); await page.work();
  page.$("#fp-rv-body").focus();
  await page.write("New words for 8");
  page.$("#fp-rv-body").setSelectionRange(3, 3);
  g.free(); await page.settleAll();
  assert.equal(page.kept().body, "New words for 8");
  assert.equal(page.$("#fp-rv-body").textContent, "New words for 8");
  page.hasFocus(page.$("#fp-rv-body"), "still typing");
  assert.equal(page.$("#fp-rv-body").selectionStart, 3);
  assert.equal(page.$$("[data-rv-last]").length, 0, "#8 was not commented on");

  const h = gate(), same = await open({ on: { [REV]: () => h.until.then(() => undefined) } });
  await same.write("For 7");
  await same.send("COMMENT");
  same.state.set = newer;
  await same.shut(); await same.open(1); await same.work();
  h.free(); await same.settleAll();
  assert.equal(same.$("#fp-rv-body").textContent, "", "what was sent is gone from the box too, so it can't go twice");
});

/* ---- AC-REVIEW-UNSURE: "may have posted" ---- */
const dropped = () => { throw new Error("dropped"); };
for (const [name, ev, text] of [["with words", "COMMENT", "Fix the error text first."], ["without words", "APPROVE", ""]])
  test("AC-REVIEW-UNSURE: a try that may have posted still says so after a reload, " + name, async () => {
    const page = await open({ on: { [REV]: dropped } });
    if (text) await page.write(text);
    await page.send(ev);
    assert.deepEqual(page.kept().unsure, { pr: 7, at: Date.parse(TODAY + "T17:00:00Z") + 450 });
    const again = await open({ stored: { [KEY]: page.window.localStorage.getItem(KEY) } });
    assert.match(again.say("[data-rv-unsure]"), /^The try on .*Dec 23.* may have posted\. Check #7 on GitHub before you send again\. ?I’ve checked$/);
    assert.ok(again.shown(again.$("[data-rv-unsure]")));
    await again.write("Sent for sure");
    await again.send("COMMENT");
    assert.equal(again.$$("[data-rv-unsure]").length, 0, "an answer settles it");
    assert.ok(!("unsure" in again.kept()));
  });

test("AC-REVIEW-UNSURE: a reload while the send is still out warns, and the page that is still waiting does not", async () => {
  const page = await open({ on: { [REV]: () => new Promise(() => {}) } });
  await page.write("On its way");
  await page.send("COMMENT");
  await page.week(2); await page.week(3);
  assert.match(page.bar(), /^Sending your comment/);
  assert.ok(!page.shown(page.$("[data-rv-unsure]")), "nothing is unsure yet on the page that waits");
  const again = await open({ stored: { [KEY]: page.window.localStorage.getItem(KEY) } });
  assert.match(again.say("[data-rv-unsure]"), /may have posted\. Check #7/);
});

test("AC-REVIEW-UNSURE: the warning names the pull request it is about, also once a newer one is open or it is merged", async () => {
  const page = await open({ on: { [REV]: dropped } });
  await page.send("APPROVE");
  const stored = { [KEY]: page.window.localStorage.getItem(KEY) };
  const next = await open({ stored, set: newer });
  assert.match(next.say("[data-rv-unsure]"), /Check #7 on GitHub/);
  assert.doesNotMatch(next.say("[data-rv-unsure]"), /#8/);
  assert.match((await open({ stored, set: (d) => { d.pr.state = "merged"; } })).say("[data-rv-unsure]"), /Check #7 on GitHub/);
});

test("AC-REVIEW-UNSURE: once the trainer has checked GitHub, one press clears the warning and keeps their words", async () => {
  const page = await open({ on: { [REV]: dropped } });
  await page.write("Fix the error text first.");
  await page.send("COMMENT");
  const sent = page.posts(REV).length;
  await page.press("[data-rv-checked]");
  assert.equal(page.$$("[data-rv-unsure]").length, 0);
  assert.doesNotMatch(page.bar(), /may have posted/);
  assert.equal(page.kept().body, "Fix the error text first.");
  assert.ok(page.doc.activeElement === page.$("#fp-rv-body"));
  assert.ok(!("unsure" in page.kept()));
  assert.equal(page.posts(REV).length, sent, "nothing is sent");
  // Merged since: with nothing left to say, the questions stand alone and focus stays on the page.
  const quiet = await open({ on: { [REV]: dropped } });
  await quiet.send("APPROVE");
  const merged = await open({ stored: { [KEY]: quiet.window.localStorage.getItem(KEY) }, set: (d) => { d.pr.state = "merged"; } });
  await merged.press("[data-rv-checked]");
  assert.ok(!merged.shown(merged.$("#fp-rv")));
  assert.equal(merged.kept(), null);
  assert.ok(merged.doc.querySelector("#dk-final").contains(merged.doc.activeElement), "focus is not lost to the page");
});

test("AC-REVIEW-UNSURE: a refusal takes back its own warning and leaves an earlier one", async () => {
  let answer = () => fail(422, "bad_line");
  const page = await open({ on: { [REV]: () => answer() } });
  await page.send("APPROVE");
  assert.equal(page.kept(), null, "refused for sure: nothing is kept");
  answer = dropped;
  await page.send("APPROVE");
  const first = page.kept().unsure;
  answer = () => fail(422, "bad_line");
  await page.send("APPROVE");
  assert.deepEqual(page.kept().unsure, first, "the first try may still have posted");
  assert.ok(page.shown(page.$("[data-rv-unsure]")));
});

test("AC-REVIEW-SEND: a refusal is about one commit of one pull request, and goes once either has changed", async () => {
  for (const next of [newer, (d) => { d.sha = "pushed99"; }]) {
    const page = await open({ on: { [REV]: () => fail(409, "pr_moved") } });
    await page.write("Fix the text.");
    await page.send("COMMENT");
    await page.week(2); await page.week(3);
    assert.match(page.bar(), /^They pushed or opened/, "still true while nothing changed");
    page.state.set = next;
    await page.week(2); await page.week(3);
    assert.equal(page.bar(), "");
    assert.ok(!page.$("#fp-rv-say").hasAttribute("data-bad"));
  }
});

test("AC-REVIEW-SEND: emptying the words to write them again keeps the box open and the focus in it", async () => {
  const page = await open({ stored: draft({ comments: [], body: "One more thing" }), set: (d) => { d.codex.approvedAt = "2026-12-22T15:00:00Z"; d.codex.headAt = "2026-12-21T15:00:00Z"; } });
  page.$("#fp-rv-body").focus();
  await page.write("");
  assert.ok(page.shown(page.$("#fp-rv-body")));
  page.hasFocus(page.$("#fp-rv-body"));
});

test("AC-REVIEW-SEND: a comment leaves the line on where the pull request stands, and goes once they push", async () => {
  const stands = {
    "Approved .*not merged yet": (d) => { d.codex.approvedAt = "2026-12-22T15:00:00Z"; d.codex.headAt = "2026-12-21T15:00:00Z"; },
    "Waiting on Avery’s update": (d) => { d.codex.changesRequestedAt = "2026-12-22T15:00:00Z"; d.codex.headAt = "2026-12-21T15:00:00Z"; },
    "pushed again on .*after you approved": (d) => { d.codex.approvedAt = "2026-12-22T15:00:00Z"; d.codex.headAt = "2026-12-23T15:00:00Z"; },
  };
  for (const [says, set] of Object.entries(stands)) {
    const page = await open({ set });
    await page.press("[data-rv-more]");
    await page.write("One more thing");
    await page.send("COMMENT");
    assert.match(page.say("[data-rv-stand]"), new RegExp(says + ".*Commented on #7 just now"));
    page.state.set = (d) => { set(d); d.sha = "pushed99"; };
    await page.week(2); await page.week(3);
    assert.doesNotMatch(page.say("[data-rv-stand]"), /Commented on/);
    assert.match(page.say("[data-rv-stand]"), new RegExp(says));
  }
});

test("AC-REVIEW-SEND: the result line still says when, later on", async () => {
  const page = await open();
  await page.write("Good shape.");
  await page.send("COMMENT");
  await page.wait(120000);
  await page.week(2); await page.week(3);
  assert.match(page.say("[data-rv-last]"), /^Commented on #7 Wed, Dec 23, /);
});

/* ---- more AC-REVIEW-LINE ---- */
const half = (key, more = {}) => draft({ comments: [], typing: { ["src/intake/form.py|" + key]: { text: "Half a thought", sid: "" } }, ...more });
test("AC-REVIEW-LINE: a half-written line comment says they pushed since, and can be removed", async () => {
  const page = await open({ stored: half("RIGHT:3", { sha: "old1234" }) });
  assert.match(page.say("[data-rv-lc]"), /^1 not saved.*They pushed since you wrote these/);
  await page.press("[data-lc-list]");
  await page.press("[data-lc-drop]");
  assert.equal(page.$$(".cmt.edit").length, 0, "its open box goes with it");
  assert.equal(page.kept(), null);
  assert.equal(page.$$("[data-lc-list]").length, 0);
  assert.equal((await open({ stored: half("RIGHT:3") })).$$("[data-rv-lc] .need").length, 0, "same commit: no such warning");
});

for (const key of ["RIGHT:40", "LEFT:2"]) test("AC-REVIEW-LINE: a link to a line that left the change says so (" + key + ")", async () => {
  const page = await open({ stored: half(key, { sha: "old1234" }) });
  await page.press("[data-lc-list]");
  await page.press("#fp-lcs [data-fp-jump]");
  assert.match(page.say(".fv-lost"), key === "LEFT:2" ? /^Removed line 2 isn’t in the change shown here\.$/ : /^Line 40 isn’t in the change shown here\.$/);
  assert.ok(page.shown(page.$(".fv-lost")));
  page.hasFocus(page.$(".fv-lost"), "it is read out");
  await page.press("[data-cx-open]");
  await page.press(page.$$(".fnd [data-fp-jump]")[0]);
  assert.ok(!page.shown(page.$(".fv-lost")), "it goes with the next jump");
});

const opened = (page) => page.$("[data-sg-why]").getAttribute("aria-expanded") === "true" && page.$(".sgq").hasAttribute("data-open");
test("AC-REVIEW-LINE: scrolling inside the proof keeps it open; scrolling the page or changing its size closes it", async () => {
  const page = await open();
  await page.press("[data-sg-why]");
  page.win("scroll", { target: page.$(".sw") });
  assert.ok(opened(page));
  page.win("scroll", { target: page.$(".rv-file") });
  assert.ok(!opened(page));
  await page.press("[data-sg-why]");
  page.win("scroll", { target: page.doc });
  assert.ok(!opened(page));
  await page.press("[data-sg-why]");
  page.win("resize", {});
  assert.ok(!opened(page));
});

for (const [name, top, tall] of [["under its button", 100, 300], ["above it when that side has more room", 500, 300], ["cut to the larger side when neither fits", 280, 900], ["cut on a button near the top", 60, 900]])
  test("AC-REVIEW-LINE: the proof fits in the window: " + name, async () => {
    const page = await open(), b = page.$("[data-sg-why]"), sw = page.$(".sw");
    b.getBoundingClientRect = () => ({ left: 200, right: 244, top, bottom: top + 44, width: 44, height: 44 });
    sw.offsetHeight = tall;
    await page.press(b);
    const at = parseFloat(sw.style.top), h = Math.min(tall, parseFloat(sw.style.maxHeight || tall));
    assert.ok(at >= 8 && at + h <= 600 - 8, `${at} to ${at + h} in 600`);
    assert.ok(at >= top + 44 || at + h <= top, "it never covers its own button");
    assert.ok(h >= Math.min(tall, 200), "there is enough of it to read");
  });

test("AC-REVIEW-LINE: Escape closes the proof from anywhere in the panel, after an armed button and before the panel", async () => {
  const page = await open(), why = page.$("[data-sg-why]");
  await page.press(why);
  page.doc.querySelector("#dk-tb-work").focus();
  const e = await page.key(page.doc.querySelector("#dk-tb-work"), "Escape");
  assert.ok(e.defaultPrevented, "the panel stays open");
  assert.ok(!opened(page));
  page.hasFocus(why, "back on its ?");
  assert.ok(!(await page.key(why, "Escape")).defaultPrevented, "nothing left to close but the panel");
  await page.press(why);
  await page.arm("APPROVE");
  await page.key(page.$('[data-rv-send="APPROVE"]'), "Escape");
  assert.deepEqual([page.armed(), opened(page)], [[], true], "the armed button first");
  await page.key(page.$('[data-rv-send="APPROVE"]'), "Escape");
  assert.ok(!opened(page));
  await page.press(why);
  await page.shut();
  assert.ok(!(await page.key(page.doc.body, "Escape")).defaultPrevented, "a closed panel holds no key back");
});

test("AC-REVIEW-LINE: one code line is a Tab stop, the arrow keys move it, and it stays on its line", async () => {
  const page = await open(), stops = () => page.$$(".lnb[data-ck]").filter((b) => b.tabIndex === 0).map((b) => b.dataset.ck), at = (k) => page.$(`.lnb[data-ck="${k}"]`);
  assert.deepEqual(stops(), ["RIGHT:1"]);
  at("RIGHT:1").focus();
  for (const [key, to] of [["ArrowDown", "RIGHT:2"], ["End", "RIGHT:5"], ["ArrowDown", "RIGHT:5"], ["ArrowUp", "RIGHT:4"], ["Home", "RIGHT:1"], ["ArrowUp", "RIGHT:1"], ["ArrowDown", "RIGHT:2"], ["ArrowDown", "RIGHT:3"]]) {
    const e = await page.key(page.doc.activeElement, key);
    assert.ok(e.defaultPrevented, "the page does not scroll as well");
    page.hasFocus(at(to), key);
    assert.deepEqual(stops(), [to], key);
  }
  await page.press('[data-v="whole"]');
  assert.deepEqual(stops(), ["RIGHT:3"], "after the file is drawn again");
  at("RIGHT:4").dispatch("focusin");
  assert.deepEqual(stops(), ["RIGHT:4"], "a line reached another way");
  await page.press("[data-fp-re-go]");
  await page.press("[data-fp-re-post]");
  assert.deepEqual(stops(), ["RIGHT:4"], "after new scores");
});

test("AC-REVIEW-LINE: Whole file shows every line, and a second press goes back to the change", async () => {
  const long = Array.from({ length: 40 }, (_, i) => "line " + (i + 1));
  const page = await open({ on: { [FILE]: (q) => ({ ok: true, text: q.get("view") === "whole" ? long.join("\n") + "\n" : "@@ -20,1 +20,2 @@\n " + long[19] + "\n+" + long[20] }) } });
  const b = page.$('[data-v="whole"]'), count = () => page.$$(".ln").length;
  assert.equal(count(), 2);
  assert.match(page.say(".code-in"), /19 unchanged lines/);
  await page.press(b);
  assert.equal(count(), 40);
  assert.equal(b.getAttribute("aria-pressed"), "true");
  await page.press(b);
  assert.equal(count(), 2);
  assert.equal(b.getAttribute("aria-pressed"), "false");
});

test("AC-REVIEW-LINE: Save stops at 25 line comments and keeps the words", async () => {
  const full = Array.from({ length: 25 }, (_, i) => ({ path: "src/x.py", key: "RIGHT:" + (i + 1), side: "RIGHT", line: i + 1, body: "b" }));
  const page = await open({ stored: draft({ comments: full }) });
  await page.press('.lnb[data-ck="RIGHT:3"]');
  await page.write("Number 26", ".cmt.edit textarea");
  await page.press("[data-lc-save]");
  assert.equal(page.kept().comments.length, 25);
  assert.equal(page.$(".cmt.edit textarea").value, "Number 26");
});

/* ---- more AC-REVIEW-READ ---- */
test("AC-REVIEW-READ: the count of reviewed files follows each mark and each undo", async () => {
  const page = await open(), count = () => words(page.$$("[data-fp-seen-n]").find(page.shown)), mark = () => page.$$(".mark").find(page.shown);
  assert.equal(count(), "0 of 3 reviewed");
  await page.press(mark());
  assert.equal(count(), "1 of 3 reviewed");
  await page.press('[data-tk="1"]');
  assert.equal(words(mark()), "Reviewed, undo");
  assert.equal(count(), "1 of 3 reviewed", "on the file it was marked from too");
  await page.press(mark());
  assert.equal(count(), "0 of 3 reviewed");
  assert.equal(words(mark()), "Mark reviewed");
  assert.deepEqual(page.kept("fde_fp_seen:" + A + ":3:" + SHA), []);
});

test("AC-REVIEW-READ: the open file links to its place in the pull request, or to the commit", async () => {
  const diff = PR + "/files#diff-" + "a".repeat(64), page = await open({ set: (d) => { d.files.review[0].prUrl = diff; } }), link = () => page.$$(".fv-gh a").find(page.shown).href;
  assert.equal(link(), diff);
  await page.press('[data-tk="2"]');
  assert.equal(link(), GH + "/blob/" + SHA + "/src/intake/errors.py");
});

const under = (page, n) => { let h = ""; for (const x of page.$$("[data-rv-nav] h4, [data-rv-nav] [data-tk]")) { if (x.localName === "h4") h = words(x); else if (x.dataset.tk === String(n)) return h + ": " + words(x.querySelector(".tk-c")); } return null; };
test("AC-REVIEW-READ: a ticket says what became of its suggestion: sent, dismissed, or never one", async () => {
  const page = await open(), at = () => [1, 2, 3].map((n) => under(page, n));
  assert.deepEqual(at(), ["Needs your comment: 1 comment", "Needs your comment: 1 comment", "Nothing to add: 1 file"]);
  await page.press("[data-sg-ok]");
  await page.press('[data-tk="2"]');
  await page.press(page.$$("[data-sg-no]").find((b) => page.shown(b)));
  assert.deepEqual(at(), ["Nothing to add: Comment ready", "Nothing to add: Dismissed", "Nothing to add: 1 file"]);
  await page.send("COMMENT");
  assert.deepEqual(at(), ["Nothing to add: Comment sent", "Nothing to add: Dismissed", "Nothing to add: 1 file"]);
  await page.press('[data-tk="3"]');
  await page.press(page.$$('.lnb[data-ck="RIGHT:3"]').find(page.shown));
  await page.write("My own words", ".cmt.edit textarea");
  await page.press("[data-lc-save]");
  await page.send("COMMENT");
  assert.deepEqual(at(), ["Nothing to add: Comment sent", "Nothing to add: Dismissed", "Nothing to add: Comment sent"], "a second send takes nothing back");
  await page.press("[data-lc-list]");
  assert.match(page.say("[data-sg-back]"), /^1 dismissed suggestion,/, "a posted one is never offered again");
});

/* ---- more AC-REVIEW-KEEP: new scores land while the trainer works ---- */
async function rescored(first) {
  const g = gate(), f = gate(); let hold = false;
  const page = await open({ on: { [ASK]: () => g.until.then(() => undefined), [FILE]: () => (hold ? f.until.then(() => undefined) : undefined) } });
  await page.press("[data-fp-re-go]");
  await page.press("[data-fp-re-post]");
  await first(page);
  hold = true; g.free(); await page.settleAll();
  assert.match(page.say(".fv-foot"), /Loading/, "the new drawing still waits for the file");
  return { page, file: async () => { f.free(); await page.settleAll(); } };
}
test("AC-REVIEW-KEEP: once new scores are drawn, the file arriving moves neither the caret nor the focus", async () => {
  const words1 = async (page) => { page.$("#fp-rv-body").focus(); await page.write("Fix the error te"); page.$("#fp-rv-body").setSelectionRange(16, 16); };
  const typing = await rescored(words1);
  typing.page.hasFocus(typing.page.$("#fp-rv-body"));
  await typing.page.write("Fix the error text");
  typing.page.$("#fp-rv-body").setSelectionRange(18, 18);
  await typing.file();
  assert.equal(typing.page.$("#fp-rv-body").selectionStart, 18);
  const moved = await rescored(words1), to = moved.page.$('[data-tk="1"]');
  to.focus();
  await moved.file();
  moved.page.hasFocus(to, "where the trainer went since");
});

test("AC-REVIEW-KEEP: an open line comment gets its focus and caret back, and no key lands on a button before that", async () => {
  const at = async (page) => { await page.press('.lnb[data-ck="RIGHT:3"]'); await page.write("Half a line", ".cmt.edit textarea"); page.$(".cmt.edit textarea").setSelectionRange(4, 4); };
  const { page, file } = await rescored(at);
  page.hasFocus(page.$$(".fv-code").find(page.shown), "on the code, where a key does nothing");
  await file();
  page.hasFocus(page.$(".cmt.edit textarea"));
  assert.equal(page.$(".cmt.edit textarea").value, "Half a line");
  assert.equal(page.$(".cmt.edit textarea").selectionStart, 4);
  const away = await rescored(at), to = away.page.$("#fp-rv-body");
  to.focus();
  await away.file();
  away.page.hasFocus(to, "not pulled back");
});

test("AC-REVIEW-KEEP: first scores with no suggestion leave an open line comment alone", async () => {
  const g = gate(), page = await open({ set: unscored({ open: true }), on: { [ASK]: () => g.until.then(() => undefined) } });
  await page.press('.lnb[data-ck="RIGHT:3"]');
  const ta = page.$(".cmt.edit textarea");
  g.free(); await page.settleAll();
  assert.equal(page.$$(".score").length, 5);
  page.hasFocus(page.$(".cmt.edit textarea"));
  assert.ok(page.$(".cmt.edit textarea") === ta, "the same box, so no key is lost");
});

test("AC-REVIEW-STATES: merged or closed, saved words still show, and a comment posted there says so", async () => {
  for (const state of ["merged", "closed"]) {
    const page = await open({ stored: draft({ comments: [], body: "Never sent" }), set: (d) => { noCodex(d); d.pr.state = state; } });
    assert.ok(page.shown(page.$("#fp-rv-body")));
    assert.equal(page.$("#fp-rv-body").textContent, "Never sent");
    assert.deepEqual(page.$$("[data-rv-send]").map((b) => b.dataset.rvSend), ["COMMENT"]);
    assert.equal(page.requests.filter((r) => r.url.includes(CX)).length, 0, "no new request");
    await page.send("COMMENT");
    assert.match(page.say("[data-rv-last]"), /^Commented on #7 just now\. Open it on GitHub$/);
    page.hasFocus(page.$("[data-rv-last]"));
  }
});

/* Charles, Dec 30: "there's like a long load time for when I jump between these". */
test("AC-REVIEW-FAST: a pull request already read is there at once, says it is being checked, and changes only if GitHub has something new", async () => {
  const page = await open();
  await page.open(1);
  assert.equal(page.$("[data-fp-fresh]"), null, "nothing to say after a first read");
  await page.shut();
  const slow = gate();
  page.state.on[GET] = async () => { await slow.until; };
  await page.open(1);
  await page.work();
  assert.match(page.say(".fv-p"), /form\.py/);
  assert.equal(page.say("[data-fp-fresh]"), "Shown as last read. Checking GitHub for newer work…");
  slow.free(); await page.settleAll();
  assert.equal(page.$("[data-fp-fresh]"), null, "the same answer takes the line away");

  await page.shut();
  page.state.on[GET] = undefined;
  page.state.set = (d) => { d.pr.title = "Intake form, second try"; };
  await page.open(1);
  assert.match(page.say(".rv-top"), /second try/);
  assert.equal(page.$("[data-fp-fresh]"), null);

  await page.shut();
  page.state.on[GET] = () => fail(502, "github_unavailable");
  await page.open(1);
  assert.match(page.say("[data-fp-fresh]"), /^Shown as last read\. GitHub couldn’t be checked for newer work\. Try again$/);
});

test("AC-REVIEW-FAST: no paid scoring starts from an older read, and a file at one commit is read once", async () => {
  const slow = gate(), page = await open({ set: unscored({ open: false }), on: { [FILE]: (q) => ({ ok: true, sha: SHA, path: q.get("path"), text: q.get("view") === "whole" ? FORM.join("\n") + "\n" : PATCH }) } });
  await page.open(1); await page.shut();
  const files = () => page.requests.filter((r) => new URL(r.url).pathname === FILE).map((r) => r.url);
  assert.equal(new Set(files()).size, files().length);
  assert.equal(files().length, 8, "the first file and the next two, and the next learner's first, both views");
  page.state.set = unscored({ open: true });
  page.state.on[GET] = async () => { await slow.until; };
  await page.open(1); await page.work();
  assert.equal(page.posts(ASK).length, 0);
  assert.equal(files().length, 8);
  slow.free(); await page.settleAll();
  assert.equal(page.posts(ASK).length, 1);
});

test("AC-REVIEW-FAST: the next learner on the roster is read ahead, and nothing is scored for them", async () => {
  const page = await open({ set: unscored({ open: true }) });
  const asked = (n) => page.requests.filter((r) => new URL(r.url).pathname === GET && r.url.includes(id(n))).length;
  const order = [...page.doc.querySelectorAll("#ov-body .rname[data-open]")].map((b) => b.getAttribute("data-open"));
  const [first, second] = order[0] === A ? [1, 2] : [2, 1];
  await page.open(first);
  assert.equal(asked(second), 1);
  assert.equal(page.posts(ASK).filter((p) => p.q.includes(id(second))).length, 0);
  await page.shut();
  const slow = gate();
  page.state.on[GET] = async () => { await slow.until; };
  await page.open(second); await page.work();
  assert.match(page.say(".fv-p"), /form\.py/);
  assert.match(page.say("[data-fp-fresh]"), /Checking GitHub/);
  slow.free(); await page.settleAll();
});

test("AC-SPEED-DESK: the cohort's client work is read once the roster is up, reads only, and a learner then opens with the service silent", async () => {
  const page = await open({ set: unscored({ open: true }), tab: "" });
  for (let i = 0; i < 8; i++) await page.settleAll();
  const read = (n) => page.requests.filter((r) => new URL(r.url).pathname === GET && r.url.includes(id(n))).length;
  assert.deepEqual([read(1), read(2)], [1, 1]);
  assert.equal(page.requests.filter((r) => r.init && r.init.method === "POST").length, 0, "no scoring, nothing marked");
  const slow = gate();
  page.state.on[GET] = page.state.on[FILE] = async () => { await slow.until; };
  await page.open(2); await page.work();
  assert.match(page.say(".fv-p"), /form\.py/);
  assert.match(page.say("[data-fp-fresh]"), /Checking GitHub/);
  slow.free(); await page.settleAll();
});
