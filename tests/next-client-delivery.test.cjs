"use strict";
// The client delivery page in the new design (next/client-delivery.html): same shell as the curriculum page,
// the current page's data carried over unchanged, nothing in next/ sending learners back to the old page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const ROOT = path.join(__dirname, "..");
const NEXT = path.join(ROOT, "next");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const page = read("next/client-delivery.html");
const hub = read("next/index.html");
const OWN = ["next/client-delivery.html", "next/client-delivery.js", "next/client-delivery.css", "next/client-delivery-data.js"];

const scripts = (s) => [...s.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const sheets = (s) => [...s.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
const head = (s) => s.slice(0, s.indexOf("<title>"));
const nav = (s) => /<nav class="topnav"[\s\S]*?<\/nav>/.exec(s)[0];

function clientFrom(src) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.window.CLIENT;
}
const NEW = clientFrom(read("next/client-delivery-data.js"));

test("the page loads the shared shell exactly as the curriculum page does", () => {
  assert.equal(head(page), head(hub), "same <head> up to the title: meta, theme script, shell.css");
  assert.match(page, /<meta name="fde-shell" content="next">/);
  assert.match(page, /<meta name="fde-root" content="\.\.\/">/);
  const hubSheets = sheets(hub).filter((h) => h !== "hub.css" && h !== "viz/walkthrough.css");  // the welcome tour is the curriculum page's own
  assert.deepEqual(sheets(page).slice(0, hubSheets.length), hubSheets, "shell.css then learner.css, as on the curriculum page");
  // The curriculum page's own scripts: the welcome tour, the client column's data, the Core 30 minutes and the Join class button.
  const hubScripts = scripts(hub).filter((s) => !["hub.js", "viz/walkthrough.js", "client-delivery-data.js", "hub-core.js", "class-link.js"].includes(s));
  assert.deepEqual(scripts(page).slice(0, hubScripts.length), hubScripts, "shared scripts in the curriculum page's order");
  assert.deepEqual(scripts(page).slice(hubScripts.length), ["viz/stepdiagram.js", "client-delivery-data.js", "client-delivery.js", "brownfield-setup.js"]);
  assert.ok(sheets(page).includes("viz/stepdiagram.css"), "the arc uses the shared step diagram");
});

test("the top bar is the curriculum page's, with Client as the current page", () => {
  const mine = nav(page), theirs = nav(hub);
  assert.match(mine, /<a href="client-delivery\.html" aria-current="page">Client<\/a>/);
  assert.match(mine, /<a href="index\.html">Curriculum<\/a>/);
  assert.match(mine, /<a href="index\.html#resources" data-nav="resources">Resources<\/a>/);
  assert.match(mine, /<a href="news\.html" data-nav="news">News<\/a>/);
  assert.equal((mine.match(/aria-current/g) || []).length, 1);
  assert.match(theirs, /<a href="client-lead\.html">Client<\/a>/, "the curriculum page's Client link opens the lead page");
  const bar = (s) => /<header class="topbar material">[\s\S]*?<nav/.exec(s)[0];
  assert.equal(bar(page), bar(hub), "same brand and top bar markup");
});

test("no link in next/ points at the old client page or an old lesson", () => {
  const files = fs.readdirSync(NEXT, { recursive: true }).map(String).filter((f) => /\.(html|js|cjs|json|md)$/.test(f));
  for (const f of files) {
    const s = fs.readFileSync(path.join(NEXT, f), "utf8");
    assert.doesNotMatch(s, /\.\.\/client-delivery\.html/, f + " links to the old client page");
  }
  for (const f of OWN) assert.doesNotMatch(read(f), /\.\.\/weeks\//, f + " links to an old lesson");
  const back = [...page.matchAll(/href="\.\.\/([^"#?]+)/g)].map((m) => m[1]);
  assert.deepEqual(back, [], "old pages linked: " + back.join(", "));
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
    // the page draws <code> as an element and writes everything else as text, so <code> is the only tag allowed
    const text = JSON.stringify(wk) + NEW[k].starter;
    assert.deepEqual([...new Set(text.match(/<\/?[a-z][^>]*>/gi) || [])].sort(), text.includes("<code>") ? ["</code>", "<code>"] : []);
  }
});

test("nothing in the new page says 2463, and the page writes data as text", () => {
  for (const f of OWN) assert.doesNotMatch(read(f), /2463/, f);
  const js = read("next/client-delivery.js");
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/, "client-delivery.js builds the packet from text nodes");
  assert.doesNotMatch(read("next/client-delivery.css"), /#[0-9a-f]{3,8}\b|rgba?\(/i, "colours come from shell tokens");
});

test("search lists the page and the registry records its pieces", () => {
  assert.match(read("next/pages.js"), /file: "client-delivery\.html", group: "Delivery", title: "Client delivery"/);
  const reg = JSON.parse(read("next/viz/registry.json"));
  const packet = reg.components.find((c) => c.id === "client-packet");
  assert.ok(packet && packet.used_in.includes("client-delivery"));
  const sd = reg.components.find((c) => c.id === "step-diagram");
  assert.ok(sd.used_in.includes("client-delivery"), "the arc is recorded as a step-diagram use");
});

/* ---------- behaviour, in the repository's small page model ---------- */
function mount({ search = "", stored = null, data = null } = {}) {
  const doc = new Document(page);
  const store = new Map(stored == null ? [] : [["fde-d:client-week", String(stored)]]);
  const calls = [];
  const replaced = [];
  const ctx = {
    document: doc, console, URLSearchParams, URL,
    location: { search, href: "https://example.test/next/client-delivery.html" + search },
    history: { state: null, replaceState: (_s, _t, u) => replaced.push(u) },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  ctx.window = ctx;
  ctx.FDEViz = { stepDiagram: (host, specs) => ({ set: (p, s) => calls.push([specs[p].width, s]) }) };
  vm.createContext(ctx);
  vm.runInContext(data || read("next/client-delivery-data.js"), ctx);
  vm.runInContext(read("next/client-delivery.js"), ctx);
  const $ = (id) => doc.getElementById(id);
  const tabs = () => doc.querySelectorAll('[role="tab"]');
  const selected = () => tabs().find((t) => t.getAttribute("aria-selected") === "true");
  const chips = () => $("cd-weeks").querySelectorAll("button");
  const pressed = () => chips().find((b) => b.getAttribute("aria-pressed") === "true");
  return { doc, $, tabs, selected, chips, pressed, store, calls, replaced, title: () => $("cd-week-h").textContent };
}

test("the page opens Week 1, as the current page does, with real tabs and week chips", () => {
  const p = mount();
  assert.equal(p.tabs().length, 2);
  assert.equal(p.selected().id, "cd-tab-insurance");
  assert.equal(p.$("cd-panel").getAttribute("aria-labelledby"), "cd-tab-insurance");
  assert.deepEqual(p.tabs().map((t) => t.getAttribute("tabindex")), ["0", "-1"]);
  assert.deepEqual(p.chips().map((b) => b.textContent), ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5"]);
  assert.equal(p.pressed().textContent, "Week 1");
  assert.equal(p.title(), NEW.insurance.weeks[1].title);
  const heads = p.$("cd-week").querySelectorAll("h3").map((h) => h.textContent);
  assert.deepEqual(heads, ["Client message", "What they handed over", "Questions to dig into", "Current problems (stated / known)", "This week's deliverable"]);
  const codes = p.$("cd-week").querySelectorAll("code");
  assert.ok(codes.length > 3 && codes.every((c) => c.childNodes.every((n) => n.nodeType === 3)), "<code> is drawn as an element holding text");
  assert.doesNotMatch(p.$("cd-week").textContent, /<code>/);
  assert.deepEqual(p.calls.at(-1), [960, 4], "the arc opens whole, in its wide layout");
});

test("the old deep links open the same week: ?w= and ?p= with the old project names", () => {
  let p = mount({ search: "?w=7" });
  assert.equal(p.selected().id, "cd-tab-payments");
  assert.equal(p.title(), NEW.payments.weeks[7].title);
  p = mount({ search: "?w=5&p=healthcare" });
  assert.equal(p.selected().id, "cd-tab-insurance");
  assert.equal(p.pressed().textContent, "Week 5");
  p = mount({ search: "?w=9&p=finance" });
  assert.equal(p.title(), NEW.payments.weeks[9].title);
  p = mount({ search: "?w=10&p=healthcare" });
  assert.equal(p.selected().id, "cd-tab-payments", "the week wins when the project has no packet for it");
  p = mount({ search: "?w=3", stored: 8 });
  assert.equal(p.pressed().textContent, "Week 3", "the address wins over the remembered week");
});

test("arrow keys move between projects, and the picked week is remembered for this viewer", () => {
  const p = mount();
  p.$("cd-projects").dispatch("keydown", { key: "ArrowRight" });
  assert.equal(p.selected().id, "cd-tab-payments");
  assert.equal(p.doc.activeElement, p.selected(), "focus follows the selected tab");
  assert.equal(p.pressed().textContent, "Week 6", "a project opens on its first week");
  p.$("cd-projects").dispatch("keydown", { key: "Home" });
  assert.equal(p.selected().id, "cd-tab-insurance");
  p.chips()[3].click();
  assert.equal(p.title(), NEW.insurance.weeks[4].title);
  assert.equal(p.store.get("fde-d:client-week"), "4");
  assert.match(p.replaced.at(-1), /\?w=4$/);
  assert.equal(p.$("live").textContent, "Week 4: " + NEW.insurance.weeks[4].title);
  const again = mount({ stored: 4 });
  assert.equal(again.pressed().textContent, "Week 4");
  const broken = mount({ stored: 99 });
  assert.equal(broken.pressed().textContent, "Week 1", "a stored week that does not exist falls back to Week 1");
});

test("each project links its public starter repository, and only a link under the program's GitHub organisation is drawn", () => {
  assert.equal(NEW.insurance.repo, "https://github.com/fde-program/fde-pc-insurance-modernization");
  assert.equal(NEW.payments.repo, "https://github.com/fde-program/fde-payments-service-platform");
  for (const k of Object.keys(NEW)) {
    assert.doesNotMatch(NEW[k].starter, /trainer-provided|no public repository/i, k + " starter no longer sends learners to the trainer for a checkout");
    assert.match(NEW[k].starter, /fork/, k + " starter says to fork");
  }
  for (const [search, url] of [["?w=1", NEW.insurance.repo], ["?w=7", NEW.payments.repo]]) {
    const p = mount({ search });
    const a = p.doc.querySelector(".cd-starter a.cd-repo");
    assert.ok(a, "the starter line carries the repository link for " + search);
    assert.equal(a.href, url);
    assert.equal(a.textContent, "Open the starter repository");
  }
  const lead = read("next/client-lead.html");
  assert.doesNotMatch(lead, /trainer-provided local starter|No public repository link/, "the lead page's stipulation says to work in a fork");
  assert.match(lead, /Work in your fork of the public starter repository <code>fde-program\/fde-pc-insurance-modernization<\/code>/);
});

test("the starter repository opens in a new tab, and a repo outside the program's organisation is not drawn", () => {
  const p = mount({ search: "?w=1" });
  const a = p.doc.querySelector(".cd-starter a.cd-repo");
  assert.equal(a.target, "_blank");
  assert.equal(a.rel, "noopener");
  for (const bad of ["https://github.com/someone-else/fde-pc-insurance-modernization", "http://github.com/fde-program/fde-pc-insurance-modernization", "https://github.com/fde-program/x/../y", "javascript:alert(1)"]) {
    const data = read("next/client-delivery-data.js").replace(NEW.insurance.repo, bad);
    const q = mount({ search: "?w=1", data });
    assert.ok(q.doc.querySelector(".cd-starter"), "the starter line still shows");
    assert.equal(q.doc.querySelector(".cd-starter a.cd-repo"), null, "no link is drawn for " + bad);
  }
});

test("AC-CD-1: the page uses the shared switch and callouts, and keeps every fact its old labels carried", () => {
  const p = mount({ search: "?w=6" });
  const css = read("next/client-delivery.css");
  assert.ok(p.$("cd-projects").classList.contains("switcher"), "the projects are the shared switch");
  for (const own of [".cd-proj ", ".cd-panel {", ".kick"]) assert.ok(!css.includes(own), own + " is styled by the shared parts now");
  assert.doesNotMatch(page, /class="(kick|cd-k)"/, "no small line above a title");
  const names = p.tabs().map((t) => t.textContent);
  assert.match(names[0], /Juniper Vale Mutual Loss Desk.*claims intake.*Weeks 1–5, solo/);
  assert.match(names[1], /Morrowfield Payment Control.*service platform.*Weeks 6–10, team of 2–3/);
  assert.doesNotMatch(names.join(" ") + p.$("cd-week").textContent, / · /, "labels use commas, not middle dots");
  const ask = p.doc.querySelector(".cd-ask");
  assert.ok(ask.classList.contains("callout"));
  assert.match(ask.textContent, /From Marcus Ibarra, Payment Operations Lead/, "the contact is named under the message");
});
