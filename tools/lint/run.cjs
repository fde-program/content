"use strict";
/* Fails if a removed design comes back (retired.cjs), then lints next/ with ESLint, Stylelint and HTML-validate, and
   compares each file's count per rule with baseline.json.
     node tools/lint/run.cjs            check
     node tools/lint/run.cjs --all      also print the problems the baseline allows
     node tools/lint/run.cjs --lower    write lower counts to baseline.json; refuses to raise one
   The pinned packages install into a cache folder outside the repo, because
   tests/test_week7_week8_archify_visuals.py fails on any node_modules here. */
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { compareCounts } = require("../design-tokens.cjs");
const { retired, HELP } = require("./retired.cjs");

const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");
const BASELINE = path.join(HERE, "baseline.json");
const has = (flag) => process.argv.includes(flag);

const key = crypto.createHash("sha256").update(fs.readFileSync(path.join(HERE, "package-lock.json"))).digest("hex").slice(0, 16);
const cache = path.join(process.env.FDE_LINT_CACHE || path.join(os.homedir(), ".cache", "fde-content-lint"), key);
const installed = path.join(cache, "installed");
if (!fs.existsSync(installed)) {
  fs.mkdirSync(cache, { recursive: true });
  for (const f of ["package.json", "package-lock.json"]) fs.copyFileSync(path.join(HERE, f), path.join(cache, f));
  const npm = spawnSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: cache, stdio: "inherit" });
  if (npm.status !== 0) process.exit(npm.status || 1);
  fs.writeFileSync(installed, "");
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), "fde-lint-"));
process.on("exit", () => fs.rmSync(work, { recursive: true, force: true }));

const problem = (file, rule, line, text) => ({ file: path.relative(ROOT, file).split(path.sep).join("/"), rule: rule || "parse-error", line, text });
const LINTERS = {
  eslint: {
    args: ["eslint/bin/eslint.js", "--config", "tools/lint/eslint.config.cjs", "--format", "json", "next"],
    read: (d) => d.flatMap((f) => f.messages.map((m) => problem(f.filePath, m.ruleId, m.line, m.message))),
  },
  stylelint: {
    args: ["stylelint/bin/stylelint.mjs", "next/**/*.css", "--config", "tools/lint/stylelint.config.cjs", "--config-basedir", cache, "--formatter", "json"],
    read: (d) => d.flatMap((f) => f.warnings.map((m) => problem(f.source, m.rule, m.line, m.text))),
  },
  "html-validate": {
    args: ["html-validate/bin/html-validate.mjs", "--config", "tools/lint/htmlvalidate.json", "--formatter", "json", "next/*.html"],
    read: (d) => d.flatMap((f) => f.messages.map((m) => problem(f.filePath, m.ruleId, m.line, m.message))),
  },
};

// Output goes to files: html-validate exits before a pipe has taken all of it.
function lint(name) {
  const { args: [bin, ...args], read } = LINTERS[name];
  const files = ["out", "err"].map((s) => path.join(work, `${name}.${s}`));
  const [out, err] = files.map((f) => fs.openSync(f, "w"));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(cache, "node_modules", bin), ...args],
      { cwd: ROOT, env: { ...process.env, FDE_LINT_MODULES: cache }, stdio: ["ignore", out, err] });
    child.on("error", reject);
    child.on("close", () => {
      [out, err].forEach((fd) => fs.closeSync(fd));
      const text = files.map((f) => fs.readFileSync(f, "utf8"));
      const json = text.find((s) => s.trimStart().startsWith("["));
      if (!json) return reject(new Error(`${name} gave no results:\n${text.join("\n")}`));
      resolve(read(JSON.parse(json)));
    });
  });
}

async function main() {
  const names = Object.keys(LINTERS);
  const results = await Promise.all(names.map(lint));
  const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : has("--lower") ? null : {};
  const next = {};
  let failed = false;
  names.forEach((name, i) => {
    const counts = {};
    for (const p of results[i].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))) {
      counts[p.file] ||= {};
      counts[p.file][p.rule] = (counts[p.file][p.rule] || 0) + 1;
    }
    next[name] = counts;
    const { raised, lowered } = base ? compareCounts(counts, base[name] || {}) : { raised: [], lowered: [] };
    const over = new Set(raised.map((r) => r.split(" ").slice(0, 2).join(" ")));
    for (const p of results[i]) if (has("--all") || over.has(`${p.file}: ${p.rule}`)) console.log(`${p.file}:${p.line} ${p.rule} ${p.text}`);
    const parse = results[i].some((p) => p.rule === "parse-error");
    const bad = parse || raised.length > 0 || (lowered.length > 0 && !has("--lower"));
    failed ||= bad;
    console.log(`${bad ? "FAIL" : "ok  "} ${name}: ${results[i].length} problems, all in the baseline: ${raised.length === 0 && !parse ? "yes" : "no"}`);
    for (const r of raised) console.log(`  went up    ${r}`);
    for (const l of lowered) console.log(`  went down  ${l}`);
    if (lowered.length && !has("--lower")) console.log("  Fewer problems. Run: node tools/lint/run.cjs --lower");
  });
  const old = retired(ROOT);
  console.log(`${old.length ? "FAIL" : "ok  "} retired: ${old.length} old files or styles came back`);
  if (old.length) console.log(`${old.map((line) => `  ${line}`).join("\n")}\n  ${HELP}`);
  failed ||= old.length > 0;
  if (has("--lower") && !failed) {
    fs.writeFileSync(BASELINE, JSON.stringify(next, null, 2) + "\n");
    console.log("Wrote tools/lint/baseline.json");
  }
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
