"use strict";
/* The pinned linters and parsers. They install into a cache folder outside the repo, because
   tests/test_week7_week8_archify_visuals.py fails on any node_modules here. */
const crypto = require("node:crypto");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const lock = fs.readFileSync(path.join(__dirname, "package-lock.json"));
const key = crypto.createHash("sha256").update(lock).digest("hex").slice(0, 16);
const cache = path.join(process.env.FDE_LINT_CACHE || path.join(os.homedir(), ".cache", "fde-content-lint"), key);

// npm writes to stderr, so a caller's own output stays readable by a program.
function install() {
  const installed = path.join(cache, "installed");
  if (fs.existsSync(installed)) return cache;
  fs.mkdirSync(cache, { recursive: true });
  for (const f of ["package.json", "package-lock.json"]) fs.copyFileSync(path.join(__dirname, f), path.join(cache, f));
  const npm = spawnSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: cache, stdio: ["ignore", 2, 2] });
  if (npm.status !== 0) throw new Error("npm ci failed for the pinned linters");
  fs.writeFileSync(installed, "");
  return cache;
}

const load = (name) => createRequire(path.join(install(), "index.js"))(name);

module.exports = { install, load };
