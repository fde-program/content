"use strict";
// The client delivery page is retired: next/client-delivery.html only forwards to the client section
// (next/client-lead.html, Requirements tab). Its data file stays the source of each week's client text.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const NEXT = path.join(ROOT, "next");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

function clientFrom(src) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.window.CLIENT;
}
const NEW = clientFrom(read("next/client-delivery-data.js"));

/* Runs a forwarder's own script with a fake address. It gets no storage, so touching saved data would throw. */
function forward(page, search, hash) {
  let went = null;
  const html = read(page), from = html.indexOf("<script>") + "<script>".length;
  const script = html.slice(from, html.indexOf("</script>", from));
  vm.runInNewContext(script, { window: { location: { search, hash, replace: (u) => { went = u; } } } });
  return went;
}

test("AC-CDR-1: both old addresses open the client section's Requirements tab, keep the week, and touch no saved data", () => {
  for (const [page, to] of [["next/client-delivery.html", "client-lead.html"], ["client-delivery.html", "next/client-lead.html"]]) {
    assert.equal(forward(page, "", ""), to + "#requirements");
    for (let w = 1; w <= 10; w++) assert.equal(forward(page, "?w=" + w, ""), to + "?w=" + w + "#requirements");
    assert.equal(forward(page, "?w=2&p=healthcare", "#packet"), to + "?w=2&p=healthcare#requirements", "the old page's own section names");
    assert.equal(forward(page, "?w=2", "#main"), to + "?w=2#requirements");
    assert.doesNotMatch(read(page), /localStorage|sessionStorage|<script src/, page);
    assert.match(read(page), /<noscript><meta http-equiv="refresh"/, page + " forwards without JavaScript too");
  }
});

test("AC-CDR-2: search no longer lists the page, and no page in next/ links to it", () => {
  assert.doesNotMatch(read("next/pages.js"), /client-delivery/);
  assert.match(read("next/pages.js"), /file: "client-lead\.html"/, "the client section is listed");
  for (const f of fs.readdirSync(NEXT).filter((n) => /\.html$/.test(n))) {
    assert.doesNotMatch(read("next/" + f), /href="[^"]*client-delivery\.html|client-delivery\.(js|css)"/, f);
  }
});

test("AC-CDR-3: the client section carries every week's ask, handover, questions, problems, deliverable, quota and tickets", () => {
  const plain = (s) => s.split("<").map((t, i) => (i ? t.slice(t.indexOf(">") + 1) : t)).join("").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").toLowerCase();
  const lead = read("next/client-lead.html");
  for (const k of Object.keys(NEW)) for (const [w, wk] of Object.entries(NEW[k].weeks)) {
    const from = lead.indexOf('<article class="cl-week" id="cl-w' + w + '"');
    const art = lead.slice(from, lead.indexOf("</article>", from)), text = plain(art);
    const facts = [wk.title, wk.ask, wk.quota, wk.tickets, ...wk.handover, ...wk.dig, ...wk.stated].filter(Boolean);
    for (const t of facts) assert.ok(text.includes(plain(t)), "week " + w + ": " + t.slice(0, 60));
    const parts = [...art.matchAll(/<span class="cl-check-t">([\s\S]*?)<\/span>|<p class="cl-sub">([\s\S]*?)<\/p>/g)].map((m) => plain(m[1] || m[2])).sort((a, b) => b.length - a.length);
    const left = parts.reduce((d, p) => d.replace(p, ""), plain(wk.deliverable));
    assert.match(left, /^(and|[\s+,.:;])*$/, "week " + w + " deliverable, left out: " + left);
  }
});

test("the lessons link the client ask to that week on the lead page's Requirements tab", () => {
  for (const [id, w] of [["w01d1", 1], ["w01d3", 1], ["w02d1", 2], ["w02d5", 2]]) {
    const s = read("next/" + id + ".html");
    assert.match(s, /<a href="client-lead\.html">Client<\/a>/, id + " top bar goes to the lead page");
    assert.match(s, new RegExp('class="lede-ask">[^\\n]*<a href="client-lead\\.html\\?w=' + w + '#requirements">'), id + " client ask");
  }
});

test("the data file carries both projects and every week (the old root page only forwards now, so this file is the source)", () => {
  assert.deepEqual(Object.keys(NEW), ["insurance", "payments"]);
  assert.deepEqual(Object.keys(NEW.insurance.weeks), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(Object.keys(NEW.payments.weeks), ["6", "7", "8", "9", "10"]);
  for (const k of Object.keys(NEW)) for (const [w, wk] of Object.entries(NEW[k].weeks)) {
    for (const f of ["title", "tie", "ask", "deliverable"]) assert.ok(wk[f], k + " week " + w + " has " + f);
    for (const f of ["handover", "dig", "stated"]) assert.ok(wk[f].length, k + " week " + w + " has " + f);
    // the client section draws <code> as an element and writes everything else as text, so <code> is the only tag allowed
    const text = JSON.stringify(wk) + NEW[k].starter;
    assert.deepEqual([...new Set(text.match(/<\/?[a-z][^>]*>/gi) || [])].sort(), text.includes("<code>") ? ["</code>", "<code>"] : []);
  }
});

test("the data file never says 2463, and each project names its public starter repository to fork", () => {
  assert.doesNotMatch(read("next/client-delivery-data.js"), /2463/);
  assert.equal(NEW.insurance.repo, "https://github.com/fde-program/fde-pc-insurance-modernization");
  assert.equal(NEW.payments.repo, "https://github.com/fde-program/fde-payments-service-platform");
  for (const k of Object.keys(NEW)) {
    assert.doesNotMatch(NEW[k].starter, /trainer-provided|no public repository/i, k + " starter no longer sends learners to the trainer for a checkout");
    assert.match(NEW[k].starter, /fork/, k + " starter says to fork");
  }
  const lead = read("next/client-lead.html");
  assert.doesNotMatch(lead, /trainer-provided local starter|No public repository link/, "the lead page's stipulation says to work in a fork");
  assert.match(lead, /Work in your fork of the public starter repository <code>fde-program\/fde-pc-insurance-modernization<\/code>/);
});
