"use strict";
// next/dayvideo.js: today's video opens by itself only where it cannot trap the lesson (Charles, Dec 3).
// Runs the real script against a small fake page and counts how often the player opens on arrival.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const src = fs.readFileSync(path.join(__dirname, "..", "next", "dayvideo.js"), "utf8");

function store(broken) {
  const m = new Map();
  return {
    getItem: (k) => { if (broken) throw new Error("blocked"); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (broken) throw new Error("blocked"); m.set(k, String(v)); },
    removeItem: (k) => { if (broken) throw new Error("blocked"); m.delete(k); },
  };
}
function el() {
  return { hidden: true, checked: false, muted: false, paused: true, volume: 1, textContent: "",
    addEventListener() {}, getAttribute: () => "w01d1", querySelector: () => ({ textContent: "" }),
    play: () => Promise.resolve(), pause() {} };
}
// one page load; returns how many times the player opened by itself
function arrive({ local = store(false), session = store(false), framed = false, height = 900, hash = "", clear, count = {} } = {}) {
  let opened = 0;
  Object.defineProperty(count, "n", { get: () => opened });
  const dlg = Object.assign(el(), { open: false, showModal() { opened++; this.open = true; }, close() { this.open = false; } });
  const byId = { dv: dlg, "dv-video": el(), "dv-unmute": el(), "dv-auto": el(), "dv-fab": el() };
  const win = { innerHeight: height, localStorage: local, sessionStorage: session, FDE_FIRST_VISIT_CLEAR: clear };
  win.self = win; win.top = framed ? {} : win;
  const ctx = Object.assign(win, {
    window: win, location: { hash },
    document: { getElementById: (i) => byId[i] || null, addEventListener() {}, querySelector: () => null },
  });
  vm.runInNewContext(src, ctx);
  return opened;
}

test("AC-VIDEO-1: the video opens by itself on a first visit, and not again on the next visit in a new session", () => {
  const local = store(false);
  assert.equal(arrive({ local }), 1, "first visit opens it");
  assert.equal(arrive({ local, session: store(false) }), 0, "a new browser session does not open it again");
});

test("AC-VIDEO-2: inside a frame (a preview) it never opens by itself", () => {
  assert.equal(arrive({ framed: true }), 0);
});

test("AC-VIDEO-3: when the browser keeps no storage it never opens by itself", () => {
  assert.equal(arrive({ local: store(true), session: store(true) }), 0);
});

test("AC-VIDEO-4: in a window too short for the whole player it never opens by itself", () => {
  assert.equal(arrive({ height: 500 }), 0);
});

test("AC-VIDEO-5: a deep link to a section still lands on that section", () => {
  assert.equal(arrive({ hash: "#finish" }), 0);
});

test("AC-VIDEO-6: it waits for the sign-in card and the privacy notice, then opens", async () => {
  let accept; const clear = new Promise((r) => { accept = r; }), count = {}, local = store(false);
  arrive({ clear, count, local });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(count.n, 0, "nothing opens over the notice");
  assert.equal(local.getItem("fde-d:video-shown:w01d1"), null, "and it isn't counted as shown");
  accept();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(count.n, 1, "it opens once the notice is accepted");
});
