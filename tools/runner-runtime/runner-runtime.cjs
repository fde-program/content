#!/usr/bin/env node
"use strict";
// Mirrors the Week 2 code runner's libraries (Monaco, Pyodide, Python wheels) to our own R2 host, under runtime/ only.
//
//   node tools/runner-runtime/runner-runtime.cjs fetch  <out-dir> [--pyodide-dist <dir>]
//       Downloads every file in runtime.json from its public source and checks each sha256. Writes <out-dir>/runtime/...
//   node tools/runner-runtime/runner-runtime.cjs upload <out-dir> [--bucket fde-lesson-videos] [--yes]
//       Prints one `wrangler r2 object put` per file, with its content type and cache header. With --yes it runs them.
//       Only adds keys under runtime/. Never deletes. Refuses any bucket but the lesson videos bucket.
//   node tools/runner-runtime/runner-runtime.cjs verify [--origin https://fde-program.github.io]
//       Reads every file back from the live host and checks status, sha256, content type, cache header and CORS.
//
// Needs Node 20+, tar, and for upload a wrangler signed in to the Cloudflare account (`npx wrangler login`).
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const M = JSON.parse(fs.readFileSync(path.join(__dirname, "runtime.json"), "utf8"));
const BUCKET = "fde-lesson-videos";
const CACHE = "public, max-age=31536000, immutable"; // every path carries its version, so a file never changes
const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json",
  ".zip": "application/zip", ".whl": "application/zip", ".css": "text/css", ".ttf": "font/ttf", ".html": "text/html", ".txt": "text/plain" };
const typeOf = (p) => TYPES[path.extname(p)] || "application/octet-stream";
const sha256 = (b) => crypto.createHash("sha256").update(b).digest("hex");
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };

// Every file: its key under runtime/, its pin, and where it comes from.
function entries() {
  const out = [];
  for (const f of M.monaco.files) out.push({ key: M.monaco.dir + f.path, sha256: f.sha256, from: "monaco", path: f.path });
  for (const f of M.pyodide.core) out.push({ key: M.pyodide.dir + f.path, sha256: f.sha256, from: "pyodide", path: f.path });
  for (const f of M.pyodide.packages) out.push({ key: M.pyodide.dir + f.path, sha256: f.sha256, url: M.pyodide.packageSource + f.path, path: f.path });
  for (const f of M.wheels.files) out.push({ key: M.wheels.dir + f.path, sha256: f.sha256, url: f.src, path: f.path });
  for (const e of out) if (!/^[A-Za-z0-9@._\/+-]+$/.test(e.key) || e.key.includes("..")) throw new Error("bad key " + e.key);
  return out;
}

async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ": HTTP " + r.status);
  return Buffer.from(await r.arrayBuffer());
}

async function tarball(pkg, tmp) {
  const buf = await get(pkg.tarball);
  const want = pkg.integrity.replace(/^sha512-/, "");
  if (crypto.createHash("sha512").update(buf).digest("base64") !== want) throw new Error(pkg.tarball + ": integrity doesn't match");
  const dir = fs.mkdtempSync(path.join(tmp, "pkg-"));
  fs.writeFileSync(path.join(dir, "p.tgz"), buf);
  execFileSync("tar", ["xzf", "p.tgz"], { cwd: dir });
  return path.join(dir, "package");
}

async function fetchAll(out) {
  if (!out) throw new Error("fetch needs an output folder");
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "runner-runtime-"));
  const roots = { monaco: await tarball(M.monaco, tmp), pyodide: await tarball(M.pyodide, tmp) };
  const dist = arg("--pyodide-dist");
  let n = 0, bytes = 0;
  for (const e of entries()) {
    let buf;
    if (e.from) buf = fs.readFileSync(path.join(roots[e.from], e.path));
    else if (dist && e.key.startsWith(M.pyodide.dir) && fs.existsSync(path.join(dist, e.path))) buf = fs.readFileSync(path.join(dist, e.path));
    else buf = await get(e.url);
    if (sha256(buf) !== e.sha256) throw new Error(e.key + ": sha256 doesn't match the pin");
    const dest = path.join(out, M.prefix, e.key);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    n++; bytes += buf.length;
  }
  console.log(`fetched ${n} files, ${(bytes / 1e6).toFixed(1)} MB, every sha256 matches. Folder: ${path.join(out, M.prefix)}`);
}

function upload(out) {
  const bucket = arg("--bucket", BUCKET);
  // Learner backups live in their own bucket. This tool only ever writes lesson runtime files to the videos bucket.
  if (bucket !== BUCKET) throw new Error("refusing bucket " + bucket + ": this tool only writes to " + BUCKET);
  const yes = process.argv.includes("--yes");
  const list = entries();
  for (const e of list) {
    const file = path.join(out, M.prefix, e.key);
    if (sha256(fs.readFileSync(file)) !== e.sha256) throw new Error(file + ": sha256 doesn't match the pin; run fetch again");
  }
  for (const e of list) {
    const args = ["wrangler", "r2", "object", "put", `${bucket}/${M.prefix}${e.key}`, "--file", path.join(out, M.prefix, e.key),
      "--content-type", typeOf(e.key), "--cache-control", CACHE, "--remote"];
    if (yes) execFileSync("npx", args, { stdio: "inherit" });
    else console.log("npx " + args.map((a) => (/[\s,]/.test(a) ? JSON.stringify(a) : a)).join(" "));
  }
  console.log(yes ? `uploaded ${list.length} files under ${bucket}/${M.prefix}` : `${list.length} uploads listed. Nothing sent. Add --yes to run them.`);
}

async function verify() {
  const origin = arg("--origin", "https://fde-program.github.io");
  let bad = 0;
  for (const e of entries()) {
    const url = M.host + M.prefix + e.key;
    const r = await fetch(url, { headers: { Origin: origin } });
    const buf = Buffer.from(await r.arrayBuffer());
    const probs = [];
    if (!r.ok) probs.push("HTTP " + r.status);
    else if (sha256(buf) !== e.sha256) probs.push("sha256 differs");
    if ((r.headers.get("content-type") || "").split(";")[0] !== typeOf(e.key)) probs.push("type " + r.headers.get("content-type"));
    if (!/immutable/.test(r.headers.get("cache-control") || "")) probs.push("cache " + r.headers.get("cache-control"));
    const acao = r.headers.get("access-control-allow-origin");
    if (acao !== "*" && acao !== origin) probs.push("CORS " + acao);
    if (probs.length) { bad++; console.log("FAIL " + e.key + ": " + probs.join(", ")); }
  }
  console.log(bad ? `${bad} files need attention` : `all ${entries().length} files served right`);
  process.exitCode = bad ? 1 : 0;
}

const cmd = process.argv[2];
(cmd === "fetch" ? fetchAll(process.argv[3]) : cmd === "upload" ? (async () => upload(process.argv[3]))() : cmd === "verify" ? verify()
  : Promise.reject(new Error("usage: fetch <out> | upload <out> [--yes] | verify"))).catch((e) => { console.error(e.message); process.exit(1); });
