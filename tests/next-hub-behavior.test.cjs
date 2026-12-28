"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const SCRIPTS = ["data.js", "pages.js", "shell.js", "learner.js", "open-weeks.js", "topnav.js", "cohort-days.js", "hub-core.js", "hub.js"];
const WEDNESDAY = new Date(2026, 11, 9, 10).getTime();
const LEARNER = { name: "Avery Quinn", role: "learner" };
const DAYS = [1, 2, 3, 4, 5];

const openHub = (options) => openPage("next/index.html", { run: SCRIPTS, now: WEDNESDAY, ...options });
const progress = (days, lesson = {}) => ({ "fde-d:v1": JSON.stringify({ days, lesson }) });
const dayId = (week, day) => `w${String(week).padStart(2, "0")}d${day}`;
const text = (hub, selector) => hub.doc.querySelector(selector).textContent.replace(/\s+/g, " ").trim();
const dayLinks = (hub, week) => hub.doc.querySelectorAll(`#week-${week} a.day-link`).map((link) => link.href);
const shownWeeks = (hub) => hub.doc.querySelectorAll("#wk-panels .wk-sec").filter((panel) => !panel.hidden).map((panel) => panel.id);
const selectedTabs = (hub) => hub.doc.querySelectorAll('#wk-tabs [aria-selected="true"]').map((tab) => tab.id);
const nextButton = (hub) => { const link = hub.doc.getElementById("hub-continue"); return [link.textContent, link.href]; };

test("an open week links its five days, and a closed week says it opens soon and links nothing", async () => {
  const hub = await openHub();
  const open = hub.window.FDE_OPEN_WEEKS;
  assert.ok(open.includes(1));
  assert.equal(hub.window.WEEKS.length, 10);
  for (const { w: week, days } of hub.window.WEEKS) {
    const panel = text(hub, `#week-${week}`);
    for (const day of days) assert.ok(panel.includes(day.t), `Week ${week} lists "${day.t}"`);
    if (open.includes(week)) {
      assert.deepEqual(dayLinks(hub, week), DAYS.map((day) => `${dayId(week, day)}.html`));
      assert.doesNotMatch(text(hub, `#tab-w${week}`), /opens soon/i);
    } else {
      assert.deepEqual(dayLinks(hub, week), [], `Week ${week} is closed`);
      assert.match(panel, /This week opens soon/);
      assert.match(text(hub, `#tab-w${week}`), /opens soon/i);
    }
  }
});

test("a trainer can open the days of a closed week that already has pages", async () => {
  const hub = await openHub({ identity: { name: "Trainer Test", role: "trainer" } });
  const pages = hub.window.PAGES.map((page) => page.file);
  for (const { w: week } of hub.window.WEEKS) {
    const written = DAYS.map((day) => `${dayId(week, day)}.html`).filter((file) => pages.includes(file));
    assert.deepEqual(dayLinks(hub, week), written, `Week ${week}`);
  }
});

test("a new learner starts on Day 1, with Week 1 showing", async () => {
  const hub = await openHub();
  const [label, href] = nextButton(hub);
  assert.match(label, /day 1$/);
  assert.equal(href, "w01d1.html");
  assert.deepEqual(shownWeeks(hub), ["week-1"]);
  assert.deepEqual(selectedTabs(hub), ["tab-w1"]);
});

test("the button moves to the first unfinished day; a day at 80% counts as finished", async () => {
  const hub = await openHub({ stored: progress({ w01d1: "in-progress", w01d2: "in-progress" }, { w01d1: { pct: 80 }, w01d2: { pct: 45 } }) });
  assert.deepEqual(nextButton(hub), ["Resume day 2", "w01d2.html"]);
  assert.match(text(hub, "#today-line"), /^Day 2, 45% through /);
  assert.equal(text(hub, "#today-sub"), `About ${Math.round(hub.window.HUB_CORE.w01d2.req * 0.55)} min left.`);
  assert.match(text(hub, "#w01d1"), /Done/);
  assert.match(text(hub, "#w01d2"), /45% through/);
  assert.match(text(hub, "#w01d3"), /Not started/);
  assert.match(text(hub, "#tab-w1"), /1 of 5 days done, this week$/);
  assert.deepEqual(hub.doc.querySelectorAll('[aria-current="step"]').map((link) => link.href), ["w01d2.html"]);
});

test("a finished week hands over to the next one", async () => {
  const hub = await openHub({ stored: progress(Object.fromEntries(DAYS.map((day) => [dayId(1, day), "done"]))) });
  assert.deepEqual(nextButton(hub), ["Start day 6", "w02d1.html"]);
  assert.deepEqual(shownWeeks(hub), ["week-2"]);
  assert.match(text(hub, "#tab-w1"), /5 of 5 days done$/);
});

test("AC-MIN-HOME: Home shows the source's required minutes for every day of Weeks 2 to 5", async () => {
  const { readFileSync } = require("node:fs"), { join } = require("node:path");
  const said = (id) => /~(\d+) min required/.exec(readFileSync(join(__dirname, "..", "weeks", id.slice(0, 3), `${id}.html`), "utf8"))[1];
  for (const week of [2, 3, 4, 5]) {
    const before = [1, 2, 3, 4, 5].slice(0, week - 1).flatMap((w) => DAYS.map((day) => [dayId(w, day), "done"]));
    const hub = await openHub({ stored: progress(Object.fromEntries(before)) });
    // a week learners can't open yet still lists its days and their minutes; only an open week names today
    if (hub.window.FDE_OPEN_WEEKS.includes(week)) assert.equal(text(hub, "#today-sub"), `About ${said(dayId(week, 1))} min of required work.`);
    for (const day of DAYS) assert.match(text(hub, `#${dayId(week, day)}`), new RegExp(`~${said(dayId(week, day))} min`), dayId(week, day));
  }
});

test("with every open day finished, the page says so and offers a review", async () => {
  const { window } = await openHub();
  const all = window.FDE_OPEN_WEEKS.flatMap((week) => DAYS.map((day) => [dayId(week, day), "done"]));
  const hub = await openHub({ stored: progress(Object.fromEntries(all)) });
  assert.match(text(hub, "#today-line"), /You finished every open day\.$/);
  assert.deepEqual(nextButton(hub), [`Review day ${all.length}`, `${all[all.length - 1][0]}.html`]);
});

test("progress that arrives after the page opened moves the button", async () => {
  const hub = await openHub();
  hub.window.FDE.setDayState("w01d1", "done");
  hub.doc.dispatch("fde-learner-progress");
  assert.deepEqual(nextButton(hub), ["Start day 2", "w01d2.html"]);
});

test("a click or the arrow keys pick one week at a time", async () => {
  const hub = await openHub();
  const strip = hub.doc.getElementById("wk-tabs");
  hub.doc.getElementById("tab-w3").click();
  assert.deepEqual([shownWeeks(hub), selectedTabs(hub), hub.window.location.hash], [["week-3"], ["tab-w3"], "#week-3"]);
  hub.doc.getElementById("tab-w3").focus();
  for (const [key, week] of [["ArrowRight", 4], ["Home", 1], ["ArrowLeft", 10], ["ArrowRight", 1], ["End", 10]]) {
    strip.dispatch("keydown", { key });
    assert.deepEqual([shownWeeks(hub), hub.doc.activeElement.id], [[`week-${week}`], `tab-w${week}`], key);
  }
});

test("a link to a week or a day opens it, on arrival and later", async () => {
  const hub = await openHub({ hash: "#week-2" });
  assert.deepEqual(shownWeeks(hub), ["week-2"]);
  await hub.goToHash("#w03d2");
  await hub.wait(16);
  assert.deepEqual(shownWeeks(hub), ["week-3"]);
  assert.equal(hub.doc.activeElement.closest(".day").id, "w03d2");
  assert.match(text(hub, "#live"), /^Week 3, Tuesday: /);
});

test("signed out, the client half opens the week's ask and nothing is fetched", async () => {
  const hub = await openHub();
  assert.equal(text(hub, "#hub-lead-go"), "Read the client ask");
  assert.equal(hub.doc.getElementById("hub-lead-go").href, "client-lead.html#requirements");
  assert.equal(hub.doc.getElementById("hub-lead").hidden, true);
  assert.deepEqual(hub.requests, []);
});

test("signed in, the client half names the lead and returns to the chat", async () => {
  const unread = { chat: 1, email: 0, lead: { name: "Dana Okafor" } };
  const hub = await openHub({ identity: LEARNER, answer: (path) => (path === "/leads/unread" ? unread : undefined) });
  assert.equal(text(hub, "#lead-line"), "Your client lead Dana sent you new messages");
  assert.equal(text(hub, "#hub-lead-go"), "Return to Dana");
  assert.equal(hub.doc.getElementById("hub-lead-go").href, "client-lead.html#chat");
  assert.equal(hub.doc.getElementById("hub-lead").hidden, false);
  assert.equal(text(hub, "#lead-sub"), "Tickets were due Tuesday 12/8. Pull request due Friday 12/11 at noon.");
});

test("signed in with the service down, the chat is still one click away", async () => {
  const hub = await openHub({ identity: LEARNER });
  assert.equal(text(hub, "#hub-lead-go"), "Open the chat");
  assert.equal(hub.doc.getElementById("hub-lead-go").href, "client-lead.html#chat");
  assert.equal(nextButton(hub)[1], "w01d1.html");
});
