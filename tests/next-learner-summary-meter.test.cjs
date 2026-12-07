"use strict";
// next/learner.js: the end-of-day summary shows how far the text is toward the character minimum, typed or dictated
// (Charles, Dec 6: "dictate should show a progress to completion since there is a character minimum threshold").
// Runs the real script against the page model with a fake sign-in and a fake speech recognizer.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const src = fs.readFileSync(path.join(__dirname, "..", "next", "learner.js"), "utf8");
const MIN = Number(/var MIN_CHARS = (\d+);/.exec(src)[1]);

function store() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
function page() {
  const doc = new Document('<html><head><meta name="fde-day" content="w01d1"><meta name="fde-concepts" content="a,b"></head><body><div id="row"></div></body></html>');
  doc.readyState = "complete";
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  proto.dispatchEvent = function (e) { return this.dispatch(e.type, e); };
  const recs = [];
  class FakeSR { constructor() { recs.push(this); this.started = 0; } start() { this.started++; } stop() { this.stopped = true; } }
  const local = store(); local.setItem("fde_identity", JSON.stringify({ code: "SYNTHETIC", name: "Learner", role: "learner" }));
  const win = { document: doc, localStorage: local, sessionStorage: store(), FDE: {}, FDE_RUN_URL: "", webkitSpeechRecognition: FakeSR,
    CustomEvent: class { constructor(t) { this.type = t; } }, Event: class { constructor(t) { this.type = t; } }, addEventListener() {}, setTimeout, clearTimeout };
  win.window = win;
  vm.runInNewContext(src, win);
  const row = doc.getElementById("row");
  assert.equal(win.FDE_LEARNER.renderFinish(row, { checksDone: 0, checksTotal: 1 }), true);
  return { doc, row, recs, box: row.querySelector("textarea"), meter: () => row.querySelector('[role="progressbar"]') };
}
function type(p, text) { p.box.value = text; p.box.dispatch("input"); }

test("AC-METER-1: the summary shows a progress bar toward the same minimum the Send button enforces", () => {
  const p = page();
  const m = p.meter();
  assert.ok(m, "a progress bar sits with the summary");
  assert.equal(m.getAttribute("aria-valuemin"), "0");
  assert.equal(m.getAttribute("aria-valuemax"), String(MIN));
  assert.equal(m.getAttribute("aria-valuenow"), "0");
  assert.match(p.row.textContent, new RegExp("0 of " + MIN + " characters"));
});

test("AC-METER-2: typing moves the bar and the count; at the minimum it reads as reached", () => {
  const p = page();
  type(p, "x".repeat(120));
  assert.equal(p.meter().getAttribute("aria-valuenow"), "120");
  assert.match(p.row.textContent, new RegExp("120 of " + MIN + " characters"));
  type(p, "x".repeat(MIN + 40));
  assert.equal(p.meter().getAttribute("aria-valuenow"), String(MIN), "the bar stops at the minimum");
  assert.ok(p.meter().hasAttribute("data-full"));
  assert.match(p.row.textContent, /Minimum reached/);
});

test("AC-METER-3: dictated text moves the bar too", () => {
  const p = page();
  const mic = p.row.querySelectorAll("button").find((b) => b.textContent === "Dictate");
  mic.click();
  const rec = p.recs[0];
  rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: "a".repeat(90) }], { isFinal: true })] });
  assert.equal(p.meter().getAttribute("aria-valuenow"), "90");
});

test("AC-METER-4: the count leaves out leading and trailing spaces, as the Send check does", () => {
  const p = page();
  type(p, "   " + "x".repeat(10) + "   ");
  assert.equal(p.meter().getAttribute("aria-valuenow"), "10");
});
