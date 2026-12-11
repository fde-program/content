#!/usr/bin/env node
// FDE program site explorer: a read-only MCP server over stdio.
// Lets a learner connect Claude Code (or any MCP client) to a local clone of
// this repository and ask how the site is put together. No dependencies,
// no network, no writes. See site-mcp/README.md.

import { promises as fs, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline";

const SERVER = { name: "fde-site", version: "0.1.0" };
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

// Caps keep every answer small, so connecting the server stays cheap.
const MAX_OUT = 20000; // characters per tool answer
const MAX_READ_LINES = 400;
const MAX_FILE_BYTES = 2_000_000; // larger files are listed, never read
const MAX_DEPTH = 3;

const SKIP_DIRS = new Set([".git", "node_modules", ".wrangler", ".gstack", ".impeccable", ".audit-release", "__pycache__"]);
// Files that could hold credentials are never listed, read or searched.
const SECRET = /^(\.env(\..*)?|\.dev\.vars|run-config\.js|.*\.(pem|key|p12|pfx|crt)|id_[a-z0-9]+|.*secret.*|credentials.*)$/i;
const TEXT_EXT = new Set([".html", ".htm", ".js", ".cjs", ".mjs", ".css", ".json", ".md", ".txt", ".py", ".yml", ".yaml", ".svg", ".sh", ".xml", ".csv", ".toml", ".tpl"]);
const TEXT_NAMES = new Set([".gitignore", ".gitattributes", ".nojekyll", "CLAUDE.md", "AGENTS.md"]);

export function resolveRoot(argv = process.argv.slice(2), env = process.env) {
  const i = argv.indexOf("--root");
  const given = i >= 0 ? argv[i + 1] : env.FDE_SITE_ROOT;
  const root = given ? path.resolve(given) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  return realpathSync(root);
}

class ToolError extends Error {}

function isText(name) {
  return TEXT_EXT.has(path.extname(name).toLowerCase()) || TEXT_NAMES.has(name);
}

// Turn a learner-supplied path into an absolute one inside the root, or refuse.
async function safePath(root, rel = ".") {
  if (typeof rel !== "string") throw new ToolError("path must be a string");
  const clean = rel.replace(/\\/g, "/").replace(/^\/+/, "") || ".";
  const abs = path.resolve(root, clean);
  let real;
  try {
    real = await fs.realpath(abs);
  } catch {
    throw new ToolError(`not found: ${rel}`);
  }
  if (real !== root && !real.startsWith(root + path.sep)) throw new ToolError("path is outside the site");
  const parts = path.relative(root, real).split(path.sep).filter(Boolean);
  if (parts.some((p) => SKIP_DIRS.has(p))) throw new ToolError(`not available: ${rel}`);
  if (parts.length && SECRET.test(parts[parts.length - 1])) throw new ToolError(`not available: ${rel}`);
  return real;
}

const relOf = (root, abs) => path.relative(root, abs).split(path.sep).join("/") || ".";

async function* walk(root, dir, depth = Infinity) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name) || SECRET.test(e.name)) continue;
    const abs = path.join(dir, e.name);
    if (e.isSymbolicLink()) {
      try {
        const real = await fs.realpath(abs);
        if (real !== root && !real.startsWith(root + path.sep)) continue;
        const st = await fs.stat(real);
        if (st.isDirectory()) continue; // do not follow directory links
      } catch {
        continue;
      }
    }
    if (e.isDirectory()) {
      yield { abs, dir: true };
      if (depth > 1) yield* walk(root, abs, depth - 1);
    } else {
      yield { abs, dir: false };
    }
  }
}

async function readText(abs) {
  const st = await fs.stat(abs);
  if (!st.isFile()) throw new ToolError("not a file");
  if (!isText(path.basename(abs))) throw new ToolError("not a text file; list it instead of reading it");
  if (st.size > MAX_FILE_BYTES) throw new ToolError(`file is ${st.size} bytes, too large to read`);
  return fs.readFile(abs, "utf8");
}

function cap(text) {
  return text.length <= MAX_OUT ? text : text.slice(0, MAX_OUT) + `\n… cut at ${MAX_OUT} characters; narrow the request to see more.`;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k) => ENTITIES[k]);
const titleOf = (html) => decode(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/\s+/g, " ").trim();

// ---------- tools ----------

async function siteMap(root) {
  const out = [];
  const top = await fs.readdir(root, { withFileTypes: true });
  top.sort((a, b) => a.name.localeCompare(b.name));
  out.push("FDE program content site: a static site with no build step, served as plain HTML, CSS and JS.", "");
  out.push("Top-level pages:");
  for (const e of top) {
    if (!e.isFile() || !/\.html$/.test(e.name)) continue;
    const html = await fs.readFile(path.join(root, e.name), "utf8");
    out.push(`- ${e.name}: ${titleOf(html) || "(no title)"}`);
  }
  out.push("", "Folders (files by type):");
  for (const e of top) {
    if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
    const counts = {};
    for await (const f of walk(root, path.join(root, e.name))) {
      if (f.dir) continue;
      const ext = path.extname(f.abs).toLowerCase() || "(none)";
      counts[ext] = (counts[ext] || 0) + 1;
    }
    const summary = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(", ");
    out.push(`- ${e.name}/: ${summary || "empty"}`);
  }
  const weeksDir = path.join(root, "weeks");
  try {
    const weeks = (await fs.readdir(weeksDir)).filter((w) => /^w\d+$/.test(w)).sort();
    out.push("", "Lessons by week:");
    for (const w of weeks) {
      const pages = (await fs.readdir(path.join(weeksDir, w))).filter((p) => p.endsWith(".html")).sort();
      out.push(`- weeks/${w}/: ${pages.join(", ")}`);
    }
  } catch {}
  const docs = ["README.md", "AGENTS.md", "DESIGN.md", "PRODUCT.md", "next/README.md", "brief-pipeline/README.md"];
  const present = [];
  for (const d of docs) if (await fs.stat(path.join(root, d)).catch(() => null)) present.push(d);
  out.push("", `Start with: ${present.join(", ")}. Use describe on any page or script to see how it is wired.`);
  return out.join("\n");
}

async function listFiles(root, { path: rel = ".", depth = 1 } = {}) {
  const abs = await safePath(root, rel);
  if (!(await fs.stat(abs)).isDirectory()) throw new ToolError("not a folder; use read_file");
  const d = Math.min(Math.max(Number(depth) || 1, 1), MAX_DEPTH);
  const lines = [];
  for await (const f of walk(root, abs, d)) {
    const r = relOf(root, f.abs);
    if (f.dir) lines.push(`${r}/`);
    else lines.push(`${r}  ${(await fs.stat(f.abs)).size} B${isText(path.basename(f.abs)) ? "" : " (binary)"}`);
  }
  return lines.length ? lines.join("\n") : "(empty)";
}

async function readFile(root, { path: rel, start_line = 1, max_lines = 200 } = {}) {
  if (!rel) throw new ToolError("path is required");
  const abs = await safePath(root, rel);
  const all = (await readText(abs)).split("\n");
  const start = Math.max(Number(start_line) || 1, 1);
  const count = Math.min(Math.max(Number(max_lines) || 200, 1), MAX_READ_LINES);
  const slice = all.slice(start - 1, start - 1 + count);
  const end = start - 1 + slice.length;
  const head = `${relOf(root, abs)} lines ${start}-${end} of ${all.length}`;
  const body = slice.map((l, i) => `${start + i}\t${l.length > 500 ? l.slice(0, 500) + " …" : l}`).join("\n");
  const more = end < all.length ? `\n… ${all.length - end} more lines; call again with start_line ${end + 1}.` : "";
  return `${head}\n${body}${more}`;
}

async function search(root, { query, path: rel = ".", regex = false, max_results = 30 } = {}) {
  if (!query || typeof query !== "string") throw new ToolError("query is required");
  let re;
  try {
    re = new RegExp(regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  } catch (e) {
    throw new ToolError(`bad pattern: ${e.message}`);
  }
  const limit = Math.min(Math.max(Number(max_results) || 30, 1), 100);
  const base = await safePath(root, rel);
  const targets = (await fs.stat(base)).isDirectory() ? [] : [{ abs: base, dir: false }];
  if (!targets.length) for await (const f of walk(root, base)) targets.push(f);
  const hits = [];
  for (const f of targets) {
    if (f.dir || !isText(path.basename(f.abs))) continue;
    let text;
    try {
      text = await readText(f.abs);
    } catch {
      continue;
    }
    const lines = text.split("\n");
    for (let i = 0; i < lines.length && hits.length < limit; i++) {
      if (!re.test(lines[i])) continue;
      let snip = lines[i].trim();
      if (snip.length > 160) {
        const at = Math.max(snip.search(re) - 60, 0);
        snip = (at ? "…" : "") + snip.slice(at, at + 160) + "…";
      }
      hits.push(`${relOf(root, f.abs)}:${i + 1}: ${snip}`);
    }
    if (hits.length >= limit) break;
  }
  if (!hits.length) return `No matches for "${query}".`;
  return hits.join("\n") + (hits.length >= limit ? `\n(stopped at ${limit} matches)` : "");
}

const uniq = (a) => [...new Set(a)];
const stripQuery = (u) => u.split(/[?#]/)[0];
const isExternal = (u) => /^(https?:)?\/\//i.test(u);

function networkHints(text) {
  const found = [];
  for (const [label, re] of [["fetch()", /\bfetch\s*\(/], ["sendBeacon", /sendBeacon/], ["XMLHttpRequest", /XMLHttpRequest/], ["WebSocket", /WebSocket/], ["FDE_TRACK_URL", /FDE_TRACK_URL/], ["localStorage", /localStorage/]])
    if (re.test(text)) found.push(label);
  const hosts = uniq([...text.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)].map((m) => m[1].toLowerCase()))
    .filter((h) => !/(^|\.)w3\.org$/.test(h));
  return { found, hosts };
}

function globalsDefined(text) {
  return uniq([...text.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)].map((m) => m[1]));
}

async function describe(root, { path: rel } = {}) {
  if (!rel) throw new ToolError("path is required");
  const abs = await safePath(root, rel);
  const text = await readText(abs);
  const me = relOf(root, abs);
  const ext = path.extname(abs).toLowerCase();
  const out = [me];
  const net = networkHints(text);

  if (ext === ".html" || ext === ".htm") {
    const dir = path.dirname(abs);
    const res = (u) => (isExternal(u) ? u : relOf(root, path.resolve(dir, stripQuery(u))));
    out.push(`title: ${titleOf(text) || "(none)"}`);
    const metas = [...text.matchAll(/<meta\s+name="(fde-[^"]+)"\s+content="([^"]*)"/gi)].map((m) => `${m[1]}=${m[2]}`);
    if (metas.length) out.push(`meta: ${metas.join("; ")}`);
    const styles = [...text.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/gi)].map((m) => res(m[1]));
    out.push(`stylesheets: ${uniq(styles).join(", ") || "none"}`);
    const scripts = [...text.matchAll(/<script[^>]*\bsrc="([^"]+)"/gi)].map((m) => res(m[1]));
    out.push(`scripts, in load order: ${uniq(scripts).join(", ") || "none"}`);
    const inline = [...text.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
    out.push(`inline scripts: ${inline.length}${inline.length ? `, defining ${globalsDefined(inline.join("\n")).join(", ") || "no window globals"}` : ""}`);
    const links = uniq([...text.matchAll(/<a[^>]+href="([^"#][^"]*)"/gi)].map((m) => m[1]).filter((u) => !/^(mailto|tel|javascript):/i.test(u)));
    const internal = uniq(links.filter((u) => !isExternal(u)).map(res));
    const external = links.filter(isExternal).length;
    out.push(`links to ${internal.length} site pages${internal.length ? `: ${internal.slice(0, 40).join(", ")}${internal.length > 40 ? ", …" : ""}` : ""}; ${external} outside links`);
  } else if ([".js", ".cjs", ".mjs"].includes(ext)) {
    out.push(`defines window globals: ${globalsDefined(text).join(", ") || "none"}`);
    const imports = uniq([...text.matchAll(/(?:import\s[^'"]*?from\s*|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]));
    if (imports.length) out.push(`imports: ${imports.join(", ")}`);
    const users = [];
    for await (const f of walk(root, root)) {
      if (f.dir || f.abs === abs || !/\.(html?|m?js|cjs)$/i.test(f.abs)) continue;
      let t;
      try {
        t = await readText(f.abs);
      } catch {
        continue;
      }
      const refs = [...t.matchAll(/<script[^>]*\bsrc="([^"]+)"|(?:from\s*|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1] || m[2]);
      const dir = path.dirname(f.abs);
      if (refs.some((u) => !isExternal(u) && path.resolve(dir, stripQuery(u)) === abs)) users.push(relOf(root, f.abs));
    }
    out.push(`loaded by ${users.length} files${users.length ? `: ${users.slice(0, 60).join(", ")}${users.length > 60 ? ", …" : ""}` : ""}`);
  } else {
    out.push("describe reads .html and .js files; use read_file for this one.");
    return out.join("\n");
  }
  out.push(`browser storage and network: ${net.found.join(", ") || "none seen"}`);
  if (net.hosts.length) out.push(`outside hosts named: ${net.hosts.join(", ")}`);
  return cap(out.join("\n"));
}

const P = (description, type = "string") => ({ type, description });
export const TOOLS = [
  {
    name: "site_map",
    description: "Overview of the FDE program site: top-level pages, folders, lessons by week, and which docs to read first. Start here.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: siteMap,
  },
  {
    name: "list_files",
    description: "List files and folders under a path in the site, with sizes.",
    inputSchema: { type: "object", properties: { path: P("Folder relative to the site root, e.g. 'assets/js'. Default '.'"), depth: P("Levels to list, 1-3. Default 1", "integer") }, additionalProperties: false },
    run: listFiles,
  },
  {
    name: "read_file",
    description: "Read part of a text file in the site, with line numbers. Long files come in pages.",
    inputSchema: { type: "object", properties: { path: P("File relative to the site root"), start_line: P("First line, from 1. Default 1", "integer"), max_lines: P("Lines to return, up to 400. Default 200", "integer") }, required: ["path"], additionalProperties: false },
    run: readFile,
  },
  {
    name: "search",
    description: "Find lines in the site's text files that contain a word or phrase (case-insensitive). Returns file:line matches.",
    inputSchema: { type: "object", properties: { query: P("Text to find"), path: P("Folder or file to search in. Default '.'"), regex: P("Treat query as a regular expression. Default false", "boolean"), max_results: P("Up to 100. Default 30", "integer") }, required: ["query"], additionalProperties: false },
    run: search,
  },
  {
    name: "describe",
    description: "Show how a page or script is wired. For an .html page: title, stylesheets, scripts in load order, globals set inline, links to other pages. For a .js file: globals it defines, what it imports, and which files load it. Both list storage, network calls and outside hosts.",
    inputSchema: { type: "object", properties: { path: P("An .html or .js file relative to the site root, e.g. 'weeks/w01/d1.html'") }, required: ["path"], additionalProperties: false },
    run: describe,
  },
];

// ---------- MCP over stdio (newline-delimited JSON-RPC 2.0) ----------

export async function handle(root, msg) {
  const { id, method, params } = msg || {};
  const reply = (result) => (id === undefined ? null : { jsonrpc: "2.0", id, result });
  const fail = (code, message) => (id === undefined ? null : { jsonrpc: "2.0", id, error: { code, message } });

  if (!msg || msg.jsonrpc !== "2.0" || typeof method !== "string") return fail(-32600, "Invalid request");
  switch (method) {
    case "initialize": {
      const asked = params?.protocolVersion;
      return reply({
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: "Read-only explorer for the FDE program content site. Call site_map first, then describe, search and read_file to follow how pages, scripts and styles fit together. Nothing here can change files.",
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS.map(({ run, ...t }) => t) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) return fail(-32602, `Unknown tool: ${params?.name}`);
      try {
        const text = cap(await tool.run(root, params.arguments || {}));
        return reply({ content: [{ type: "text", text }] });
      } catch (e) {
        const message = e instanceof ToolError ? e.message : "could not complete that request";
        return reply({ content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      if (method.startsWith("notifications/")) return null;
      return fail(-32601, `Method not found: ${method}`);
  }
}

export function serve(root, input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  const send = (obj) => obj && output.write(JSON.stringify(obj) + "\n");
  rl.on("line", async (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
    if (Array.isArray(msg)) return send({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batches are not supported" } });
    send(await handle(root, msg));
  });
  return rl;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  let root;
  try {
    root = resolveRoot();
  } catch {
    process.stderr.write("fde-site: site folder not found; pass --root <path to your clone>\n");
    process.exit(1);
  }
  process.stderr.write(`fde-site: serving ${root} read-only\n`);
  serve(root);
}
