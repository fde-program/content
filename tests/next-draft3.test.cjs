"use strict";
// Draft 3 (Charles, Dec 9): the avatar menu takes Notifications, Join class on Zoom and Send feedback; a lesson day
// counts as finished at 80%, with no Finish button or end-of-day summary. Runs the real scripts against the page model
// (tests/support/page-model.cjs) with a fake sign-in and fake services. Synthetic data only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
function store(init) { const m = new Map(Object.entries(init || {})); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
function patch(doc) {
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  proto.insertBefore = function (node, ref) {
    if (node.parentNode) node.remove();
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (i < 0) return this.appendChild(node);
    this.childNodes.splice(i, 0, node); node.parentNode = this; return node;
  };
  proto.contains = function (n) { for (; n; n = n.parentNode) if (n === this) return true; return false; };
  proto.dispatchEvent = function (e) { return this.dispatch(e.type, e); };
  doc.dispatchEvent = function (e) { return doc.dispatch(e.type, e); };
}
const TOPBAR = '<header class="topbar"><div class="topbar-in"><a class="brand" href="index.html">FDE program</a><button class="search-btn">Search</button></div></header>';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const TOKEN = b64({ sub: "lg_synthetic_7", name: "Avery Quinn", role: "learner", exp: Date.now() + 864e5 }) + ".sig";
const tick = () => new Promise((r) => setImmediate(r));

function page(extra) {
  const doc = new Document("<html><head></head><body>" + TOPBAR + "</body></html>");
  doc.readyState = "complete";
  patch(doc);
  const win = Object.assign({ document: doc, localStorage: store({ fde_identity: JSON.stringify({ name: "Avery Quinn", role: "learner" }), fde_session: TOKEN }),
    sessionStorage: store(), FDE: {}, FDE_RUN_URL: "https://svc.test", location: { reload() {} },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }, addEventListener() {}, setTimeout, clearTimeout,
    setInterval: () => 0, clearInterval() {}, atob: (s) => Buffer.from(s, "base64").toString("binary"), URL, Image: function () { return doc.createElement("img"); } }, extra || {});
  win.window = win;
  vm.runInNewContext(read("next/learner.js"), win);
  return { doc, win };
}
const rowNames = (menu) => menu.querySelectorAll(".nm-item").filter((n) => !n.hidden && !n.closest("[hidden]")).map((n) => n.querySelector("b") ? n.querySelector("b").textContent : n.textContent);

test("AC-D3-1: Join class on Zoom is a Zoom icon right next to the avatar, not a row in the avatar menu", () => {
  const p = page({ FDE_CLASS_LINK_NO_AUTO: true });
  vm.runInNewContext(read("next/class-link.js"), p.win);
  const a = p.win.FDE_CLASS_LINK._test.draw({ url: "https://example.zoom.us/j/0", cohort: "ALPHA" });
  const bar = p.doc.querySelector(".topbar-in"), badge = bar.querySelector(".id-badge");
  assert.equal(a.className, "class-link class-zoom");
  assert.equal(a.target, "_blank"); assert.equal(a.rel, "noopener noreferrer");
  assert.equal(a.getAttribute("aria-label"), "Join class on Zoom, ALPHA (opens a new tab)");
  assert.equal(a.title, "Join ALPHA class on Zoom");
  assert.equal(bar.childNodes.indexOf(a) + 1, bar.childNodes.indexOf(badge), "the icon sits just before the avatar");
  assert.equal(p.doc.querySelector("#av-menu .av-zoom"), null, "no Zoom row in the menu");
  assert.ok(!rowNames(p.doc.getElementById("av-menu")).includes("Join class on Zoom"));
  assert.equal(p.win.FDE_CLASS_LINK._test.draw({ url: "https://example.zoom.us/j/0" }), null, "drawn once");
  const css = read("next/hub.css");
  assert.match(css, /\.class-link\.class-zoom \{[^}]*width: 44px; height: 44px;/, "44px target like the avatar");
});

test("AC-D3-2: Send feedback shows in the menu once feedback.js is ready, and opens the same dialog", () => {
  const p = page();
  const fb = p.doc.querySelector("#av-menu .av-fb");
  assert.ok(fb.hidden, "hidden while there is no feedback dialog");
  let opened = 0;
  p.win.FDE_feedback = { open() { opened++; } };
  p.doc.dispatch("fde-feedback-ready", {});
  assert.equal(fb.hidden, false);
  fb.click();
  assert.equal(opened, 1);
  assert.match(read("next/learner.css"), /html\.is-signed-in header\.topbar \[data-fb-open\] \{ display: none; \}/, "signed in, the bar's own feedback button gives way to the menu row");
});

test("AC-D3-3: Notifications live in the avatar menu: the count sits on the avatar and opening the menu loads the list", async () => {
  const calls = [];
  const fetch = async (url, o) => {
    calls.push(url.replace("https://svc.test", "") + (o && o.method === "POST" ? " POST" : ""));
    const j = /unread-count/.test(url) ? { unread: 2 } : /banners/.test(url) ? { items: [] } : /\/read$/.test(url) ? { changed: 2, unread: 0 }
      : { items: [{ id: "n1", kind: "nudge", title: "<b>Tickets</b> are due Tuesday", read: false, createdAt: new Date().toISOString() }, { id: "n2", kind: "info", title: "Week 2 is open", read: false, createdAt: new Date().toISOString() }], unread: 2, next: null };
    return { ok: true, status: 200, json: async () => j };
  };
  const p = page({ fetch, FDE_ensureSession: async () => "tok" });
  vm.runInNewContext(read("assets/js/notifications.js"), p.win);
  assert.equal(p.win.FDENotifications.init(p.doc), true);
  await tick(); await tick();
  const slot = p.doc.querySelector("#av-menu .av-notes"), av = p.doc.querySelector(".av-btn");
  assert.equal(slot.hidden, false, "the menu section shows once the service answers");
  assert.equal(av.querySelector(".count").textContent, "2");
  assert.match(av.getAttribute("aria-label"), /^Your account: Avery Quinn, 2 new notifications$/);
  assert.equal(p.doc.querySelector(".nb-bell"), null, "no separate bell in the bar");
  av.click(); await tick(); await tick(); await tick();
  const titles = slot.querySelectorAll(".nb-item-title").map((n) => n.textContent);
  assert.deepEqual(titles, ["<b>Tickets</b> are due Tuesday", "Week 2 is open"], "titles are text, never HTML");
  assert.ok(calls.includes("/notifications/read POST"), "opening marks them read");
  assert.equal(av.querySelector(".count").hidden, true);
  // Dec 9 review of PR 202: one row that says how many were new; the list stays folded until the row is opened.
  const row = slot.querySelector(".nb-toggle"), body = slot.querySelector(".nb-body");
  assert.equal(row.querySelector("b").textContent, "Notifications");
  assert.equal(row.querySelector(".nb-sum").textContent, "2 new, now marked read");
  assert.equal(body.hidden, true, "folded after opening the menu");
  assert.equal(row.getAttribute("aria-expanded"), "false");
  assert.equal(slot.querySelector(".nb-all"), null, "no Mark all read row: opening already marks read");
  row.click();
  assert.equal(body.hidden, false); assert.equal(row.getAttribute("aria-expanded"), "true");
  row.click();
  assert.equal(body.hidden, true, "folds back up");
  row.click(); av.click(); await tick();
  assert.equal(body.hidden, true, "closing the menu folds it again");
});

test("AC-D3-4: a day at 80% or more reads as finished in the shell, below 80% it does not", () => {
  const js = read("next/shell.js");
  const src = js.slice(js.indexOf("  function dayState(id) {"), js.indexOf("  function dayPct(id) {")) + js.slice(js.indexOf("  function dayPct(id) {"), js.indexOf("}", js.indexOf("return typeof p ===")) + 1);
  const run = (st, counts) => { const box = { window: { FDE_DAY_PART: counts ? { COUNTS: counts } : undefined }, readStore: () => st }; vm.runInNewContext(src + "; this.dayState = dayState;", box); return box.dayState; };
  const ds = run({ days: { w01d2: "in-progress", w01d3: "in-progress" }, lesson: { w01d2: { pct: 80 }, w01d3: { pct: 79 } } });
  assert.equal(ds("w01d2"), "done", "80% counts as finished");
  assert.equal(ds("w01d3"), "in-progress", "79% does not");
  assert.equal(ds("w01d4"), "not-started");
  assert.equal(run({ days: {}, lesson: { w01d2: { pct: 85 } } }, 90)("w01d2"), "not-started", "the line comes from day-part-core.js COUNTS");
  assert.equal(read("next/day-part-core.js").match(/var COUNTS = (\d+);/)[1], "80");
});

test("AC-D3-5: reaching 80% on the lesson page marks the day finished once, here and in progress sync", () => {
  const js = read("next/lesson.js");
  const src = js.slice(js.indexOf("  function finishAt80(pc) {"), js.indexOf("  /* ---------- predict"));
  let state = { days: {} }; const set = [], said = [], marked = [];
  const box = { countsAt: () => 80, DAY: "w01d2", L: { day: 2, next: { label: "Day 3: Tools" } },
    F: { readStore: () => state, setDayState: (d, s) => { set.push([d, s]); state.days[d] = s; } }, say: (m) => said.push(m),
    window: { FDE_PROGRESS: { status: () => (marked.length ? "completed" : "started"), markCompleted: (d) => marked.push(d) } } };
  vm.runInNewContext(src + "; this.finishAt80 = finishAt80;", box);
  box.finishAt80(79);
  assert.deepEqual(set, []); assert.deepEqual(marked, [], "under 80% nothing changes");
  box.finishAt80(80);
  assert.deepEqual(set, [["w01d2", "done"]]);
  assert.deepEqual(marked, ["w01d2"], "progress.js sends completed to the service, as the summary used to");
  assert.deepEqual(said, ["Day 2 counts as finished. Day 3 is up next."]);
  box.finishAt80(95);
  assert.equal(set.length, 1, "said and set once"); assert.equal(marked.length, 1);
  assert.match(js, /finishAt80\(pc\)/, "called where the percent is saved");
  assert.match(js, /counts as finished at 80%/, "the Progress panel says where the line is");
});

test("AC-D3-6: a day the server pulls back to in progress stays finished when it is at 80% here", () => {
  const js = read("next/learner.js");
  assert.match(js, /if \(want !== "done" && F\.dayState\(d\) === "done" && F\.dayPct && \(F\.dayPct\(d\) \|\| 0\) >= \(\(window\.FDE_DAY_PART && window\.FDE_DAY_PART\.COUNTS\) \|\| 80\)\) return;/, "mirror() checks the day's percent before pulling a finished day back");
});
