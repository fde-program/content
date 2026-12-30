"use strict";
// viz/walkthrough.js: a first-visit tour never opens over the privacy notice or the day's video.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "..", "next", "viz", "walkthrough.js"), "utf8");
const tick = () => new Promise((r) => setTimeout(r, 5));

test("AC-FIRST-VISIT-TOUR: the tour waits for the notice, then for an open window to close", async () => {
  let accept, looked = 0, onClose = null, open = true;
  const video = { addEventListener: (t, f) => { onClose = f; } };
  const ctx = { FDE_FIRST_VISIT_CLEAR: new Promise((r) => { accept = r; }), location: { search: "" }, setTimeout, Promise,
    localStorage: { getItem: () => null, setItem() {} },
    document: { cookie: "", querySelector: (s) => (s === "dialog[open]" ? (open ? video : null) : (looked++, null)) } };
  ctx.window = ctx;
  vm.runInNewContext(src, ctx);
  ctx.FDEViz.walkthrough.firstVisit("t", [{ target: "#a" }]);
  await tick(); assert.equal(onClose, null, "the notice is still up");
  accept(); await tick(); assert.equal(typeof onClose, "function"); assert.equal(looked, 0, "the video is open");
  open = false; onClose(); await tick(); assert.equal(looked, 1, "now the tour starts");
});
