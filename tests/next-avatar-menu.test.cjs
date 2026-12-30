"use strict";
// The signed-in avatar menu (next/learner.js) and "Your fork" (next/fork-link.js).
// Charles, Dec 7: "instead of full name and logout can we just have an icon maybe even through dicebears with a drop
// down for logout and ability for them to view their own progress and reports?" and, on forks: "Repo name will just
// include their initials in front of original name no initials overlap" (forks go in the fde-program org), then
// "I think we just ask them to link their repo" (one field for the fork's link, no initials).
// Runs the real scripts against the page model (tests/support/page-model.cjs) with a fake sign-in and a fake service.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");
const { Document } = require("./support/page-model.cjs");

const NEXT = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const learnerSrc = read("learner.js");
const forkSrc = read("fork-link.js");

function store(init) { const m = new Map(Object.entries(init || {})); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), has: (k) => m.has(k) }; }
// The page model lacks a few DOM pieces these scripts use; add them for the test only.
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
  Object.defineProperty(doc, "head", { get() { return doc.querySelector("head"); } });
  doc.dispatchEvent = function (e) { return doc.dispatch(e.type, e); };
}
const TOPBAR = '<header class="topbar"><div class="topbar-in"><a class="brand" href="index.html">FDE program</a><nav class="topnav"><a href="index.html">Curriculum</a></nav><button class="search-btn">Search</button><button class="theme-toggle"></button></div></header>';
// A session token like the backend's: base64url JSON with the login id in "sub", then a signature.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const TOKEN = b64({ sub: "lg_synthetic_42", name: "Avery Quinn", role: "learner", exp: Date.now() + 864e5 }) + ".sig";

function page(identity, extra) {
  const doc = new Document("<html><head></head><body>" + TOPBAR + "</body></html>");
  doc.readyState = "complete";
  patch(doc);
  const local = store({ fde_identity: JSON.stringify(identity), fde_session: TOKEN });
  let reloaded = 0;
  const win = Object.assign({ document: doc, localStorage: local, sessionStorage: store(), FDE: {}, FDE_RUN_URL: "", location: { reload() { reloaded++; } },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }, addEventListener() {}, setTimeout, clearTimeout,
    atob: (s) => Buffer.from(s, "base64").toString("binary"), URL, Image: function () { return doc.createElement("img"); } }, extra || {});
  win.window = win;
  vm.runInNewContext(learnerSrc, win);
  return { doc, win, local, reloads: () => reloaded };
}
const outside = (p) => p.doc.dispatch("click", { target: p.doc.querySelector(".brand") });

test("AC-AVATAR-1: the top bar shows one avatar button, not the name and Log out", () => {
  const p = page({ code: "SYNTHETIC-CODE", name: "Avery Quinn", role: "learner" });
  const bar = p.doc.querySelector(".topbar-in");
  const btn = bar.querySelector(".av-btn");
  assert.ok(btn, "an avatar button sits in the top bar");
  assert.equal(btn.getAttribute("aria-expanded"), "false");
  assert.equal(btn.getAttribute("aria-controls"), "av-menu");
  assert.equal(btn.getAttribute("aria-label"), "Your account: Avery Quinn");
  assert.equal(btn.querySelector(".av-pic").textContent, "AQ", "initials show until the picture is drawn");
  const menu = p.doc.getElementById("av-menu");
  assert.equal(menu.hidden, true, "the menu starts closed");
  // nothing but the button is visible in the bar: the name and Log out live in the closed menu
  const visibleText = btn.textContent;
  assert.doesNotMatch(visibleText, /Avery|Log out/);
  const kids = bar.children.map((n) => n.className);
  assert.equal(kids[kids.length - 1], "id-badge av", "the avatar sits at the far right: " + kids.join(", "));
});

test("AC-AVATAR-2: the menu holds who is signed in, Your progress, Your fork and Log out, and opens and closes like the top bar menus", () => {
  const p = page({ code: "SYNTHETIC-CODE", name: "Avery Quinn", role: "trainer" });
  const btn = p.doc.querySelector(".av-btn"), menu = p.doc.getElementById("av-menu");
  btn.click();
  assert.equal(menu.hidden, false); assert.equal(btn.getAttribute("aria-expanded"), "true");
  assert.equal(menu.querySelector(".av-name").textContent, "Avery Quinn");
  assert.equal(menu.querySelector(".av-role").textContent, "Trainer");
  const rows = menu.querySelectorAll(".nm-item").filter((n) => !n.hidden).map((n) => n.querySelector("b").textContent);
  assert.deepEqual(rows, ["Your progress", "Your fork", "Log out"]);
  // draft 3 (Dec 9): Send feedback joins the menu before Log out, hidden until feedback.js is ready
  const fb = menu.querySelector(".av-fb");
  assert.ok(fb && fb.hidden, "Send feedback waits, hidden, until feedback.js says it is ready");
  assert.equal(fb.querySelector("b").textContent, "Send feedback");
  const prog = menu.querySelector(".av-prog");
  assert.equal(prog.getAttribute("href"), "progress.html", "Your progress opens the Your progress page");
  assert.equal(p.doc.activeElement, prog, "opening moves focus to the first row");
  menu.dispatch("keydown", { key: "ArrowDown" });
  assert.equal(p.doc.activeElement, menu.querySelector(".av-fork"));
  menu.dispatch("keydown", { key: "ArrowUp" }); menu.dispatch("keydown", { key: "ArrowUp" });
  assert.equal(p.doc.activeElement, menu.querySelector(".av-out"), "up from the first row wraps to Log out");
  p.doc.dispatch("keydown", { key: "Escape" });
  assert.equal(menu.hidden, true, "Esc closes"); assert.equal(p.doc.activeElement, btn, "and focus goes back to the button");
  btn.click(); outside(p);
  assert.equal(menu.hidden, true, "a click elsewhere closes");
  btn.click(); btn.click();
  assert.equal(menu.hidden, true, "the button toggles");
});

test("AC-AVATAR-3: Log out forgets the sign-in and reloads", () => {
  const p = page({ code: "SYNTHETIC-CODE", name: "Avery Quinn", role: "learner" });
  p.doc.querySelector(".av-out").click();
  assert.equal(p.local.has("fde_identity"), false); assert.equal(p.local.has("fde_session"), false);
  assert.equal(p.reloads(), 1);
});

test("AC-AVATAR-4: the picture's seed is a hash of the login id, never the name, email or code", () => {
  const p = page({ code: "SYNTHETIC-CODE", name: "Avery Quinn", role: "learner" });
  const av = p.win.FDE_AV;
  assert.equal(av.loginId({ code: "SYNTHETIC-CODE" }), "sub:lg_synthetic_42", "the session token's subject is the login id");
  const seed = av.seedOf(av.loginId({ code: "SYNTHETIC-CODE" }));
  assert.match(seed, /^fde-[0-9a-f]{2,16}$/);
  assert.doesNotMatch(seed, /lg_|synthetic|avery|quinn|code/i);
  assert.equal(seed, av.seedOf("sub:lg_synthetic_42"), "the same login draws the same picture on every page");
  assert.notEqual(seed, av.seedOf("sub:lg_synthetic_43"));
  // the name changing (a trainer fixing a typo) leaves the picture alone; only the login id feeds it
  const renamed = page({ code: "SYNTHETIC-CODE", name: "Avery Q. Quinn", role: "learner" });
  assert.equal(renamed.win.FDE_AV.seedOf(renamed.win.FDE_AV.loginId({ code: "SYNTHETIC-CODE" })), seed);
});

test("AC-AVATAR-5: the DiceBear bundle draws on the page, from next to learner.js, with no outside host", () => {
  const vendor = read(path.join("vendor", "dicebear-shapes.js"));
  const w = {}; vm.runInNewContext(vendor, { window: w });
  const a = w.FDE_AVATAR.svg("fde-abc"), b = w.FDE_AVATAR.svg("fde-abc"), c = w.FDE_AVATAR.svg("fde-abd");
  assert.match(a, /^<svg [^>]*viewBox="0 0 100 100"/); assert.equal(a, b, "same seed, same picture"); assert.notEqual(a, c);
  assert.doesNotMatch(a, /fde-abc|metadata/, "the seed is not written into the picture");
  assert.doesNotMatch(vendor.replace(/http:\/\/www\.w3\.org\/[^"']*/g, ""), /https?:\/\/|fetch\(|XMLHttpRequest|sendBeacon|WebSocket/, "no outside host or request");
  assert.ok(zlib.gzipSync(vendor).length < 8000, "small: " + zlib.gzipSync(vendor).length + " bytes gzipped");
  assert.match(vendor, /Copyright \(c\) 2024 Florian Körner/, "the MIT notice ships with the code");
  assert.match(learnerSrc, /s\.src = new URL\("vendor\/dicebear-shapes\.js", SELF\)\.href;/, "loaded from the site itself, next to learner.js");
  assert.match(learnerSrc, /"data:image\/svg\+xml;charset=utf-8," \+ encodeURIComponent\(window\.FDE_AVATAR\.svg\(seed\)\)/, "shown as an image, so nothing in it runs");
  // with the bundle present, the button and the menu show the picture
  const p = page({ code: "SYNTHETIC-CODE", name: "Avery Quinn", role: "learner" }, { FDE_AVATAR: w.FDE_AVATAR });
  const imgs = p.doc.querySelectorAll(".av-pic img");
  assert.equal(imgs.length, 2, "button and menu header");
  assert.match(imgs[0].src, /^data:image\/svg\+xml;charset=utf-8,%3Csvg/);
  assert.equal(imgs[0].alt, "", "decorative: the button carries the name");
});

test("AC-AVATAR-6: every new-design page with a top bar gets the menu (learner.js and learner.css), and the menu fits a phone", () => {
  const pages = fs.readdirSync(NEXT).filter((f) => f.endsWith(".html") && f !== "shell.html");
  for (const f of pages) {
    const s = read(f);
    if (!/class="topbar/.test(s)) continue;
    assert.match(s, /<script src="learner\.js"><\/script>/, f);
    assert.match(s, /<link rel="stylesheet" href="learner\.css">/, f);
  }
  const css = read("learner.css");
  assert.match(css, /\.av-menu \{\s*position: absolute; top: calc\(100% \+ 4px\); right: 0; z-index: 46; width: 320px; max-width: calc\(100vw - 32px\);/);
  assert.match(css.slice(css.indexOf(".av-menu {")), /^[^}]*grid-template-columns: minmax\(0, 1fr\)/, "a long name can't push the row values past the edge");
  assert.match(css, /\.av-btn \{\s*display: inline-grid; place-items: center; width: 44px; height: 44px;/, "a 44px tap target");
  assert.doesNotMatch(read("topnav.css"), /\.av-menu/, "topnav.css's phone rule that hides .nav-menu does not touch it");
});

/* ---------- Your fork ---------- */
function forkApi() { const w = {}; vm.runInNewContext(forkSrc, { window: w, document: { dispatchEvent() {} }, CustomEvent: class {} }); return w.FDE_FORK._test; }

test("AC-FORK-1: the learner pastes their fork's link; the page checks only that it is in fde-program and isn't the starter", () => {
  const f = forkApi();
  const R = "fde-pc-insurance-modernization";
  for (const ok of ["https://github.com/fde-program/AQ-" + R, "github.com/fde-program/AQ-" + R + ".git", "www.github.com/fde-program/AQ-" + R + "/tree/dev",
    "fde-program/AQ-" + R, "  FDE-Program/AQ-" + R + "/  ", "https://github.com/fde-program/AQ-" + R + "?tab=readme"]) {
    assert.deepEqual({ ...f.check(ok, R) }, { fork: "fde-program/AQ-" + R }, ok);
  }
  assert.deepEqual({ ...f.check("fde-program/avq-" + R, R) }, { fork: "fde-program/avq-" + R }, "the name's case is kept");
  assert.deepEqual({ ...f.check("fde-program/AQ-fde-payments-service-platform", "fde-payments-service-platform") }, { fork: "fde-program/AQ-fde-payments-service-platform" }, "weeks 6 to 10 use their own starter");
  assert.match(f.check("", R).err, /Paste your fork's link, like github\.com\/fde-program\/AB-fde-pc-insurance-modernization/);
  assert.match(f.check("AQ", R).err, /Paste your fork's link/);
  assert.match(f.check("averyq/AQ-" + R, R).err, /^This one belongs to averyq\. Your fork should be in fde-program\.$/, "a fork in a personal account is refused");
  assert.match(f.check("fde-program/" + R, R).err, /starter repository itself/);
  // no initials check, as in fde-backend PR 42: any name in fde-program goes to the backend's parent check
  assert.deepEqual({ ...f.check("fde-program/my-claims-work", R) }, { fork: "fde-program/my-claims-work" }, "no initials or name-shape check");
  assert.deepEqual({ ...f.check("https://github.com/fde-program/" + R + "-avery", R) }, { fork: "fde-program/" + R + "-avery" });
  assert.match(f.check("https://github.com/fde-program/" + R.toUpperCase(), R).err, /starter repository itself/, "the starter itself, in any case");
  assert.doesNotMatch(forkSrc, /initials, a hyphen/, "no initials rule is left in the checker");
  assert.equal(f.check("fde-program/../x", R).err && true, true, "only GitHub name characters");
  assert.equal(f.parse("fde-program/a b"), null);
  assert.doesNotMatch(forkSrc, /initialsOf|fk-ini/, "no initials field is left");
});

test("AC-FORK-2: the backend's answer shows as linked, not found, not a fork of the starter, or private", () => {
  const f = forkApi();
  assert.deepEqual({ ...f.stateOf({ ok: true, fork: { repo: "fde-program/AQ-x", readable: true, reason: null } }) }, { key: "linked", repo: "fde-program/AQ-x" });
  for (const r of ["not_found", "not_a_fork", "private", "rate_limited"]) {
    assert.equal(f.stateOf({ ok: true, fork: { repo: "fde-program/AQ-x", readable: false, reason: r } }).key, r);
  }
  for (const r of ["not_found", "not_a_fork", "private", "rate_limited", "github_unavailable"]) assert.match(forkSrc, new RegExp("    " + r + ": \\["), r + " has words");
});

test("AC-FORK-3: linking sends only the fork's name to POST /leads/fork and shows the answer", async () => {
  const doc = new Document("<html><head></head><body></body></html>");
  doc.readyState = "complete"; patch(doc);
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  proto.showModal = function () { this.setAttribute("open", ""); this.open = true; };
  proto.close = function () { this.removeAttribute("open"); this.open = false; };
  const sent = [];
  const fetch = async (url, init) => {
    sent.push({ url, init });
    if (url.endsWith("/leads/state")) return { ok: true, status: 200, json: async () => ({ ok: true, client: { repo: "fde-pc-insurance-modernization" }, fork: null }) };
    return { ok: true, status: 200, json: async () => ({ ok: true, fork: { repo: JSON.parse(init.body).fork, readable: false, reason: "not_found" } }) };
  };
  const events = [];
  const win = { document: doc, FDE_RUN_URL: "https://service.example", fetch, localStorage: store({ fde_identity: JSON.stringify({ code: "SYNTHETIC-CODE", name: "Avery Quinn" }), fde_session: TOKEN }),
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } } };
  win.window = win;
  doc.dispatchEvent = (e) => events.push(e);
  vm.runInNewContext(forkSrc, win);
  await win.FDE_FORK.open();
  const inp = doc.getElementById("fk-url");
  assert.equal(inp.value, "", "nothing saved yet, so the field starts empty");
  assert.match(doc.getElementById("fk-line").textContent, /^Looks like github\.com\/fde-program\/AB-fde-pc-insurance-modernization$/);
  inp.value = "averyq/AQ-fde-pc-insurance-modernization"; doc.querySelector(".fk-form").dispatch("submit");
  assert.match(doc.getElementById("fk-line").textContent, /belongs to averyq\. Your fork should be in fde-program/, "checked before anything is sent");
  assert.equal(sent.length, 1);
  inp.value = "https://github.com/fde-program/AVQ-fde-pc-insurance-modernization"; doc.querySelector(".fk-form").dispatch("submit");
  await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
  const post = sent[1];
  assert.equal(post.url, "https://service.example/leads/fork");
  assert.deepEqual(JSON.parse(post.init.body), { fork: "fde-program/AVQ-fde-pc-insurance-modernization" }, "only the fork's name goes");
  assert.equal(post.init.headers.authorization, "Bearer " + TOKEN);
  const st = doc.querySelector(".fk-state");
  assert.equal(st.getAttribute("data-state"), "not_found");
  assert.match(st.textContent, /Not found/);
  assert.equal(events.filter((e) => e.type === "fde-fork-linked").length, 1);
});

test("AC-FORK-4: the starter wording says to fork into fde-program with your initials, and the lead page prompts until a fork is linked", () => {
  for (const f of fs.readdirSync(NEXT).filter((n) => /\.(js|html)$/.test(n))) assert.doesNotMatch(read(f), /your own GitHub account/, f);
  const html = read("client-lead.html");
  assert.match(html, /<dt>Owner<\/dt><dd><code>fde-program<\/code><\/dd><\/div><div><dt>Name<\/dt><dd><code>AB-fde-pc-insurance-modernization<\/code><span>Swap AB for your own initials\.<\/span>/);
  assert.match(read("brownfield-setup.js"), /\["Fork the starter repository", "Put your initials in front of its name"\]/);
  assert.match(html, /<div class="fk-prompt" id="cl-fork" hidden>/);
  assert.ok(html.indexOf('<script src="fork-link.js"></script>') < html.indexOf('<script src="client-lead.js?v=3"></script>'), "fork-link.js loads before the lead page script");
  const lead = read("client-lead.js");
  assert.match(lead, /box\.hidden = !!\(d && d\.fork\) \|\| !root\.FDE_FORK;/, "the prompt hides once a fork is linked");
});

test("AC-AVATAR-ORDER: every new page loads auth.js before learner.js, so auth.js's old name-and-log-out badge never takes over the avatar", () => {
  // Charles, Dec 8: the trainer desk "feels like I'm getting a completely different nav bar and look". On the desk (and Your
  // progress) learner.js ran first and drew the avatar; auth.js then found that .id-badge and refilled it with
  // "name trainer log out". With auth.js first, its badge lands on the bar itself, where learner.css hides it.
  const pages = fs.readdirSync(NEXT).filter((f) => f.endsWith(".html"));
  const late = [];
  for (const f of pages) {
    const html = read(f);
    const a = html.indexOf('src="../assets/js/auth.js"'), l = html.indexOf('src="learner.js"');
    if (a >= 0 && l >= 0 && l < a) late.push(f);
  }
  assert.deepEqual(late, [], "pages that load learner.js before auth.js");
});
