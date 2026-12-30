"use strict";
/* Lints next/ with ESLint, Stylelint and HTML-validate, assets/js with ESLint, and the whole site with one-owner.cjs.
   Each file's count per rule may not pass its baseline file.
     node tools/lint/run.cjs                              check
     node tools/lint/run.cjs --all                        also print the problems the baselines allow
     node tools/lint/run.cjs --lower                      write lower counts; refuses to raise one
     node tools/lint/run.cjs --first-counts origin/main   write a new or wider rule's counts, up to what origin/main's own files have
     node tools/lint/run.cjs --counts <baseline file>     print that file as it would be today, for baseline-guard.cjs */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { compareCounts } = require("../design-tokens.cjs");
const { highest, countOnBase } = require("../baseline-guard.cjs");
const { install } = require("./packages.cjs");

const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");
const BASELINES = {
  "tools/lint/baseline.json": ["eslint", "stylelint", "html-validate"],
  "tools/lint/one-owner-baseline.json": ["one-owner"],
};
const has = (flag) => process.argv.includes(flag);
const valueOf = (flag) => (has(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined);

const cache = install();
const work = fs.mkdtempSync(path.join(os.tmpdir(), "fde-lint-"));
process.on("exit", () => fs.rmSync(work, { recursive: true, force: true }));

const problem = (file, rule, line, text) => ({ file: path.relative(ROOT, file).split(path.sep).join("/"), rule: rule || "parse-error", line, text });
const LINTERS = {
  eslint: {
    args: ["eslint/bin/eslint.js", "--config", "tools/lint/eslint.config.cjs", "--format", "json", "next", "assets/js"],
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
  "one-owner": {
    args: [path.join(HERE, "one-owner.cjs")],
    read: (d) => d.map((m) => problem(path.join(ROOT, m.file), m.rule, m.line, m.message)),
  },
};

// Output goes to files: html-validate exits before a pipe has taken all of it.
function lint(name) {
  const { args: [bin, ...args], read } = LINTERS[name];
  const files = ["out", "err"].map((s) => path.join(work, `${name}.${s}`));
  const [out, err] = files.map((f) => fs.openSync(f, "w"));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.resolve(cache, "node_modules", bin), ...args],
      { cwd: ROOT, env: { ...process.env, FDE_LINT_MODULES: cache }, stdio: ["ignore", out, err] });
    child.on("error", reject);
    child.on("close", () => {
      [out, err].forEach((fd) => fs.closeSync(fd));
      const text = files.map((f) => fs.readFileSync(f, "utf8"));
      const json = text.find((s) => s.trimStart().startsWith("["));
      if (!json) return reject(new Error(`${name} gave no results:\n${text.join("\n")}`));
      resolve(read(JSON.parse(json)).sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)));
    });
  });
}

function count(problems) {
  const counts = {};
  for (const { file, rule } of problems) {
    counts[file] ||= {};
    counts[file][rule] = (counts[file][rule] || 0) + 1;
  }
  return counts;
}

function reportIsGood(name, problems, allowed) {
  const { raised, lowered } = compareCounts(count(problems), allowed);
  const over = new Set(raised.map((r) => r.split(" ").slice(0, 2).join(" ")));
  for (const p of problems) if (has("--all") || over.has(`${p.file}: ${p.rule}`)) console.log(`${p.file}:${p.line} ${p.rule} ${p.text}`);
  const inBaseline = raised.length === 0 && !problems.some((p) => p.rule === "parse-error");
  const good = inBaseline && (lowered.length === 0 || writes);
  console.log(`${good ? "ok  " : "FAIL"} ${name}: ${problems.length} problems, all in the baseline: ${inBaseline ? "yes" : "no"}`);
  for (const r of raised) console.log(`  went up    ${r}`);
  for (const l of lowered) console.log(`  went down  ${l}`);
  if (lowered.length && !writes) console.log("  Fewer problems. Run: node tools/lint/run.cjs --lower");
  return good;
}

const firstCountsFrom = valueOf("--first-counts");
const writes = has("--lower") || has("--first-counts");
const write = (file, counts) => fs.writeFileSync(path.join(ROOT, file), JSON.stringify(counts, null, 2) + "\n");
const read = (file) => (fs.existsSync(path.join(ROOT, file)) ? JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8")) : {});

async function run(names) {
  const problems = await Promise.all(names.map(lint));
  return Object.fromEntries(names.map((name, i) => [name, problems[i]]));
}
const countAll = (names, problems) => Object.fromEntries(names.map((name) => [name, count(problems[name])]));

async function main() {
  const only = valueOf("--counts");
  if (only) return console.log(JSON.stringify(countAll(BASELINES[only], await run(BASELINES[only]))));

  const problems = await run(Object.keys(LINTERS));
  const good = Object.entries(BASELINES).map(([file, names]) => {
    const allowed = firstCountsFrom ? highest(read(file), countOnBase(firstCountsFrom, file)) : read(file);
    return names.map((name) => reportIsGood(name, problems[name], allowed[name] || {})).every(Boolean);
  }).every(Boolean);
  if (writes && good) {
    for (const [file, names] of Object.entries(BASELINES)) write(file, countAll(names, problems));
    console.log(`Wrote ${Object.keys(BASELINES).join(" and ")}`);
  }
  process.exitCode = good ? 0 : 1;
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
