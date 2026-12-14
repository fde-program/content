"use strict";
// The Model key page (next/model-key.html + model-key.js), from the approved draft
// (fde-program/week2-gateway/design/key-page-draft.html). Charles, Dec 14: "Yes, build the key page".
// Runs the real script against the page model with a fake fde-backend.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const NEXT = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const HTML = read("model-key.html");
const SRC = read("model-key.js");
const RUN = "https://backend.example";
const KEY = "fdeg_" + "a".repeat(40);

function store(init) { const m = new Map(Object.entries(init || {})); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), all: () => m }; }
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 8; i++) await tick(); }

function page(routes, opts) {
  const body = HTML.slice(HTML.indexOf("<body"), HTML.indexOf("<script src=\"data.js\""));
  const doc = new Document("<html><head></head>" + body + "</body></html>");
  doc.readyState = "complete";
  const calls = [], local = store({ fde_session: "tok" }), logs = [], clip = [];
  const fetch = async (url, init) => {
    const p = url.replace(RUN, ""), m = (init && init.method) || "GET";
    calls.push(m + " " + p);
    const h = routes[m + " " + p];
    const [status, json] = h ? h() : [404, { ok: false }];
    return { ok: status >= 200 && status < 300, status, json: async () => json };
  };
  const win = { document: doc, localStorage: local, FDE_RUN_URL: opts && opts.noRun ? "" : RUN, fetch, setTimeout, clearTimeout,
    navigator: { clipboard: { writeText: async (t) => clip.push(t) } }, console: { log: (...a) => logs.push(a), error: (...a) => logs.push(a), warn: (...a) => logs.push(a) } };
  win.window = win;
  vm.runInNewContext(SRC, win);
  return { doc, calls, local, logs, clip, shown: () => ["kp-wait", "kp-none", "kp-made", "kp-active", "kp-ended"].filter((id) => !doc.getElementById(id).hidden) };
}
const status = (o) => () => [200, Object.assign({ ok: true, lifetimeDays: 2, limits: { maxTokens: 1024, dayUsd: 2 } }, o)];

test("model key: no key shows the one Make a key card, and the page says 2 days and $2", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }) });
  await settle();
  assert.deepEqual(p.shown(), ["kp-none"]);
  assert.match(p.doc.getElementById("kp-sub").textContent, /lasts 2 days and can spend up to \$2 a day/);
  assert.equal((HTML.match(/<h1[\s>]/g) || []).length, 1);
  assert.equal((HTML.match(/btn-primary/g) || []).length, 2, "only the no-key and ended cards have a primary button, and only one card shows");
});

test("model key: Make a key shows the key once, copies it, and never stores or logs it", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }), "POST /gateway/key": () => [200, { ok: true, key: KEY, expiresAt: "2026-12-17T15:00:00Z", lifetimeDays: 2 }] });
  await settle();
  p.doc.querySelector("#kp-none [data-make]").click();
  await settle();
  assert.deepEqual(p.shown(), ["kp-made"]);
  assert.equal(p.doc.getElementById("kp-key").textContent, KEY);
  assert.match(p.doc.getElementById("kp-made-until").textContent, /^Works until .+ Making another key ends this one\.$/);
  p.doc.getElementById("kp-copy").click();
  await settle();
  assert.deepEqual(p.clip, [KEY]);
  assert.equal(p.doc.getElementById("kp-copy").textContent, "Copied");
  for (const [, v] of p.local.all()) assert.equal(String(v).includes(KEY), false, "the key is never written to storage");
  assert.equal(JSON.stringify(p.logs).includes(KEY), false, "the key is never logged");
});

test("model key: an active key shows its end time and today's spend by the learner's own apps only", async () => {
  const p = page({
    "GET /gateway/key": status({ active: true, expiresAt: "2026-12-16T20:12:00Z" }),
    "GET /me/progress": () => [200, { ok: true, ai: { today: { usd: 0.9, n: 40, byFeature: { "learner-gateway": { usd: 0.5, n: 7 }, ask: { usd: 0.4, n: 33 } } } } }]
  });
  await settle();
  assert.deepEqual(p.shown(), ["kp-active"]);
  assert.match(p.doc.getElementById("h-active").textContent, /^Your key works until \w{3}, Dec 1[67] at \d{1,2}:\d{2} [AP]M$/);
  assert.equal(p.doc.getElementById("kp-usd").textContent, "$0.50", "the lessons' AI use is not counted");
  assert.equal(p.doc.getElementById("kp-of").textContent, "of $2.00 today");
  assert.equal(p.doc.getElementById("kp-bar").style.width, "25%");
});

test("model key: End this key asks for a second press, then ends it", async () => {
  const p = page({ "GET /gateway/key": status({ active: true, expiresAt: "2026-12-16T20:12:00Z" }), "GET /me/progress": () => [200, { ok: true, ai: null }], "POST /gateway/key/revoke": () => [200, { ok: true, active: false }] });
  await settle();
  const b = p.doc.getElementById("kp-end");
  b.click(); await settle();
  assert.equal(p.calls.includes("POST /gateway/key/revoke"), false, "one press does nothing yet");
  assert.equal(b.textContent, "Press again to end it");
  b.click(); await settle();
  assert.ok(p.calls.includes("POST /gateway/key/revoke"));
  assert.deepEqual(p.shown(), ["kp-none"]);
});

test("model key: a trainer's end, the gateway still off, and signed out each get their own words", async () => {
  let p = page({ "GET /gateway/key": status({ active: false, endedByTrainer: true }) });
  await settle();
  assert.deepEqual(p.shown(), ["kp-ended"]);
  p = page({ "GET /gateway/key": () => [503, { ok: false, error: "gateway_off" }] });
  await settle();
  assert.deepEqual(p.shown(), ["kp-wait"]);
  assert.equal(p.doc.getElementById("h-wait").textContent, "Model keys aren’t switched on yet");
  p = page({ "GET /gateway/key": () => [401, { ok: false, error: "unauthorized" }] });
  await settle();
  assert.equal(p.doc.getElementById("h-wait").textContent, "Sign in to make a key");
});

test("model key: the .env block points at this site's own service, and the page talks to fde-backend only", async () => {
  const p = page({ "GET /gateway/key": status({ active: false }) });
  await settle();
  assert.equal(p.doc.getElementById("kp-env").textContent, "FDE_GATEWAY_BASE_URL=" + RUN + "/gateway\nFDE_GATEWAY_KEY=fdeg_your_key\nAWS_BEARER_TOKEN_BEDROCK=fdeg_your_key");
  assert.deepEqual(p.calls, ["GET /gateway/key"]);
  assert.doesNotMatch(SRC, /localStorage\.setItem|sessionStorage|console\.(log|error|warn|info|debug)/, "nothing is stored or logged");
});

test("model key: listed in pages.js and in learners' avatar menu", () => {
  assert.match(read("pages.js"), /file: "model-key\.html", group: "Weekly work", title: "Your model key"/);
  assert.match(read("learner.js"), /setAttribute\("href", "model-key\.html"\)/);
});
