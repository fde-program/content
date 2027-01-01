"use strict";
// The Simulated practice start page and the header of an open practice, on the real page scripts. The service is a stand-in.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage, openThrough } = require("./support/page-model.cjs");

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
  document.baseURI = "https://synthetic.test/next/ai-interview.html";
})();`;
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const SCORES = [{ week: 1, interview: 74, design: null }, { week: 2, interview: 81, design: 77 }, { week: 3, interview: null, design: 68 }];

async function open({ week = 3, scores = SCORES, progress = "ok", brief = "ok", paused = false, signedIn = true, gate = null, search = "", tries = 0, openWeeks = null, progressGate = null } = {}) {
  const state = { progress, brief };
  const page = await openPage("next/ai-interview.html", {
    run: RUN, search, identity: signedIn ? { role: "learner", name: "Avery Example", code: "SYNTHETIC" } : null, files: { "auth.js": SETUP, ...(openWeeks ? { "open-weeks.js": openWeeks } : {}) }, now: new Date(2026, 11, 25, 10).getTime(),
    async answer(route, init) {
      const body = init.body ? JSON.parse(init.body) : {};
      if (route === "/me/progress" && progressGate) await progressGate;
      if (route === "/design/start") return { ok: true, sessionId: "sd-1", scenario: { title: "Rate limiter", clientBrief: "Build a limiter" }, deadlineAt: new Date(2026, 11, 25, 10, 20).getTime() };
      if (route === "/me/progress") return state.progress === "ok" ? { ok: true, week, weeks: [], forks: [], scores } : { status: 502, body: { ok: false } };
      if (route === "/design/assignment" && gate && body.code) await gate(body.w);
      if (route === "/design/assignment") return state.brief === "ok" ? { ok: true, perDayCap: 1, attemptsToday: body.code ? tries : null, scenario: body.w === "1" ? { id: "fs-pay", title: "Payment flow" } : { id: "fs-limit", title: "Rate limiter" } } : { status: 502, body: { ok: false } };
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
  page.now = () => words(page.$("#sd-now"));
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

test("AC-PRACTICE-DESIGN: a week's design opens on Pick with that week's design to start, and starts nothing", async () => {
  const page = await open();
  await page.click('[data-mode="design"]');
  assert.equal(page.screen(), "track");
  assert.match(page.now(), /^Your week, .*Rate limiter.*Start this week’s design ?Best 68\. 75 clears it\. Starting uses today’s try\./);
  assert.deepEqual(page.$$("#iv-flow li").map(words), ["Pick", "Scope and design 20 min", "Explain 10 min", "Follow-ups 10 min", "Results"]);
  await page.click('#sd-weeks [data-sd-week="1"]');
  assert.match(page.now(), /^Week 1, .*Payment flow.*Start Week 1’s design ?75 clears it/);
  await page.click('[data-screen="track"] [data-show="arena"]');
  await page.click('[data-try="design"][data-of="1"]');
  assert.match(page.now(), /Payment flow.*Start Week 1’s design/);
  assert.equal(page.sent("/design/start").length, 0);
});

test("AC-SD-WEEKS: the list names each week's design with its best score, and a later week can't be opened", async () => {
  const page = await open();
  await page.click('[data-mode="design"]');
  const rows = page.$$("#sd-weeks li").map(words);
  assert.equal(rows.length, 8);
  assert.match(rows[0], /^Week 1 ?Payment flow ?No score yet$/);
  assert.match(rows[1], /^Week 2 ?Rate limiter ?77$/);
  assert.match(rows[2], /68$/);
  assert.match(rows[3], /Opens later$/);
  assert.equal(page.$$("#sd-weeks button").length, 3);
  assert.equal(page.$('#sd-weeks [aria-pressed="true"]').dataset.sdWeek, "3");
  for (const r of page.sent("/design/assignment").filter((r) => !JSON.parse(r.init.body).code)) assert.doesNotMatch(r.init.body, /SYNTHETIC/);
});

test("AC-SD-TRY: with today's try used, Pick says so before anyone presses Start", async () => {
  const page = await open({ tries: 1 });
  await page.click('[data-mode="design"]');
  assert.match(page.now(), /Today’s try is used, so come back tomorrow\./);
});

test("AC-SD-LINK: Home's Start lands on this week's design, and a design's own link lands on that design", async () => {
  const home = await open({ search: "?design" });
  assert.equal(home.screen(), "track");
  assert.match(home.now(), /^Your week, .*Rate limiter/);
  const own = await open({ search: "?sd=fs-pay" });
  assert.equal(own.screen(), "track");
  assert.match(own.now(), /^Payment flow.*Start this design/);
  assert.equal(home.sent("/design/start").length + own.sent("/design/start").length, 0);
});

test("AC-SD-ONE: Pick has one solid button, the paused design's when there is one", async () => {
  const solid = (page) => page.$$('[data-screen="track"] .ivp-solid').map(words);
  const page = await open();
  await page.click('[data-mode="design"]');
  assert.deepEqual(solid(page), ["Start this week’s design"]);
  const held = await open({ paused: true, search: "?design" });
  assert.deepEqual(solid(held), ["Continue where you left off"]);
});

test("AC-SD-ALL: every design of a kind is one press from Pick, and Back returns to it", async () => {
  const page = await open();
  await page.click('[data-mode="design"]');
  await page.click('[data-track="fullstack"]');
  assert.equal(page.screen(), "scen");
  assert.deepEqual(page.$$("#sd-list h3").map(words), ["Rate limiter", "Payment flow"]);
  await page.click('[data-screen="scen"] [data-show="track"]');
  assert.equal(page.screen(), "track");
});

test("AC-PRACTICE-DESIGN: a design that doesn't load says so on Pick, and Try again reads it", async () => {
  const page = await open({ brief: "off" });
  await page.click('[data-mode="design"]');
  assert.equal(page.screen(), "track");
  assert.match(page.now(), /^Week 3’s design didn’t load\./);
  assert.ok(page.$("[data-track]"), "the other designs are still there");
  page.state.brief = "ok";
  await page.click("[data-sd-again]");
  assert.match(page.now(), /Rate limiter/);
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
  const page = await open({ week: 5, scores: [{ week: 5, interview: 40, design: null }], gate: (w) => { asked = w; }, openWeeks: openThrough(4)["open-weeks.js"] });
  assert.equal(words(page.$("h1")), "Simulated practice, Week 5");
  assert.deepEqual(page.best(), ["40, needs 75", "Not yet"]);
  const button = page.$('[data-mode="interview"]');
  const said = +/^Start a Week (\d+) interview$/.exec(words(button))[1];
  assert.match(words(page.$("#ivp-i-what")), new RegExp("Week " + said + "’s lessons"));
  await page.click('[data-mode="design"]');
  assert.equal(asked, "5");
  await page.click('[data-screen="track"] [data-show="arena"]');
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

test("AC-PRACTICE-DESIGN: of two designs asked for, the last one shows", async () => {
  const land = {}, wait = { 1: new Promise((r) => { land[1] = r; }), 3: new Promise((r) => { land[3] = r; }) };
  const page = await open({ gate: (w) => wait[w] });
  await page.click('[data-mode="design"]');
  await page.click('#sd-weeks [data-sd-week="1"]');
  land[1](); await page.tick();
  assert.match(page.now(), /Payment flow/);
  land[3](); await page.tick();
  assert.match(page.now(), /Payment flow/);
});

test("AC-SD-BACK: the playbook goes back to where it was opened, on the same week", async () => {
  const page = await open();
  await page.click('[data-screen="arena"] [data-show="playbook"]');
  await page.click('[data-screen="playbook"] [data-show]');
  assert.equal(page.screen(), "arena");
  await page.click('[data-mode="design"]');
  await page.click('#sd-weeks [data-sd-week="1"]');
  await page.click('#sd-now [data-show="playbook"]');
  await page.click('[data-screen="playbook"] [data-show]');
  assert.equal(page.screen(), "track");
  assert.match(page.now(), /Payment flow/);
});

test("AC-SD-BACK: a design opened from a link is still the one shown after the playbook", async () => {
  const page = await open({ search: "?sd=fs-pay" });
  assert.match(page.now(), /Payment flow/);
  await page.click('#sd-now [data-show="playbook"]');
  await page.click('[data-screen="playbook"] [data-show]');
  assert.match(page.now(), /Payment flow/);
});

test("AC-SD-WEEKS: Pick still opens when the program's week comes in lower than the one the learner was on", async () => {
  let free;
  const page = await open({ week: 2, search: "?design", progressGate: new Promise((r) => { free = r; }), openWeeks: `window.FDE_OPEN_WEEKS = [1,2,3,4,5,6,7,8];
    window.FDE_weekOpen = function () { return true; }; window.FDE = window.FDE || {}; window.FDE.dayState = function () { return "done"; };` });
  page.$('#sd-weeks [data-sd-week="6"]').focus();
  free();
  await page.tick();
  assert.match(page.now(), /Rate limiter/, "the card is past Loading");
  assert.ok(page.$('#sd-weeks [data-sd-week="6"]') === null, "Week 6 isn't open");
  assert.ok(page.doc.activeElement === page.$('#sd-weeks [data-sd-week="2"]'), "the current week has the focus");
});

test("AC-SD-CLOCK: the whole attempt's clock keeps counting while an answer is typed", async () => {
  const page = await open(), clock = () => words(page.$("#sd-sess"));
  await page.click('[data-mode="design"]');
  await page.click("#sd-start");
  await page.click("#sd-done");
  await page.click("#iv-x-box [data-type]");
  const was = clock();
  await page.wait(30000);
  await page.tick();
  assert.match(was, /0:0\d of 45:00/);
  assert.match(clock(), /0:3\d of 45:00/);
});
