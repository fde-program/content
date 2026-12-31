"use strict";
// The Simulated practice start page and the header of an open practice, on the real page scripts. The service is a stand-in.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["data.js", "auth.js", "open-weeks.js", "progress-data.js", "live.js", "stt.js", "practice.js"];
const SETUP = `(function () {
  var proto = Object.getPrototypeOf(document.createElement("i")), fetched = window.fetch;
  ["click", "input", "submit"].forEach(function (type) {
    Object.defineProperty(proto, "on" + type, { configurable: true, set: function (run) {
      if (!this["_" + type]) this.addEventListener(type, function (e) { return this["_" + type](e); });
      this["_" + type] = run;
    } });
  });
  window.removeEventListener = proto.removeEventListener = function () {};
  window.fetch = function () { return fetched.apply(window, arguments).then(function (r) { r.headers = { get: function () { return "application/json"; } }; return r; }); };
  window.FDE_ensureSession = function () { return Promise.resolve("synthetic.token"); };
})();`;
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const SCORES = [{ week: 1, interview: 74, design: null }, { week: 2, interview: 81, design: 77 }, { week: 3, interview: null, design: 68 }];

async function open({ week = 3, scores = SCORES, progress = "ok", brief = "ok", paused = false, signedIn = true, gate = null } = {}) {
  const state = { progress, brief };
  const page = await openPage("next/ai-interview.html", {
    run: RUN, identity: signedIn ? { role: "learner", name: "Avery Example", code: "SYNTHETIC" } : null, files: { "auth.js": SETUP }, now: new Date(2026, 11, 25, 10).getTime(),
    async answer(route, init) {
      const body = init.body ? JSON.parse(init.body) : {};
      if (route === "/me/progress") return state.progress === "ok" ? { ok: true, week, weeks: [], forks: [], scores } : { status: 502, body: { ok: false } };
      if (route === "/design/assignment" && gate) await gate(body.w);
      if (route === "/design/assignment") return state.brief === "ok" ? { ok: true, scenario: { id: body.w === "1" ? "fs-pay" : "fs-limit" } } : { status: 502, body: { ok: false } };
      if (route === "/design/scenarios") return { ok: true, completed: [], scenarios: [{ id: "fs-limit", title: "Rate limiter" }, { id: "fs-pay", title: "Payment flow" }] };
      if (route === "/design/resume") return paused ? { ok: true, open: true, attempt: { sessionId: "sd-1", scenarioTitle: "Rate limiter", phase: "design", savedAt: 1 } } : { ok: true };
      if (route === "/session") return { ok: true, attemptsRemaining: 3 };
      return { ok: true };
    },
  });
  page.state = state;
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.tick = async () => { for (let i = 0; i < 12; i++) await page.settle(); };
  page.click = async (q) => { page.$(q).click(); await page.tick(); };
  page.screen = () => page.$$(".iv-screen").filter((s) => !s.hidden).map((s) => s.dataset.screen).join();
  page.best = () => page.$$("[data-best]").map(words);
  page.solid = () => page.$$('[data-screen="arena"] .ivp-solid').map(words);
  page.picked = () => page.$$('#ivp-weeks [aria-pressed="true"]').map((b) => +b.dataset.week);
  page.sent = (route) => page.requests.filter((r) => new URL(r.url).pathname === route);
  await page.tick();
  return page;
}

test("AC-PRACTICE-WEEK: the start page names the program's week, its bests and every past week, newest first", async () => {
  const page = await open();
  assert.equal(words(page.$("h1")), "Simulated practice, Week 3");
  assert.deepEqual(page.best(), ["Not yet", "68, needs 75"]);
  assert.deepEqual(page.$$("#ivp-past tbody th").map((h) => words(h).slice(0, 6)), ["Week 2", "Week 1"]);
  assert.match(words(page.$("#ivp-past tbody")), /81.*77.*74.*No score yet/);
});

test("AC-PRACTICE-WEEK: Week 1 has no past weeks", async () => {
  const page = await open({ week: 1, scores: [] });
  assert.equal(page.$("#ivp-past").hidden, true);
  assert.deepEqual(page.best(), ["Not yet", "Not yet"]);
});

test("AC-PRACTICE-NEXT: one solid button, on what is still to pass, and none once both are passed", async () => {
  assert.deepEqual((await open()).solid(), ["Start the interview"]);
  assert.deepEqual((await open({ scores: [{ week: 3, interview: 75, design: 74 }] })).solid(), ["Start this week’s design"]);
  assert.deepEqual((await open({ scores: [{ week: 3, interview: 75, design: 75 }] })).solid(), []);
  assert.deepEqual((await open({ paused: true })).solid(), ["Continue where you left off"]);
});

test("AC-PRACTICE-HONEST: scores that didn't load are never shown as missing work, and Try again reads them", async () => {
  const page = await open({ progress: "off" });
  assert.deepEqual(page.best(), ["Didn’t load", "Didn’t load"]);
  assert.equal(page.$("#ivp-past").hidden, true);
  page.state.progress = "ok";
  await page.click("[data-reread]");
  assert.deepEqual(page.best(), ["Not yet", "68, needs 75"]);
  assert.equal(words(page.$("#ivp-msg")), "");
});

test("AC-PRACTICE-HONEST: signed out, no made-up score shows and no score is asked for", async () => {
  const page = await open({ signedIn: false });
  assert.deepEqual(page.best(), ["Sign in to see it", "Sign in to see it"]);
  assert.equal(page.$("#ivp-past").hidden, true);
  assert.equal(page.sent("/me/progress").length, 0);
});

test("AC-PRACTICE-PAST: Try again on a past week opens that week, and Start goes back to this week", async () => {
  const page = await open();
  await page.click('[data-try="interview"][data-of="1"]');
  assert.deepEqual([page.screen(), page.picked()], ["lobby", [1]]);
  await page.click('[data-screen="lobby"] [data-show="arena"]');
  await page.click('[data-mode="interview"]');
  assert.deepEqual([page.screen(), page.picked()], ["lobby", [3]]);
  assert.equal(page.sent("/interview/start").length, 0, "opening the lobby starts nothing");
});

test("AC-PRACTICE-DESIGN: a week's design opens with its own brief first and starts nothing", async () => {
  const page = await open();
  await page.click('[data-mode="design"]');
  assert.equal(page.screen(), "scen");
  assert.match(words(page.$("#sd-list li")), /^Rate limiter This week’s brief/);
  await page.click('[data-screen="scen"] [data-show="track"]');
  await page.click('[data-screen="track"] [data-show="arena"]');
  await page.click('[data-try="design"][data-of="1"]');
  assert.match(words(page.$("#sd-list li")), /^Payment flow Week 1’s brief/);
  assert.equal(page.sent("/design/start").length, 0);
});

test("AC-PRACTICE-DESIGN: a brief that doesn't load says so and offers the tracks", async () => {
  const page = await open({ brief: "off" });
  await page.click('[data-mode="design"]');
  assert.equal(page.screen(), "arena");
  assert.equal(words(page.$('[data-mode="design"]')), "Start this week’s design");
  assert.match(words(page.$("#ivp-msg")), /Week 3’s design didn’t load/);
  await page.click('#ivp-msg [data-show="track"]');
  assert.equal(page.screen(), "track");
});

test("AC-PRACTICE-HEAD: an open practice names itself and says which step it is on", async () => {
  const page = await open();
  assert.equal(page.$("#iv-flow").hidden, true);
  await page.click('[data-mode="interview"]');
  assert.equal(words(page.$("h1")), "AI interview");
  assert.equal(page.$("#iv-week").hidden, true);
  assert.deepEqual(page.$$("#iv-flow li").map(words), ["Customize", "Questions", "Scoring", "Results"]);
  assert.equal(words(page.$('#iv-flow [aria-current="step"]')), "Customize");
  await page.click('[data-screen="lobby"] [data-show="arena"]');
  assert.equal(words(page.$("h1")), "Simulated practice, Week 3");
  assert.equal(page.$("#iv-flow").hidden, true);
});

test("AC-PRACTICE-WEEK: Pick other weeks opens on the week in the title", async () => {
  const page = await open();
  await page.click("[data-pick-weeks]");
  assert.deepEqual(page.picked(), [3]);
});

test("AC-PRACTICE-WEEK: past the last open week, the interview says which week it runs and runs that one", async () => {
  let asked = "";
  const page = await open({ week: 5, scores: [{ week: 5, interview: 40, design: null }], gate: (w) => { asked = w; } });
  assert.equal(words(page.$("h1")), "Simulated practice, Week 5");
  assert.deepEqual(page.best(), ["40, needs 75", "Not yet"]);
  const button = page.$('[data-mode="interview"]');
  const said = +/^Start a Week (\d+) interview$/.exec(words(button))[1];
  assert.match(words(page.$("#ivp-i-what")), new RegExp("Week " + said + "’s lessons"));
  await page.click('[data-mode="design"]');
  assert.equal(asked, "5");
  await page.click('[data-screen="scen"] [data-show]');
  if (page.screen() !== "arena") await page.click('[data-screen="' + page.screen() + '"] [data-show="arena"]');
  await page.click('[data-mode="interview"]');
  assert.deepEqual(page.picked(), [said]);
});

test("AC-PRACTICE-WEEK: a week with no set brief never asks for one", async () => {
  const page = await open({ week: 9, scores: [{ week: 9, interview: 88, design: null }] });
  assert.deepEqual(page.solid(), []);
  assert.equal(words(page.$('[data-mode="design"]')), "Choose a design");
  await page.click('[data-mode="design"]');
  assert.equal(page.screen(), "track");
});

test("AC-PRACTICE-HONEST: a later read that fails keeps the scores already shown, and says so", async () => {
  const page = await open();
  await page.click("[data-pick-weeks]");
  page.state.progress = "off";
  await page.click('[data-screen="lobby"] [data-show="arena"]');
  assert.deepEqual(page.best(), ["Not yet", "68, needs 75"]);
  assert.match(words(page.$("#ivp-past tbody")), /81.*77.*74/);
  assert.match(words(page.$("#ivp-msg")), /may be out of date.*Try again/);
  await page.click('[data-mode="design"]');
});

test("AC-PRACTICE-DESIGN: a slow brief never opens after the learner has moved on", async () => {
  let land; const slow = new Promise((r) => { land = r; });
  const page = await open({ gate: () => slow });
  await page.click('[data-mode="design"]');
  await page.click("[data-pick-weeks]");
  await page.click('[data-screen="lobby"] [data-show="arena"]');
  land(); await page.tick();
  assert.equal(page.screen(), "arena");
  assert.equal(words(page.$('[data-mode="design"]')), "Start this week’s design");
});

test("AC-PRACTICE-DESIGN: of two briefs asked for, the last one opens", async () => {
  const land = {}, wait = { 1: new Promise((r) => { land[1] = r; }), 3: new Promise((r) => { land[3] = r; }) };
  const page = await open({ gate: (w) => wait[w] });
  await page.click('[data-mode="design"]');
  await page.click('[data-try="design"][data-of="1"]');
  land[3](); await page.tick();
  assert.equal(page.screen(), "arena");
  land[1](); await page.tick();
  assert.equal(page.screen(), "scen");
  assert.match(words(page.$("#sd-list li")), /^Payment flow/);
});
