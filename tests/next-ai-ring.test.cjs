"use strict";
// Today's AI use around the learner's avatar (next/ai-ring.js, loaded by next/learner.js).
// Charles, Dec 7: "do we have anything to show them their ai limit on the site? Maybe on their profile theirs a ring
// that fills around it and when you click your profile it shows the actual usage percentage?"
// The numbers are GET /me/progress's ai part (fde-backend PR 43): {metered, today:{usd,n,byFeature}, limit, paused, trend}.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const NEXT = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const ringSrc = read("ai-ring.js");
const learnerSrc = read("learner.js");
const tick = () => new Promise((r) => setTimeout(r, 0));

function store(init) { const m = new Map(Object.entries(init || {})); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
function patch(doc) {
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  proto.insertBefore = function (node, ref) {
    if (node.parentNode) node.remove();
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (i < 0) return this.appendChild(node);
    this.childNodes.splice(i, 0, node); node.parentNode = this; return node;
  };
  proto.contains = function (n) { for (; n; n = n.parentNode) if (n === this) return true; return false; };
  Object.defineProperty(doc, "head", { get() { return doc.querySelector("head"); } });
  doc.dispatchEvent = function (e) { return doc.dispatch(e.type, e); };
}
const TOPBAR = '<header class="topbar"><div class="topbar-in"><a class="brand" href="index.html">FDE program</a><nav class="topnav"></nav></div></header>';
const ai = (over) => Object.assign({ metered: true, today: { usd: 0.42, n: 17, byFeature: {} }, limit: 1, paused: null, trend: [] }, over || {});

async function page(identity, reply) {
  const doc = new Document("<html><head></head><body>" + TOPBAR + "</body></html>");
  doc.readyState = "complete";
  patch(doc);
  const calls = [];
  const win = { document: doc, localStorage: store({ fde_identity: JSON.stringify(identity), fde_session: "tok.sig" }), sessionStorage: store(),
    FDE: {}, FDE_RUN_URL: "https://service.example/", location: { reload() {} }, addEventListener() {}, setTimeout, clearTimeout,
    atob: (s) => Buffer.from(s, "base64").toString("binary"), URL, Image: function () { return doc.createElement("img"); },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
    fetch: async (url, init) => { calls.push({ url, init }); const r = reply(calls.length); return { ok: r.status === 200, status: r.status, json: async () => r.body }; } };
  win.window = win;
  vm.runInNewContext(ringSrc, win);
  vm.runInNewContext(learnerSrc, win);
  await tick(); await tick(); await tick();
  return { doc, win, calls };
}
const learner = { code: "SYNTHETIC-CODE", name: "Avery Quinn", role: "learner" };

test("AC-AIRING-1: a learner's avatar gets a ring filled to today's share of the daily limit, from GET /me/progress", async () => {
  const p = await page(learner, () => ({ status: 200, body: { ok: true, week: 1, ai: ai() } }));
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0].url, "https://service.example/me/progress", "the existing route, no new one");
  assert.equal(p.calls[0].init.headers.authorization, "Bearer tok.sig");
  const ring = p.doc.querySelector(".av-btn .av-ring");
  assert.ok(ring, "the ring sits inside the avatar button");
  assert.equal(ring.getAttribute("data-tone"), "ok");
  const C = p.win.FDE_AI_RING._test.C;
  assert.equal(p.doc.querySelector(".av-ring-fill").getAttribute("stroke-dashoffset"), (C * 0.58).toFixed(2), "42% filled");
  assert.match(p.doc.querySelector(".av-btn").getAttribute("aria-label"), /AI use today 42% of your daily limit$/);
});

test("AC-AIRING-2: opening the menu shows the exact percent, dollars and when it resets", async () => {
  const p = await page(learner, () => ({ status: 200, body: { ok: true, ai: ai() } }));
  p.doc.querySelector(".av-btn").dispatch("click");
  const row = p.doc.querySelector(".av-menu .av-ai");
  assert.equal(row.hidden, false);
  assert.equal(row.getAttribute("role"), "status");
  assert.equal(row.querySelector("b").textContent, "AI help today");
  assert.equal(row.querySelector(".av-ai-pct").textContent, "42% of your daily limit. ", "the words after the percent are for screen readers");
  assert.equal(row.querySelector(".d").textContent, "$0.42 of $1.00, back at midnight ET");
  assert.equal(p.calls.length, 1, "opening the menu reuses the answer kept in this tab");
});

test("AC-AIRING-3: amber from 80% of the limit, red at it, and a paused learner sees why", () => {
  const { state, words } = (() => { const w = { document: { dispatchEvent() {} }, CustomEvent: class {} }; w.window = w; vm.runInNewContext(ringSrc, w); return w.FDE_AI_RING._test; })();
  assert.equal(state(ai({ today: { usd: 0.79 } })).tone, "ok");
  assert.equal(state(ai({ today: { usd: 0.8 } })).tone, "near", "AI_NEAR_PCT 0.8, when trainers are alerted");
  const full = state(ai({ today: { usd: 1.04 } }));
  assert.equal(full.tone, "fault");
  assert.equal(full.pct, 104, "the exact share, even past the limit");
  assert.equal(full.fill, 1, "the ring stops at full");
  const capped = state(ai({ today: { usd: 1 }, paused: { reason: "daily_cap", until: null } }));
  assert.equal(capped.tone, "fault");
  assert.match(words(capped).sub, /^Paused: you've reached today's limit\. It resets at midnight Eastern, and your trainer can lift it\.$/);
  const burst = state(ai({ today: { usd: 0.1 }, paused: { reason: "burst", until: "2026-12-07T15:10:00Z" } }));
  assert.equal(burst.tone, "fault", "any pause shows red");
  assert.match(words(burst).label, /, paused$/);
  assert.equal(state(ai({ limit: 0.5, today: { usd: 0.25 } })).pct, 50, "a trainer's lower limit for this learner is the one shown");
  for (const off of [null, { metered: false }, ai({ limit: 0 })]) assert.equal(state(off), null, "nothing to draw");
});

test("AC-AIRING-4: no ring for trainers, when the route fails, or when AI isn't metered", async () => {
  const t = await page({ code: "SYNTHETIC-CODE", name: "Tess Trainer", role: "trainer" }, () => ({ status: 200, body: { ok: true, ai: ai() } }));
  assert.equal(t.calls.length, 0, "a trainer's menu doesn't ask");
  assert.equal(t.doc.querySelector(".av-menu .av-ai"), null);
  const down = await page(learner, () => ({ status: 500, body: { ok: false } }));
  assert.equal(down.doc.querySelector(".av-ring"), null);
  assert.equal(down.doc.querySelector(".av-menu .av-ai").hidden, true);
  const off = await page(learner, () => ({ status: 200, body: { ok: true, ai: { metered: false } } }));
  assert.equal(off.doc.querySelector(".av-ring"), null);
  assert.equal(off.doc.querySelector(".av-menu .av-ai").hidden, true);
});

test("AC-AIRING-5: the Your progress page shares its answer, and the colours come from the shell", () => {
  assert.match(read("progress-data.js"), /new root\.CustomEvent\("fde-ai-today", \{ detail: \{ ai: route\.ai \|\| null, cloud: route\.cloud \|\| "", work: ring && ring\.work \? ring\.work\(route\) : undefined \} \}\)/);
  assert.match(ringSrc, /D\.addEventListener\("fde-ai-today"/);
  assert.match(ringSrc, /var NEAR = 0\.8;\s+\/\/ fde-backend wrangler\.toml:72 AI_NEAR_PCT/);
  assert.doesNotMatch(ringSrc, /innerHTML|XMLHttpRequest|sendBeacon/);
  const css = read("learner.css");
  assert.match(css, /\.av-ring\[data-tone="near"\] \.av-ring-fill \{ stroke: var\(--degraded\); \}/);
  assert.match(css, /\.av-ring\[data-tone="fault"\] \.av-ring-fill \{ stroke: var\(--fault\); \}/);
  assert.match(css, /\.av-ring \{ position: absolute; inset: 0; pointer-events: none; \}/, "the ring never takes the click");
  const reg = JSON.parse(read("viz/registry.json"));
  assert.ok(reg.components.some((c) => c.id === "ai-ring" && c.files.includes("next/ai-ring.js")), "in the template registry");
});
