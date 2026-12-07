"use strict";
// next/ask.js: "Open Day N" in Ask's drafted replies opens that day's page in next/, never the missing lesson.html.
// Runs the real script against the page model, signed out, so replies are drafted from the page's context.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const dir = path.join(__dirname, "..", "next");
const src = fs.readFileSync(path.join(dir, "ask.js"), "utf8");
function store() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
function loadGlobal(file, name) { const w = {}; vm.runInNewContext(fs.readFileSync(path.join(dir, file), "utf8"), { window: w }); return w[name]; }
const CONTEXT = loadGlobal("ask-context.js", "ASK_CONTEXT");
const PAGES = loadGlobal("pages.js", "PAGES");

async function laterReply(key) {
  const doc = new Document('<html><head><title>Day</title></head><body data-ask-context="' + key + '"></body></html>');
  doc.readyState = "complete";
  const win = { document: doc, location: { pathname: "/next/" + key + ".html" }, localStorage: store(), sessionStorage: store(),
    fetch: () => Promise.resolve({ ok: false }), FDE: { reducedMotion: () => true }, ASK_CONTEXT: CONTEXT, PAGES, setTimeout, clearTimeout, addEventListener() {},
    matchMedia: () => ({ matches: true, addEventListener() {} }), requestAnimationFrame: (f) => f() };
  win.window = win;
  vm.runInNewContext(src, win);
  doc.querySelector("#ask-input").value = "What is coming later this week?";
  doc.querySelector(".ask-form").dispatch("submit", { type: "submit", preventDefault() {} });
  await new Promise((r) => setTimeout(r, 5));
  const msgs = doc.querySelectorAll(".ask-bot");
  return msgs[msgs.length - 1];
}

test("AC-DAYLINK-1: on a Week 1 day, Open Day N links to that day's page in next/", async () => {
  for (const [key, next] of [["w01d1", "w01d2.html"], ["w01d3", "w01d4.html"], ["w05d2", "w05d3.html"]]) {
    const msg = await laterReply(key);
    const a = msg.querySelector("a");
    assert.ok(a, key + ": the reply links the next day");
    assert.equal(a.getAttribute("href"), next, key);
    assert.ok(fs.existsSync(path.join(dir, next)), next + " exists in next/");
  }
});

test("AC-DAYLINK-2: a day with no page in next/ yet is named, not linked", async () => {
  const msg = await laterReply("w06d1");
  assert.equal(msg.querySelector("a"), null, "no link to a page that does not exist");
  assert.match(msg.textContent, /Day 2 is next/);
});

test("AC-DAYLINK-3: Ask never links lesson.html, which is not a page in next/", () => {
  assert.ok(!fs.existsSync(path.join(dir, "lesson.html")));
  assert.doesNotMatch(src, /href = "lesson\.html"/);
});
