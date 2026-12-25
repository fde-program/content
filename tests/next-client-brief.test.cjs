"use strict";
// The Requirements tab of the client workspace: the week's dates, Week 1's setup steps and the fork link box, on the real
// page scripts with the service stubbed. Synthetic names only; nothing here leaves the process.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["open-weeks.js", "auth.js", "cohort-days.js", "client-lead-data.js", "client-layout.js", "fork-link.js", "codex-review.js", "client-lead.js"];
const SIGNED_IN = 'window.FDE_getIdentity = function () { return JSON.parse(window.localStorage.getItem("fde_identity")); };';
const at = (month, day, hour = 10) => new Date(2026, month - 1, day, hour).getTime();
const STARTER = "fde-pc-insurance-modernization";
const MINE = "fde-program/AB-" + STARTER;
const KEY = "fde-lead:setup-v1";
const idOf = (s) => [...s].reduce((n, c) => ((n << 5) + n + c.charCodeAt(0)) >>> 0, 5381).toString(36);
const ticks = (...steps) => ({ [KEY]: JSON.stringify({ [idOf("SYNTHETIC")]: Object.fromEntries(steps.map((s) => [s, true])) }) });
const state = (extra = {}) => ({ ok: true, week: 1, paused: false, fork: null, client: { repo: STARTER }, lead: { name: "Agnes Holt", title: "Claims operations lead" }, messages: [], tasks: [], signoffs: [], tickets: [], limits: { chatCap: 40, chatToday: 0 }, ...extra });
const answered = (reason) => ({ ok: true, fork: { repo: MINE, readable: !reason, reason: reason || null } });

async function open({ hash = "#requirements", now = at(12, 9), role = "learner", identity, leads = () => state(), fork = () => answered(), stored, cohort = "2480" } = {}) {
  const page = await openPage("next/client-lead.html", {
    run: RUN, identity: identity === undefined ? { role, name: "Avery Example", code: "SYNTHETIC" } : identity, hash, now, width: 1280, stored, files: { "auth.js": SIGNED_IN },
    answer: (path) => {
      const route = path.split("?")[0];
      if (route === "/leads/state") return leads();
      if (route === "/leads/fork") return fork();
      if (route === "/leads/unread") return { ok: true, chat: 0, email: 0 };
      if (route === "/me/class-link") return cohort === null ? { status: 500, body: {} } : { ok: true, cohort };
      return { ok: true };
    },
  });
  const settle = async () => { for (let i = 0; i < 6; i++) await page.settle(); };
  await settle();
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.click = async (node) => { assert.ok(node, "there is something to press"); node.click(); await settle(); };
  page.type = (box, value) => { box.value = value; box.dispatchEvent({ type: "input", bubbles: true }); };
  page.submit = async (box) => { box.closest("form").dispatchEvent({ type: "submit", bubbles: true, preventDefault() {} }); await settle(); };
  page.posts = () => page.requests.filter((r) => r.init.method === "POST" && r.url.includes("/leads/")).map((r) => [r.url.replace(/^.*(?=\/leads)/, ""), JSON.parse(r.init.body)]);
  page.saved = (key) => JSON.parse(page.window.localStorage.getItem(key));
  // what stands in front: the steps, the requirements or the grey placeholder
  page.front = () => {
    const wait = page.$(".cl-req-wait"), week = page.$$(".cl-week").filter((w) => !w.hidden)[0];
    if (wait && !wait.hidden) return "wait";
    return page.$(".cl-brief", week) && week.querySelector(".cl-brief").hidden ? "steps" : "brief";
  };
  page.step = () => page.$$(".cs-step").filter((s) => !s.hidden).map((s) => s.getAttribute("data-setup-step")).join();
  page.settleAll = settle;
  return page;
}
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const dates = (page, week) => page.$$("#cl-w" + week + " .cl-dates li").map((li) => [words(li.querySelector(".cl-dates-d")), words(li.querySelector("b"))]);
const linkedState = () => state({ fork: { repo: MINE } });

test("AC-BRIEF-DATES: Week 1 lists six dates once, with the pull request marked as the next one", async () => {
  const page = await open({ leads: linkedState });
  assert.deepEqual(dates(page, 1), [
    ["Mon, Dec 7", "Read the ask, then plan and break it down"], ["Tue, Dec 8", "Email your user stories and tickets to your lead"],
    ["Wed and Thu", "Build on a branch in your fork"], ["Fri, Dec 11, noon", "Open your pull request into main"],
    ["Fri, about 2 PM", "Push your fixes for what Codex found"], ["Mon, Dec 14, 10:30 AM", "Demo that pull request to your client"]]);
  assert.deepEqual(page.$$("#cl-w1 .cl-dates [aria-current]").map((li) => li.getAttribute("data-step")), ["due"]);
  assert.equal(words(page.$("#cl-w1-del")), "Deliver by Friday noon");
});

test("AC-BRIEF-DATES: a holiday week moves the dates and the Deliver heading, and other cohorts keep the usual days", async () => {
  const holiday = { hash: "#requirements", now: at(12, 22), leads: () => state({ week: 3, fork: { repo: MINE } }) };
  const page = await open(holiday);
  assert.deepEqual(dates(page, 3).map((d) => d[0]), ["Mon, Dec 21", "Mon, Dec 21", "Thu, Dec 24, noon"]);
  assert.equal(words(page.$("#cl-w3-del")), "Deliver by Thursday noon");
  const usual = await open({ ...holiday, cohort: "9999" });
  assert.deepEqual(dates(usual, 3).map((d) => d[0]), ["Mon, Dec 21", "Tue, Dec 22", "Fri, Dec 25, noon"]);
  assert.equal(words(usual.$("#cl-w3-del")), "Deliver by Friday noon");
});

test("AC-BRIEF-DATES: the list gives the same tickets and pull request days as the notes beside the chat", async () => {
  for (const [week, now] of [[1, at(12, 9)], [3, at(12, 22)]]) {
    const page = await open({ now, leads: () => state({ week, fork: { repo: MINE } }) });
    const notes = words(page.$(".sim-dl"));
    const [, tickets, ...rest] = dates(page, week).map((d) => d[0]);
    const due = rest.find((d) => /noon/.test(d));
    for (const day of [tickets, due]) {
      const [name, , date] = /^(\w+), (\w+) (\d+)/.exec(day).slice(1);
      assert.match(notes, new RegExp(name + " 12/" + date), "week " + week + ": " + day + " in " + notes);
    }
  }
});

test("AC-BRIEF-DATES: no day is named until the learner's cohort is known", async () => {
  let give; const page = await open({ role: "trainer", now: at(12, 9), leads: () => new Promise((r) => { give = r; }), cohort: null });
  assert.equal(page.front(), "brief");
  const shown = page.$$(".cl-week").filter((w) => !w.hidden)[0].getAttribute("data-week");
  assert.deepEqual(dates(page, shown).map((d) => d[0]), ["", "", ""]);
  assert.equal(words(page.$("#cl-w" + shown + "-del")), "Deliver");
  give(state()); await page.settleAll();
  assert.equal(words(page.$("#cl-w1-del")), "Deliver by Friday noon");
});

test("AC-BRIEF-DATES: To do, Doing and Done keep their saved place, and a question still drops into the chat", async () => {
  const page = await open({ now: at(12, 22), leads: () => state({ week: 3, fork: { repo: MINE } }), stored: { "fde-lead:check-v1": JSON.stringify({ 2: { 0: "done" }, 3: { 1: "doing" } }) } });
  const ticks = page.$$("#cl-w3 .cl-check li");
  assert.deepEqual(ticks.map((li) => li.getAttribute("data-st") || "todo").slice(0, 2), ["todo", "doing"]);
  await page.click(ticks[0].querySelector(".cl-st"));
  const kept = page.saved("fde-lead:check-v1");
  assert.deepEqual([kept[2], kept[3]], [{ 0: "done" }, { 0: "doing", 1: "doing" }]);
  const question = page.$("#cl-w3 .cl-digq");
  await page.click(question);
  assert.equal(page.$("#cl-p-work").hidden, false);
  assert.ok(page.$("#sim-in").value.includes(words(question).slice(0, 30)));
  assert.deepEqual(page.posts().filter(([path]) => path === "/leads/chat"), [], "nothing is sent");
});

test("AC-BRIEF-SETUP: a Week 1 learner with no fork linked sees the first step in front of the requirements", async () => {
  const page = await open();
  assert.equal(page.front(), "steps");
  assert.equal(page.step(), "fork");
  assert.match(words(page.$("#cs-h")), /requirements open once your fork is linked/);
  assert.deepEqual(page.$$(".cs-nav-b").map((b) => b.hasAttribute("disabled")), [false, true, true, true]);
  assert.equal(page.$("#cl-fork").closest("#cl-p-req"), null, "the fork prompt stays on the Workspace tab");
});

const NOT_IN_FRONT = [
  ["a fork is linked", { leads: linkedState }],
  ["the learner is in Week 2 and looks at Week 1", { hash: "#requirements", now: at(12, 15), leads: () => state({ week: 2 }), look: 1 }],
  ["the learner is in Week 2", { now: at(12, 15), leads: () => state({ week: 2 }) }],
  ["it is a trainer", { role: "trainer" }], ["it is an admin", { role: "admin" }], ["it is QC", { role: "qc" }], ["it is a role this page doesn't know", { role: "tester" }],
  ["nobody is signed in", { identity: null }],
  ["the state can't be read", { leads: () => ({ status: 500, body: { ok: false } }) }],
  ["the client lead is closed", { leads: () => ({ status: 503, body: { ok: false } }) }],
];
for (const [when, how] of NOT_IN_FRONT) {
  test("AC-BRIEF-SETUP: the requirements show at once when " + when, async () => {
    const { look, ...options } = how;
    const page = await open(options);
    if (look) { await page.click(page.$("#cl-switch")); await page.click(page.$('#cl-menu [data-week="' + look + '"]')); }
    assert.equal(page.front(), "brief");
  });
}

test("AC-BRIEF-SETUP: while the answer is on its way neither shows, then the right one does", async () => {
  for (const [body, after] of [[state(), "steps"], [linkedState(), "brief"]]) {
    let give; const page = await open({ leads: () => new Promise((r) => { give = r; }) });
    assert.equal(page.front(), "wait");
    assert.equal(page.$$(".cl-week").every((w) => w.hidden), true);
    give(body); await page.settleAll();
    assert.equal(page.front(), after);
  }
});

test("AC-BRIEF-SETUP: an answer that never comes opens the requirements, and a late one doesn't take them away", async () => {
  let give; const page = await open({ leads: () => new Promise((r) => { give = r; }) });
  page.doc.dispatchEvent({ type: "fde-work-known", detail: { week: 1 } });
  assert.equal(page.front(), "wait");
  await page.wait(5100);
  assert.equal(page.front(), "brief");
  give(state()); await page.settleAll();
  assert.equal(page.front(), "brief");
});

test("AC-BRIEF-SETUP: a slow answer names no week until the learner's own is known, and the picker still works", async () => {
  let give; const slow = { leads: () => new Promise((r) => { give = r; }) };
  const page = await open(slow);
  await page.wait(5100);
  assert.equal(page.front(), "wait");
  assert.equal(words(page.$("#cl-sw-w")), "Choose a week");
  give(state()); await page.settleAll();
  assert.equal(page.front(), "steps");
  const picks = await open(slow);
  await picks.wait(5100);
  await picks.click(picks.$("#cl-switch"));
  const newest = picks.$$("#cl-menu button").filter((b) => /Week 4/.test(b.textContent))[0];
  await picks.click(newest);
  assert.equal(picks.front(), "brief");
  assert.match(words(picks.$("#cl-sw-w")), /^Week 4,/);
});

test("AC-BRIEF-SETUP: another learner on the same browser starts at the first step, and the first keeps their place", async () => {
  const page = await open({ stored: ticks("fork", "run"), identity: { role: "learner", name: "Rowan Sample", code: "SYNTHETIC-2" } });
  assert.equal(page.step(), "fork");
  await page.click(page.$('[data-said="fork"]'));
  assert.deepEqual(page.saved(KEY), { [idOf("SYNTHETIC")]: { fork: true, run: true }, [idOf("SYNTHETIC-2")]: { fork: true } });
});

test("AC-BRIEF-DATES: a week whose demo has passed marks no date", async () => {
  const page = await open({ now: at(12, 16), leads: () => state({ week: 2, fork: { repo: MINE } }), hash: "#requirements" });
  page.doc.dispatchEvent({ type: "fde-work-known", detail: { week: 2 } });
  assert.equal(page.$$('#cl-w2 .cl-dates [aria-current="step"]').length, 1);
  await page.click(page.$("#cl-switch"));
  await page.click(page.$$("#cl-menu button").filter((b) => /Week 1/.test(b.textContent))[0]);
  assert.equal(page.$$('#cl-w1 .cl-dates [aria-current="step"]').length, 0);
});

test("AC-BRIEF-FORK: while linking is closed the pop-up keeps saying so, whatever is typed or pressed", async () => {
  const page = await open({ leads: () => ({ status: 503, body: { error: "leads_disabled" } }) });
  await page.window.FDE_FORK.open(); await page.settleAll();
  const box = page.$("#fk-url"), said = page.$("#fk-dialog .fk-state");
  page.type(box, "fde-program/" + STARTER);
  assert.notEqual(page.$("#fk-line").getAttribute("data-tone"), "ok");
  await page.submit(box);
  assert.equal(said.hidden, false);
  assert.match(words(said), /^Not open yet/);
  assert.deepEqual(page.posts(), []);
});

test("AC-BRIEF-SETUP: the learner's word moves the steps on, is kept on this device only, and can be looked at again", async () => {
  const page = await open();
  await page.click(page.$('[data-said="fork"]'));
  assert.equal(page.step(), "run");
  assert.equal(page.doc.activeElement.id, "cs-run-h");
  assert.match(words(page.$('[data-open-step="fork"]')), /You said it’s done/);
  assert.deepEqual(page.saved(KEY), { [idOf("SYNTHETIC")]: { fork: true } });
  await page.click(page.$('[data-open-step="fork"]'));
  assert.equal(page.step(), "fork", "a finished step opens again");
  assert.deepEqual(page.posts(), [], "nothing goes to the service");
  const back = await open({ stored: ticks("fork", "run", "rules") });
  assert.equal(back.step(), "link");
  assert.equal(back.front(), "steps", "three words of their own don't open the requirements");
});

test("AC-BRIEF-SETUP: Read the requirements anyway opens them for this visit and saves nothing", async () => {
  const page = await open();
  await page.click(page.$("[data-read-anyway]"));
  assert.equal(page.front(), "brief");
  assert.equal(page.doc.activeElement.id, "cl-w1-h");
  await page.click(page.$("#cl-t-work")); await page.click(page.$("#cl-t-req"));
  assert.equal(page.front(), "brief");
  assert.equal(page.window.localStorage.getItem(KEY), null);
  assert.equal((await open()).front(), "steps", "the next visit asks again");
});

const READY = ticks("fork", "run", "rules");
test("AC-BRIEF-SETUP: linking the fork opens the requirements in place and moves focus to their heading", async () => {
  const page = await open({ stored: READY });
  page.type(page.$("#cs-url"), "https://github.com/" + MINE);
  await page.submit(page.$("#cs-url"));
  assert.deepEqual(page.posts(), [["/leads/fork", { fork: MINE }]]);
  assert.equal(page.front(), "brief");
  assert.equal(page.doc.activeElement.id, "cl-w1-h");
});

const ANSWERS = [
  ["not found", () => answered("not_found"), "not_found"], ["not a fork of the starter", () => answered("not_a_fork"), "not_a_fork"],
  ["private", () => answered("private"), "private"], ["GitHub's limit", () => answered("rate_limited"), "rate_limited"], ["a reason this page doesn't know", () => answered("something_new"), null],
  ["signed out", () => ({ status: 401, body: {} }), "unsigned"], ["closed", () => ({ status: 503, body: { error: "leads_disabled" } }), "closed"], ["an error", () => ({ status: 500, body: {} }), "error"],
];
for (const [name, fork, key] of ANSWERS) {
  test("AC-BRIEF-FORK: the answer " + name + " is said beside the box and leaves the steps up", async () => {
    const page = await open({ stored: READY, fork });
    page.type(page.$("#cs-url"), MINE);
    await page.submit(page.$("#cs-url"));
    const said = page.$(".cs-link .fk-state");
    assert.equal(said.hidden, false);
    if (key) assert.equal(said.getAttribute("data-state"), key);
    assert.ok(words(said).length > 20);
    await page.wait(31000);
    assert.equal(page.front(), "steps", "still up after the page redraws itself");
    assert.equal(page.$("#cs-url").value, MINE, "what they typed stays");
  });
}

test("AC-BRIEF-FORK: a link the service can't read keeps the box marked wrong", async () => {
  const page = await open({ stored: READY, fork: () => ({ status: 400, body: {} }) });
  page.type(page.$("#cs-url"), MINE);
  await page.submit(page.$("#cs-url"));
  assert.match(words(page.$("#cs-line")), /couldn't read that as a fork in fde-program/);
  assert.equal(page.$("#cs-url").getAttribute("aria-invalid"), "true");
});

test("AC-BRIEF-FORK: the line says what is right or wrong as the link is typed, and typing sends nothing", async () => {
  const page = await open({ stored: READY });
  const box = page.$("#cs-url"), line = page.$("#cs-line"), before = page.requests.length;
  const says = (typed) => { page.type(box, typed); return [line.getAttribute("data-tone"), words(line), box.getAttribute("aria-invalid")]; };
  assert.deepEqual(says(""), ["", "Looks like github.com/fde-program/AB-" + STARTER, null]);
  assert.deepEqual(says("https://github.com/"), ["", "Looks like github.com/fde-program/AB-" + STARTER, null], "half a link is not wrong yet");
  assert.deepEqual(says("https://github.com/example/AB-" + STARTER), ["bad", "This one belongs to example. Your fork should be in fde-program.", "true"]);
  assert.match(says("https://github.com/fde-program/" + STARTER)[1], /starter repository itself/);
  assert.deepEqual(says("https://github.com/" + MINE + "/tree/dev"), ["ok", "AB-" + STARTER + ", in fde-program", null]);
  assert.equal(page.requests.length, before);
  says("https://github.com/example/x"); await page.submit(box);
  assert.deepEqual(page.posts(), [], "a wrong link is never sent");
});

test("AC-BRIEF-FORK: opening the pop-up on a fork already saved says it is saved but not checked", async () => {
  const page = await open({ leads: linkedState });
  await page.window.FDE_FORK.open(); await page.settleAll();
  assert.equal(page.$("#fk-url").value, MINE);
  assert.equal(page.$("#fk-dialog .fk-state").getAttribute("data-state"), "saved");
  assert.match(words(page.$("#fk-dialog .fk-state")), /saved as your fork\. Press Link fork to check it on GitHub/);
});

test("AC-BRIEF-SETUP: without the script the requirements are open and the setup steps are folded under them", async () => {
  const page = await openPage("next/client-lead.html", { run: [] });
  const week = page.doc.querySelector("#cl-w1");
  assert.equal(week.querySelector(".cl-brief").hidden, false);
  const steps = week.querySelector("details.cl-setup");
  assert.equal(steps.hasAttribute("open"), false);
  assert.equal(steps.querySelectorAll(".cs-step").length, 4);
  assert.deepEqual(page.doc.querySelectorAll("#cl-w1 .cl-dates-d").map(words), ["Monday", "Tuesday", "Wednesday and Thursday", "Friday, noon", "Friday, about 2 PM", "Monday, 10:30 AM"]);
});
