"use strict";
/* Fails when a baseline file allows more than the base branch does. GitHub runs it on every pull request.
     node tools/baseline-guard.cjs origin/main */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { compareCounts } = require("./design-tokens.cjs");

const ROOT = path.join(__dirname, "..");
const run = (command, args, options) => execFileSync(command, args, { maxBuffer: 1 << 30, ...options });

const tokenCounts = ({ styles, oldStylesheetPages }) => ({ styles, pages: Object.fromEntries(oldStylesheetPages.map((p) => [p, { "loads the old stylesheet": 1 }])) });
function knownFailures(text) {
  const names = text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  return { tests: Object.fromEntries(names.map((n) => [n, { "known failure": 1 }])) };
}

const lintBaseline = (file) => ({ parse: JSON.parse, recount: ["tools/lint/run.cjs", "--counts", file] });
const BASELINES = {
  "tools/design-tokens-baseline.json": { parse: (text) => tokenCounts(JSON.parse(text)), recount: ["tools/design-tokens.cjs", "--counts"] },
  "tools/lint/baseline.json": lintBaseline("tools/lint/baseline.json"),
  "tools/lint/one-owner-baseline.json": lintBaseline("tools/lint/one-owner-baseline.json"),
  "tests/known_failures.txt": { parse: knownFailures },
};

function highest(a, b) {
  if (typeof a === "number" || typeof b === "number") return Math.max(a || 0, b || 0);
  return Object.fromEntries(Object.keys({ ...a, ...b }).map((key) => [key, highest(a?.[key], b?.[key])]));
}

function raised(now, base) {
  return Object.keys(now).flatMap((section) => compareCounts(now[section], base[section] || {}).raised);
}

function refused(now, base, recount) {
  const up = raised(now, base);
  return up.length && recount ? raised(now, highest(base, recount())) : up;
}

function countOnBase(ref, file) {
  const { parse, recount } = BASELINES[file];
  const tree = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "fde-base-")));
  try {
    run("tar", ["-x", "-C", tree], { input: run("git", ["archive", ref], { cwd: ROOT }) });
    fs.rmSync(path.join(tree, "tools"), { recursive: true, force: true });
    fs.cpSync(path.join(ROOT, "tools"), path.join(tree, "tools"), { recursive: true });
    return parse(run(process.execPath, recount, { cwd: tree, encoding: "utf8" }));
  } finally {
    fs.rmSync(tree, { recursive: true, force: true });
  }
}

function guard(ref) {
  return Object.entries(BASELINES).flatMap(([file, { parse, recount }]) => {
    const onBase = run("git", ["ls-tree", "--name-only", ref, "--", file], { cwd: ROOT, encoding: "utf8" }).trim();
    if (!fs.existsSync(path.join(ROOT, file))) return onBase ? [`${file}: deleted`] : [];
    const now = parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
    const base = onBase ? parse(run("git", ["show", `${ref}:${file}`], { cwd: ROOT, encoding: "utf8" })) : {};
    return refused(now, base, recount && (() => countOnBase(ref, file))).map((r) => `${file}: ${r}`);
  });
}

module.exports = { BASELINES, refused, highest, countOnBase };

if (require.main === module) {
  const ref = process.argv[2];
  if (!ref) { console.error("Give the base branch, such as origin/main."); process.exit(2); }
  const problems = guard(ref);
  if (problems.length) {
    console.error(`These baselines allow more than ${ref} does, and more than these rules find in its own files. Fix the new problems instead:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`No baseline allows more than it does on ${ref}.`);
}
