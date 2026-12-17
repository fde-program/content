// Tests for the read-only site MCP server. Run: node --test site-mcp/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { promises as fs, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handle, TOOLS, resolveRoot } from "./server.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
let fixture;
let outside;

// A tiny site with a page, a script, a secrets file and an escaping link.
before(async () => {
  fixture = realpathSync(await fs.mkdtemp(path.join(os.tmpdir(), "fde-site-")));
  outside = realpathSync(await fs.mkdtemp(path.join(os.tmpdir(), "fde-outside-")));
  await fs.mkdir(path.join(fixture, "assets/js"), { recursive: true });
  await fs.mkdir(path.join(fixture, "weeks/w01"), { recursive: true });
  await fs.mkdir(path.join(fixture, ".git"), { recursive: true });
  await fs.writeFile(path.join(fixture, "index.html"), '<html><head><title>Hub &amp; Home</title></head><body><a href="weeks/w01/d1.html">Day 1</a></body></html>');
  await fs.writeFile(
    path.join(fixture, "weeks/w01/d1.html"),
    '<html><head><title>Day 1</title><meta name="fde-day" content="w01d1"><link rel="stylesheet" href="../../assets/style.css?v=2"></head>' +
      '<body><a href="../../index.html">Home</a><a href="https://example.com/x">x</a>' +
      '<script>window.QUIZ = { id: "q" };</script><script src="../../assets/js/quiz.js?v=1"></script></body></html>',
  );
  await fs.writeFile(path.join(fixture, "assets/js/quiz.js"), 'window.Quiz = {}; const url = window.FDE_TRACK_URL; navigator.sendBeacon(url, "{}"); fetch("https://api.example.org/t");\n');
  await fs.writeFile(path.join(fixture, "assets/js/run-config.js"), "window.KEY = 'do-not-show';\n");
  await fs.writeFile(path.join(fixture, ".env"), "TOKEN=do-not-show\n");
  await fs.writeFile(path.join(fixture, ".git/config"), "do-not-show\n");
  await fs.writeFile(path.join(fixture, "logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  await fs.writeFile(path.join(outside, "private.txt"), "do-not-show\n");
  await fs.symlink(path.join(outside, "private.txt"), path.join(fixture, "escape.txt"));
  await fs.symlink(outside, path.join(fixture, "escape-dir"));
});

after(async () => {
  await fs.rm(fixture, { recursive: true, force: true });
  await fs.rm(outside, { recursive: true, force: true });
});

async function call(name, args = {}, root = fixture) {
  const res = await handle(root, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  return { text: res.result.content[0].text, isError: !!res.result.isError };
}

test("initialize answers the client's protocol version and names the server", async () => {
  const res = await handle(fixture, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {} } });
  assert.equal(res.result.protocolVersion, "2025-06-18");
  assert.equal(res.result.serverInfo.name, "fde-site");
  assert.deepEqual(Object.keys(res.result.capabilities), ["tools"]);
  const odd = await handle(fixture, { jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } });
  assert.match(odd.result.protocolVersion, /^\d{4}-\d{2}-\d{2}$/);
});

test("only read tools exist, and their descriptions stay short", async () => {
  const res = await handle(fixture, { jsonrpc: "2.0", id: 1, method: "tools/list" });
  const names = res.result.tools.map((t) => t.name);
  assert.deepEqual(names, ["site_map", "list_files", "read_file", "search", "describe"]);
  for (const name of names) assert.doesNotMatch(name, /write|edit|delete|create|update|run|exec/);
  assert.ok(JSON.stringify(res.result).length < 4000, "tool list should cost few tokens");
});

test("notifications get no reply and unknown methods get an error", async () => {
  assert.equal(await handle(fixture, { jsonrpc: "2.0", method: "notifications/initialized" }), null);
  const res = await handle(fixture, { jsonrpc: "2.0", id: 9, method: "resources/write" });
  assert.equal(res.error.code, -32601);
});

test("site_map lists pages, folders and weeks", async () => {
  const { text } = await call("site_map");
  assert.match(text, /index\.html: Hub & Home/);
  assert.match(text, /weeks\/w01\/: d1\.html/);
  assert.doesNotMatch(text, /\.git\/|\.env|run-config/);
});

test("list_files hides secrets, git and links that leave the site", async () => {
  const { text } = await call("list_files", { path: ".", depth: 3 });
  assert.match(text, /assets\/js\/quiz\.js/);
  assert.match(text, /logo\.png .*\(binary\)/);
  assert.doesNotMatch(text, /\.env|run-config|\.git|escape/);
});

test("read_file pages through a file with line numbers", async () => {
  const { text } = await call("read_file", { path: "assets/js/quiz.js", max_lines: 1 });
  assert.match(text, /^assets\/js\/quiz\.js lines 1-1 of 2\n1\twindow\.Quiz/);
  assert.match(text, /start_line 2/);
});

test("read_file refuses anything outside the site or secret", async () => {
  for (const p of ["../outside.txt", "/etc/passwd", "escape.txt", "escape-dir/private.txt", ".env", ".git/config", "assets/js/run-config.js", "logo.png"]) {
    const { text, isError } = await call("read_file", { path: p });
    assert.ok(isError, `${p} should be refused`);
    assert.doesNotMatch(text, /do-not-show/);
  }
});

test("search finds lines and never returns secrets", async () => {
  const { text } = await call("search", { query: "fde_track_url" });
  assert.match(text, /assets\/js\/quiz\.js:1:/);
  const secret = await call("search", { query: "do-not-show" });
  assert.match(secret.text, /No matches/);
  const bad = await call("search", { query: "(", regex: true });
  assert.ok(bad.isError);
});

test("describe shows how a page is wired", async () => {
  const { text } = await call("describe", { path: "weeks/w01/d1.html" });
  assert.match(text, /title: Day 1/);
  assert.match(text, /meta: fde-day=w01d1/);
  assert.match(text, /stylesheets: assets\/style\.css/);
  assert.match(text, /scripts, in load order: assets\/js\/quiz\.js/);
  assert.match(text, /inline scripts: 1, defining QUIZ/);
  assert.match(text, /links to 1 site pages: index\.html; 1 outside links/);
});

test("describe shows a script's globals, callers and network use", async () => {
  const { text } = await call("describe", { path: "assets/js/quiz.js" });
  assert.match(text, /defines window globals: Quiz/);
  assert.match(text, /loaded by 1 files: weeks\/w01\/d1\.html/);
  assert.match(text, /fetch\(\), sendBeacon, FDE_TRACK_URL/);
  assert.match(text, /outside hosts named: api\.example\.org/);
});

test("answers stay small even on the real site", async () => {
  for (const t of TOOLS) assert.ok(t.description.length < 400);
  const map = await call("site_map", {}, REPO);
  assert.ok(map.text.length <= 20100);
  assert.match(map.text, /FDE program/);
});

test("the default root is the repository this folder lives in", () => {
  assert.equal(resolveRoot([], {}), realpathSync(REPO));
  assert.equal(resolveRoot(["--root", fixture], {}), fixture);
});

test("speaks MCP over stdio end to end", async () => {
  const child = spawn(process.execPath, [path.join(HERE, "server.mjs"), "--root", fixture], { stdio: ["pipe", "pipe", "pipe"] });
  const lines = [];
  let buf = "";
  const got = new Promise((resolve) => {
    child.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        lines.push(JSON.parse(buf.slice(0, i)));
        buf = buf.slice(i + 1);
        if (lines.length === 3) resolve();
      }
    });
  });
  const send = (o) => child.stdin.write(JSON.stringify(o) + "\n");
  send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  child.stdin.write("not json\n");
  await got;
  child.kill();
  // Replies may arrive in any order; match them by id.
  const byId = Object.fromEntries(lines.map((l) => [String(l.id), l]));
  assert.equal(byId["1"].result.serverInfo.name, "fde-site");
  assert.equal(byId["2"].result.tools.length, 5);
  assert.equal(byId["null"].error.code, -32700);
});
