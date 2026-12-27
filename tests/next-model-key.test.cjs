"use strict";
// Model key (next/model-key.js), shown on model-key.html and in a dialog from learners' avatar menu. From the approved
// draft (fde-program/week2-gateway/design/key-page-draft.html) and Charles's Dec 14 asks: build the key page; learners
// can see their key again and reuse it; Rotate asks why; 3 rotations a week, then the card asks what keeps letting the key
// out and the trainers are told; a note that the gateway goes live Tuesday, Dec 15. Then Charles, Dec 15: "have a list of
// keys where the key itself is going to be hidden after the first generate, they can one shot to copy it after that it goes
// hidden and requires a rotate if they lose/forget it. should be the same for us" (trainers too).
// Runs the real script against the page model with a fake fde-backend.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document, parseStylesheet } = require("./support/page-model.cjs");

const NEXT = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const HTML = read("model-key.html");
const SRC = read("model-key.js");
const RUN = "https://backend.example";
const KEY = "fdeg_" + "a".repeat(40);
const KEY2 = "fdeg_" + "b".repeat(40);

function store(init) { const m = new Map(Object.entries(init || {})); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), all: () => m }; }
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 10; i++) await tick(); }
function fixedDate(iso) {                                   // `new Date()` in the page reads this moment
  const T = new Date(iso).getTime();
  return class extends Date { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } };
}

function page(routes, opts) {
  opts = opts || {};
  const body = HTML.slice(HTML.indexOf("<body"), HTML.indexOf("<script src=\"data.js\""));
  const doc = new Document("<html><head></head>" + (opts.bare ? "<body><main></main>" : body) + "</body></html>");
  doc.readyState = "complete";
  const calls = [], sent = [], local = store({ fde_session: "tok" }), logs = [], clip = [];
  const fetch = async (url, init) => {
    const p = url.replace(RUN, ""), m = (init && init.method) || "GET";
    calls.push(m + " " + p);
    sent.push({ at: m + " " + p, body: init && init.body ? JSON.parse(init.body) : null });
    const h = routes[m + " " + p];
    const [status, json] = h ? h(init && init.body ? JSON.parse(init.body) : null) : [404, { ok: false }];
    return { ok: status >= 200 && status < 300, status, json: async () => json };
  };
  const win = { document: doc, localStorage: local, FDE_RUN_URL: opts.noRun ? "" : RUN, fetch, setTimeout, clearTimeout,
    Date: fixedDate(opts.now || "2026-12-16T15:00:00Z"),
    navigator: { clipboard: { writeText: async (t) => clip.push(t) } }, console: { log: (...a) => logs.push(a), error: (...a) => logs.push(a), warn: (...a) => logs.push(a) } };
  win.window = win;
  vm.runInNewContext(SRC, win);
  const card = () => doc.querySelector(".kp-card[data-state]");
  return { doc, win, calls, sent, local, logs, clip, card, state: () => (card() ? card().getAttribute("data-state") : null),
    title: () => card().querySelector("h2").textContent, text: () => card().textContent,
    button: (label) => card().querySelectorAll("button").find((b) => b.textContent === label) };
}
const status = (o) => () => [200, Object.assign({ ok: true, lifetimeDays: 2, limits: { maxTokens: 1024, dayUsd: 2 }, rotations: { used: 0, limit: 3 } }, o)];
const ACTIVE = { active: true, expiresAt: "2026-12-17T20:12:00Z" };
const NOSPEND = () => [200, { ok: true, ai: null }];
function noLeak(p, ...keys) {
  for (const k of keys) {
    for (const [, v] of p.local.all()) assert.equal(String(v).includes(k), false, "a key is never written to storage");
    assert.equal(JSON.stringify(p.logs).includes(k), false, "a key is never logged");
  }
}

test("model key: no key shows one Make a key card that says 2 days and $2", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }) });
  await settle();
  assert.equal(p.state(), "none");
  assert.match(p.text(), /lasts 2 days and can spend up to \$2\.00 a day/);
  assert.equal((HTML.match(/<h1[\s>]/g) || []).length, 1);
  assert.equal(p.card().querySelectorAll(".kp-go").length, 1, "one solid button");
});

test("model key: Make a key shows the key, copies it, and never stores or logs it", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }), "POST /gateway/key": () => [200, { ok: true, key: KEY, expiresAt: "2026-12-18T15:00:00Z", lifetimeDays: 2 }] });
  await settle();
  p.button("Make a key").click(); await settle();
  assert.equal(p.state(), "made");
  assert.equal(p.card().querySelector(".kp-keytext").textContent, KEY);
  assert.match(p.text(), /You can’t see it again after you copy it\./);
  assert.equal(p.sent.find((s) => s.at === "POST /gateway/key").body && Object.keys(p.sent.find((s) => s.at === "POST /gateway/key").body).length, 0, "a first key needs no reason");
  p.button("Copy key").click(); await settle();
  assert.deepEqual(p.clip, [KEY]);
  assert.equal(p.card().querySelector(".kp-keytext"), null, "one copy, then the key is gone from the page");
  assert.equal(p.text().includes(KEY), false);
  assert.match(p.text(), /Copied\. Paste it into your \.env fileThe key is hidden now and can’t be shown again\. If you lose it, get a new one\./);
  assert.equal(p.button("Copy key"), undefined, "no second copy");
  noLeak(p, KEY);
});

test("AC-DESKAI-3 model key: Done hides an uncopied key for good, and nothing asks the service for it again", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }), "POST /gateway/key": () => [200, { ok: true, key: KEY, expiresAt: "2026-12-18T15:00:00Z" }] });
  await settle();
  p.button("Make a key").click(); await settle();
  p.routes = null;
  p.button("Done").click(); await settle();
  assert.equal(p.doc.querySelector(".kp-keytext"), null);
  assert.equal(p.calls.some((c) => /reveal/.test(c)), false, "there is no way to show a key again");
  assert.doesNotMatch(SRC, /\/gateway\/key\/reveal|Show my key/);
});

test("model key: an active key shows its end time and today's spend by the learner's own apps only", async () => {
  const p = page({ "GET /gateway/key": status(ACTIVE), "GET /me/progress": () => [200, { ok: true, ai: { today: { usd: 0.9, n: 40, byFeature: { "learner-gateway": { usd: 0.5, n: 7 }, ask: { usd: 0.4, n: 33 } } } } }] });
  await settle();
  assert.equal(p.state(), "active");
  assert.match(p.title(), /^Works until \w{3}, Dec 1[78] at \d{1,2}:\d{2} [AP]M$/);
  assert.equal(p.card().querySelector(".kp-meter b").textContent, "$0.50", "the lessons' AI use is not counted");
  assert.equal(p.card().querySelector(".kp-bar i").style.width, "25%");
  assert.equal(p.button("End key"), undefined, "learners replace a key; there is no plain End button");
});

test("AC-DESKAI-3 model key: Your keys lists each key by its last 4 characters and dates, never the key", async () => {
  const keys = [
    { id: "aaa", hint: "fdeg_…1a2b", madeAt: "2026-12-16T14:00:00Z", expiresAt: "2026-12-18T14:00:00Z", status: "active", endedAt: null, endedBy: null },
    { id: "bbb", hint: "fdeg_…9z8y", madeAt: "2026-12-15T14:00:00Z", expiresAt: "2026-12-17T14:00:00Z", status: "ended", endedAt: "2026-12-16T14:00:00Z", endedBy: "rotated" },
    { id: "ccc", hint: null, madeAt: "2026-12-14T14:00:00Z", expiresAt: "2026-12-16T14:00:00Z", status: "ended", endedAt: "2026-12-15T10:00:00Z", endedBy: "trainer", madeBeforeShowOnce: true }
  ];
  const p = page({ "GET /gateway/key": status(ACTIVE), "GET /me/progress": NOSPEND, "GET /gateway/keys": () => [200, { ok: true, keys }] });
  await settle();
  const list = p.doc.querySelector(".kp-list");
  assert.equal(list.hidden, false);
  assert.equal(list.querySelector("h2").textContent, "Your keys");
  const rows = list.querySelectorAll(".kp-krow");
  assert.equal(rows.length, 3);
  assert.equal(rows[0].querySelector("b").textContent, "ends in 1a2b");
  assert.equal(rows[0].querySelector(".kp-fine").textContent, "Made Wed, Dec 16");
  assert.equal(rows[0].querySelector(".wst").textContent, "Works now");
  assert.equal(rows[0].querySelector(".wst").getAttribute("data-on"), "on");
  assert.equal(rows[1].querySelector(".wst").textContent, "Replaced");
  assert.equal(rows[1].querySelector(".wst").getAttribute("data-on"), "off");
  assert.equal(rows[2].querySelector("b").textContent, "Made before Dec 15");
  assert.equal(rows[2].querySelector(".wst").textContent, "Ended by your trainer");
  assert.equal(list.querySelectorAll("button").length, 0, "no Show or Copy on the list");
  assert.match(list.textContent, /You see a whole key once, right after you make it\./);
  assert.match(p.text(), /Lost it, or it got out\? Get a new one\. The old key stops working right away\./);
});

test("model key: Get a new key asks why, refuses a blank reason, then sends it and shows the new key", async () => {
  const p = page({ "GET /gateway/key": status(Object.assign({}, ACTIVE, { rotations: { used: 1, limit: 3 } })), "GET /me/progress": NOSPEND,
    "POST /gateway/key": (b) => (b && b.reason ? [200, { ok: true, key: KEY2, expiresAt: "2026-12-18T15:00:00Z" }] : [400, { ok: false, error: "reason_required" }]) });
  await settle();
  p.button("Get a new key").click(); await settle();
  assert.equal(p.state(), "rotate");
  assert.equal(p.title(), "Why do you need a new key?");
  assert.match(p.text(), /This is 2 of 3 this week\./);
  const form = p.card().querySelector("form"), ta = form.querySelector("textarea");
  assert.ok(p.doc.getElementById(ta.getAttribute("aria-labelledby")) === p.card().querySelector("h2"), "the question names the box");
  ta.value = "oops"; form.dispatch("submit"); await settle();
  assert.equal(p.calls.includes("POST /gateway/key"), false, "a too-short reason isn't sent");
  ta.value = "Pushed my .env to the fork by mistake"; form.dispatch("submit"); await settle();
  assert.deepEqual(p.sent.find((s) => s.at === "POST /gateway/key").body, { reason: "Pushed my .env to the fork by mistake" });
  assert.equal(p.state(), "made");
  assert.equal(p.card().querySelector(".kp-keytext").textContent, KEY2);
  noLeak(p, KEY2);
});

test("model key: at 3 rotations the card asks what keeps letting the key out, and a refusal tells them their trainer has the note", async () => {
  const p = page({ "GET /gateway/key": status(Object.assign({}, ACTIVE, { rotations: { used: 3, limit: 3 } })), "GET /me/progress": NOSPEND,
    "POST /gateway/key": () => [429, { ok: false, error: "rotation_limit", rotations: { used: 3, limit: 3 } }] });
  await settle();
  p.button("Get a new key").click(); await settle();
  assert.equal(p.state(), "habit");
  assert.equal(p.title(), "You’ve replaced it 3 times this week");
  assert.match(p.text(), /That’s the limit, so your trainer handles the next one\. Your key still works for now\./);
  assert.match(p.text(), /Put \.env in \.gitignore before your first commit/);
  const form = p.card().querySelector("form");
  assert.equal(form.querySelector("label").textContent, "What keeps letting it out, and what will you change?");
  assert.equal(form.querySelector("label").getAttribute("for"), form.querySelector("textarea").id);
  form.querySelector("textarea").value = "I keep pasting it into screenshots; I'll crop them";
  form.dispatch("submit"); await settle();
  assert.equal(p.state(), "limit");
  assert.equal(p.title(), "Your trainer has your note");
  assert.match(p.text(), /Your key still works\. Your trainer can end it from the desk/);
});

test("model key: before Tue Dec 15 the gateway-off card says it goes live then; after, it says not switched on yet", async () => {
  const off = { "GET /gateway/key": () => [503, { ok: false, error: "gateway_off" }] };
  let p = page(off, { now: "2026-12-14T19:00:00Z" });
  await settle();
  assert.equal(p.state(), "soon");
  assert.equal(p.title(), "The model gateway goes live Tuesday, Dec 15");
  p = page(off, { now: "2026-12-15T15:00:00Z" });
  await settle();
  assert.equal(p.title(), "Model keys aren’t switched on yet");
});

test("model key: a trainer's end and signed out each get their own words", async () => {
  let p = page({ "GET /gateway/key": status({ active: false, endedByTrainer: true }) });
  await settle();
  assert.equal(p.state(), "ended");
  assert.ok(p.button("Make a key"));
  p = page({ "GET /gateway/key": () => [401, { ok: false, error: "unauthorized" }] });
  await settle();
  assert.equal(p.title(), "Sign in to make a key");
});

test("model key: the .env block points at this site's own service, and the code talks to fde-backend only", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }) });
  await settle();
  assert.equal(p.doc.querySelector(".kp-env code").textContent, "FDE_GATEWAY_BASE_URL=" + RUN + "/gateway\nFDE_GATEWAY_KEY=fdeg_your_key\nAWS_BEARER_TOKEN_BEDROCK=fdeg_your_key");
  assert.deepEqual(p.calls, ["GET /gateway/key", "GET /gateway/keys"]);
  assert.doesNotMatch(SRC, /localStorage\.setItem|sessionStorage|console\.(log|error|warn|info|debug)/, "nothing is stored or logged");
});

test("model key: the same cards open in a dialog on any page", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }) }, { bare: true });
  assert.equal(typeof p.win.FDE_MODEL_KEY.open, "function");
  await p.win.FDE_MODEL_KEY.open(); await settle();
  const dlg = p.doc.getElementById("kp-dialog");
  assert.ok(dlg && dlg.classList.contains("bf"), "uses the site's dialog look");
  assert.equal(dlg.getAttribute("aria-labelledby"), "kp-dlg-h");
  assert.equal(p.doc.getElementById("kp-dlg-h").textContent, "Your model key");
  assert.equal(p.state(), "none");
});

test("model key: listed in pages.js, and learners' avatar menu opens it as a dialog", () => {
  assert.match(read("pages.js"), /file: "model-key\.html", group: "Weekly work", title: "Your model key"/);
  const L = read("learner.js");
  assert.match(L, /lazyOpen\("model-key\.js", "data-model-key-js", "fde-model-key-ready", "FDE_MODEL_KEY"\)/);
  assert.match(L, /el\("button", "nm-item av-key"\)/);
  assert.match(SRC, /dispatchEvent\(new root\.CustomEvent\("fde-model-key-ready"\)\)/);
});

test("model key: trainers get 7-day keys, rotate and end with one confirm and no reason, and see their own key's spend", async () => {
  const trainer = (o) => () => [200, Object.assign({ ok: true, lifetimeDays: 7, limits: { maxTokens: 1024, dayUsd: 2 }, rotations: null }, o)];
  let p = page({ "GET /gateway/key": trainer({ active: false }) });
  await settle();
  assert.match(p.text(), /its own budget, so it never uses up what learners’ apps can spend\. Each key lasts 7 days and can spend up to \$2\.00 a day\./);
  let ended = false;
  p = page({ "GET /gateway/key": () => (ended ? trainer({ active: false })() : trainer(ACTIVE)()),
    "GET /trainer/burn": () => [200, { ok: true, me: { trainerKey: { usd: 0.08, n: 3, req: 14 } } }],
    "POST /gateway/key": () => [200, { ok: true, key: KEY2, expiresAt: "2026-12-23T15:00:00Z" }],
    "POST /gateway/key/revoke": () => { ended = true; return [200, { ok: true, active: false }]; } });
  await settle();
  assert.equal(p.calls.includes("GET /me/progress"), false, "a trainer's spend comes from the desk read");
  assert.equal(p.card().querySelector(".kp-meter b").textContent, "$0.08");
  assert.equal(p.card().querySelector(".kp-bar i").style.width, "4%");
  p.button("Get a new key").click(); await settle();
  assert.equal(p.state(), "rotate");
  assert.equal(p.card().querySelector("form"), null, "trainers give no reason");
  p.button("Get a new key").click(); await settle();
  assert.deepEqual(p.sent.find((s) => s.at === "POST /gateway/key").body, {});
  assert.equal(p.state(), "made");
  p.button("Copy key").click(); await settle();
  assert.equal(p.card().querySelector(".kp-keytext"), null, "the same show-once rule as learners");
  p.button("Done").click(); await settle();
  p.button("End key").click(); await settle();
  assert.equal(p.title(), "End your key now?");
  p.button("Keep it").click(); await settle();
  assert.equal(p.state(), "active");
  p.button("End key").click(); await settle();
  p.button("End key").click(); await settle();
  assert.ok(p.calls.includes("POST /gateway/key/revoke"));
  assert.equal(p.state(), "none");
  noLeak(p, KEY2);
});

test("AC-DESKAI-5 model key: in the old key's last hours, or once after keys started showing once, Get a new key asks no reason and says it doesn't count", async () => {
  const p = page({ "GET /gateway/key": status(Object.assign({}, ACTIVE, { rotations: { used: 1, limit: 3 }, renewFree: true, renewFreeWhy: "expiring", renewHours: 6 })), "GET /me/progress": NOSPEND,
    "POST /gateway/key": () => [200, { ok: true, key: KEY2, expiresAt: "2026-12-18T15:00:00Z" }] });
  await settle();
  assert.match(p.text(), /Your key ends within 6 hours, so a new key now doesn’t count toward your limit this week\./);
  p.button("Get a new key").click(); await settle();
  assert.equal(p.card().querySelector("form"), null, "no reason form");
  assert.match(p.text(), /This one doesn’t count toward your limit\./);
  p.button("Get a new key").click(); await settle();
  assert.deepEqual(p.sent.find((s) => s.at === "POST /gateway/key").body, {});
  assert.equal(p.state(), "made");
  noLeak(p, KEY2);
  const q = page({ "GET /gateway/key": status(Object.assign({}, ACTIVE, { renewFree: true, renewFreeWhy: "made_before_show_once" })), "GET /me/progress": NOSPEND });
  await settle();
  assert.match(q.text(), /Your first new key since keys started showing once doesn’t count toward your limit this week\./);
});

// Dec 15, Charles: "in the model key we should have it be more responsive and fill up more of the page with the modal",
// "example page should use the same modal and use the colorized text like we did for week 3 code and should be a lot simpler
// please", "modal still requires too much side scrolling", then "draft looks good, send it" on the approved draft
// (fde-program/week2-gateway/design/dec15/key-dialog-draft.html), with Nova added to the examples.
const lineText = (pre) => pre.querySelectorAll(".line").map((l) => l.textContent.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"));

test("AC-MKW-1 the dialog is the wide window: the key beside Your keys, the .env card under both, no kicker", async () => {
  const p = page({ "GET /gateway/key": status(ACTIVE), "GET /me/progress": NOSPEND, "GET /gateway/keys": () => [200, { ok: true, keys: [{ hint: "fdeg_…1a2b", status: "active" }] }] }, { bare: true });
  await p.win.FDE_MODEL_KEY.open(); await settle();
  const dlg = p.doc.getElementById("kp-dialog");
  assert.ok(dlg.classList.contains("kp-wide"));
  assert.equal(dlg.querySelector(".bf-kick"), null, "the 'Your profile' kicker is gone (tell 13)");
  assert.match(dlg.querySelector(".bf-head p").textContent, /reaches Claude, Nova and Titan embeddings/);
  const grid = dlg.querySelector('[data-view="key"] .kp-grid');
  assert.ok(grid.querySelector(".kp-main .kp-card[data-state]"), "the key card on the left");
  assert.ok(grid.children[1].classList.contains("kp-list") && !grid.children[1].hidden, "Your keys beside it");
  assert.ok(grid.children[2].classList.contains("kp-envcard") && !grid.children[2].hidden, "then the .env card");
  assert.equal(grid.hasAttribute("data-full"), true, "two columns where there is room");
});

test("AC-MK-1 the Model key page opens with the shared work-page title, and the Back button has no drawn arrow", () => {
  assert.match(HTML, /<div class="page-head is-work"><div>\s*<h1>Your model key<\/h1>\s*<p class="page-sub"/);
  // This page only places the line beside the title: nothing here may set type or color on the title or on what it inherits from.
  const doc = new Document(HTML), title = doc.querySelector("h1"), looks = /^(font|color|line-height|letter-spacing|text-|--t-|--text|opacity)/;
  const css = read("model-key.css").replace(/@container/g, "@supports").replace(/:(has|is)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, "");   // so a rule is read as reaching more, never less
  for (const rule of parseStylesheet(css)) {
    if (![title, ...title.ancestors()].some((node) => rule.selectors.some((s) => node.matches(s)))) continue;
    for (const { property } of rule.declarations) assert.doesNotMatch(property, looks, rule.selectors + " styles the title; shell.css does that alone");
  }
  assert.doesNotMatch(SRC, /btn\("[^"]+", "[←→]/, "button names are words");
});

test("AC-MKW-2 See example code swaps the same window to four examples and back, without reloading the key", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }), "POST /gateway/key": () => [200, { ok: true, key: KEY, expiresAt: "2026-12-18T15:00:00Z", lifetimeDays: 2 }] }, { bare: true });
  await p.win.FDE_MODEL_KEY.open(); await settle();
  p.button("Make a key").click(); await settle();
  assert.equal(p.doc.querySelector(".kp-envcard").hidden, true, "nothing leads away from a key that isn't copied yet");
  p.button("Copy key").click(); await settle();
  assert.equal(p.state(), "copied");
  const before = p.calls.length;
  const dlg = p.doc.getElementById("kp-dialog");
  const see = dlg.querySelectorAll("button").find((b) => b.textContent === "See example code");
  assert.equal(see.closest("[hidden]") === null, true, "on show");
  see.click(); await settle();
  assert.equal(dlg.querySelector('[data-view="key"]').hidden, true);
  const code = dlg.querySelector('[data-view="code"]');
  assert.equal(code.hidden, false);
  assert.equal(p.doc.querySelectorAll("#kp-dialog").length, 1, "one dialog, not a second one");
  assert.deepEqual(code.querySelectorAll("h2").map((h) => h.textContent), ["By hand", "With LangChain", "Nova with LangChain", "Embeddings with LangChain"]);
  assert.equal(code.querySelectorAll("pre.w3-code").length, 4, "the Week 3 editor look");
  assert.deepEqual(p.calls.slice(before), [], "switching views calls nothing");
  code.querySelectorAll("button").find((b) => b.textContent === "Back to your key").click(); await settle();
  assert.equal(code.hidden, true);
  assert.equal(p.state(), "copied", "the card is as it was left");
  noLeak(p, KEY);
});

test("AC-MKW-3 the examples are short, read the .env lines only, and reach Nova through the gateway's Bedrock address", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }) }, { bare: true });
  await p.win.FDE_MODEL_KEY.open("code"); await settle();
  const pres = p.doc.querySelectorAll('#kp-dialog [data-view="code"] pre.w3-code');
  const [hand, lc, nova, titan] = pres.map(lineText);
  for (const lines of [hand, lc, nova, titan]) {
    assert.ok(lines.length > 0 && lines.length <= 20, "short");
    for (const l of lines) assert.ok(l.length <= 49, "no line over 49 characters, so nothing scrolls sideways: " + l);
  }
  assert.ok(hand.join("\n").includes('requests.post(f"{base}/v1/messages"'));
  assert.ok(lc.join("\n").includes("ChatAnthropic(") && lc.join("\n").includes('base_url=os.environ["FDE_GATEWAY_BASE_URL"]'));
  const n = nova.join("\n");
  assert.ok(n.includes("from langchain_aws import ChatBedrockConverse"));
  assert.ok(n.includes('model="us.amazon.nova-lite-v1:0"') && n.includes('region_name="us-east-1"'));
  assert.ok(n.includes('endpoint_url=f"{base}/bedrock"'));
  assert.match(n, /AWS_BEARER_TOKEN_BEDROCK/);
  // Dec 15, Charles: "we prob should have en embedding call there too for the model examples". Titan, the same call as
  // the gateway smoke test (vector length 1024), through the same Bedrock address as Nova.
  const t = titan.join("\n");
  assert.ok(t.includes("from langchain_aws import BedrockEmbeddings"));
  assert.ok(t.includes('model_id="amazon.titan-embed-text-v2:0"') && t.includes('endpoint_url=f"{base}/bedrock"'));
  assert.ok(t.includes("emb.embed_query(") && t.includes("print(len(vec))"));
  const all = [hand, lc, nova, titan].flat().join("\n");
  assert.doesNotMatch(all, /fdeg_[A-Za-z0-9]|amazonaws\.com|workers\.dev|api\.anthropic\.com/, "no key, no AWS or backend host");
});

test("AC-MKW-4 Copy lines copies the .env lines, which hold only the placeholder", async () => {
  const p = page({ "GET /gateway/key": status(ACTIVE), "GET /me/progress": NOSPEND });
  await settle();
  const copy = p.doc.querySelectorAll(".kp-envhead button").find((b) => b.textContent === "Copy lines");
  assert.equal(p.doc.querySelector(".kp-envcard").hidden, false, "shown with a working key");
  copy.click(); await settle();
  assert.deepEqual(p.clip, ["FDE_GATEWAY_BASE_URL=" + RUN + "/gateway\nFDE_GATEWAY_KEY=fdeg_your_key\nAWS_BEARER_TOKEN_BEDROCK=fdeg_your_key"]);
  assert.equal(copy.textContent, "Copied");
});

test("AC-MKW-6 the examples that call the messages address set max_tokens inside the gateway's limit", () => {
  const src = read("model-key.js"), html = JSON.parse('"' + src.match(/var EXAMPLES = "([\s\S]*?)";\s*\n/)[1] + '"');
  const blocks = html.split("<h2>").slice(1, 3);
  assert.match(blocks[0], /^By hand/); assert.match(blocks[1], /^With LangChain/);
  for (const b of blocks) {
    const m = b.match(/max_tokens(?:<|")[\s\S]{0,200}?>(\d+)</);   // left out, langchain-anthropic asks for 128,000 and the call is refused
    assert.ok(m && +m[1] <= 1024, b.slice(0, 40) + " sets max_tokens to 1,024 or less");
  }
});

test("AC-MKW-5 on the Model key page, See example code opens the window on the examples", async () => {
  const p = page({ "GET /gateway/key": status(ACTIVE), "GET /me/progress": NOSPEND });
  await settle();
  const see = p.doc.querySelectorAll("#kp-root button").find((b) => b.textContent === "See example code");
  assert.equal(see.closest("[hidden]") === null, true, "on show");
  see.click(); await settle();
  const dlg = p.doc.getElementById("kp-dialog");
  assert.ok(dlg);
  assert.equal(dlg.querySelector('[data-view="code"]').hidden, false);
});

test("AC-MKPHONE-1 the page's cards may shrink to a phone and the .env lines wrap, in the window and on the page", () => {
  const css = read("model-key.css");
  const decl = (sel) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, "").split(",").some((s) => s.trim() === sel)).map((m) => m[2]).join(";");
  for (const s of [".kp", ".kp-grid", ".kp-main", ".kp-side"]) {
    assert.match(decl(s), /grid-template-columns: minmax\(0, 1fr\)/, s + " doesn't grow to fit its longest line");
  }
  assert.match(decl(".kp-env"), /white-space: pre-wrap; overflow-wrap: anywhere/);
  assert.doesNotMatch(decl(".kp-env"), /overflow-x: auto/, "no sideways scrolling inside the card");
});
