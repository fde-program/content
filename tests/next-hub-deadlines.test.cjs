"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage, openThrough } = require("./support/page-model.cjs");
require("../next/cohort-days.js");
require("../next/deadlines.js");

const at = (month, day, hour = 10, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime();
const NORMAL = { cohort: "2510", monday: [12, 7] }, HOLIDAY = { cohort: "2480", monday: [12, 21] };
function rows(work, now, { cohort, monday: [m, d] } = NORMAL) {
  const on = globalThis.FDE_COHORT_DAYS.days(cohort, new Date(2026, m - 1, d));
  const day = (n) => (n == null ? null : new Date(2026, m - 1, d + n));
  return globalThis.FDE_DEADLINES.rows(work, on, { tix: day(on.tickets), pr: day(on.pr), last: day(on.last) }, now);
}
const row = (list, key) => list.find((r) => r.key === key);
const keys = (list) => list.map((r) => r.key);
const work = (tickets, pr) => ({ week: 4, tickets, pr });
const HALF = { total: 4, done: 2 }, ALL = { total: 4, done: 4 };

test("a normal week: tickets by the end of Tuesday, the pull request by Friday noon, both practices by the end of Friday", () => {
  const list = rows(null, at(12, 7));
  assert.deepEqual(list.map((r) => [r.key, r.title, r.when, r.action, r.href, r.ai]), [
    ["tickets", "Write your tickets", "Due Tue 12/8", "Open tickets", "client-lead.html#requirements", false],
    ["pr", "Open your pull request", "Due Fri 12/11, noon", "Open it", "client-lead.html#requirements", false],
    ["interview", "AI interview", "Due Fri 12/11", "Start", "ai-interview.html", true],
    ["design", "System design", "Due Fri 12/11", "Start", "ai-interview.html?design", true],
  ]);
  const undone = work(HALF, "none");
  assert.equal(row(rows(undone, at(12, 8, 23, 59)), "tickets").state, "open");
  assert.equal(row(rows(undone, at(12, 9, 0, 0)), "tickets").state, "late");
  assert.equal(row(rows(work({ total: 0, done: 0 }, "none"), at(12, 9, 0, 0)), "tickets").state, "open", "tickets still waiting for a verdict aren't called late");
  assert.equal(row(rows(undone, at(12, 11, 11, 59)), "pr").state, "open");
  assert.equal(row(rows(undone, at(12, 11, 12, 0)), "pr").state, "late");
  assert.equal(row(rows(undone, at(12, 11, 23, 59)), "interview").when, "Due Fri 12/11");
  assert.equal(row(rows(undone, at(12, 12, 9)), "interview").when, "Was due Fri 12/11");
});

test("a holiday week: Monday and Thursday noon, and no made-up date for the last class day", () => {
  const list = rows(work({ total: 3, done: 1 }, "none"), at(12, 22), HOLIDAY);
  assert.deepEqual(list.map((r) => [r.key, r.when, r.state]), [
    ["tickets", "Was due Mon 12/21", "late"],
    ["pr", "Due Thu 12/24, noon", "open"],
    ["interview", "Due the week's last class day", "open"],
    ["design", "Due the week's last class day", "open"],
  ]);
  const over = rows(null, at(12, 26), HOLIDAY);
  assert.equal(row(over, "pr").when, "Was due Thu 12/24, noon");
  assert.equal(row(over, "design").when, "Due the week's last class day", "undated, so never past");
});

// Charles, Dec 30, for 2480 only: Week 4's pull request can come as late as Monday, January 4.
test("AC-MORETIME-3: 2480's Week 4 pull request is due at the end of Monday and never late before it; another cohort's is due Friday noon", () => {
  const w = work({ total: 3, done: 3 }, "none"), jan = (d, h) => new Date(2027, 0, d, h).getTime(), DEC28 = [12, 28];
  for (const now of [at(12, 31, 13), jan(2, 12), jan(4, 23)]) {
    const pr = row(rows(w, now, { cohort: "2480", monday: DEC28 }), "pr");
    assert.deepEqual([pr.when, pr.state], ["Due Mon 1/4, end of day", "open"]);
  }
  const other = row(rows(w, jan(1, 13), { cohort: "2567", monday: DEC28 }), "pr");
  assert.deepEqual([other.when, other.state], ["Was due Fri 1/1, noon", "late"]);
  const due = globalThis.FDE_COHORT_DAYS.due;
  assert.deepEqual([at(12, 31, 13), jan(4, 20), jan(5, 9), jan(7, 9)].map((t) => due("2480", t)), ["Mon 1/4", "Mon 1/4", "Wed 1/6", "Fri 1/8"]);
  assert.deepEqual([at(12, 31, 13), jan(4, 20), jan(6, 9)].map((t) => due("2567", t)), ["Fri 1/1", "Tue 1/5", "Fri 1/8"]);
});

test("AC-MORETIME-4: on Monday, January 4 the list still names 2480's Week 4 pull request, first, and nobody else sees it", () => {
  const list = (cohort, d, h) => { const t = new Date(2027, 0, d, h).getTime(), w = globalThis.FDE_COHORT_DAYS.week(cohort, t); return globalThis.FDE_DEADLINES.rows(null, w.on, w, t); };
  for (const h of [9, 23]) {
    const l = list("2480", 4, h);
    assert.deepEqual([l[0].title, l[0].when, l[0].state], ["Open your Week 4 pull request", "Due Mon 1/4, end of day", "open"]);
    assert.equal(row(l, "pr").when, "Due Fri 1/8, noon");
  }
  assert.ok(!row(list("2480", 5, 9), "early"), "gone on Tuesday");
  assert.ok(!row(list("2567", 4, 9), "early"));
});

test("the Week 5 pages name no group's date outside that group's own hidden note", () => {
  const fs = require("node:fs"), path = require("node:path");
  const shared = (html) => html.replace(/<aside class="cohort-note"[^>]* data-cohort-note="[0-9A-Za-z-]+" hidden>[\s\S]*?<\/aside>/g, "");
  for (const dir of ["next", "weeks/w05"]) for (const f of fs.readdirSync(path.join(__dirname, "..", dir)).filter((n) => /^w05d\d.*\.(html|js)$/.test(n))) {
    assert.doesNotMatch(shared(fs.readFileSync(path.join(__dirname, "..", dir, f), "utf8")), /(Mon|Tues|Wednes|Thurs|Fri)day, (December|January|February) \d/, dir + "/" + f);
  }
});

test("each status says only what the service told us", () => {
  const now = at(12, 7), tickets = (t) => row(rows(work(t, null), now), "tickets"), pr = (p) => row(rows(work(null, p), now), "pr");
  assert.deepEqual([tickets(HALF).status, tickets(HALF).state], ["2 of 4 signed off", "open"]);
  assert.deepEqual([tickets(HALF).title, tickets({ total: 4, done: 3 }).title], ["Fix 2 tickets sent back", "Fix 1 ticket sent back"]);
  assert.deepEqual([tickets(ALL).status, tickets(ALL).state], ["Tickets signed off", "done"]);
  assert.deepEqual([tickets({ total: 0, done: 0 }).status, tickets({ total: 0, done: 0 }).state], ["None reviewed yet", "open"], "none reviewed isn't all signed off");
  assert.deepEqual([pr("merged").status, pr("merged").state], ["Pull request merged", "done"]);
  assert.deepEqual([pr("open").title, pr("open").status, pr("open").state], ["Merge your pull request", "Open, not merged yet", "open"]);
  assert.deepEqual([pr("closed").title, pr("closed").status, pr("closed").state], ["Open your pull request", "Closed without merging", "open"]);
  assert.deepEqual([pr("none").status, pr(null).status], ["Not opened yet", ""]);
});

test("late needs work known not to be done; the two practices are never late and never have a status", () => {
  const now = at(12, 13);
  assert.deepEqual(rows(null, now).map((r) => [r.when.slice(0, 7), r.state, r.status]), Array(4).fill(["Was due", "open", ""]));
  const half = rows(work(HALF, null), now);
  assert.deepEqual([row(half, "tickets").state, row(half, "pr").state], ["late", "open"], "a fork nobody could read isn't a missing pull request");
  for (const p of ["open", "closed", "none"]) assert.equal(row(rows(work(ALL, p), now), "pr").state, "late", p);
  for (const list of [half, rows(work(ALL, "merged"), now)]) {
    for (const key of ["interview", "design"]) assert.deepEqual([row(list, key).state, row(list, key).status], ["open", ""], key);
  }
});

test("late rows come first, then the nearest deadline", () => {
  assert.deepEqual(keys(rows(work(null, "none"), at(12, 11, 13))), ["pr", "tickets", "interview", "design"], "a late pull request goes above tickets we can't read");
  assert.deepEqual(keys(rows(work(HALF, "open"), at(12, 11, 13))), ["tickets", "pr", "interview", "design"]);
});

const LEARNER = { name: "Avery Quinn", role: "learner" };
// 1 while next/open-weeks.js lists a batch with its own pages, else 0: only then does it ask which batch a login is in
const LISTED = Number(/^window\.FDE_BATCHES = \[\{/m.test(require("node:fs").readFileSync(require("node:path").join(__dirname, "../next/open-weeks.js"), "utf8")));
const SCRIPTS = ["data.js", "pages.js", "shell.js", "learner.js", "ai-ring.js", "open-weeks.js", "cohort-days.js", "deadlines.js", "hub-core.js", "hub.js"];
const WEDNESDAY = at(12, 9);
const route = (tickets, pr, read = true) => ({
  ok: true, week: 4, cloud: "aws", ai: { metered: true, today: { usd: 0.4 }, limit: 1 },
  weeks: [{ week: 3, client: { key: "sample" }, pr: { state: "merged" }, tickets: { total: 9, done: 9 } }, { week: 4, client: { key: "sample" }, pr: pr && { state: pr }, tickets }],
  forks: [{ client: "sample", read }],
});
const openHub = (body, options = {}) => openPage("next/index.html", {
  run: SCRIPTS, now: WEDNESDAY, identity: LEARNER, answer: (path) => (path === "/me/progress" ? body : undefined), ...options,
});
const list = (hub) => hub.doc.querySelectorAll("#due-list .due-row").map((li) => [li.getAttribute("data-due"), li.getAttribute("data-state")]);
const line = (hub, key) => hub.doc.querySelector(`[data-due="${key}"] .due-s`).textContent;
const asked = (hub) => hub.requests.filter((r) => r.url.endsWith("/me/progress")).length;

test("AC-MORETIME-5: every deadline row starts with its icon, 2480's Week 4 pull request on January 4 too", async () => {
  const hub = await openPage("next/index.html", {
    run: SCRIPTS.slice(0, -1).concat("class-link.js", "hub.js"), now: new Date(2027, 0, 4, 9).getTime(), identity: LEARNER,
    answer: (path) => (path === "/me/class-link" ? { ok: true, cohort: "2480", link: null } : undefined),
  });
  await hub.settle();
  assert.deepEqual(hub.doc.querySelectorAll("#due-list .due-row").map((li) => [li.getAttribute("data-due"), li.children[0].tagName.toLowerCase()]),
    ["early", "tickets", "pr", "interview", "design"].map((key) => [key, "svg"]));
});

test("the learner's work reaches the list from the one request the page already makes", async () => {
  const hub = await openHub(route(HALF, "merged"));
  await hub.settle();
  assert.equal(asked(hub), 1);
  assert.deepEqual({ ...hub.window.FDE_WORK, tickets: { ...hub.window.FDE_WORK.tickets } }, { week: 4, tickets: HALF, pr: "merged" });
  assert.deepEqual(list(hub), [["tickets", "late"], ["interview", "open"], ["design", "open"]]);
  assert.equal(line(hub, "tickets"), "Was due Tue 12/8. 2 of 4 signed off");
  assert.deepEqual(hub.doc.querySelectorAll("#due-done li").map((li) => li.textContent), ["Pull request merged"]);
});

test("what the service couldn't read stays unknown", async () => {
  const workOf = (await openHub(route(HALF, null))).window.FDE_AI_RING.work;
  assert.equal(workOf(route(HALF, null)).pr, "none", "the fork was read and holds no pull request");
  assert.equal(workOf(route(HALF, null, false)).pr, null, "the fork wasn't read");
  assert.equal(workOf({ ...route(HALF, null), forks: undefined }).pr, null);
  assert.equal(workOf(route({}, "open")).tickets, null);
  for (const bad of [null, {}, { week: 4 }, { ...route(HALF, null), week: 9 }, { ...route(HALF, null), week: 0 }]) assert.equal(workOf(bad), null);
});

test("an answer kept from before this change is asked for again; a new one is reused; a failure claims nothing", async () => {
  const hub = await openHub(route(ALL, "open"));
  await hub.settle();
  const kept = JSON.parse(hub.window.sessionStorage.getItem("fde_ai_today"));
  await hub.window.FDE_AI_RING.refresh(false);
  assert.equal(asked(hub), 1, "reused");
  delete kept.work;
  hub.window.sessionStorage.setItem("fde_ai_today", JSON.stringify(kept));
  await hub.window.FDE_AI_RING.refresh(false);
  assert.equal(asked(hub), 2, "an older entry has no work in it");
  const down = await openHub(undefined);
  await down.settle();
  assert.equal(down.window.FDE_WORK, undefined);
  assert.equal(line(down, "tickets"), "Was due Tue 12/8");
  assert.deepEqual(list(down).map((r) => r[1]), Array(4).fill("open"));
});

test("the Your progress page passes its answer on, work included, and an answer without work never erases a known one", async () => {
  const hub = await openHub(route(HALF, null), { run: [...SCRIPTS, "progress-data.js"] });
  await hub.settle();
  const tell = (detail) => hub.doc.dispatch("fde-ai-today", { detail });
  tell({ ai: null, cloud: "aws" });
  assert.equal(line(hub, "tickets"), "Was due Tue 12/8. 2 of 4 signed off");
  assert.equal(JSON.parse(hub.window.sessionStorage.getItem("fde_ai_today")).work.tickets.done, 2);

  hub.window.FDE_WORK = undefined;
  tell({ ai: null, cloud: "aws", work: null });
  assert.equal(JSON.parse(hub.window.sessionStorage.getItem("fde_ai_today")).work, null, "work nobody could read is kept as such, so the next page doesn't ask again");

  const later = await openPage("next/progress.html", {
    run: ["shell.js", "learner.js", "ai-ring.js", "progress-data.js"], now: WEDNESDAY, identity: LEARNER,
    answer: (path) => (path === "/me/progress" ? route(ALL, "merged") : undefined),
  });
  later.window.FDE_WORK = undefined;
  await later.window.FDE_PROGRESS_DATA.load();
  assert.equal(later.window.FDE_WORK.pr, "merged");
  assert.equal(JSON.parse(later.window.sessionStorage.getItem("fde_ai_today")).work.tickets.done, 4);
});

test("learners and signed-out visitors get the panel and its one solid button; QC gets only the days", async () => {
  const solid = (hub) => hub.doc.querySelectorAll("main .btn-primary, main .due-next").map((a) => a.id || a.closest(".due-row").getAttribute("data-due"));
  for (const identity of [LEARNER, null]) {
    const hub = await openHub(route(HALF, null), { identity });
    await hub.settle();
    assert.equal(hub.doc.getElementById("hub-due").hidden, false);
    assert.deepEqual(solid(hub), ["tickets"]);
    if (!identity) { assert.equal(asked(hub), 0); assert.equal(line(hub, "tickets"), "Was due Tue 12/8"); }
  }
  for (const role of ["qc"]) {
    const hub = await openHub(route(HALF, null), { identity: { name: "Staff Test", role } });
    await hub.settle();
    assert.equal(hub.doc.getElementById("hub-due").hidden, true, role);
    assert.deepEqual(solid(hub), ["hub-continue"], role);
    assert.deepEqual(list(hub), [], role);
  }
});

test("the list stays on this week's work while another week is on show, and says which week it is", async () => {
  const hub = await openHub(route(HALF, null), { hash: "#week-4" });
  await hub.settle();
  const week = () => hub.doc.getElementById("due-week").textContent, before = list(hub);
  assert.equal(week(), "");
  hub.doc.getElementById("tab-w2").click();
  assert.equal(week(), "Week 4");
  assert.deepEqual(list(hub), before);
  assert.equal(hub.doc.body.getAttribute("data-ask-week"), "2", "Ask offers the week on show");
});

/* Charles, Dec 28: "any meeting or like additional meeting outside of our daily classroom link when we're supposed to be
   joining in". */
test("AC-HOME-MEET: a marked meeting in the week ahead comes first, in the reader's own time, with nothing to press", async () => {
  const day = (date, kind, time) => ({ date, kind, time, zone: "America/New_York" });
  const events = [day("2026-12-20", "qc", "10:00"), day("2026-12-24", "portfolio", "14:00"), day("2026-12-23", "qc", "11:00"), day("2027-01-20", "meeting", "09:00"), day("2026-12-23", "party", "11:00")];
  const answer = (path) => ({ "/me/progress": route(HALF, null), "/me/class-link": { ok: true, cohort: "9999", link: null, events } })[path];
  const hub = await openHub(undefined, { now: Date.parse("2026-12-22T15:00:00Z"), answer, run: SCRIPTS.concat("class-link.js") });
  await hub.settle(); await hub.settle();
  const rows = [...hub.doc.querySelectorAll("#due-list [data-meet]")], clock = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  assert.deepEqual(rows.map((r) => r.textContent), ["QC meetingWed 12/23, " + clock("2026-12-23T16:00:00Z") + " your time", "Portfolio meetingThu 12/24, " + clock("2026-12-24T19:00:00Z") + " your time"], "not a past one, one a month off, or a kind it doesn't know");
  assert.equal(hub.doc.querySelector("#due-list").children[0], rows[0]);
  assert.equal([...hub.doc.querySelectorAll("#due-list [data-meet] a, #due-list [data-meet] button")].length, 0);
  assert.equal([...hub.doc.querySelectorAll("#due-list .due-next")].length, 1, "the next piece of work keeps the one solid button");
});

test("AC-HOME-MEET: a moved class says its new and old time, a cancelled one its time, and one on a day off nothing", async () => {
  const zone = "America/New_York", change = (date, time, to) => ({ date, time, to, zone });
  const cal = { start: "2026-12-07", holidays: ["2026-12-25"], classTimes: [{ time: "10:30", zone }, { time: "13:30", zone }],
    classChanges: [change("2026-12-23", "13:30", "15:00"), change("2026-12-24", "10:30", ""), change("2026-12-25", "10:30", ""), change("2026-12-28", "09:00", "")] };
  const answer = (path) => ({ "/me/progress": route(HALF, null), "/me/class-link": { ok: true, cohort: "9999", link: null, ...cal } })[path];
  const hub = await openHub(undefined, { now: Date.parse("2026-12-22T15:00:00Z"), answer, run: SCRIPTS.concat("class-link.js") });
  await hub.settle(); await hub.settle();
  const clock = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  assert.deepEqual([...hub.doc.querySelectorAll("#due-list [data-meet]")].map((r) => r.textContent), [
    "Class movedWed 12/23, " + clock("2026-12-23T20:00:00Z") + " your time, was " + clock("2026-12-23T18:30:00Z"),
    "Class cancelledThu 12/24, " + clock("2026-12-24T15:30:00Z") + " your time"]);
});

test("a holiday week reads the cohort's own dates once they are known", async () => {
  const answer = (path) => ({ "/me/progress": route(HALF, null), "/me/class-link": { ok: true, cohort: "2480", link: null } })[path];
  const late = SCRIPTS.concat("class-link.js"), early = SCRIPTS.slice(0, -1).concat("class-link.js", "hub.js");
  for (const run of [late, early]) {
    const hub = await openHub(undefined, { now: at(12, 22), answer, run });
    await hub.settle(); await hub.settle();
    assert.equal(line(hub, "tickets"), "Was due Mon 12/21. 2 of 4 signed off");
    assert.equal(line(hub, "interview"), "Due the week's last class day");
    assert.equal(hub.requests.filter((r) => /class-link/.test(r.path || r.url || r)).length, 1 + LISTED, "asked once for the class link, and once for the batch while open-weeks.js lists one");
  }
});

test("the strip: weeks near the learner's own show ticks, other open weeks are narrow, locked weeks are a named number", async () => {
  const done = Object.fromEntries([1, 2, 3].flatMap((w) => [1, 2, 3, 4, 5].map((d) => [`w0${w}d${d}`, "done"])));
  const hub = await openHub(undefined, { identity: null, files: openThrough(4), stored: { "fde-d:v1": JSON.stringify({ days: done }) } });
  const sizes = () => hub.doc.querySelectorAll("#wk-tabs .wk-tab").map((t) => t.getAttribute("data-size"));
  assert.deepEqual(sizes(), ["small", "wide", "wide", "wide", ...Array(6).fill("locked")]);
  assert.ok(hub.doc.querySelector("#tab-w1 .tab-ok"), "a finished narrow week has its tick");
  for (const w of [2, 3]) assert.ok(hub.doc.querySelector(`#tab-w${w} .tab-ok`) && !hub.doc.querySelector(`#tab-w${w} .tab-ticks`), `finished Week ${w} has its check at full width`);
  assert.ok(hub.doc.querySelector("#tab-w4 .tab-ticks") && !hub.doc.querySelector("#tab-w4 .tab-ok"), "a week still going keeps its bars");
  assert.match(hub.doc.getElementById("tab-w5").textContent, /^Week 5, opens soon/);
  assert.equal(hub.doc.getElementById("tab-w5").getAttribute("title"), "Week 5, opens soon");
  assert.match(hub.doc.getElementById("tab-w8").textContent, /AI Observability$/, "the full phase name stays for screen readers");
  const fresh = await openHub(undefined, { identity: null, files: openThrough(4) });
  assert.deepEqual(fresh.doc.querySelectorAll("#wk-tabs .wk-tab").map((t) => t.getAttribute("data-size")).slice(0, 5), ["wide", "small", "small", "small", "locked"]);
  assert.equal(fresh.doc.querySelector("#tab-w2 .tab-ok"), null, "an unfinished one has none");
});

test("the page follows the learner's next day until they pick a week", async () => {
  const hub = await openHub(undefined);
  const shown = () => hub.doc.querySelector('#wk-tabs [aria-selected="true"]').getAttribute("data-w");
  assert.equal(shown(), "1", "nothing known yet");
  const finish = (on, weeks) => {
    for (let w = 1; w <= weeks; w++) for (let d = 1; d <= 5; d++) on.window.FDE.setDayState(`w0${w}d${d}`, "done");
    on.doc.dispatch("fde-learner-progress");
  };
  finish(hub, 2);
  assert.equal(shown(), "3", "saved progress arrived");
  hub.doc.getElementById("tab-w1").click();
  finish(hub, 3);
  assert.equal(shown(), "1", "a picked week stays");
  const linked = await openHub(undefined, { hash: "#week-2" });
  finish(linked, 3);
  assert.equal(linked.doc.querySelector('#wk-tabs [aria-selected="true"]').getAttribute("data-w"), "2", "a linked week stays");
});

/* Charles, Dec 30: "even as a trainer. I should still see like overall deadlines and dates that come up in that right panel". */
const COHORTS = { ok: true, cohorts: [
  { slug: "2456", label: "2456", start: "2026-12-07", holidays: [] },
  { slug: "2480", label: "2480", start: "2026-12-07", holidays: [], events: [{ date: "2027-01-04", kind: "qc", time: "09:00", zone: "America/New_York" }] },
  { slug: "2463", label: "2463" }] };
const asTrainer = (stored = {}) => openHub(undefined, { now: new Date(2026, 11, 30, 15).getTime(), identity: { name: "Trainer One", role: "trainer" }, run: SCRIPTS.concat("class-link.js"),
  answer: (path) => (path === "/trainer/cohorts" ? COHORTS : undefined), ...stored });
const dates = (hub) => hub.doc.querySelectorAll("#due-list .due-row").map((li) => li.querySelector("b").textContent + ", " + li.querySelector(".due-s").textContent);

test("AC-HOME-TRAINER: a trainer sees the picked week's dates for their cohort, a closed week's too, with nothing marked done or late", async () => {
  const hub = await asTrainer();
  await hub.settle(); await hub.settle();
  assert.equal(hub.doc.getElementById("hub-due").hidden, false);
  hub.doc.getElementById("tab-w5").click();
  const qc = new Date("2027-01-04T14:00:00Z").toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  assert.deepEqual(dates(hub), ["QC meeting, Mon 1/4, " + qc + " your time", "Week 4 pull request, Due Mon 1/4, end of day", "Tickets, Due Wed 1/6", "Pull request, Due Fri 1/8, noon", "AI interview, Due Fri 1/8", "System design, Due Fri 1/8"]);
  assert.equal(hub.doc.querySelectorAll("#hub-due a, #hub-due [data-state], #due-done li").length, 0);
  assert.match(hub.doc.getElementById("due-week").textContent, /^Week 5 /);
  hub.doc.getElementById("tab-w4").click();
  assert.deepEqual(dates(hub).slice(0, 2), ["Tickets, Was due Mon 12/28", "Pull request, Due Mon 1/4, end of day"]);
});

const HUB = require("node:fs").readFileSync(require("node:path").join(__dirname, "../next/hub.js"), "utf8");
const keeping = (had) => ({ "hub.js": `window.KEPT = {}; window.FDE_KEEP = { get: () => (${JSON.stringify(had)}), put: (n, b) => { window.KEPT[n] = JSON.stringify(b); }, ahead: async () => {}, clear() {} };\n` + HUB });

test("AC-HOME-TRAINER: what the tab keeps of the cohorts has no meeting link in it", async () => {
  const hub = await asTrainer({ files: keeping(null), answer: (path) => (path === "/trainer/cohorts" ? { ok: true, cohorts: COHORTS.cohorts.map((c) => ({ ...c, zoom: "https://example.zoom.us/j/000" })) } : undefined) });
  await hub.settle(); await hub.settle();
  assert.match(hub.window.KEPT["/trainer/cohorts"], /"slug":"2480"/);
  assert.doesNotMatch(hub.window.KEPT["/trainer/cohorts"], /zoom/);
});

test("AC-HOME-TRAINER: dates drawn from the last read still show the marked days, though what reads them loads later", async () => {
  const hub = await asTrainer({ files: keeping({ at: 0, body: COHORTS }), answer: () => new Promise(() => {}) });
  hub.doc.getElementById("tab-w5").click();
  assert.match(dates(hub)[0], /^QC meeting, Mon 1\/4/);
  const first = await asTrainer({ files: keeping({ at: 0, body: { ok: true, cohorts: [COHORTS.cohorts[1]] } }), answer: () => new Promise(() => {}), now: new Date(2027, 0, 4, 8).getTime() });
  assert.match(dates(first)[0], /^QC meeting, Mon 1\/4/, "with nothing pressed");
});

test("AC-HOME-TRAINER: another cohort keeps its own dates, a cohort with no start isn't offered, and the pick is the desk's", async () => {
  const hub = await asTrainer();
  await hub.settle(); await hub.settle();
  const pick = () => hub.doc.getElementById("due-co");
  assert.deepEqual(pick().querySelectorAll("option").map((o) => o.textContent), ["2480", "2456"]);
  pick().value = "2456"; pick().dispatch("change");
  assert.deepEqual(dates(hub).slice(0, 2), ["Tickets, Was due Tue 12/29", "Pull request, Due Fri 1/1, noon"].slice(0, 2));
  assert.equal(hub.window.sessionStorage.getItem("fde-desk:cohort"), "2456");
});
