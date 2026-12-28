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
  const doc = new Document('<html><head><meta name="fde-shell" content="next"></head><body>' + TOPBAR + "</body></html>");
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

// Charles, Dec 25: Join class sits beside the logo on every learner page. This replaces the Dec 9 spot beside Ask about this week.
test("AC-D3-1: Join class sits right after the logo, once, and nowhere else", () => {
  const p = page({ FDE_CLASS_LINK_NO_AUTO: true });
  vm.runInNewContext(read("next/class-link.js"), p.win);
  const draw = p.win.FDE_CLASS_LINK._test.draw;
  assert.equal(draw(null), null, "no class link, no button");
  assert.equal(p.doc.querySelector(".class-link"), null);
  const a = draw({ url: "https://example.zoom.us/j/0", cohort: "ALPHA" });
  assert.equal(a.target, "_blank"); assert.equal(a.rel, "noopener noreferrer");
  assert.equal(a.getAttribute("aria-label"), "Join class on Zoom, ALPHA (opens a new tab)");
  assert.equal(a.querySelector(".lbl").textContent, "Join class");
  const bar = p.doc.querySelector(".topbar-in");
  assert.equal(bar.children.indexOf(a), bar.children.indexOf(p.doc.querySelector(".brand")) + 1, "right after the logo");
  assert.equal(p.doc.querySelector("#av-menu .av-zoom"), null, "no Zoom row in the menu");
  assert.equal(draw({ url: "https://example.zoom.us/j/0" }), null, "drawn once");
  const hub = read("next/hub.js");
  assert.doesNotMatch(hub + read("next/hub.css"), /wk-zoom/, "no second Zoom button in the week's header");
  assert.doesNotMatch(hub, /wk-meta|" done" : "Opens soon"/, "no Week N of 10 / N of 5 done line under the title");
  assert.doesNotMatch(read("next/hub.css"), /\.wk-meta|\.wk-count/);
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

test("AC-D3-3: Notifications are a bell just left of the avatar with no number on it: a red dot only for a waiting deadline, and opening it loads the list", async () => {
  const calls = [];
  const items = [
    { id: "n1", kind: "nudge", title: "<b>No pull request</b> to main yet", read: false, createdAt: new Date().toISOString() },
    { id: "n2", kind: "info", title: "New email from your client lead", link: "/leads", read: false, createdAt: new Date().toISOString() },
    { id: "n3", kind: "scope_change", title: "Your client changed the ask", read: false, createdAt: new Date().toISOString() },
    { id: "n4", kind: "banner", title: "Class starts at 11 AM", read: false, createdAt: new Date().toISOString() },
    { id: "n5", kind: "info", title: "Week 2 is open", read: false, createdAt: new Date().toISOString() },
  ];
  let read_ = false;
  const fetch = async (url, o) => {
    calls.push(url.replace("https://svc.test", "") + (o && o.method === "POST" ? " POST" : ""));
    const un = read_ ? [] : items;
    const j = /banners/.test(url) ? { items: [] } : /\/read$/.test(url) ? ((read_ = true), { changed: 5, unread: 0 })
      : /unread=1/.test(url) ? { items: un, unread: un.length, next: null }
      : { items: items.map((x) => Object.assign({}, x, { read: read_ })), unread: un.length, next: null };
    return { ok: true, status: 200, json: async () => j };
  };
  const p = page({ fetch, FDE_ensureSession: async () => "tok" });
  vm.runInNewContext(read("assets/js/notifications.js"), p.win);
  assert.equal(p.win.FDENotifications.init(p.doc), true);
  await tick(); await tick();
  assert.ok(calls.includes("/notifications?unread=1&limit=20"), "the bell reads the unread list (a GET marks nothing read)");
  assert.ok(!calls.some((c) => /unread-count/.test(c)), "no count call on the new pages");
  const bar = p.doc.querySelector(".topbar-in"), bell = bar.querySelector(".nb-next"), btn = bell.querySelector(".nb-bell"), av = p.doc.querySelector(".av-btn");
  assert.equal(bell.hidden, false, "the bell shows once the service answers");
  assert.equal(bar.childNodes.indexOf(bell) + 1, bar.childNodes.indexOf(p.doc.querySelector(".id-badge")), "just left of the avatar");
  assert.equal(btn.querySelector(".count"), null, "no number badge on the bell");
  assert.equal(btn.querySelector(".nb-dot").hidden, false, "an unread deadline shows the dot");
  assert.equal(btn.querySelector(".nb-dot").textContent, "", "the dot carries no number");
  assert.equal(btn.getAttribute("aria-label"), "Notifications, a deadline is coming up, 5 unread", "screen readers still hear the count");
  assert.equal(av.querySelector(".count"), null, "no count on the avatar");
  assert.match(av.getAttribute("aria-label"), /^Your account: Avery Quinn$/);
  assert.equal(p.doc.querySelector("#av-menu .av-notes"), null, "nothing about notifications in the avatar menu");
  btn.click(); await tick(); await tick(); await tick();
  const panel = bell.querySelector(".nb-panel");
  assert.equal(panel.hidden, false);
  const titles = panel.querySelectorAll(".nb-item-title").map((n) => n.textContent);
  assert.equal(titles[0], "<b>No pull request</b> to main yet", "titles are text, never HTML");
  const types = panel.querySelectorAll(".nb-item").map((li) => li.getAttribute("data-type"));
  assert.deepEqual(types, ["deadline", "message", "ask", "announce", "update"]);
  const words = panel.querySelectorAll(".nb-type").map((n) => n.querySelector("span").textContent);
  assert.deepEqual(words, ["Deadline", "Client message", "Client ask", "Trainer announcement", "Update"], "each item says what kind it is");
  assert.ok(panel.querySelectorAll(".nb-type").every((n) => n.querySelector("svg.nb-type-ic")), "and has its own icon");
  assert.ok(calls.includes("/notifications/read POST"), "opening marks them read");
  assert.equal(btn.querySelector(".nb-dot").hidden, true, "read, the dot goes");
  assert.equal(btn.getAttribute("aria-label"), "Notifications, none unread");
  assert.equal(panel.querySelector(".nb-all"), null, "no Mark all read: opening already marks read");
  av.click();
  assert.equal(panel.hidden, true, "opening the avatar menu closes the bell");
});

test("AC-D3-3b: with no deadline waiting the bell has no dot, and the top bar shows no client number badges", async () => {
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => (/banners/.test(url) ? { items: [] }
    : { items: [{ id: "n2", kind: "info", title: "New email from your client lead", link: "/leads", read: false, createdAt: new Date().toISOString() }], unread: 1, next: null }) });
  const p = page({ fetch, FDE_ensureSession: async () => "tok" });
  vm.runInNewContext(read("assets/js/notifications.js"), p.win);
  p.win.FDENotifications.init(p.doc);
  await tick(); await tick();
  const btn = p.doc.querySelector(".nb-next .nb-bell");
  assert.equal(btn.querySelector(".nb-dot").hidden, true, "a client email alone does not light the bell");
  assert.equal(btn.getAttribute("aria-label"), "Notifications, 1 unread");
  const nav = read("next/topnav.js");
  assert.doesNotMatch(nav, /count\("(total|chat|email)"\)|function count\(|\[data-count\]/, "no red number badges on Client, chat, email or the phone chat icon");
  assert.match(nav, /srCount\("total"\)/, "screen readers still hear how many are new");
  assert.doesNotMatch(read("next/learner.css"), /\.nb-bell \.count/);
});

test("AC-D3-3c: a missed deadline (nudge, stage late) turns the bell red, reads as Late and sits first in the list", async () => {
  const items = [
    { id: "n2", kind: "info", title: "New email from your client lead", link: "/leads", read: false, createdAt: new Date().toISOString() },
    { id: "n1", kind: "nudge", title: "Your tickets are late", data: { deadline: "tickets", stage: "late" }, read: false, createdAt: new Date().toISOString() },
    { id: "n3", kind: "nudge", title: "Pull request due Friday", data: { deadline: "pr", stage: "ahead" }, read: false, createdAt: new Date().toISOString() },
  ];
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => (/banners/.test(url) ? { items: [] } : /\/read$/.test(url) ? { changed: 3, unread: 0 } : { items, unread: 3, next: null }) });
  const p = page({ fetch, FDE_ensureSession: async () => "tok" });
  vm.runInNewContext(read("assets/js/notifications.js"), p.win);
  p.win.FDENotifications.init(p.doc);
  await tick(); await tick();
  const bell = p.doc.querySelector(".nb-next"), btn = bell.querySelector(".nb-bell");
  assert.ok(bell.classList.contains("is-late"), "the bell turns red");
  assert.equal(btn.querySelector(".nb-dot").hidden, false);
  assert.equal(btn.getAttribute("aria-label"), "Notifications, a deadline was missed, 3 unread");
  btn.click(); await tick(); await tick(); await tick();
  const types = bell.querySelectorAll(".nb-item").map((li) => li.getAttribute("data-type"));
  assert.deepEqual(types, ["late", "message", "deadline"], "Late first, the rest in order");
  assert.equal(bell.querySelector(".nb-type").querySelector("span").textContent, "Late");
  assert.equal(bell.classList.contains("is-late"), false, "read, the bell goes back to normal");
  assert.match(read("next/learner.css"), /\.nb-next\.is-late \.nb-bell \{ color: var\(--fault\); \}/);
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
  assert.deepEqual(said, ["This day counts as finished. Day 3 is up next."]);
  box.finishAt80(95);
  assert.equal(set.length, 1, "said and set once"); assert.equal(marked.length, 1);
  assert.match(js, /finishAt80\(pc\)/, "called where the percent is saved");
  assert.match(js, /counts as finished at 80%/, "the Progress panel says where the line is");
});

test("AC-D3-6: a day the server pulls back to in progress stays finished when it is at 80% here", () => {
  const js = read("next/learner.js");
  assert.match(js, /if \(want !== "done" && F\.dayState\(d\) === "done" && F\.dayPct && \(F\.dayPct\(d\) \|\| 0\) >= \(\(window\.FDE_DAY_PART && window\.FDE_DAY_PART\.COUNTS\) \|\| 80\)\) return;/, "mirror() checks the day's percent before pulling a finished day back");
});

test("AC-BAR-1: on a phone the top bar's buttons never shrink, and a signed-in bar drops the logo's words to make room", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "next", "topnav.css"), "utf8");
  const phone = css.slice(css.indexOf("@media (max-width: 479px) {\n  .is-signed-in"));
  assert.match(phone, /\.topbar-in > \.icon-btn, \.topbar-in > \.search-btn \{ flex: none; \}/);
  assert.match(phone, /\.is-signed-in \.topbar-in \.brand-text \{ display: none; \}/);
  for (const f of fs.readdirSync(path.join(__dirname, "..", "next")).filter((n) => n.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(__dirname, "..", "next", f), "utf8");
    if (html.includes('class="brand-text"')) assert.match(html, /<a class="brand"[^>]*aria-label="FDE program/, f + " names the logo link without its words");
  }
});

test("a signed-in person has the bell on pages that don't load auth.js, such as News; a QC login and a signed-out reader don't", () => {
  const bells = (role, bar) => {
    const doc = new Document('<html><head><meta name="fde-shell" content="next">' + (bar || "") + "</head><body>" + TOPBAR + "</body></html>");
    doc.readyState = "complete";
    patch(doc);
    doc.currentScript = { src: "https://site.test/next/learner.js?v=1" };
    const saved = role ? { fde_identity: JSON.stringify({ name: "Avery Quinn", role }), fde_session: TOKEN } : {};
    const win = Object.assign({}, page().win, { document: doc, localStorage: store(saved) });
    win.window = win;
    vm.runInNewContext(read("next/learner.js"), win);
    return doc.querySelectorAll("script").map((s) => s.src || s.getAttribute("src")).filter((src) => /notifications/.test(src));
  };
  assert.deepEqual(bells("learner"), ["https://site.test/assets/js/notifications.js"]);
  assert.deepEqual(bells("qc"), []);
  assert.deepEqual(bells(null), []);
  assert.deepEqual(bells("learner", '<script src="../assets/js/auth.js"></script>'), [], "auth.js brings its own");
});
