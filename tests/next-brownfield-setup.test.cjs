"use strict";
// next/brownfield-setup.js: the first time a learner opens the Juniper Vale starter repository from the site, a popup
// shows Week 1 Day 1's fork setup steps (Charles, Dec 7). Checks the words match Day 1, the pages load it, and the
// real script shows the popup once per learner and then lets the link through.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const src = read("next/brownfield-setup.js");
const REPO = "https://github.com/fde-program/fde-pc-insurance-modernization";

// run the script against a tiny fake page; returns the exported words and a click helper
function page({ identity = null, storage = new Map(), withDialog = true } = {}) {
  let handler = null, opened = 0;
  const made = [];
  function node(tag) {
    const n = { tagName: tag.toUpperCase(), children: [], attrs: {}, className: "", textContent: "", innerHTML: "",
      appendChild(c) { this.children.push(c); return c; }, setAttribute(k, v) { this.attrs[k] = v; },
      hasAttribute(k) { return k in this.attrs; }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      addEventListener() {}, closest() { return null; }, querySelectorAll: () => [] };
    if (tag === "dialog") { n.open = false; n.showModal = function () { opened++; this.open = true; }; n.close = function () { this.open = false; }; }
    made.push(n);
    return n;
  }
  const ls = { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)) };
  const win = { localStorage: ls, FDE_getIdentity: () => identity, setTimeout: (f) => f() };
  if (withDialog) win.HTMLDialogElement = function () {};
  const ctx = Object.assign(win, {
    window: win,
    document: {
      readyState: "complete", body: node("body"),
      createElement: node, createTextNode: (t) => ({ textContent: t }), getElementById: () => null, querySelector: () => null,
      addEventListener: (type, f) => { if (type === "click") handler = f; },
    },
  });
  vm.runInNewContext(src, ctx);
  function click(href) {
    const a = { getAttribute: (k) => (k === "href" ? href : null), hasAttribute: () => false };
    const ev = { button: 0, defaultPrevented: false, target: { closest: (s) => (s === "a[href]" ? a : null) },
      preventDefault() { this.defaultPrevented = true; } };
    handler(ev);
    return ev.defaultPrevented;
  }
  return { words: win.FDE_BF_SETUP, click, opened: () => opened, storage };
}

test("the popup's fork steps are Week 1 Day 1's launch-sequence words, unchanged", () => {
  const { words } = page();
  const day1 = read("next/w01d1.html");
  const day1Source = read("weeks/w01/d1.html").replace(/\s+/g, " ");
  assert.equal(words.steps.length, 4);
  for (const s of [words.lead, ...words.steps]) {
    const html = s.replace(/'/g, "&#x27;");
    assert.ok(day1.includes(s) || day1.includes(html), "next/w01d1.html is missing: " + s.slice(0, 60));
    assert.ok(day1Source.includes(s), "weeks/w01/d1.html is missing: " + s.slice(0, 60));
  }
  // the fork line is the client delivery page's own starter wording
  assert.ok(read("next/client-delivery-data.js").includes(words.intro.replace(/^Fork it/, "fork it")));
  assert.equal(words.repo, REPO);
});

test("every lesson page and the client delivery page load the popup, and the repo link opens in a new tab", () => {
  const lessons = fs.readdirSync(path.join(ROOT, "next")).filter((f) => /^w\d\dd\d\.html$/.test(f));
  assert.ok(lessons.length >= 25);
  for (const f of [...lessons, "client-delivery.html"]) {
    assert.match(read("next/" + f), /<script src="brownfield-setup\.js"><\/script>/, f);
  }
  assert.match(src, /go\.target = "_blank";\s*go\.rel = "noopener";/);
  // no link to an old page from the popup
  assert.doesNotMatch(src, /href = "\.\.\//);
});

test("the popup shows the first time a learner opens the starter repository, then the link goes straight through", () => {
  const storage = new Map();
  const a = page({ identity: { code: "ABC123" }, storage });
  assert.equal(a.click(REPO), true, "first click is held for the popup");
  assert.equal(a.opened(), 1);
  assert.equal(a.click(REPO), false, "second click opens GitHub");
  assert.equal(a.opened(), 1);
  // the stored key never holds the access code itself
  for (const k of storage.keys()) assert.doesNotMatch(k, /ABC123/);
  // a new page load for the same learner: still seen
  const b = page({ identity: { code: "ABC123" }, storage });
  assert.equal(b.click(REPO), false);
  // another learner on the same browser sees it once
  const c = page({ identity: { code: "XYZ789" }, storage });
  assert.equal(c.click(REPO), true);
});

test("other links, and browsers without a dialog, are never held", () => {
  const a = page();
  assert.equal(a.click("https://github.com/fde-program/fde-payments-service-platform"), false);
  assert.equal(a.click("w01d1.html"), false);
  const b = page({ withDialog: false });
  assert.equal(b.click(REPO), false);
});
