#!/usr/bin/env node
// control.mjs — launch, check and drive the FDE program content site the way a
// learner does, and keep the evidence. Commands:
//   serve  [--port 0] [--state DIR]   start the static server (keep it running)
//   doctor [--state DIR]              read-only: is this instance ours and healthy?
//   drive  --path P [--sign-in] [--step S]... [--out DIR]
//   stop   [--state DIR]              stop only the server this skill started
// The backend Worker is stubbed in the browser (a production boundary), so no
// request leaves 127.0.0.1. Evidence goes to --out (default $STATE/evidence/<run>).
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const WORKER = "fde-backend.jestercharles.workers.dev";
const SYNTHETIC_CODE = "SYNTHETIC-LEARNER";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".vtt": "text/vtt", ".txt": "text/plain" };

function args(argv) {
  const out = { _: [], step: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { out._.push(a); continue; }
    const key = a.slice(2), next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) { out[key] = true; continue; }
    if (key === "step") out.step.push(next); else out[key] = next;
    i++;
  }
  return out;
}
const opt = args(process.argv.slice(2));
const STATE = resolve(opt.state || process.env.VERIFY_CONTENT_STATE || join(tmpdir(), "verify-content"));
const STATE_FILE = join(STATE, "server.json");
const rev = () => { try { return execFileSync("git", ["-C", ROOT, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "unknown"; } };
const readState = () => (existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : null);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const fail = (msg) => { console.error("FAIL " + msg); process.exit(1); };

async function serve() {
  mkdirSync(STATE, { recursive: true });
  const prior = readState();
  if (prior && alive(prior.pid)) fail(`a verify server already runs at ${prior.url} (pid ${prior.pid}); run stop first`);
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "");
    if (path === "" || path.endsWith("/")) path += "index.html";
    const file = join(ROOT, path);
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store",
        "x-verify-root": ROOT, "x-verify-rev": rev() });
      res.end(body);
    } catch { res.writeHead(404, { "x-verify-root": ROOT }).end("not found"); }
  });
  server.listen(Number(opt.port || 0), "127.0.0.1", () => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    writeFileSync(STATE_FILE, JSON.stringify({ pid: process.pid, url, root: ROOT, rev: rev(), started: new Date().toISOString() }, null, 2));
    console.log(`READY ${url} pid=${process.pid} root=${ROOT}`);
  });
  const stop = () => { try { rmSync(STATE_FILE); } catch {} server.close(); process.exit(0); };
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
}

async function doctor() {
  const s = readState();
  if (!s) fail(`no server state at ${STATE_FILE}; run serve`);
  if (!alive(s.pid)) fail(`pid ${s.pid} is gone; run stop, then serve`);
  if (s.root !== ROOT) fail(`server serves ${s.root}, not this checkout ${ROOT}`);
  const r = await fetch(s.url + "index.html");
  const html = await r.text();
  if (r.status !== 200) fail(`index.html answered ${r.status}`);
  if (r.headers.get("x-verify-root") !== ROOT) fail("port is not owned by this skill's server");
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!title) fail("index.html has no <title>");
  const served = r.headers.get("x-verify-rev"), head = rev();
  console.log(JSON.stringify({ ok: true, url: s.url, pid: s.pid, root: ROOT, rev: head, served_rev: served, title }, null, 2));
  if (served !== head) console.log(`NOTE served rev ${served} differs from HEAD ${head}; files are read live, so uncommitted edits are what you see`);
}

// Step grammar, one action per --step:
//   click   role=button name="Sign in"   | click text="Next"   | click label="Access code"
//   fill    label="Access code" value="X" | fill role=textbox name="Q" value="X"
//   press   key=/                          | check  role=checkbox name="N"
//   expect  role=heading name="Week 1"     | expect text="That code wasn't recognized"
//   expect-not text="2463"                 | goto path="certifications.html"
//   wait    ms=500                         | shot name=after-quiz   | aria name=after-quiz
//   storage key=fde_identity               (records a localStorage value as evidence)
function parseStep(s) {
  const verb = s.trim().split(/\s+/, 1)[0];
  const kv = {};
  for (const m of s.slice(verb.length).matchAll(/(\w+)=(?:"([^"]*)"|(\S+))/g)) kv[m[1]] = m[2] ?? m[3];
  return { verb, ...kv };
}
function locate(page, st) {
  const exact = st.exact === "true";
  let loc;
  if (st.role) loc = page.getByRole(st.role, st.name ? { name: st.name, exact } : {});
  else if (st.label) loc = page.getByLabel(st.label, { exact });
  else if (st.text) loc = page.getByText(st.text, { exact });
  else if (st.css) loc = page.locator(st.css);
  else throw new Error("step needs role=, label=, text= or css=");
  return st.nth ? loc.nth(Number(st.nth)) : loc.first();
}

async function loadPlaywright() {
  try { return await import("playwright"); } catch {}
  const g = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
  return import(pathToFileURL(join(g, "playwright", "index.js")).href);
}

async function drive() {
  const s = readState();
  if (!s || !alive(s.pid)) fail("no live verify server; run serve, then doctor");
  if (!opt.path) fail("drive needs --path, such as --path weeks/w01/d1.html");
  const run = new Date().toISOString().replace(/[:.]/g, "-");
  const out = resolve(opt.out || join(STATE, "evidence", run));
  mkdirSync(out, { recursive: true });
  const pw = await loadPlaywright();
  const chromium = pw.chromium || pw.default.chromium;
  // CHROME_PATH lets a machine with its own Chrome or Chromium run drives without a Playwright download.
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const network = { worker: [], blocked: [] };
  await context.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "127.0.0.1") return route.continue();
    if (u.hostname === WORKER) {
      network.worker.push(route.request().method() + " " + u.pathname);
      if (u.pathname === "/auth/login") {
        const body = route.request().postDataJSON() || {};
        return body.code === SYNTHETIC_CODE
          ? route.fulfill({ status: 200, contentType: "application/json",
              body: JSON.stringify({ ok: true, name: "Synthetic Learner", role: "learner", token: "synthetic-session-token" }) })
          : route.fulfill({ status: 401, contentType: "application/json", body: '{"ok":false}' });
      }
      // A made-up class link, so a drive can prove the Join class button.
      if (u.pathname === "/me/class-link") return route.fulfill({ status: 200, contentType: "application/json",
        body: JSON.stringify({ ok: true, cohort: "SYNTHETIC", link: { url: "https://example.zoom.us/j/0", cohort: "SYNTHETIC" } }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    }
    network.blocked.push(u.origin + u.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("pageerror", (e) => consoleErrors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  const steps = [];
  if (opt["sign-in"]) {
    steps.push(`goto path="${opt.path}"`,
      `fill label="Access code" value="${SYNTHETIC_CODE}"`,
      `click role=button name="Sign in"`,
      // The new pages (index.html forwards to them) keep the name in the account menu, behind the avatar button.
      /^(next\/|index\.html)/.test(opt.path) ? `expect role=button name="Your account: Synthetic Learner"` : `expect text="Synthetic Learner"`);
  } else steps.push(`goto path="${opt.path}"`);
  steps.push(...opt.step);
  const transcript = [];
  let failed = null, shots = 0;
  for (const raw of steps) {
    const st = parseStep(raw);
    const entry = { step: raw };
    try {
      switch (st.verb) {
        case "goto": await page.goto(new URL(st.path, s.url).href, { waitUntil: "load" }); entry.url = page.url(); break;
        case "click": await locate(page, st).click({ timeout: 5000 }); break;
        case "check": await locate(page, st).check({ timeout: 5000 }); break;
        case "fill": await locate(page, st).fill(st.value ?? "", { timeout: 5000 }); break;
        case "press": await page.keyboard.press(st.key); break;
        case "wait": await page.waitForTimeout(Number(st.ms || 300)); break;
        case "expect": await locate(page, st).waitFor({ state: "visible", timeout: 5000 }); entry.seen = (await locate(page, st).innerText().catch(() => "")).slice(0, 200); break;
        case "expect-not": if (await locate(page, st).count()) throw new Error("found what should be absent"); break;
        case "shot": { const f = join(out, `${String(++shots).padStart(2, "0")}-${st.name || "shot"}.png`); await page.screenshot({ path: f, fullPage: st.full === "true" }); entry.file = f; break; }
        case "aria": { const f = join(out, `${st.name || "page"}.aria.txt`); writeFileSync(f, await page.locator("body").ariaSnapshot()); entry.file = f; break; }
        case "storage": entry.value = await page.evaluate((k) => localStorage.getItem(k), st.key); break;
        default: throw new Error("unknown verb " + st.verb);
      }
      entry.ok = true;
    } catch (e) {
      entry.ok = false; entry.error = String(e.message || e).split("\n")[0];
      failed = entry; transcript.push(entry); break;
    }
    transcript.push(entry);
  }
  const final = join(out, failed ? "failed.png" : "final.png");
  await page.screenshot({ path: final }).catch(() => {});
  writeFileSync(join(out, failed ? "failed.aria.txt" : "final.aria.txt"), await page.locator("body").ariaSnapshot().catch(() => ""));
  const record = { ok: !failed, url: page.url(), rev: rev(), path: opt.path, steps: transcript, network, consoleErrors, evidence: out };
  writeFileSync(join(out, "run.json"), JSON.stringify(record, null, 2));
  await browser.close();
  console.log(JSON.stringify(record, null, 2));
  process.exit(failed ? 1 : 0);
}

function stop() {
  const s = readState();
  if (!s) { console.log("nothing to stop"); return; }
  if (alive(s.pid)) process.kill(s.pid, "SIGTERM");
  try { rmSync(STATE_FILE); } catch {}
  console.log(`stopped pid ${s.pid}; evidence kept under ${join(STATE, "evidence")}`);
}

const cmd = opt._[0];
if (cmd === "serve") await serve();
else if (cmd === "doctor") await doctor();
else if (cmd === "drive") await drive();
else if (cmd === "stop") stop();
else { console.error("usage: control.mjs serve|doctor|drive|stop  (see SKILL.md)"); process.exit(2); }
