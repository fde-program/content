"use strict";
// next/shell.html is a design reference, not a learner page: search leaves it out, and its links stay inside next/.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const dir = path.join(__dirname, "..", "next");
const html = fs.readFileSync(path.join(dir, "shell.html"), "utf8");
const win = {}; vm.runInNewContext(fs.readFileSync(path.join(dir, "pages.js"), "utf8"), { window: win });

test("AC-SHELLREF-1: search and the resources index do not list the shell page", () => {
  assert.ok(!win.PAGES.some((p) => p.file === "shell.html"));
});

test("AC-SHELLREF-2: every link on the shell page stays in next/", () => {
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length > 0);
  for (const h of hrefs) assert.ok(!h.startsWith("../") && !/^[a-z]+:/i.test(h) && !h.startsWith("/"), "links outside next/: " + h);
  assert.doesNotMatch(html, /"\.\.\/weeks\//, "search no longer jumps to the old lesson pages");
  assert.doesNotMatch(html, /FDE\.onJump\s*=/, "search uses the shared jump, which opens next/ pages");
});
