"use strict";
// Your progress and the week's final review, on the real page and its real scripts with a stubbed service.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["data.js", "auth.js", "progress.js", "open-weeks.js", "cohort-days.js", "progress-data.js", "codex-review.js"];
// Stands in for auth.js; the page helper's window can't send its own events.
const SETUP = `window.FDE_getIdentity = function () { return JSON.parse(window.localStorage.getItem("fde_identity")); };
window.FDE_PROGRESS_API = window.FDE_RUN_URL;
(function () { var on = {}; window.addEventListener = function (t, f) { (on[t] = on[t] || []).push(f); };
window.dispatchEvent = function (e) { (on[e.type] || []).forEach(function (f) { f(e); }); }; })();`;
const REPO = "https://github.com/fde-program/ZZ-sample";
const pull = (number, extra = {}) => ({ number, title: "Change " + number, base: "dev", head: "work-" + number, url: REPO + "/pull/" + number, final: false, ...extra });
const fin = (number) => pull(number, { base: "main", head: "dev", final: true });
const side = (number) => pull(number, { base: "main", head: "week3" });
const codex = (extra = {}) => ({ ok: true, configured: true, usedToday: false, finalUsed: false, pulls: [pull(4)], ...extra });
const week = (n, extra = {}) => ({ week: n, client: { key: "juniper", name: "Juniper Vale" }, pr: null, ai: { n: 0 }, tickets: { total: 0, done: 0 }, ...extra });
const PROGRESS = { ok: true, week: 2, cloud: "aws", dayPct: {}, codex: { available: false }, forks: [{ client: "juniper", read: true }],
  weeks: [week(1, { pr: { number: 2, state: "merged", url: REPO + "/pull/2" }, ai: { n: 41 }, tickets: { total: 6, done: 6 } }), week(2, { ai: { n: 9 }, tickets: { total: 3, done: 1 } })],
  ai: { metered: true, today: { usd: 0.86, n: 96 }, limit: 1, paused: null } };
const REPORT = { ok: true, report: { generatedAt: "2026-12-18T23:30:00Z", focus: ["Retries"], actionItems: ["Add jitter", "Rewrite one ticket"] } };
const DOWN = { status: 500, body: { ok: false } };
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const wait = () => { let free; const gate = new Promise((r) => { free = r; }); return { gate, free }; };

async function open({ progress = PROGRESS, report = REPORT, reviews = codex(), send = () => ({ ok: true }), days = {}, uprog, signedIn = true, stored = {}, kept = {} } = {}) {
  const now = { progress, report, reviews };
  const get = (v) => (typeof v === "function" ? v() : v);
  const page = await openPage("next/progress.html", {
    run: RUN, identity: signedIn ? { role: "learner", name: "Avery Example", code: "SYNTHETIC" } : null, stored, files: { "auth.js": SETUP + `window.FDE_KEEP = { get: function (n) { return (${JSON.stringify(kept)})[n] || null; }, put: function () {}, clear: function () {} };` }, now: new Date(2026, 11, 22, 10).getTime(),
    answer: (route, init) => {
      const post = init.method === "POST";
      if (route === "/me/progress") return get(now.progress);
      if (route === "/me/report") return get(now.report);
      if (route === "/me/codex-review") return post ? send(JSON.parse(init.body), now) : get(now.reviews);
      if (route === "/uprog/get") return uprog ? uprog() : { ok: true, progress: days };
      return { ok: true };
    },
  });
  page.now = now;
  page.rest = async () => { for (let i = 0; i < 8; i++) await page.settle(); };
  page.$ = (id) => page.doc.getElementById(id);
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden);
  page.sent = () => page.requests.filter((r) => r.init.method === "POST" && r.url.endsWith("/me/codex-review")).map((r) => JSON.parse(r.init.body).pr);
  page.box = () => page.$("pg-final-box");
  page.q = (s) => page.doc.querySelector(s);
  page.click = async (n) => { assert.ok(page.shown(n), "it's there to press"); n.click(); await page.rest(); };
  page.final = () => page.click(page.$("pg-final"));
  // A send button that has just been drawn does nothing for a second.
  page.ask = async () => { await page.wait(1000); await page.click(page.q("#pg-final-box [data-go]")); };
  page.daily = (n) => page.click(page.q(`#pg-codex-list button[data-pr="${n}"]`));
  page.reads = (route) => page.requests.filter((r) => r.url.endsWith(route) && r.init.method !== "POST").length;
  page.title = () => words(page.box().querySelector("h3"));
  page.buttons = () => page.box().querySelectorAll("button, a").map(words);
  page.main = () => page.doc.querySelectorAll("#main h1, #main h2, #main h3, #main p, #main li, #main td, #main th, #main dd").filter(page.shown).map(words).join("\n");
  await page.rest();
  return page;
}

test("AC-PROG-PAGE: what to do next leads, then this week, AI help, the certification and every week", async () => {
  const page = await open({ days: { w01d1: "completed", w01d2: "completed" } });
  assert.equal(page.$("pg-load").hidden, true);
  assert.equal(words(page.$("pg-days")), "2 of 50 days");
  assert.deepEqual(page.doc.querySelectorAll("#pg-body h2").filter(page.shown).map(words), ["Work on this next", "This week with Juniper Vale", "Codex review", "AI help today", "Your certification", "Interview and design scores"]);
  assert.deepEqual(page.doc.querySelectorAll("#pg-focus li, #pg-actions li span").map(words), ["Retries", "Add jitter", "Rewrite one ticket"]);
  // Charles, Dec 28: every step gets a button, worked out from the lesson titles, the tickets and the practice pages.
  assert.deepEqual(page.doc.querySelectorAll("#pg-actions li a").map((a) => [words(a), a.getAttribute("href")]),
    [["Open this week's lessons", "index.html#week-1"], ["Open the ticket", "client-lead.html#requirements"]]);
  assert.equal(words(page.q("#pg-next .pg-foot")), "From your weekly report, Fri, Dec 18");
  page.doc.dispatch("fde-lead-info", { detail: { name: "Dana Example" } });
  assert.equal(words(page.$("pg-week-h")), "This week with Dana");
  assert.equal(words(page.$("pg-tix-s")), "1 of 3 signed off, 2 sent back");
  assert.equal(page.$("pg-ai-state").textContent, "Near your limit");
});

test("AC-PROG-PAGE: a long report shows five steps and keeps the rest one press away, in order", async () => {
  const items = Array.from({ length: 12 }, (_, i) => "Step " + (i + 1));
  const page = await open({ report: { ok: true, report: { ...REPORT.report, actionItems: items } } });
  assert.deepEqual(page.doc.querySelectorAll("#pg-actions li span").map(words), items.slice(0, 5));
  assert.equal(words(page.$("pg-more-t")), "Show 7 more");
  assert.deepEqual(page.doc.querySelectorAll("#pg-actions-more li span").map(words), items.slice(5));
  assert.equal(page.$("pg-actions-more").getAttribute("start"), "6");
});

test("AC-PROG-PAGE: with no report the next lesson leads, and it opens the next day to read", async () => {
  const page = await open({ report: { ok: true, report: null }, days: { w01d1: "completed" } });
  assert.equal(page.$("pg-report").hidden, true);
  assert.equal(page.$("pg-day-go").getAttribute("href"), "w01d2.html");
  assert.equal(words(page.$("pg-day-s")), "Week 1, Day 2");
  assert.equal(words(page.$("pg-day-foot")), "Your weekly report's next steps show here once you have one.");
});

test("AC-PROG-LOAD: until the record arrives the page shows its shape, and no week, day or number", async () => {
  const hold = wait();
  const page = await open({ progress: () => hold.gate.then(() => PROGRESS), uprog: () => hold.gate.then(() => ({ ok: true, progress: { w01d1: "completed" } })) });
  assert.equal(page.$("pg-load").hidden, false);
  assert.equal(page.$("pg-body").hidden, true);
  assert.equal(page.$("pg-sections").hidden, true);
  assert.doesNotMatch(page.main(), /\d/);
  hold.free();
  await page.rest();
  assert.equal(page.$("pg-load").hidden, true);
  assert.equal(words(page.$("pg-days")), "1 of 50 days");
});

test("AC-PROG-LOAD: 0 days is said only once the finished-days record has answered", async () => {
  const hold = wait();
  const page = await open({ report: { ok: true, report: null }, uprog: () => hold.gate.then(() => ({ ok: true, progress: {} })) });
  assert.equal(page.$("pg-body").hidden, false);
  assert.equal(page.$("pg-sections").hidden, true);
  assert.doesNotMatch(words(page.$("pg-day")), /Week 1, Day 1/);
  hold.free();
  await page.rest();
  assert.equal(words(page.$("pg-days")), "0 of 50 days");
  assert.equal(words(page.$("pg-day-s")), "Week 1, Day 1");
  const lost = await open({ report: { ok: true, report: null }, uprog: () => DOWN });
  await lost.wait(9000);
  await lost.rest();
  assert.equal(lost.$("pg-sections").hidden, true, "a record that never comes is not 0 days");
  assert.equal(lost.$("pg-days-wait").hidden, true);
  assert.equal(words(lost.$("pg-day-s")), "Your finished days couldn't be loaded just now");
});

test("AC-PROG-LOAD: a failed load shows no example work and Try again, which fills the page", async () => {
  const page = await open({ progress: DOWN, report: DOWN, reviews: DOWN });
  assert.equal(page.doc.querySelectorAll(".pg-ex").length, 0);
  assert.doesNotMatch(page.main(), /\$|Example|example|backoff/);
  assert.match(words(page.$("pg-note")), /^Your record couldn't be loaded just now\. Parts of this page are missing or may be out of date\./);
  Object.assign(page.now, { progress: PROGRESS, report: REPORT });
  const reads = () => page.requests.filter((r) => r.url.endsWith("/me/progress")).length, before = reads();
  page.$("pg-retry").click();
  page.$("pg-retry").click();
  await page.rest();
  assert.equal(reads(), before + 1, "two quick presses read once");
  assert.equal(page.$("pg-note").hidden, true);
  assert.equal(page.$("live").textContent, "Your progress is loaded.");
  assert.equal(words(page.$("pg-tix-s")), "1 of 3 signed off, 2 sent back");
});

test("AC-PROG-LOAD: a later read that fails keeps what the page already shows", async () => {
  const page = await open();
  page.now.progress = DOWN;
  page.doc.dispatch("fde-cloud-saved", {});
  await page.rest();
  assert.equal(words(page.$("pg-tix-s")), "1 of 3 signed off, 2 sent back");
  assert.equal(page.$("pg-note").hidden, true);
});

test("AC-PROG-KEEP: today's totals, six sections, tour, cloud, daily review and notes all keep a place", async () => {
  const page = await open({ days: { w01d1: "completed" } });
  assert.equal(page.doc.querySelectorAll("#pg-sp .ld-sp").length, 6);
  assert.deepEqual(page.doc.querySelectorAll("#pg-tiles dt, #pg-tiles dd").map(words), ["Pull requests merged to main", "1 of 1 due", "Tickets signed off", "7 of 9 reviewed", "AI requests", "50"]);
  assert.equal(words(page.$("pg-ai").querySelector("p")), "96 requests. It starts over at midnight ET. If you run out, ask your trainer.");
  assert.equal(page.q('#pg-codex-list button[data-pr="4"]').textContent, "Ask Codex");
  for (const id of ["pg-tour", "pg-cloud-btn", "pg-weeks-note", "pg-cert-note", "pg-pace"]) assert.ok(page.$(id), id);
  assert.equal(page.q('#pg-cert a').getAttribute("href"), "certifications.html#step-certs");
  const out = await open({ signedIn: false });
  assert.ok(out.doc.querySelectorAll(".pg-ex").length >= 6, "signed out keeps its labelled examples");
  assert.equal(out.requests.filter((r) => /\/me\//.test(r.url)).length, 0);
});

test("AC-FINAL-NOTICE: the button is always there to press and opens the notice for each case", async () => {
  const cases = [
    [codex(), "You have no pull request from dev into main yet", ["Open your pull requests", "Check again"]],
    [codex({ pulls: [side(14)] }), "#14 goes straight into main and skips dev", ["Open #14 on GitHub", "Check again"]],
    [codex({ pulls: [side(14), side(15)] }), "#15 and #14 go straight into main and skip dev", ["Open #15 on GitHub", "Open #14 on GitHub", "Check again"]],
    [codex({ pulls: [fin(16)] }), "Ask for the final review of #16?", ["Ask for the final review", "Not yet"]],
    [codex({ pulls: [fin(16), side(14)] }), "Ask for the final review of #16?", ["Ask for the final review", "Not yet"]],
    [codex({ pulls: [fin(16), fin(18)] }), "Which one should the final review read?", ["Ask for the final review", "Not yet"]],
    [codex({ finalUsed: true, final: { pr: 16, at: "2026-12-21T15:00:00Z" }, pulls: [fin(16)] }), "You've used this week's final review.", ["Open #16 on GitHub"]],
    [DOWN, "Your pull requests couldn't be read just now", ["Try again"]],
  ];
  for (const [reviews, title, buttons] of cases) {
    const page = await open({ reviews });
    const btn = page.$("pg-final");
    assert.equal(btn.disabled || btn.getAttribute("aria-disabled") === "true", false, title);
    await page.final();
    assert.equal(page.title(), title);
    assert.deepEqual(page.buttons(), buttons);
    assert.equal(btn.getAttribute("aria-expanded"), "true");
    assert.ok(page.$("pg-pr").contains(page.box()), "the notice opens under its own row");
    assert.deepEqual(page.sent(), []);
  }
});

test("AC-FINAL-NOTICE: used says which pull request and when; both kinds and a freed review are said, never hidden", async () => {
  const used = await open({ reviews: codex({ finalUsed: true, final: { pr: 16, at: "2026-12-21T15:00:00Z" }, pulls: [] }) });
  await used.final();
  assert.match(words(used.box()), /asked for on #16 on Dec 21\./);
  const trainer = await open({ reviews: codex({ finalUsed: true, final: { pr: 16, at: "2026-12-21T15:00:00Z", byTrainer: true }, pulls: [] }) });
  await trainer.final();
  assert.match(words(trainer.box()), /Your trainer asked for it on #16 on Dec 21\./);
  const both = await open({ reviews: codex({ pulls: [fin(16), side(14)], finalFreed: { pr: 11 } }) });
  await both.final();
  assert.match(words(both.box()), /#14 goes straight into main and skips dev, so the final review can't read it\./);
  assert.match(words(both.box()), /Codex hit its usage limit on #11, so you still have this week's final review\./);
});

test("AC-FINAL-NOTICE: every reason the service gives keeps its words", async () => {
  const probe = await open();
  const { REASON } = probe.window.FDE_CODEX_REVIEW._test;
  assert.equal(Object.keys(REASON).length, 4);
  for (const reason of Object.keys(REASON)) {
    const page = await open({ reviews: codex({ reason, pulls: [] }) });
    if (reason === "not_read") { assert.equal(page.$("pg-final").hidden, true, "reviews are switched off, as today"); continue; }
    await page.final();
    assert.ok(words(page.box()).includes(REASON[reason]), reason);
    assert.equal(page.$("pg-codex-note").textContent, REASON[reason]);
  }
});

test("AC-FINAL-NOTICE: a GitHub link shows only with an address the service sent", async () => {
  const bare = { ...PROGRESS, weeks: [week(1), week(2)] };
  const page = await open({ progress: bare, reviews: codex({ pulls: [] }) });
  await page.final();
  assert.deepEqual(page.buttons(), ["Check again"]);
  const known = await open({ reviews: codex({ pulls: [] }) });
  await known.final();
  assert.equal(known.box().querySelector("a").getAttribute("href"), REPO + "/pulls");
  const bad = await open({ progress: bare, reviews: codex({ pulls: [side(14)].map((p) => ({ ...p, url: "https://example.org/pull/14" })) }) });
  await bad.final();
  assert.equal(bad.box().querySelectorAll("a").length, 0);
});

test("AC-FINAL-NOTICE: pressing again, Not yet or Escape closes it, and focus goes back to the button", async () => {
  const page = await open({ reviews: codex({ pulls: [fin(16)] }) });
  const btn = page.$("pg-final");
  for (const close of [() => page.final(), () => page.click(page.q("#pg-final-box [data-no]")), async () => { btn.focus(); page.press("Escape", { target: btn }); await page.rest(); }]) {
    await page.final();
    assert.equal(page.box().hidden, false);
    await close();
    assert.equal(page.box().hidden, true);
    assert.equal(btn.getAttribute("aria-expanded"), "false");
    assert.ok(page.doc.activeElement === btn, "focus is back on the button");
  }
  assert.deepEqual(page.sent(), []);
});

test("AC-FINAL-ASK: only Ask for the final review sends, once however fast it's pressed", async () => {
  const hold = wait();
  const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: async (body, now) => { await hold.gate; now.reviews = codex({ finalUsed: true, final: { pr: body.pr, at: "2026-12-22T15:00:00Z" }, pulls: [fin(16)] }); return { ok: true }; } });
  await page.final();
  assert.deepEqual(page.sent(), [], "the first press sends nothing");
  const go = page.q("#pg-final-box [data-go]");
  await page.wait(1000);
  go.click(); go.click(); go.click();
  await page.rest();
  await page.final(); await page.final();
  const again = page.q("#pg-final-box [data-go]");
  assert.equal(again.textContent, "Asking…");
  await page.wait(1000);
  again.click();
  await page.rest();
  hold.free();
  await page.rest();
  assert.deepEqual(page.sent(), [16]);
  assert.equal(page.title(), "You asked for the final review of #16");
  assert.match(page.$("live").textContent, /^Asked\. Codex comments on pull request #16/);
  assert.equal(page.box().querySelectorAll("[data-go]").length, 0);
  await page.final(); await page.final();
  assert.equal(page.title(), "You've used this week's final review.");
  assert.deepEqual(page.sent(), [16]);
});

test("AC-FINAL-ASK: with several from dev into main, the one picked is the one sent", async () => {
  const page = await open({ reviews: codex({ pulls: [fin(16), fin(18)] }) });
  await page.final();
  const radios = page.box().querySelectorAll("input");
  assert.deepEqual(radios.map((r) => [r.value, r.checked]), [["18", true], ["16", false]]);
  page.box().dispatch("change", { target: radios[1] });
  assert.match(words(page.box()), /Codex comments on #16/);
  await page.ask();
  assert.deepEqual(page.sent(), [16]);
});

test("AC-FINAL-ASK: every refusal keeps its words and the review stays there to ask for", async () => {
  const { FAIL } = (await open()).window.FDE_CODEX_REVIEW._test;
  assert.equal(Object.keys(FAIL).length, 9);
  for (const error of Object.keys(FAIL)) {
    const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: () => ({ status: 409, body: { ok: false, error } }) });
    await page.final();
    await page.ask();
    if (error === "final_used") { assert.equal(page.title(), FAIL.final_used); assert.doesNotMatch(words(page.box()), /wasn't asked/); continue; }
    assert.equal(page.title(), "The final review of #16 wasn't asked for", error);
    assert.ok(words(page.box()).includes(FAIL[error]), error);
    assert.deepEqual(page.buttons(), ["Open #16 on GitHub", "Close"]);
  }
});

test("AC-FINAL-UNSURE: no answer is never called a failure; the page reads again and says what it knows", async () => {
  for (const lost of [() => { throw new Error("offline"); }, () => DOWN]) {
    const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: lost });
    await page.final();
    await page.ask();
    assert.equal(page.title(), "We can't tell if #16 got its final review");
    assert.doesNotMatch(words(page.box()), /didn't go through|wasn't asked/);
    assert.deepEqual(page.buttons(), ["Open #16 on GitHub", "Check again", "Close"], "no button that would send again");
    page.now.reviews = codex({ finalUsed: true, final: { pr: 16, at: "2026-12-22T15:00:00Z" }, pulls: [fin(16)] });
    await page.click(page.q("#pg-final-box [data-check]"));
    assert.equal(page.title(), "You've used this week's final review.");
    assert.deepEqual(page.sent(), [16], "checking sends nothing");
  }
  const landed = await open({ reviews: codex({ pulls: [fin(16)] }), send: (body, now) => { now.reviews = codex({ finalUsed: true, final: { pr: 16 }, pulls: [fin(16)] }); throw new Error("offline"); } });
  await landed.final();
  await landed.ask();
  assert.equal(landed.title(), "You asked for the final review of #16", "the fresh read shows it was asked for");
});

test("AC-FINAL-UNSURE: with no answer and no fresh read, it says so; the daily review does the same", async () => {
  const lose = (body, now) => { now.reviews = DOWN; throw new Error("offline"); };
  const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: lose });
  await page.final();
  await page.ask();
  assert.match(words(page.box()), /No answer came back, so we can't tell if the review was asked for\. Look at #16 on GitHub before you ask again\./);
  const daily = await open({ send: () => { throw new Error("offline"); } });
  await daily.click(daily.q('#pg-codex-list button[data-pr="4"]'));
  assert.match(daily.$("pg-codex-note").textContent, /^No answer came back, and #4 doesn't show as asked yet\./);
});

const asked = (kind, number, extra = {}) => (kind === "final" ? { finalUsed: true, final: { pr: number, at: "2026-12-22T15:00:00Z", ...extra } } : { usedToday: true, today: { pr: number } });
const lose = () => { throw new Error("offline"); };

test("AC-FINAL-ASK: a send button that has just been drawn does nothing for a second, by mouse, touch or key", async () => {
  const page = await open({ reviews: DOWN });
  await page.final();
  page.now.reviews = codex({ pulls: [fin(16)] });
  const again = page.q("#pg-final-box [data-check]");
  again.focus();
  await page.click(again);
  const go = page.q("#pg-final-box [data-go]");
  assert.equal(go.textContent, "Ask for the final review");
  assert.equal(go.disabled || go.hasAttribute("aria-disabled"), false, "it looks the same throughout");
  assert.ok(page.doc.activeElement === page.$("pg-final-h"), "a held key lands on the title, not on the send");
  await page.click(go);
  await page.wait(900);
  go.dispatch("pointerdown");
  await page.wait(200);
  await page.click(go);
  await page.wait(5000);
  assert.deepEqual(page.sent(), [], "a press that began in that second isn't kept for later");
  assert.equal(go.dispatch("keydown", { key: "Enter", repeat: true }).defaultPrevented, true, "a held Enter is one press");
  go.dispatch("pointerdown");
  await page.click(go);
  assert.deepEqual(page.sent(), [16]);
  const late = await open({ reviews: codex({ pulls: [fin(16)] }) });
  await late.final();
  await late.click(late.q("#pg-final-box [data-go]"));
  assert.deepEqual(late.sent(), [], "opening the notice draws it too");
});

test("AC-FINAL-ASK: a pull request that left the list is never swapped for another while the notice is open", async () => {
  const page = await open({ reviews: codex({ pulls: [pull(4), fin(16)] }) });
  await page.final();
  page.now.reviews = codex({ ...asked("daily", 4), pulls: [pull(4), fin(18)] });
  await page.daily(4);
  assert.match(words(page.box()), /#16 is no longer in the list of open pull requests/);
  assert.equal(page.box().querySelectorAll("[data-go]").length, 0, "nothing to send until they choose");
  const radio = page.box().querySelectorAll("input")[0];
  assert.deepEqual([radio.value, !!radio.checked], ["18", false]);
  page.box().dispatch("change", { target: radio });
  await page.ask();
  assert.deepEqual(page.sent(), [4, 18]);
  const empty = await open({ reviews: codex({ pulls: [pull(4), fin(16)] }) });
  await empty.final();
  empty.now.reviews = codex({ pulls: [pull(4)] });
  await empty.daily(4);
  assert.match(words(empty.box()), /#16 is no longer in the list of open pull requests/);
});

test("AC-FINAL-ASK: the choice can't change while it sends", async () => {
  const hold = wait();
  const page = await open({ reviews: codex({ pulls: [fin(16), fin(18)] }), send: () => hold.gate.then(() => ({ ok: true })) });
  const locked = () => page.box().querySelector("fieldset").disabled;
  await page.final();
  assert.equal(!!locked(), false);
  await page.ask();
  assert.equal(locked(), true);
  await page.final(); await page.final();
  assert.equal(locked(), true, "opened again while it sends");
  assert.equal(page.box().querySelectorAll("input").find((i) => i.checked).value, "18");
  hold.free();
  await page.rest();
  assert.equal(page.title(), "You asked for the final review of #18");
});

test("AC-FINAL-ASK: a daily and a final review at once each keep their own answer, and an older read changes nothing", async () => {
  const slow = wait(), post = wait();
  let read = 0;
  const page = await open({ send: async (body) => { if (body.pr === 4) await post.gate; return { ok: true }; },
    reviews: () => { read += 1; return codex({ pulls: [pull(4), pull(5), fin(16)] }); } });
  await page.daily(4);
  const row = () => page.doc.querySelectorAll("#pg-codex-list .cx-row")[0];
  await page.final();
  await page.ask();
  assert.match(words(row()), /Asking…$/, "the final review's own read doesn't bring the button back");
  row().querySelector("button").disabled = false;
  row().querySelector("button").click();
  await page.rest();
  assert.deepEqual(page.sent(), [4, 16], "the daily review goes out once");
  assert.ok(read >= 2);

  const late = await open({ reviews: codex({ pulls: [pull(4), fin(16)] }) });
  late.now.reviews = () => slow.gate.then(() => codex({ ...asked("daily", 4), pulls: [pull(4), fin(16)] }));
  await late.daily(4);
  await late.final();
  late.now.reviews = codex({ ...asked("daily", 4), ...asked("final", 16), pulls: [pull(4), fin(16)] });
  await late.ask();
  slow.free();
  await late.rest();
  assert.equal(words(late.$("pg-final-s")), "Final review asked for on #16 on Dec 22");
  await late.final(); await late.wait(1000); await late.final();
  assert.equal(late.title(), "You've used this week's final review.");
});

test("AC-FINAL-ASK: a send whose session ran out is sent again once with a fresh one", async () => {
  let n = 0;
  const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: () => ((n += 1) === 1 ? { status: 401, body: { ok: false } } : { ok: true }) });
  await page.final();
  await page.ask();
  assert.deepEqual(page.sent(), [16, 16]);
  assert.equal(page.title(), "You asked for the final review of #16");
});

test("AC-FINAL-ASK: focus goes to the result after a send, and stays where the learner went if they moved on", async () => {
  const page = await open({ reviews: codex({ pulls: [fin(16)] }) });
  await page.final();
  page.q("#pg-final-box [data-go]").focus();
  await page.ask();
  assert.ok(page.doc.activeElement === page.$("pg-final-h"));
  const away = await open({ reviews: codex({ pulls: [fin(16)] }) });
  await away.final();
  const other = away.$("pg-cloud-btn");
  other.focus();
  await away.ask();
  assert.ok(away.doc.activeElement === other);
});

test("AC-FINAL-NOTICE: opening it is announced, and Escape elsewhere on the page leaves it open", async () => {
  const page = await open({ reviews: codex({ pulls: [fin(16)] }) });
  await page.final();
  assert.equal(page.$("live").textContent, "Ask for the final review of #16?");
  const other = page.$("pg-cloud-btn");
  other.focus();
  page.press("Escape", { target: other });
  assert.equal(page.box().hidden, false);
});

test("AC-FINAL-NOTICE: a double-click or a held Enter opens it once", async () => {
  const page = await open(), btn = page.$("pg-final");
  btn.dispatch("click", { detail: 1 }); btn.dispatch("click", { detail: 2 });
  assert.equal(page.box().hidden, false);
  assert.equal(btn.dispatch("keydown", { key: "Enter", repeat: true }).defaultPrevented, true);
  assert.equal(btn.dispatch("keydown", { key: "Enter" }).defaultPrevented, false);
});

test("AC-FINAL-NOTICE: Check again reads at once, and opening reads again only after 30 seconds", async () => {
  for (const before of [codex(), codex({ pulls: [side(14)] })]) {
    const page = await open({ reviews: before }), reads = () => page.reads("/me/codex-review");
    page.now.reviews = codex({ pulls: [fin(16)] });
    await page.final();
    assert.equal(reads(), 1, "what is known shows at once");
    await page.click(page.q("#pg-final-box [data-check]"));
    assert.equal(reads(), 2);
    assert.equal(page.title(), "Ask for the final review of #16?");
  }
  const page = await open(), reads = () => page.reads("/me/codex-review");
  await page.wait(31000);
  assert.equal(reads(), 1, "nothing is read while it's shut");
  page.now.reviews = codex({ pulls: [fin(16)] });
  page.$("pg-final").click();
  assert.equal(page.title(), "You have no pull request from dev into main yet");
  await page.rest();
  assert.equal(page.title(), "Ask for the final review of #16?");
  assert.equal(page.$("live").textContent, "Ask for the final review of #16?");
  assert.equal(reads(), 2);
  await page.final(); await page.final();
  assert.equal(reads(), 2);
  page.now.reviews = DOWN;
  await page.final(); await page.wait(31000); await page.final();
  assert.equal(page.title(), "Ask for the final review of #16?", "a read that fails takes nothing away");
});

test("AC-FINAL-NOTICE: the steps say where each pull request goes, the learner's own fork included", async () => {
  const none = await open();
  await none.final();
  const steps = (page) => page.box().querySelectorAll("li").map(words);
  assert.equal(steps(none).length, 3);
  assert.match(steps(none).join(" "), /from your branch into dev.*base repository to your own fork.*from dev into main.*Final review again/);
  const skip = await open({ reviews: codex({ pulls: [side(14)] }) });
  await skip.final();
  assert.equal(steps(skip).length, 3);
  assert.match(steps(skip).join(" "), /#14.*from main to dev.*Merge #14 into dev.*from dev into main.*base repository to your own fork/);
});

test("AC-FINAL-NOTICE: this week's pull request already merged is said, with no drawing of a missing step", async () => {
  const merged = { ...PROGRESS, weeks: [PROGRESS.weeks[0], week(2, { pr: { number: 10, state: "merged", url: REPO + "/pull/10" } })] };
  const page = await open({ progress: merged });
  assert.equal(words(page.$("pg-pr-s")), "#10. Merged into main");
  await page.final();
  assert.equal(page.title(), "#10 is already in main");
  assert.match(words(page.box()), /still open/);
  assert.doesNotMatch(words(page.box()), /no pull request from dev into main/);
  assert.equal(page.box().querySelectorAll("svg").length, 0);
});

test("AC-FINAL-UNSURE: checked and still unused, the warning stays and the send says it's a second ask", async () => {
  const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: lose });
  await page.final();
  await page.ask();
  await page.click(page.q("#pg-final-box [data-check]"));
  const warned = () => { assert.match(words(page.box()), /asked for the final review of #16 earlier and no answer came back/); assert.equal(page.q("#pg-final-box [data-go]").textContent, "Ask again"); };
  warned();
  await page.final(); await page.wait(1000); await page.final();
  warned();
  assert.deepEqual(page.sent(), [16]);
});

test("AC-FINAL-UNSURE: a check that can't read doesn't say it doesn't show as asked, and offers no send", async () => {
  const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: lose });
  await page.final();
  await page.ask();
  page.now.reviews = DOWN;
  await page.click(page.q("#pg-final-box [data-check]"));
  assert.match(words(page.box()), /can't tell if the review was asked for/);
  assert.equal(page.box().querySelectorAll("[data-go]").length, 0);
});

test("AC-FINAL-UNSURE: asked in another tab or by the trainer reads as used, never as not asked for", async () => {
  for (const [number, byTrainer, text] of [[16, false, /asked for on #16 on Dec 22/], [18, false, /asked for on #18 on Dec 22/], [16, true, /Your trainer asked for it on #16/]]) {
    for (const fresh of [true, false]) {
      const done = asked("final", number, { byTrainer });
      const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: (body, now) => { now.reviews = fresh ? codex({ ...done, pulls: [fin(16)] }) : DOWN; return { status: 409, body: { ok: false, error: "final_used", final: done.final } }; } });
      await page.final();
      await page.ask();
      assert.equal(page.title(), "You've used this week's final review.");
      assert.match(words(page.box()), text);
    }
  }
});

test("AC-FINAL-UNSURE: the result stays on screen when the read after it is refused", async () => {
  for (const status of [401, 404]) {
    for (const [send, title] of [[() => ({ ok: true }), "You asked for the final review of #16"], [lose, "We can't tell if #16 got its final review"]]) {
      const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: (body, now) => { now.reviews = { status, body: { ok: false } }; return send(); } });
      await page.final();
      await page.ask();
      assert.ok(page.shown(page.box()));
      assert.equal(page.title(), title);
      assert.ok(page.shown(page.$("pg-final")));
    }
  }
});

test("AC-FINAL-UNSURE: any later read settles it, and only by its own kind of review", async () => {
  const settle = async (after) => {
    const page = await open({ reviews: codex({ pulls: [pull(4), fin(16)] }), send: (body) => (body.pr === 16 ? lose() : { ok: true }) });
    await page.final();
    await page.ask();
    page.now.reviews = codex({ pulls: [pull(4), fin(16)], ...after });
    await page.daily(4);
    return page;
  };
  const known = await settle({ ...asked("daily", 4), ...asked("final", 16) });
  assert.equal(words(known.$("pg-final-s")), "Final review asked for on #16 on Dec 22");
  assert.doesNotMatch(words(known.box()), /can't tell/);
  const other = await settle(asked("daily", 16));
  assert.equal(other.title(), "We can't tell if #16 got its final review", "a daily review of #16 is no proof");
});

test("AC-FINAL-UNSURE: shut while it sends, the row says how it ended", async () => {
  for (const [send, text] of [[() => ({ status: 409, body: { ok: false, error: "pr_not_open" } }), "The final review of #16 wasn't asked for"], [lose, "We can't tell if #16 got its final review"], [() => ({ ok: true }), "Final review asked for on #16 on Dec 22"]]) {
    const hold = wait();
    const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: () => hold.gate.then(send) });
    await page.final();
    await page.ask();
    await page.final();
    assert.equal(words(page.$("pg-final-s")), "Asking for the final review of #16…");
    hold.free();
    await page.rest();
    assert.equal(words(page.$("pg-final-s")), text);
  }
});

test("AC-FINAL-UNSURE: a lost daily review's warning is on screen even when nothing can be read after it", async () => {
  const page = await open({ send: (body, now) => { now.reviews = DOWN; return lose(); } });
  await page.daily(4);
  assert.ok(page.shown(page.$("pg-codex-note")));
  assert.match(words(page.$("pg-codex-note")), /^No answer came back, so we can't tell if the review was asked for\. Look at #4/);
  const again = page.q('#pg-codex-list button[data-pr="4"]');
  if (again) await page.click(again);
  assert.deepEqual(page.sent(), [4], "the second half of a double-click doesn't ask again");
});

test("AC-PROG-LOAD: a fork the service couldn't read is never no pull request, and missing counts are never zero", async () => {
  const progress = { ...PROGRESS, week: 3, forks: [{ client: "juniper", read: false }], weeks: [week(1), week(2), week(3, { tickets: { total: null, done: null } })] };
  const page = await open({ progress });
  assert.equal(words(page.$("pg-pr-s")), "Your fork couldn't be read just now");
  assert.equal(page.$("pg-pr-s").hasAttribute("data-plain"), false, "and the row says so");
  assert.equal(words(page.$("pg-tix-s")), "Couldn't be loaded just now");
  assert.deepEqual(page.doc.querySelectorAll("#pg-tiles dt").map(words), ["AI requests"], "a total only shows where its own fact came through");
  assert.equal(words(page.$("pg-note-t")), "Part of your record couldn't be loaded just now.");
  assert.ok(page.shown(page.$("pg-retry")));
  const read = await open({ progress: { ...progress, forks: [{ client: "juniper", read: true }] } });
  assert.equal(words(read.$("pg-pr-s")), "One a week, dev into main");
  const unlinked = await open({ progress: { ...PROGRESS, week: 1, forks: [], weeks: [week(1)] } });
  assert.equal(words(unlinked.$("pg-pr-s")), "One a week, dev into main", "no fork linked yet isn't a failed read");
});

test("AC-PROG-LOAD: the note says only what failed", async () => {
  const record = await open({ progress: DOWN });
  assert.doesNotMatch(words(record.$("pg-note")), /only what's saved/);
  assert.ok(record.shown(record.$("pg-retry")));
  const report = await open({ report: DOWN });
  assert.match(words(report.$("pg-note")), /^Your weekly report couldn't be loaded just now\./);
  assert.doesNotMatch(words(report.$("pg-note")), /record/);
  report.now.report = REPORT;
  await report.click(report.$("pg-retry"));
  assert.equal(report.$("pg-note").hidden, true);
  assert.deepEqual(report.doc.querySelectorAll("#pg-focus li").map(words), ["Retries"]);
});

test("AC-PROG-LOAD: a report already on the page stays when a later read of it fails, with Try again", async () => {
  const page = await open();
  page.now.report = DOWN;
  page.doc.dispatch("fde-cloud-saved", {});
  await page.rest();
  assert.ok(page.shown(page.$("pg-report")));
  assert.deepEqual(page.doc.querySelectorAll("#pg-focus li").map(words), ["Retries"]);
  assert.ok(page.shown(page.$("pg-retry")));
  page.now.report = { ok: true, report: null };
  await page.click(page.$("pg-retry"));
  assert.equal(page.$("pg-report").hidden, true, "an answer that there is none does take it away");
});

test("AC-PROG-LOAD: an answer with no weeks is not a loaded record, and gives no false reason", async () => {
  const page = await open({ progress: { ok: true, week: 3, cloud: "aws" } });
  assert.ok(page.shown(page.$("pg-retry")));
  assert.doesNotMatch(words(page.$("pg-ai")), /isn't measured/);
  assert.equal(words(page.$("pg-cloud")), "AWS", "what did arrive is used");
  page.now.progress = PROGRESS;
  await page.click(page.$("pg-retry"));
  assert.equal(words(page.$("pg-tix-s")), "1 of 3 signed off, 2 sent back");
  assert.equal(page.$("pg-note").hidden, true);
  const unmetered = await open({ progress: { ...PROGRESS, ai: { metered: false } } });
  assert.match(words(unmetered.$("pg-ai")), /isn't measured on this sign-in/);
});

test("AC-PROG-LOAD: Try again speaks only once the newest read is in, and an older read never wins", async () => {
  const page = await open({ progress: DOWN }), older = wait(), newer = wait();
  page.now.progress = () => older.gate.then(() => DOWN);
  page.$("pg-retry").click();
  await page.rest();
  page.now.progress = () => newer.gate.then(() => PROGRESS);
  page.doc.dispatch("fde-cloud-saved", {});
  await page.rest();
  older.free();
  await page.rest();
  assert.equal(page.$("live").textContent, "", "nothing is known yet");
  newer.free();
  await page.rest();
  assert.equal(page.$("live").textContent, "Your progress is loaded.");
  const late = await open(), slow = wait();
  late.now.progress = () => slow.gate.then(() => ({ ...PROGRESS, weeks: [week(1), week(2, { tickets: { total: 9, done: 0 } })] }));
  late.doc.dispatch("fde-cloud-saved", {});
  await late.rest();
  late.now.progress = PROGRESS;
  late.doc.dispatch("fde-cloud-saved", {});
  await late.rest();
  slow.free();
  await late.rest();
  assert.equal(words(late.$("pg-tix-s")), "1 of 3 signed off, 2 sent back");
});

test("AC-PROG-PAGE: a due date shows once the cohort is known, and not for work already merged or after Week 10", async () => {
  const known = async (progress) => {
    const page = await open({ progress });
    page.before = page.main();
    page.window.FDE_COHORT = "2480";
    page.doc.dispatch("fde-cohort", {});
    return page;
  };
  const page = await known(PROGRESS);
  assert.doesNotMatch(page.before, /\bDue (Mon|Tue|Wed|Thu|Fri)|noon/, "no guess before that");
  assert.equal(words(page.$("pg-due")), "Due Thu 12/24, noon");
  const merged = await known({ ...PROGRESS, weeks: [week(1), week(2, { pr: { number: 10, state: "merged", url: REPO + "/pull/10" } })] });
  assert.doesNotMatch(merged.main(), /noon/);
  const over = await known({ ...PROGRESS, week: 11, weeks: [week(10, { tickets: { total: 3, done: 3 } })] });
  assert.doesNotMatch(over.main(), /noon|This week with|Due /);
  assert.equal(words(over.$("pg-week-h")), "Week 10 with Juniper Vale");
});

test("AC-PROG-KEEP: Escape shuts the days finished and gives focus back to them", async () => {
  const page = await open(), fold = page.$("pg-sections");
  fold.open = true;
  fold.querySelector("summary").dispatch("keydown", { key: "Escape" });
  assert.equal(fold.open, false);
  assert.ok(page.doc.activeElement === fold.querySelector("summary"));
});

test("AC-FINAL-UNSURE: a second ask that is refused doesn't make the first one never asked for", async () => {
  let n = 0;
  const page = await open({ reviews: codex({ pulls: [fin(16)] }), send: () => ((n += 1) === 1 ? lose() : { status: 429, body: { ok: false, error: "rate_limited" } }) });
  await page.final();
  await page.ask();
  await page.click(page.q("#pg-final-box [data-check]"));
  await page.ask();
  assert.equal(page.title(), "This time the final review of #16 wasn't asked for");
  assert.match(words(page.box()), /GitHub is busy.*asked for the final review of #16 earlier and no answer came back/);
  await page.final(); await page.final();
  assert.equal(page.q("#pg-final-box [data-go]").textContent, "Ask again", "the warning is still there");
});

// AC-SPEED: these fail when a page waits for the service before it shows what it already has.
test("AC-SPEED-PROGRESS: a page seen before shows its content with the service silent, then the new answer; a failed read says so", async () => {
  const kept = { "/me/progress": { at: 1, body: PROGRESS }, "/me/report": { at: 1, body: REPORT } }, slow = wait();
  const page = await open({ kept, progress: () => slow.gate.then(() => ({ ...PROGRESS, ai: { ...PROGRESS.ai, today: { usd: 0.4, n: 40 } } })) });
  assert.ok(page.shown(page.$("pg-body")));
  assert.match(page.main(), /Add jitter/);
  const before = page.main();
  slow.free(); await page.rest();
  assert.notEqual(page.main(), before);

  const down = await open({ kept, progress: DOWN });
  assert.ok(down.shown(down.$("pg-body")));
  assert.match(down.main(), /couldn't be loaded just now\. This is how it looked when you last opened it/);
});
