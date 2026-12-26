"use strict";
// Real page scripts, engine and spec; only the 3D scene is a stand-in.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { openPage, readRepo, ROOT } = require("./support/page-model.cjs");

const RUN = ["open-weeks.js", "auth.js", "cohort-days.js", "client-lead-data.js", "client-layout.js", "fork-link.js", "codex-review.js", "client-lead.js", "client-arch.js"];
const SETUP = `window.FDE_getIdentity = function () { return JSON.parse(window.localStorage.getItem("fde_identity")); };
window.stageWatchers = [];
window.MutationObserver = class { constructor(run) { this.run = run; } observe() { window.stageWatchers.push(this.run); } };`;
const KEY = "fde-d-client-arch";
const scene = (body) => "data:text/javascript," + encodeURIComponent(`export async function attach(inst) { ${body} }`);
const SCENE = scene(`for (const n of inst.model.nodes) { const b = document.createElement("button"); b.className = "f3-chip"; b.dataset.id = n.id; b.addEventListener("click", () => inst.select(n.id)); inst.ui.overlay.append(b); }
  return { apply() {}, rebuild() {}, camera() {}, refocus() {} };`);
const NO_WEBGL = scene("return null;");
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();

async function open({ hash = "#architecture", role = "learner", stored, sceneUrl = SCENE, missing = "" } = {}) {
  const asked = [];
  const page = await openPage("next/client-lead.html", {
    run: RUN, identity: role && { role, name: "Avery Example", code: "SYNTHETIC" }, hash, stored, files: { "auth.js": SETUP },
    now: new Date(2026, 11, 22, 10).getTime(),
    answer: (route) => (route.startsWith("/leads/state") ? { ok: true, week: 3, messages: [], tasks: [], signoffs: [], tickets: [], limits: {} } : { ok: true }),
    async imports(url, window) {
      const file = new URL(url).pathname.slice(1);
      asked.push(path.basename(file));
      if (path.basename(file) === missing) throw new Error("not found");
      const module = await import(pathToFileURL(path.join(ROOT, file)).href);
      if (!module.mount) return module;
      Object.assign(globalThis, { document: window.document, matchMedia: window.matchMedia, requestAnimationFrame: window.requestAnimationFrame, cancelAnimationFrame: window.cancelAnimationFrame });
      return { ...module, mount: (host, spec, opts) => module.mount(host, spec, { ...opts, sceneUrl }) };
    },
  });
  page.asked = asked;
  const landed = () => !asked.includes("flow3d-core.js") || page.doc.querySelector('.f3-chip, .f3-failed, #client-arch[data-fail="no-board"]');
  page.settleAll = async () => {
    for (let i = 0; i < 1000 && !landed(); i++) await new Promise((resolve) => { setTimeout(resolve, 5); });
    for (let i = 0; i < 10; i++) await page.settle();
    page.window.stageWatchers.forEach((run) => run());
  };
  await page.settleAll();
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.shown = (q) => { const n = page.$(q); return !!n && [n, ...n.ancestors()].every((e) => !e.hidden); };
  page.click = async (q) => { assert.ok(page.shown(q), q + " is there to press"); page.$(q).click(); await page.wait(3000); };
  page.block = (id) => page.click(`.f3-chip[data-id="${id}"]`);
  page.next = () => page.click('[data-act="fwd"]');
  page.panel = () => {
    const parts = [".ca-now", ".cl-arch-text"].filter(page.shown);
    assert.equal(parts.length, 1, "one thing at a time");
    return words(page.$(parts[0]));
  };
  page.buttons = () => page.$$(".ca-acts button").filter((b) => [b, ...b.ancestors()].every((e) => !e.hidden)).map(words);
  page.focused = (node, why = "focus is where it should be") => assert.ok(page.doc.activeElement === node, why);   // assert.equal would print both whole pages
  page.saved = () => page.window.localStorage.getItem(KEY);
  return page;
}
const spec = async () => (await import(pathToFileURL(path.join(ROOT, "next/board/specs/jv-architecture.js")).href)).default;

test("AC-ARCH-PANEL: before the first step the panel gives the walk-through's full name, what it follows and its steps", async () => {
  const page = await open(), [morning] = (await spec()).scenarios;
  assert.equal(page.panel(), `${morning.name}${morning.blurb}9 steps. Press Play, or go one at a time.`);
  assert.equal(words(page.$(".f3-pos")), "Ready, 9 steps", "the same count as the board");
  assert.deepEqual(page.buttons(), ["About this system", "Read it as a list"]);
});

test("AC-ARCH-PANEL: the two tabs carry short names that start their full ones, and picking one starts that walk-through", async () => {
  const page = await open(), names = (await spec()).scenarios.map((s) => s.name);
  const tabs = page.$$(".ca-tab");
  assert.deepEqual(tabs.map(words), ["A normal morning", "A claim from before the move"]);
  tabs.forEach((t, i) => assert.equal(t.getAttribute("aria-label"), `${words(t)}: ${names[i]}`));
  await page.next();
  await page.click('[data-walk="gen1"]');
  assert.ok(page.panel().startsWith(names[1]));
  assert.deepEqual(tabs.map((t) => t.getAttribute("aria-pressed")), ["false", "true"]);
});

test("AC-ARCH-PANEL: each step says what the spec says, with the client's words, and the last one asks the closing questions", async () => {
  const page = await open(), steps = (await spec()).scenarios[0].steps.filter((s) => s.log || s.end);
  for (const [k, step] of steps.entries()) {
    await page.next();
    const text = page.panel();
    assert.match(text, new RegExp(`Step ${k + 1} of 9`));
    for (const part of step.end ? [step.title, step.text] : [step.log, step.note, step.say?.title, step.say?.detail]) if (part) assert.ok(text.includes(part), part);
  }
  await page.click('[data-act="back"]');
  assert.match(page.panel(), /Step 8 of 9/);
});

test("AC-ARCH-PANEL: a clicked block shows its kind, what its color means, what it does, where it runs and its walk-throughs", async () => {
  const page = await open(), s = await spec(), gateway = s.nodes.find((n) => n.id === "gateway");
  await page.next();
  await page.block("gateway");
  assert.equal(page.panel(), `ModelGateway seamKindRouter (flow, people, alerts)Does${gateway.does}Runs on${gateway.runs}`);
  assert.deepEqual(page.buttons(), [...s.scenarios.map((x) => "Play: " + x.name), "Back to the walk-through"]);
  await page.block("coverage");
  assert.deepEqual(page.buttons(), ["Play: " + s.scenarios[1].name, "Back to the walk-through"]);
  await page.click('[data-ca="back"]');
  assert.match(page.panel(), /Step 1 of 9/);
});

test("AC-ARCH-PANEL: Escape, a second press and the next step all leave the block, and focus goes back to it from the panel", async () => {
  const page = await open();
  await page.block("sqlite");
  page.$('[data-ca="back"]').focus();
  page.press("Escape");
  assert.match(page.panel(), /9 steps/);
  assert.equal(page.doc.activeElement.dataset.id, "sqlite");
  await page.block("sqlite"); await page.block("sqlite");
  assert.match(page.panel(), /9 steps/);
  await page.block("sqlite"); await page.next();
  assert.match(page.panel(), /Step 1 of 9/);
});

test("AC-ARCH-PANEL: a block clicked while the walk-through plays pauses it, and its Play button plays from the start", async () => {
  const page = await open();
  page.$('[data-act="play"]').click();
  await page.wait(4000);
  await page.block("coverage");
  const opened = page.panel();
  await page.wait(20000);
  assert.equal(page.panel(), opened, "the reader keeps the block");
  assert.equal(words(page.$(".f3-play")), "Play");
  page.$('[data-play="gen1"]').click();
  await page.wait(1500);
  assert.match(page.panel(), /Step 1 of 7/);
  assert.equal(words(page.$(".f3-play")), "Pause");
  page.focused(page.$(".f3-play"));
});

test("AC-ARCH-PANEL: only the panel announces, and the board's cards, run log, block drawer and key are not shown", async () => {
  const page = await open();
  assert.match(readRepo("next/client-lead.css"), /\n#client-arch \.f3-pick, #client-arch \.f3-drawer \{ display: none; \}/);
  const hidden = (n) => [n, ...n.ancestors()].some((e) => e.hidden || e.matches(".f3-pick, .f3-drawer"));
  for (const act of [() => page.next(), () => page.block("gateway")]) {
    await act();
    assert.deepEqual(page.$$("#client-arch [aria-live]").filter((n) => !hidden(n)).map((n) => n.className), ["ca-now"]);
    assert.deepEqual(page.$$('#client-arch [role="status"], #client-arch [role="alert"], #client-arch [role="log"]').filter((n) => !hidden(n)), []);
    assert.ok(!page.$(".ca-now").contains(page.doc.activeElement), "focus does not read it a second time");
  }
});

test("AC-ARCH-LIST: About this system opens the starter repository text, and the way back returns to the step", async () => {
  const page = await open();
  await page.next();
  await page.click('[data-ca="about"]');
  page.focused(page.$(".cl-arch-text h3"));
  assert.match(page.panel(), /The starter repository, from the Week 1 handover ?One FastAPI modular monolith .* is your Week 1 build\.$/);
  assert.deepEqual(page.buttons(), ["Back to the walk-through"]);
  await page.click('[data-ca="back"]');
  assert.match(page.panel(), /Step 1 of 9/);
  page.focused(page.$('[data-ca="about"]'));
});

test("AC-ARCH-PANEL: a walk-through tab and the timeline both leave the block", async () => {
  const page = await open(), slider = page.$(".f3-track input");
  const leave = {
    tab: () => page.$('[data-walk="morning"]').click(),
    drag: () => { slider.value = "1"; slider.dispatch("input", { target: slider }); },
    ...Object.fromEntries(["ArrowRight", "Home", "End"].map((key) => [key, () => slider.dispatch("keydown", { key, target: slider, preventDefault() {}, stopPropagation() {} })])),
  };
  for (const [name, act] of Object.entries(leave)) {
    await page.block("sqlite");
    assert.match(page.panel(), /^SQLite/, name);
    act(); await page.wait(3000);
    assert.doesNotMatch(page.panel(), /^SQLite/, name);
  }
});

test("AC-ARCH-PANEL: a block's Play button starts its walk-through again even when it is the one already open", async () => {
  const page = await open();
  for (let i = 0; i < 4; i++) await page.next();
  assert.match(page.panel(), /Step 4 of 9/);
  await page.block("gateway");
  page.$('[data-play="morning"]').click();
  await page.wait(1500);
  assert.match(page.panel(), /Step 1 of 9/);
});

test("AC-ARCH-PANEL: nothing plays on while the learner reads about the system or is on another tab", async () => {
  for (const [away, back] of [['[data-ca="about"]', '[data-ca="back"]'], ["#cl-t-req", "#cl-t-arch"]]) {
    const page = await open();
    page.$('[data-act="play"]').click();
    await page.wait(1500);
    const before = page.panel();
    assert.match(before, /Step 1 of 9/);
    page.$(away).click();
    await page.wait(20000);
    page.$(back).click();
    assert.equal(page.panel(), before, away);
    assert.equal(words(page.$(".f3-play")), "Play", away);
  }
});

test("AC-ARCH-LIST: Read it as a list puts every block and step in place of the board, and a button brings the board back", async () => {
  const page = await open();
  page.$('[data-act="play"]').click();
  await page.click('[data-ca="list"]');
  assert.deepEqual([".ca-board", ".ca-list-body"].map(page.shown), [false, true]);
  assert.equal(page.$$(".ca-list-body li").length, 26);
  page.focused(page.$("#ca-read-h"));
  assert.doesNotMatch(page.panel(), /Press Play/, "no words about a board that isn't there");
  assert.equal(words(page.$(".f3-play")), "Play", "nothing plays behind the list");
  await page.click('[data-ca="board"]');
  assert.deepEqual([".ca-board", ".ca-list-body"].map(page.shown), [true, false]);
  page.focused(page.$('[data-ca="list"]'));
});

test("AC-ARCH-LIST: the list written in the page is the one the spec makes, and it reads without the script", async () => {
  const page = await open(), still = await openPage("next/client-lead.html", { run: [] });
  const made = still.doc.createElement("div");
  made.innerHTML = page.window.ClientArch.listHtml(await spec());
  const list = still.doc.querySelector("details.ca-list");
  assert.deepEqual(list.querySelectorAll("li").map(words), made.querySelectorAll("li").map(words));
  assert.deepEqual(list.querySelectorAll(".ca-list-k").map(words), made.querySelectorAll(".ca-list-k").map(words));
  assert.match(words(still.doc.querySelector("#cl-p-arch .cl-arch-text")), /^How the Loss Desk system fits together/);
});

test("AC-ARCH-LOAD: the board's engine is asked for only when the tab opens, once, for every role", async () => {
  for (const role of ["learner", "trainer", "qc", null]) {
    const page = await open({ role, hash: "#requirements" });
    assert.deepEqual(page.asked, ["jv-architecture.js"], String(role));
    page.$("#cl-t-arch").click(); await page.settleAll();
    page.$("#cl-t-req").click(); page.$("#cl-t-arch").click(); await page.settleAll();
    assert.deepEqual(page.asked, ["jv-architecture.js", "flow3d-core.js"], String(role));
    assert.match(page.panel(), /9 steps/);
  }
});

test("AC-ARCH-LOAD: the walk-through picked last time opens again, under the same key and in the same shape", async () => {
  const first = await open();
  assert.equal(first.saved(), '{"s":"morning","v":"only"}');
  await first.click('[data-walk="gen1"]');
  assert.equal(first.saved(), '{"s":"gen1","v":"only"}');
  const again = await open({ stored: { [KEY]: first.saved() } });
  assert.match(again.panel(), /^A claim from before the migration/);
  assert.equal(again.saved(), first.saved());
  assert.match((await open({ stored: { [KEY]: '{"s":"gone"}' } })).panel(), /^One morning summary/);
});

test("AC-ARCH-LOAD: without WebGL the list shows and the steps still play", async () => {
  const page = await open({ sceneUrl: NO_WEBGL });
  assert.equal(page.shown(".ca-list-body"), true);
  assert.match(words(page.$(".ca-why")), /3D view isn’t available right now\. Play and Next still take you through the steps/);
  assert.deepEqual(page.buttons(), ["About this system"]);
  await page.next();
  assert.match(page.panel(), /Step 1 of 9/);
});

test("AC-ARCH-LOAD: a 3D view that arrives late leaves a reader's list open, and gives the board to someone stepping", async () => {
  const arrive = (page) => { page.$(".f3-stage").classList.remove("f3-failed"); page.window.stageWatchers.forEach((run) => run()); };
  const parts = (page) => [".ca-board", ".ca-list-body", ".ca-why"].map(page.shown);

  const reading = await open({ sceneUrl: NO_WEBGL });
  reading.$(".f3-play").focus();
  arrive(reading);
  assert.deepEqual(parts(reading), [false, true, false]);
  reading.focused(reading.$("#ca-read-h"), "focus never stays on a hidden button");
  await reading.click('[data-ca="board"]');
  assert.deepEqual(parts(reading), [true, false, false]);

  const stepping = await open({ sceneUrl: NO_WEBGL });
  await stepping.next();
  arrive(stepping);
  assert.deepEqual(parts(stepping), [true, false, false]);
  assert.match(stepping.panel(), /Step 1 of 9/);
});

test("AC-ARCH-LOAD: a 3D view that fails while the list is open keeps the list, and focus stays on something shown", async () => {
  const page = await open();
  await page.click('[data-ca="list"]');
  page.$('[data-ca="board"]').focus();
  page.$(".f3-stage").classList.add("f3-failed"); page.window.stageWatchers.forEach((run) => run());
  assert.equal(page.shown(".ca-list-body"), true);
  page.focused(page.$("#ca-read-h"));
});

test("AC-ARCH-LOAD: when the engine or the spec can't load, the whole list shows with the text about the system", async () => {
  for (const missing of ["flow3d-core.js", "jv-architecture.js"]) {
    const page = await open({ missing });
    assert.deepEqual([".ca-board", ".ca-list-body", '[data-ca="board"]'].map(page.shown), [false, true, false], missing);
    assert.equal(page.$$(".ca-list-body li").length, 26, missing);
    assert.match(words(page.$(".ca-why")), /could not load/, missing);
    assert.match(page.panel(), /One FastAPI modular monolith/, missing);
    assert.deepEqual(page.buttons(), [], missing);
  }
});
