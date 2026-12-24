"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { RULES, scan } = require("./one-owner.cjs");

const ROOT = path.join(__dirname, "..", "..");
const found = async (file, source) => (await scan(file, source)).map((hit) => `${hit.line} ${hit.rule?.replace("one-owner/", "")}`);

test("a fresh copy is found under any name, and using the shared part is not", async () => {
  const cases = [
    ["next/new.js", 'var key = "fde_session"; function whoAmI() { return localStorage.getItem(key); }', ["1 session-token"]],
    ["next/new.js", "var t = localStorage.fde_session;", ["1 session-token"]],
    ["next/new.mjs", 'export const key = "fde_session";', ["1 session-token"]],
    ["next/new.js", 'window.FDE_ensureSession().then(start); localStorage.getItem("fde_identity");', []],

    ["next/new.js", 'var home = String(window.FDE_RUN_URL || "");\nfunction ask(p) { return window.fetch(home + p); }', ["2 service-fetch"]],
    ["next/new.js", "async function ask(url) { return fetch(`${url}/me/progress`); }", ["1 service-fetch"]],
    ["next/new.js", 'fetch("https://service.example/me");', ["1 service-fetch"]],
    ["next/new.js", 'var BASE = document.currentScript.src.replace("new.js", ""); fetch(BASE + "a.md"); fetch("w" + n + ".html"); fetch(`w${n}.html`);', []],

    ["next/new.js", 'const safe = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");', ["1 html-escape"]],
    ["next/new.js", 'var MAP = { "&": "&amp;", "<": "&lt;" };', ["1 html-escape"]],
    ["next/new.js", 'el.innerHTML = window.FDE.esc(name); el.innerHTML = "&lt;" + tag; var back = { "&lt;": "<" };', []],

    ["next/new.css", '.t { left: 3px; }\n.s[aria-checked="true"] .t { transform: translateX(16px); }', ["2 on-off-switch"]],
    ["next/new.css", ".t input:checked + i::after { left: 19px; }", ["1 on-off-switch"]],
    ["next/new.css", '.o:checked::after { content: ""; left: 6px; } .o:checked::after { transform: translate(-50%, -50%); } .tab[aria-pressed="true"] { color: red; }', []],

    ["next/new.html", '<p>\n<div class="my-tabs" role="tablist"></div>', ["2 tab-strip"]],
    ["next/new.html", '<div class="tabrow my-tabs" role="tablist"></div>', []],
    ["next/new.js", "el.innerHTML = '<div class=\"my-tabs\" role=\"tablist\" aria-label=\"' + name + '\">';", ["1 tab-strip"]],
    ["next/new.js", "el.innerHTML = `<p>\n<div class=\"switcher\" role=\"tablist\">`;", []],
  ];
  for (const [file, source, expected] of cases) assert.deepEqual(await found(file, source), expected, source);
});

test("scripts and styles inside a page are read, on their own lines", async () => {
  const page = '<p></p>\n<script>\nvar k = "fde_session";\n</script>\n<script type="application/json">{"a": 1}</script>\n<style>\n.s:checked i { left: 9px; }\n</style>';
  assert.deepEqual(await found("next/new.html", page), ["3 session-token", "7 on-off-switch"]);
});

test("a lint-off comment hides nothing, and a file that can't be read is a problem", async () => {
  assert.deepEqual(await found("next/new.js", '/* eslint-disable */\nvar k = "fde_session"; // eslint-disable-line'), ["2 session-token"]);
  for (const [file, source] of [["next/new.js", "var = ;"], ["next/new.css", ".a {"], ["next/new.html", "<script>var = ;</script>"]]) {
    assert.deepEqual((await scan(file, source)).map((hit) => hit.rule), [null], file);
  }
});

test("each rule lets its owner do the job, names it in the error, and points at a part that exists", async () => {
  for (const [name, { owner, shared: [file, text] }] of Object.entries(RULES)) {
    assert.ok(fs.readFileSync(path.join(ROOT, file), "utf8").includes(text), `${name}: ${file} no longer has ${text}`);
    assert.deepEqual((await scan(owner, fs.readFileSync(path.join(ROOT, owner), "utf8"))).filter((hit) => hit.rule === `one-owner/${name}`), []);
  }
  const [{ message }] = await scan("next/new.js", 'var k = "fde_session";');
  assert.match(message, /belongs to assets\/js\/auth\.js\. Call window\.FDE_ensureSession\(\).* extend it there/);
});

test("the guard lets a new rule record today's copies once, and refuses every way to add one", (t) => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), "fde-guard-"));
  t.after(() => fs.rmSync(site, { recursive: true, force: true }));
  const run = (command, ...args) => {
    const { status, stdout, stderr } = spawnSync(command, args, { cwd: site, encoding: "utf8" });
    return { status, output: stdout + stderr };
  };
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(site, file)), { recursive: true }); fs.writeFileSync(path.join(site, file), text); };
  const commit = () => {
    run("git", "add", "-A");
    const { status, output } = run("git", "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "base");
    assert.equal(status, 0, output);
  };
  const lint = (...flags) => run(process.execPath, "tools/lint/run.cjs", ...flags);
  const guard = () => run(process.execPath, "tools/baseline-guard.cjs", "HEAD");
  const BASELINE = "tools/lint/one-owner-baseline.json";
  const recordEverything = () => put(BASELINE, lint("--counts", BASELINE).output);
  const reset = () => { run("git", "reset", "-q", "--hard"); run("git", "clean", "-qfd"); };
  const COPY = 'window.t = localStorage.getItem("fde_session");\n';

  fs.cpSync(path.join(ROOT, "tools"), path.join(site, "tools"), { recursive: true });
  fs.rmSync(path.join(site, BASELINE));
  put("tools/lint/baseline.json", "{}");
  put("next/old.js", COPY);
  for (const folder of ["next", "assets/js"]) put(`${folder}/plain.js`, "window.a = 1;\n");
  put("next/a.css", ".a { color: var(--text); }\n");
  put("next/a.html", '<!DOCTYPE html>\n<html lang="en">\n<head><title>A</title></head>\n<body></body>\n</html>\n');
  run("git", "init", "-q");
  commit();

  assert.equal(lint("--lower").status, 1, "--lower never records a new count");
  assert.equal(lint("--first-counts", "HEAD").status, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(site, BASELINE), "utf8")), { "one-owner": { "next/old.js": { "one-owner/session-token": 1 } } });
  assert.equal(guard().status, 0, guard().output);
  commit();

  const refuses = (what, change, expected) => {
    change();
    assert.equal(lint("--first-counts", "HEAD").status, 1, `${what}: --first-counts`);
    recordEverything();
    assert.equal(lint().status, 0, `${what}: the linter alone accepts the edited baseline`);
    const { status, output } = guard();
    assert.equal(status, 1, what);
    assert.ok(output.includes(expected), `${what}: ${output}`);
    reset();
  };
  const renameRule = () => put("tools/lint/one-owner.cjs", fs.readFileSync(path.join(site, "tools/lint/one-owner.cjs"), "utf8").replace('"session-token": {', '"saved-session": {'));

  refuses("raising a count", () => put("next/old.js", COPY + COPY), "next/old.js: one-owner/session-token 1 -> 2");
  refuses("moving a copy to a new file", () => { run("git", "mv", "next/old.js", "next/new.js"); }, "next/new.js: one-owner/session-token 0 -> 1");
  refuses("moving a copy out of next/", () => { run("git", "mv", "next/old.js", "elsewhere.js"); }, "elsewhere.js: one-owner/session-token 0 -> 1");
  refuses("hiding a copy in a folder named like a skipped one", () => put("next/viz/vendor/new.js", COPY), "next/viz/vendor/new.js: one-owner/session-token 0 -> 1");
  refuses("renaming a rule to reset its counts", () => { renameRule(); put("next/old.js", COPY + COPY); }, "next/old.js: one-owner/saved-session 1 -> 2");
  refuses("a first copy under a rule that had none", () => put("next/new.js", 'window.m = { "<": "&lt;" };\n'), "next/new.js: one-owner/html-escape 0 -> 1");

  renameRule();
  recordEverything();
  assert.equal(guard().status, 0, "a rename alone brings the same counts");
  reset();
  run("git", "rm", "-q", BASELINE);
  assert.match(guard().output, /one-owner-baseline\.json: deleted/);
});
