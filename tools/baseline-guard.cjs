"use strict";
/* Fails when a baseline file allows more than it does on the base branch. GitHub runs it on every pull request.
     node tools/baseline-guard.cjs origin/main */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { compare, compareCounts } = require("./design-tokens.cjs");

const ROOT = path.join(__dirname, "..");
const lines = (text) => text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

const RAISED = {
  "tools/design-tokens-baseline.json": (now, base) => compare(JSON.parse(now), JSON.parse(base)).raised,
  "tools/lint/baseline.json": (now, base) => {
    const a = JSON.parse(now), b = JSON.parse(base);
    return Object.keys({ ...a, ...b }).flatMap((linter) => compareCounts(a[linter] || {}, b[linter] || {}).raised);
  },
  "tests/known_failures.txt": (now, base) => lines(now).filter((l) => !lines(base).includes(l)),
};

function guard(ref) {
  return Object.entries(RAISED).flatMap(([file, raised]) => {
    const exists = execFileSync("git", ["ls-tree", "--name-only", ref, "--", file], { cwd: ROOT, encoding: "utf8" }).trim();
    if (!exists) return [];
    const base = execFileSync("git", ["show", `${ref}:${file}`], { cwd: ROOT, encoding: "utf8" });
    if (!fs.existsSync(path.join(ROOT, file))) return [`${file}: deleted`];
    return raised(fs.readFileSync(path.join(ROOT, file), "utf8"), base).map((r) => `${file}: ${r}`);
  });
}

module.exports = { RAISED };

if (require.main === module) {
  const ref = process.argv[2];
  if (!ref) { console.error("Give the base branch, such as origin/main."); process.exit(2); }
  const raised = guard(ref);
  if (raised.length) {
    console.error(`These baselines allow more than ${ref} does. Fix the new problems instead:\n  ${raised.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`No baseline allows more than it does on ${ref}.`);
}
