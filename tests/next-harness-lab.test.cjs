"use strict";
// Week 3 Day 1's harness lab (next/viz/harness-lab.js): the scenario's outcomes, the code sketch's names and rules,
// the page wiring, and the lab itself run against a small stand-in for the page (no browser here).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const H = require(path.join(root, "next", "viz", "harness-lab.js"));
const FIXED = { onError: "return", write: "approval", idem: "on", perm: "server" };

test("the first draft fails every request, and only all four fixes pass them all", () => {
  const first = H.runAll(H.DEFAULTS, true).map((r) => r.result.status);
  assert.deepEqual(first, ["crash", "fail", "crash", "fail", "fail", "fail"]);
  assert.ok(H.runAll(FIXED, true).every((r) => r.result.status === "pass"));
  // each single fix left out breaks at least one request
  for (const [k, bad] of [["onError", "raise"], ["write", "direct"], ["idem", "off"], ["perm", "prompt"]]) {
    const cfg = Object.assign({}, FIXED, { [k]: bad });
    assert.ok(H.runAll(cfg, true).some((r) => r.result.status !== "pass"), k + " should matter");
  }
});

test("the wrong-user row is an incident that costs no minutes, and no write tool is safe but partial", () => {
  const r4 = H.run(Object.assign({}, FIXED, { perm: "prompt" }), H.REQUESTS[3]);
  assert.equal(r4.status, "fail"); assert.equal(r4.incident, true); assert.equal(r4.minutes, 0);
  const none = H.run(Object.assign({}, FIXED, { write: "none" }), H.REQUESTS[1]);
  assert.equal(none.status, "partial"); assert.equal(none.incident, false);
  // a retry with no key under direct sending reaches the policyholder twice
  const dup = H.run(Object.assign({}, FIXED, { idem: "off", write: "direct" }), H.REQUESTS[2]);
  assert.equal(dup.status, "dup"); assert.equal(dup.incident, true);
});

test("every run starts with the person and puts each step in one of the four lanes", () => {
  for (const r of H.runAll(H.DEFAULTS, true).concat(H.runAll(FIXED, true))) {
    assert.equal(H.laneOf(r.result.steps[0]), 0);
    for (const st of r.result.steps) assert.ok([0, 1, 2, 3].includes(H.laneOf(st)));
  }
});

test("the code sketch uses LangChain v1 names, builds the key from the request id, and takes the user from context", () => {
  const c = H.code(FIXED);
  for (const s of ["from langchain.agents import create_agent", "from langchain.tools import tool, ToolRuntime",
    "from langchain_anthropic import ChatAnthropic", "from langchain.agents.middleware import wrap_tool_call",
    "from langchain.messages import ToolMessage", "context_schema=Caller", "request_key(runtime.context.request_id, claim_number, item)",
    "can_view(runtime.context.user_id, claim_number)", "drafts.save("]) assert.ok(c.includes(s), s);
  assert.doesNotMatch(c, /from anthropic import|anthropic\.Anthropic\(|messages\.create/);
  assert.doesNotMatch(c, /claude-[a-z0-9-]+/i, "no model identifier in the sketch");
  const first = H.code(H.DEFAULTS).split("\n").slice(1).join("\n"); // the first line names the stand-ins for every setting
  assert.match(first, /requests\.send\(/);
  assert.doesNotMatch(first, /request_key|can_view|wrap_tool_call/);
});

test("the lab's words name no private persona or model, and the criteria follow the settings", () => {
  const all = read("next/viz/harness-lab.js") + read("next/tools/labs/w03d1.html");
  assert.doesNotMatch(all, /\bKwame\b|\bEli\b|claude-(opus|sonnet|haiku|fable)/i);
  assert.match(H.criteria(H.DEFAULTS, H.runAll(H.DEFAULTS, false)), /4 of 4 lab requests still fail/);
  assert.match(H.criteria(FIXED, H.runAll(FIXED, false)), /All 4 lab requests pass/);
  assert.equal((H.criteria(FIXED, H.runAll(FIXED, false)).match(/\[x\]/g) || []).length, 4);
});

test("the Week 3 Day 1 page has the lab as a step before the flow, with its files and no-script text", () => {
  const html = read("next/w03d1.html");
  assert.match(html, /<section class="step lab-step" id="lab" data-zone="window" data-core="8"/);
  assert.ok(html.indexOf('id="lab"') < html.indexOf('id="board"'));
  assert.match(html, /href="#lab" data-step="8"/);
  assert.match(html, /<script src="viz\/harness-lab\.js"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="viz\/harness-lab\.css">/);
  assert.match(html, /class="nojs-only hlab-static"/);
  assert.doesNotMatch(html, /vendor\/anime/, "Anime.js is loaded by the lab when needed, not by the page");
  for (const other of ["w03d2", "w02d1"]) assert.doesNotMatch(read("next/" + other + ".html"), /harness-lab/);
  const reg = JSON.parse(read("next/viz/registry.json")).components.find((c) => c.id === "harness-lab");
  assert.equal(reg.decision, "one-off"); assert.ok(reg.why_one_off);
  for (const f of reg.files) assert.ok(fs.existsSync(path.join(root, f)), f);
  assert.match(read("next/vendor/LICENSE-anime.txt"), /MIT License/);
  assert.match(read("next/vendor/LICENSE-d3.txt"), /Mike Bostock/);
});

test("Week 3 Day 1 no longer tells learners to force a tool call without checking the model", () => {
  const src = read("weeks/w03/w03d1.html");
  assert.doesNotMatch(src, /It is <code>tool_choice: auto<\/code> where the task needed <code>any<\/code>/);
  assert.doesNotMatch(src, /Set tool_choice to any\/required \(or force the named calendar tool\)/);
  assert.match(src, /Some current Claude\s+models reject <em>any<\/em> and named-tool forcing/);
  assert.match(src, /define-tools/);
});

// ---------- the lab on a stand-in page ----------
class Node {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.attrs = {}; this.style = {}; this.handlers = {}; this._text = ""; this.className = ""; this.hidden = false; }
  get firstChild() { return this.children[0] || null; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === "class") this.className = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  appendChild(n) { if (n) { n.parentNode = this; this.children.push(n); } return n; }
  removeChild(n) { this.children = this.children.filter((x) => x !== n); }
  replaceChildren(...k) { this.children = []; k.forEach((n) => this.appendChild(n)); }
  set textContent(t) { this._text = String(t); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  addEventListener(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); }
  click() { (this.handlers.click || []).forEach((f) => f({})); }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    if (sel.startsWith(".")) return this.all().filter((n) => (" " + n.className + " ").includes(" " + sel.slice(1) + " "));
    return this.all().filter((n) => n.tagName === sel.toUpperCase());
  }
  get tBodies() { return this.querySelectorAll("tbody"); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 40, bottom: 40 }; }
  get clientWidth() { return 800; }
  get scrollHeight() { return 400; }
  focus() {}
}
function page(reduce) {
  const hostEl = new Node("div");
  const loaded = [];
  const doc = {
    createElement: (t) => new Node(t), createTextNode: (t) => { const n = new Node("#text"); n._text = String(t); return n; }, createElementNS: (ns, t) => new Node(t),
    getElementById: (id) => (id === "hlab" ? hostEl : null),
    head: { appendChild: (s) => { loaded.push(s.src); setTimeout(() => s.onload && s.onload(), 0); } },
    currentScript: { src: "https://example.test/next/viz/harness-lab.js" }
  };
  const ctx = { document: doc, window: null, navigator: {}, location: { href: "https://example.test/next/w03d1.html" }, URL, Promise, setTimeout, JSON, Object, Array, String, Math };
  ctx.window = ctx;
  ctx.matchMedia = () => ({ matches: !!reduce });
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read("next/viz/harness-lab.js"), ctx);
  return { host: hostEl, loaded, ctx };
}
const chip = (host, k, v) => host.querySelectorAll(".chip").find((c) => c.attrs["data-k"] === k && c.attrs["data-v"] === v);
const metaText = (host) => host.querySelector(".hlab-meta").textContent;

test("the lab opens on the first draft failing, and four clicks fix it", () => {
  const { host } = page(false);
  assert.equal(host.querySelector(".hlab-score").tBodies[0].children.length, 4);
  assert.match(metaText(host), /0 of 4 right/);
  assert.equal(host.querySelectorAll(".hlab-card")[0].attrs["data-lane"], "0");
  chip(host, "onError", "return").click();
  chip(host, "write", "approval").click();
  chip(host, "idem", "on").click();
  assert.match(metaText(host), /3 of 4 right/);
  assert.match(host.querySelector(".hlab-hint").textContent, /reached a policyholder or a stranger unchecked/);
  chip(host, "perm", "server").click();
  assert.match(metaText(host), /4 of 4 right/);
  assert.match(host.querySelector(".hlab-code").textContent, /request_key\(runtime\.context\.request_id/);
  const more = host.querySelector(".hlab-more");
  more.click();
  assert.equal(host.querySelector(".hlab-score").tBodies[0].children.length, 6);
  assert.match(metaText(host), /6 of 6 right/);
});

test("under reduced motion the lab never loads Anime.js", async () => {
  const { loaded } = page(true);
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(loaded.some((u) => /vendor\/d3-lab\.min\.js$/.test(u)));
  assert.ok(!loaded.some((u) => /anime/.test(u)));
  const moving = page(false);
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(moving.loaded.some((u) => /vendor\/anime\.umd\.min\.js$/.test(u)));
});
