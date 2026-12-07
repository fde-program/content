"use strict";
// next/ask.js: on a signed-in Week 1 lesson day, Ask starts its study-assistant session with an id the service knows.
// The service (fde-backend src/reading-index.js) lists Days 2-4 as reading parts w01dNa / w01dNb, so a bare
// w01d2 was refused and Ask fell back to drafted replies. Runs the real script against the page model.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const src = fs.readFileSync(path.join(__dirname, "..", "next", "ask.js"), "utf8");
function store() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }

async function startBody(day, signedIn = true) {
  const doc = new Document('<html><head><meta name="fde-day" content="' + day + '"><title>Day</title></head><body data-ask-context="' + day + '"></body></html>');
  doc.readyState = "complete";
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  if (!proto.removeChild) proto.removeChild = function (c) { c.remove(); return c; };
  const calls = [];
  const fetch = (url, opts) => {
    calls.push({ url, body: opts && opts.body ? JSON.parse(opts.body) : null });
    const out = /\/reading\/start$/.test(url) ? { ok: true, sessionId: "s1" } : { ok: true, reply: "Answer." };
    return Promise.resolve({ ok: true, json: () => Promise.resolve(out) });
  };
  const win = { document: doc, location: { pathname: "/next/" + day + ".html" }, localStorage: store(), sessionStorage: store(),
    FDE: {}, FDE_RUN_URL: "https://run.example", ASK_CONTEXT: { [day]: { kind: "lesson", w: 1, d: +day.slice(-1), page: "Week 1", delivers: [] } },
    FDE_getIdentity: () => (signedIn ? { code: "SYNTHETIC", role: "learner" } : null),
    fetch, setTimeout, clearTimeout, addEventListener() {}, matchMedia: () => ({ matches: true, addEventListener() {} }),
    requestAnimationFrame: (f) => f() };
  win.window = win;
  vm.runInNewContext(src, win);
  const form = doc.querySelector(".ask-form");
  doc.querySelector("#ask-input").value = "What does today cover?";
  form.dispatch("submit", { type: "submit", preventDefault() {} });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  return calls.find((c) => /\/reading\/start$/.test(c.url));
}

test("AC-ASKID-1: Week 1 Days 2-4 start the session on the day's second reading part, which can load the first", async () => {
  for (const [day, id] of [["w01d2", "w01d2b"], ["w01d3", "w01d3b"], ["w01d4", "w01d4b"]]) {
    const start = await startBody(day);
    assert.ok(start, day + ": Ask calls /reading/start");
    assert.equal(start.body.reading, id, day + " asks for " + id);
  }
});

test("AC-ASKID-2: days the service lists by the day itself keep their own id", async () => {
  for (const day of ["w01d1", "w01d5", "w02d1"]) assert.equal((await startBody(day)).body.reading, day);
});

test("AC-ASKID-3: signed out, Ask makes no service call", async () => {
  assert.equal(await startBody("w01d2", false), undefined);
});

test("AC-ASKID-4: every id Ask sends for a Week 1 to 5 day is one the service catalog lists", () => {
  const map = Function("return " + /var READING_ID = (\{[^}]*\})/.exec(src)[1])();
  const catalog = new Set(["w01d1", "w01d2a", "w01d2b", "w01d3a", "w01d3b", "w01d4a", "w01d4b", "w01d5"]);
  for (let d = 1; d <= 5; d++) { const day = "w01d" + d; assert.ok(catalog.has(map[day] || day), day + " -> " + (map[day] || day)); }
});
