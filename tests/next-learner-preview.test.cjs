"use strict";
// The trainer's read-only "view as learner" (next/learner-preview.js). Charles, Dec 18: "let's definitely do a
// read-only view for sure. That way I can just see what they visually see. But I can't like truly interact."
// Runs the real script against a stubbed browser: its storage, fetch and page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const ROOT = path.join(__dirname, "..");
const NEXT = path.join(ROOT, "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const SRC = read("learner-preview.js");
const ID = "0123456789abcdef0123456789abcdef";
const RUN = "https://run.example.test";
const plain = (x) => JSON.parse(JSON.stringify(x));   // values made inside the script's own realm
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };

// A browser storage with a real prototype, so the script's change to Storage.prototype is what's tested.
function makeStorage() {
  class Storage {
    constructor(init) { this._m = new Map(Object.entries(init || {})); }
    getItem(k) { return this._m.has(String(k)) ? this._m.get(String(k)) : null; }
    setItem(k, v) { this._m.set(String(k), String(v)); }
    removeItem(k) { this._m.delete(String(k)); }
    clear() { this._m.clear(); }
  }
  return Storage;
}

const TRAINER_IDT = JSON.stringify({ code: "TRAINER-CODE", name: "Charles", role: "trainer" });
const SNAP = {
  ok: true,
  learner: { id: ID, name: "Sam", cohort: "ALPHA" },
  leads: { ok: true, week: 2, messages: [{ id: "m1", channel: "chat", sender: "learner", subject: null, body: null, hidden: true }, { id: "m2", channel: "email", sender: "lead", subject: "Email thread 1", body: null, hidden: true }] },
  unread: { ok: true, week: 2, chat: 1, email: 0 },
  codex: { status: 200, body: { ok: true, configured: true, pulls: [] } },
  progress: { status: 200, body: { ok: true, weeks: [] } },
  report: { status: 200, body: { ok: true, report: null } },
};

function boot({ search = "?preview=" + ID, snap = { status: 200, body: SNAP }, doc = null } = {}) {
  const Storage = makeStorage();
  const local = new Storage({ fde_identity: TRAINER_IDT, fde_session: "TRAINER-TOKEN", fde_progress_TRAINER: '{"w1d1":"completed"}', "fde-d:theme": "dark" });
  const session = new Storage({ keep: "1" });
  const calls = [];
  const win = {
    location: { search },
    Storage, localStorage: local, sessionStorage: session,
    document: doc,
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init || {} });
      if (String(url).startsWith(RUN + "/trainer/learner/preview")) return { status: snap.status, json: async () => snap.body };
      return { status: 200, ok: true, json: async () => ({ static: true }) };
    },
  };
  win.window = win;
  const origFetch = win.fetch;
  vm.runInNewContext(SRC, win);
  // roster.js sets the address after this script runs; the script reads it only when it calls the backend.
  win.FDE_RUN_URL = RUN;
  if (doc) doc.dispatch("DOMContentLoaded");
  return { win, local, session, calls, origFetch };
}
const call = async (win, p, init) => { const r = await win.fetch(RUN + p, init); return { status: r.status, body: await r.json() }; };

test("AC-PREVIEW-UI-1: without ?preview= the script changes nothing", () => {
  const { win, origFetch, local } = boot({ search: "?week=2" });
  assert.equal(win.fetch, origFetch);
  assert.equal(win.FDE_PREVIEW, undefined);
  assert.equal(local.getItem("fde_identity"), TRAINER_IDT);
  const bad = boot({ search: "?preview=1b0ebc" });          // only a full 32-character id turns it on
  assert.equal(bad.win.fetch, bad.origFetch);
});

test("AC-PREVIEW-UI-2: the page reads a learner with no code, and its writes never reach the browser's storage", () => {
  const { win, local, session } = boot();
  const idt = JSON.parse(local.getItem("fde_identity"));
  assert.deepEqual(idt, { code: "preview", name: "Learner", role: "learner" });
  assert.equal(local.getItem("fde_session"), "preview", "the trainer's token is not handed to page scripts");
  assert.equal(local.getItem("fde_progress_TRAINER"), null, "the trainer's own records stay out");
  assert.equal(local.getItem("fde-d:tour:progress-x"), "done", "no first-visit tour");
  assert.equal(local.getItem("fde-d:theme"), "dark", "display settings still apply");
  local.setItem("fde_identity", "x"); local.removeItem("fde-d:theme"); local.clear();
  assert.equal(local.getItem("fde_identity"), "x", "the page sees its own write");
  assert.equal(local.getItem("fde-d:theme"), null);
  assert.equal(local._m.get("fde_identity"), TRAINER_IDT, "the real storage is unchanged");
  assert.equal(local._m.get("fde_session"), "TRAINER-TOKEN");
  assert.equal(local._m.get("fde-d:theme"), "dark");
  assert.equal(local._m.size, 4, "nothing added, nothing cleared");
  session.setItem("s", "1");
  assert.equal(session._m.get("s"), "1", "session storage is left alone");
  assert.equal(win.FDE_PREVIEW.id, ID);
});

test("AC-PREVIEW-UI-3: the page's reads come from one preview call; every other backend call is stopped here", async () => {
  const { win, calls } = boot();
  const state = await call(win, "/leads/state?week=3", { headers: { authorization: "Bearer preview" } });
  assert.equal(state.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(state.body.messages.map((m) => [m.channel, m.body, m.subject]))), [["chat", "Hidden in preview", null], ["email", "Hidden in preview", "Email thread 1"]]);
  assert.deepEqual(plain((await call(win, "/leads/unread")).body), SNAP.unread);
  assert.deepEqual(plain(await call(win, "/me/codex-review")), SNAP.codex);
  assert.deepEqual(plain(await call(win, "/me/progress")), SNAP.progress);
  assert.deepEqual(plain(await call(win, "/me/report")), SNAP.report);
  const backend = calls.filter((c) => c.url.startsWith(RUN + "/"));
  assert.equal(backend.length, 1, "one call to the backend for the whole page");
  assert.equal(backend[0].url, RUN + "/trainer/learner/preview?id=" + ID);
  assert.equal(backend[0].init.headers.authorization, "Bearer TRAINER-TOKEN");
  assert.equal(backend[0].init.method, undefined, "a GET");
  // Writes, sign-in, and any route the preview doesn't carry never leave the browser.
  for (const [p, init] of [
    ["/leads/chat", { method: "POST", body: "{}" }], ["/leads/seen", { method: "POST" }], ["/leads/email", { method: "POST" }],
    ["/me/codex-review", { method: "POST", body: '{"pr":3}' }], ["/auth/login", { method: "POST" }], ["/uprog", { method: "POST" }],
    ["/uprog/get", { method: "POST" }], ["/leads/fork", { method: "POST" }], ["/me/class-link", {}], ["/feedback", { method: "POST" }],
  ]) {
    const r = await call(win, p, init);
    assert.equal(r.status, 409, p);
    assert.deepEqual(plain(r.body), { ok: false, error: "preview" });
  }
  assert.equal(calls.filter((c) => c.url.startsWith(RUN + "/")).length, 1, "still one backend call");
  // The page's own files still load.
  const s = await win.fetch("vendor/dicebear-shapes.js");
  assert.equal(s.status, 200);
  assert.equal(calls.at(-1).url, "vendor/dicebear-shapes.js");
});

test("AC-PREVIEW-UI-4: a refused preview answers the page's reads with the refusal and says why", async () => {
  const { win } = boot({ snap: { status: 403, body: { ok: false, error: "forbidden" } } });
  const r = await call(win, "/me/progress");
  assert.equal(r.status, 403);
  assert.equal(r.body.ok, false);
  const T = win.FDE_PREVIEW._test;
  assert.match(T.barText({ status: 403, body: null }), /isn't in one of your cohorts/);
  assert.match(T.barText({ status: 401, body: null }), /Sign in on the trainer desk/);
  assert.match(T.barText(null), /Loading/);
  assert.equal(T.barText({ status: 200, body: { ok: true } }), "Preview of Learner's view. Read only: nothing you press here is sent.");
});

test("AC-PREVIEW-UI-5: every control on the page is turned off; the bar's link is not", async () => {
  const doc = new Document('<html><head></head><body><main id="main"><button id="b">Send</button><textarea id="t"></textarea><div role="tab" id="r">Chat</div><div id="e" contenteditable="true"></div><a id="l" href="progress.html">Your progress</a></main></body></html>');
  const html = doc.documentElement;   // readyState stays "loading", as when the script runs first on the page
  doc.head = doc.querySelector("head");
  const Node = html.constructor;
  if (!("firstChild" in Node.prototype)) Object.defineProperty(Node.prototype, "firstChild", { configurable: true, get() { return this.childNodes[0] || null; } });
  if (!Node.prototype.insertBefore) Node.prototype.insertBefore = function (n, ref) { this.appendChild(n); if (ref) { const c = this.childNodes; c.splice(c.indexOf(n), 1); c.splice(c.indexOf(ref), 0, n); } return n; };
  if (!Object.getOwnPropertyDescriptor(Node.prototype, "disabled")) Object.defineProperty(Node.prototype, "disabled", { configurable: true, get() { return this.hasAttribute("disabled"); }, set(v) { if (v) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); } });
  const { win } = boot({ doc });
  await settle();
  for (const id of ["b", "t", "r"]) {
    assert.equal(doc.getElementById(id).getAttribute("aria-disabled"), "true", id);
    assert.ok(doc.getElementById(id).hasAttribute("data-preview-off"), id);
  }
  assert.ok(doc.getElementById("b").disabled);
  assert.equal(doc.getElementById("e").getAttribute("contenteditable"), "false");
  const bar = doc.getElementById("fde-preview-bar");
  assert.ok(bar, "the bar is drawn");
  assert.equal(doc.body.firstChild, bar, "at the top of the page");
  assert.equal(bar.querySelector(".pv-t").textContent, "Preview of Sam's view. Read only: nothing you press here is sent.");
  assert.equal(bar.querySelector("a").getAttribute("href"), "trainer.html");
  assert.equal(bar.querySelector("a").hasAttribute("aria-disabled"), false);
  assert.equal(win.FDE_PREVIEW.id, ID);
});

test("AC-PREVIEW-UI-6: both pages load it before any other script; the source never writes or reads chat text", () => {
  for (const f of ["client-lead.html", "progress.html"]) {
    const h = read(f);
    const first = /<script src="([^"]+)"/.exec(h);
    assert.equal(first && first[1], "learner-preview.js", f);
  }
  assert.doesNotMatch(SRC, /innerHTML|insertAdjacentHTML|eval\(|new Function/);
  // Only GETs are answered, and only the five reads, picked by a fixed switch.
  assert.match(SRC, /var part = method === "GET" \? partOf\(path\) : "";/);
  assert.equal((SRC.match(/^\s*case "\/[a-z/-]+": return "[a-z]+";/gm) || []).length, 5);
  const T = boot().win.FDE_PREVIEW._test;
  for (const p of ["/constructor", "/__proto__", "/toString", "/leads/chat", "/leads/state/x", ""]) assert.equal(T.partOf(p), "", p);
});

test("AC-PREVIEW-UI-7: the desk's learner panel links to the preview for a learner only", () => {
  const src = fs.readFileSync(path.join(ROOT, "assets/js/trainer-desk.js"), "utf8");
  const fnSrc = /function previewLinkHTML\(l, acc\) \{[\s\S]*?\n  \}/.exec(src)[0];
  const previewLinkHTML = vm.runInNewContext("(" + fnSrc + ")");
  assert.equal(previewLinkHTML({ id: ID, role: "learner" }, {}), '<a class="btn secondary btn-sm ld-preview" href="client-lead.html?preview=' + ID + '" target="_blank" rel="noopener">View as learner</a>');
  assert.equal(previewLinkHTML({ id: ID, role: "trainer" }, {}), "", "no preview of a trainer login");
  assert.equal(previewLinkHTML({ id: ID, role: "learner" }, { only: true }), "", "not for a login-only row");
  assert.equal(previewLinkHTML({ id: "1b0ebc", role: "learner" }, {}), "", "only a full id");
  assert.equal(previewLinkHTML({ id: ID + '"><b', role: "learner" }, {}), "");
  assert.match(src, /'<div class="ld-acts">' \+ previewLinkHTML\(l, acc\) \+/);
});
