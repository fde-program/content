"use strict";
// next/learner.js: dictated words show in the summary box while the learner is still speaking (interim results),
// then settle into the final words without repeating them (Charles, Dec 6: "text should render as they speak").
// Runs the real script against the page model with a fake sign-in and a fake speech recognizer.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const src = fs.readFileSync(path.join(__dirname, "..", "next", "learner.js"), "utf8");

function store() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
function page() {
  const doc = new Document('<html><head><meta name="fde-day" content="w01d1"><meta name="fde-concepts" content="a,b"></head><body><div id="row"></div></body></html>');
  doc.readyState = "complete";
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  proto.dispatchEvent = function (e) { return this.dispatch(e.type, e); };
  const recs = [];
  class FakeSR { constructor() { recs.push(this); this.started = 0; this.stopped = 0; } start() { this.started++; } stop() { this.stopped++; } abort() { this.aborted = (this.aborted || 0) + 1; } }
  const local = store(); local.setItem("fde_identity", JSON.stringify({ code: "SYNTHETIC", name: "Learner", role: "learner" }));
  const win = { document: doc, localStorage: local, sessionStorage: store(), FDE: {}, FDE_RUN_URL: "", webkitSpeechRecognition: FakeSR,
    CustomEvent: class { constructor(t) { this.type = t; } }, Event: class { constructor(t) { this.type = t; } }, addEventListener() {}, setTimeout, clearTimeout };
  win.window = win;
  vm.runInNewContext(src, win);
  const row = doc.getElementById("row");
  assert.equal(win.FDE_LEARNER.renderFinish(row, { checksDone: 1, checksTotal: 1 }), true);
  const btn = (t) => row.querySelectorAll("button").find((b) => b.textContent === t);
  return { row, rec: recs[0], box: row.querySelector("textarea"), btn };
}
// One onresult event: a list of [text, isFinal] for results[startIndex..].
function said(rec, startIndex, list) {
  const results = [];
  list.forEach(([t, fin], k) => { results[startIndex + k] = Object.assign([{ transcript: t }], { isFinal: fin }); });
  for (let i = 0; i < startIndex; i++) results[i] = Object.assign([{ transcript: "(earlier)" }], { isFinal: true });
  rec.onresult({ resultIndex: startIndex, results });
}

test("AC-LIVE-1: the recognizer is asked for interim results", () => {
  const p = page();
  assert.equal(p.rec.interimResults, true);
});

test("AC-LIVE-2: words show in the box while still being spoken, before the recognizer settles them", () => {
  const p = page();
  p.btn("Dictate").click();
  said(p.rec, 0, [["the context window", false]]);
  assert.equal(p.box.value, "the context window");
  said(p.rec, 0, [["the context window holds", false]]);
  assert.equal(p.box.value, "the context window holds");
});

test("AC-LIVE-3: the final words replace the live ones, with nothing repeated", () => {
  const p = page();
  p.btn("Dictate").click();
  said(p.rec, 0, [["the context win", false]]);
  said(p.rec, 0, [["The context window holds everything.", true]]);
  assert.equal(p.box.value, "The context window holds everything.");
  said(p.rec, 1, [["then history", false]]);
  assert.equal(p.box.value, "The context window holds everything. then history");
  said(p.rec, 1, [["Then history overflows.", true]]);
  assert.equal(p.box.value, "The context window holds everything. Then history overflows.");
});

test("AC-LIVE-4: text typed before dictating stays in front of the spoken words", () => {
  const p = page();
  p.box.value = "My notes."; p.box.dispatch("input");
  p.btn("Dictate").click();
  said(p.rec, 0, [["and more", false]]);
  assert.equal(p.box.value, "My notes. and more");
});

test("AC-LIVE-5: stopping keeps words that were still showing as live", () => {
  const p = page();
  p.btn("Dictate").click();
  said(p.rec, 0, [["almost done", false]]);
  p.btn("Stop dictating").click();
  p.rec.onend();
  assert.equal(p.box.value, "almost done");
  assert.ok(p.rec.stopped >= 1);
});

test("AC-LIVE-6: the recognizer restarting mid-dictation keeps the live words and repeats nothing", () => {
  const p = page();
  p.btn("Dictate").click();
  said(p.rec, 0, [["first part.", true]]);
  said(p.rec, 1, [["second part", false]]);
  p.rec.onend();                                   // the browser ended its session; the page starts a new one
  assert.equal(p.rec.started, 2);
  assert.equal(p.box.value, "first part. second part");
  said(p.rec, 0, [["Third.", true]]);              // a new session numbers its results from 0 again
  assert.equal(p.box.value, "first part. second part Third.");
});

test("AC-LIVE-7: typing while dictating keeps the typed text", () => {
  const p = page();
  p.btn("Dictate").click();
  said(p.rec, 0, [["spoken.", true]]);
  p.box.value = "spoken. typed"; p.box.dispatch("input");
  said(p.rec, 1, [["more", false]]);
  assert.equal(p.box.value, "spoken. typed more");
});

test("AC-LIVE-8: sending while dictating stops the recognizer first", () => {
  const p = page();
  p.btn("Dictate").click();
  said(p.rec, 0, [["x".repeat(260), true]]);
  p.btn("Send and complete the day").click();
  assert.ok(p.rec.stopped >= 1, "dictation stopped");
  assert.equal(p.btn("Dictate") ? "Dictate" : "", "Dictate", "the button reads Dictate again");
});

test("AC-LIVE-9: typing or fixing a word while it is still being spoken keeps the learner's text, once", () => {
  const p = page();
  p.btn("Dictate").click();
  said(p.rec, 0, [["the contest window", false]]);
  p.box.value = "the context window"; p.box.dispatch("input");      // the learner corrects a misheard word
  said(p.rec, 0, [["the contest window holds", true]]);              // the recognizer settles that same utterance
  assert.equal(p.box.value, "the context window", "the utterance the learner edited is not added a second time");
  assert.ok(p.rec.aborted >= 1, "the rest of that utterance is dropped");
  p.rec.onend();                                                      // the recognizer ends after the abort and restarts
  assert.equal(p.rec.started, 2, "dictation carries on");
  said(p.rec, 0, [["everything", true]]);
  assert.equal(p.box.value, "the context window everything");
});
