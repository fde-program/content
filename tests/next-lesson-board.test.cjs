"use strict";
// The board layout of a lesson (next/tools/board-layout.cjs, next/lesson-board.js), on the real pages and page scripts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { openPage, readRepo, Document, StyleModel, parseStylesheet, hexRgb, contrast, ROOT } = require("./support/page-model.cjs");
const VM = require("../next/viz/w3/viz-motion.js");
const QC = require("../next/qc-export-core.js");

const LADDERS = [1, 2, 3, 4, 5].map((d) => `w02d${d}`);      // Week 2: the figure kit's ladder, one view, no project page, no cloud cert check
const MAPS = [3, 4].flatMap((w) => [1, 2, 3, 4, 5].map((d) => `w0${w}d${d}`));      // Weeks 3 and 4: the visualizer, in Diagram and Lanes
const DAYS = [...LADDERS, ...MAPS];
const OTHERS = fs.readdirSync(path.join(ROOT, "next")).filter((f) => /^w\d{2}d[1-5]\.html$/.test(f) && !DAYS.includes(f.slice(0, 5)));
const weekOf = (day) => Number(day.slice(1, 3)), dayOf = (day) => Number(day.slice(4)), WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const source = (day) => `weeks/${day.slice(0, 3)}/${day}.html`;
const eachOf = (days) => (name, run) => { for (const day of days) test(`${name} (${day})`, () => run(day)); };
const each = eachOf(["w02d3", "w03d3", "w04d3"]), eachMap = eachOf(["w03d3", "w04d3"]), eachLadder = eachOf(LADDERS);
const QUOTES = { "&rsquo;": "’", "&lsquo;": "‘", "&ldquo;": "“", "&rdquo;": "”" };      // the page model leaves these as written
const words = (node) => node.textContent.replace(/&[lr][sd]quo;/g, (q) => QUOTES[q]).replace(/\s+/g, " ").trim();
const VIZ = ["stepdiagram.js", "viz-motion.js", "viz-opt-detail.js", "w4-viz-detail.js", "viz-opt-core.js", "viz-opt-a.js", "viz-opt-b.js", "w3-viz.js", "cloudpath.js", "figkit.js"];      // rag.js, the text's own demos, has its own tests
const RUN = ["data.js", "walkthrough.js", "shell.js", "pages.js", "lesson-board.js", "day-part-core.js", "lesson.js", "code-colors.js", ...VIZ];
// What the page model leaves out of a browser, as far as a lesson asks for it.
const SETUP = `(function () {
  window.URLSearchParams = Object.getPrototypeOf(new URL("https://site.test/").searchParams).constructor;
  var N = Object.getPrototypeOf(document.body), D = Object.getPrototypeOf(document);
  N.before = function (n) { this.parentNode.insertBefore(n, this); };
  N.after = function (n) { this.parentNode.insertBefore(n, this.nextSibling); };
  N.prepend = function (n) { this.insertBefore(n, this.firstChild); };
  N.removeEventListener = N.animate = N.scrollTo = function () {};
  N.insertAdjacentHTML = function (where, html) {
    var box = document.createElement("div"), self = this; box.innerHTML = html;
    var at = where === "afterend" ? this.nextSibling : where === "afterbegin" ? this.firstChild : where === "beforebegin" ? this : null;
    box.childNodes.slice().forEach(function (n) { (/^(after|before)(end|begin)$/.test(where) && where !== "afterbegin" && where !== "beforeend" ? self.parentNode : self).insertBefore(n, at); });
  };
  D.createRange = function () { return { selectNodeContents: function () {}, getBoundingClientRect: function () { return { width: 0 }; } }; };
  location.search = "?tour=off"; document.cookie = "";
  window.scrollTo = window.scrollBy = function () {};
  window.innerHeight = 900; window.scrollY = 0; window.performance = { now: function () { return Date.now(); } };
  window.__changes = [];
  window.MutationObserver = class { constructor(run) { this.run = run; } observe(n) { this.at = n; window.__changes.push(this); } disconnect() { this.at = null; } };
  window.__sizes = [];
  window.ResizeObserver = class { constructor(run) { this.run = run; } observe(n) { this.at = n; window.__sizes.push(this); } disconnect() { this.at = null; } };
  window.__watch = [];
  window.IntersectionObserver = class { constructor(run, o) { this.run = run; this.margin = (o && o.rootMargin) || "0px"; window.__watch.push(this); this.seen = []; } observe(n) { this.seen.push(n); } unobserve() {} disconnect() { this.seen = []; } };
  var press = N.click;
  N.click = function () {
    var self = this;
    if (this.type !== "radio" || this.checked) return press.call(this);
    document.querySelectorAll('input[name="' + this.getAttribute("name") + '"]').forEach(function (x) { x.checked = x === self; });
    this.dispatch("change");
  };
  var make = document.createElement;
  document.createElement = function (tag) {      // a new textarea's value is the text put in it, until one is typed
    var e = make.call(document, tag), typed = null;
    if (tag === "textarea") Object.defineProperty(e, "value", { configurable: true, get: function () { return typed === null ? e.textContent : typed; }, set: function (v) { typed = v; } });
    return e;
  };
  document.createDocumentFragment = function () { var f = document.createElement("span"); f.isFragment = true; return f; };
  var append = N.appendChild;
  N.appendChild = function (n) { if (!n.isFragment) return append.call(this, n); var to = this; n.childNodes.slice().forEach(function (x) { append.call(to, x); }); return n; };
  window.__scrolled = []; N.scrollIntoView = function () { window.__scrolled.push(this); };
  Object.defineProperty(N, "offsetParent", { configurable: true, get: function () { return this.parentNode; } });
  Object.defineProperty(N, "offsetHeight", { configurable: true, get: function () { return 0; } });
  window.__on = {}; var add = window.addEventListener;
  window.addEventListener = function (type, run) { (window.__on[type] = window.__on[type] || []).push(run); add(type, run); };
  window.__keys = []; var set = localStorage.setItem;
  localStorage.setItem = function (k, v) { if (window.__keys.indexOf(k) < 0) window.__keys.push(k); set(k, v); };
})();
`;
const H = 900;   // the model's window height

// The 3D board needs WebGL, so a stand-in draws its frame and reports runs and steps the way flow3d-core.js does.
function flow(asked) {
  return (target) => {
    if (!/flow3d-core/.test(target)) {
      const box = {};
      new Function("module", readRepo("next/" + target.replace("./", "")).replace(/export default/, "module.exports ="))(box);
      return { default: box.exports };
    }
    return { mount(host, spec, opts) {
      asked.push(opts);
      host.innerHTML = '<div class="f3"><div class="f3-bench"><div class="f3-stagecol"><div class="f3-stage"></div><div class="f3-rec"></div></div></div></div>';
      const list = spec.nodes.slice(0, 4).map((n) => ({ t: "run", node: n.id, name: n.label || n.id, log: "What happens at " + n.id }));
      const board = {
        useVariant(id) { const s = spec.scenarios.find((x) => x.id === id); opts.onVariant({ scenario: s.id, variant: s.id, scenarioName: s.name, blurb: "", list, split: null }); opts.onStep({ k: -1, total: list.length, item: null }); },
        goTo(k) { opts.onStep({ k, total: list.length, item: list[k] }); },
        current: () => ({ k: -1, playing: false }), step: () => false,
      };
      board.useVariant(spec.scenarios[0].id);
      return board;
    } };
  };
}

// The page's own styles at one width, on screen or on paper. The page model reads no :is(), so each one is written out; a rule on :has() is
// left out, and the browser checks cover it.
const cut = (text) => { const out = [""]; let depth = 0; for (const c of text) { if (c === "(") depth += 1; if (c === ")") depth -= 1; if (c === "," && !depth) out.push(""); else out[out.length - 1] += c; } return out; };
function writeOut(selector) {
  const m = /:(?:is|where)\(/.exec(selector);
  if (!m) return [selector];
  let end = m.index + m[0].length;
  for (let depth = 1; depth; end += 1) depth += selector[end] === "(" ? 1 : selector[end] === ")" ? -1 : 0;
  return cut(selector.slice(m.index + m[0].length, end - 1)).flatMap((one) => writeOut(selector.slice(0, m.index) + one.trim() + selector.slice(end)));
}
const tight = (selector) => { let depth = 0; return [...selector].filter((c) => { if (c === "(") depth += 1; if (c === ")") depth -= 1; return !(depth && c === " "); }).join(""); };
const sheets = new Map();
function styles(page, { width = 1280, colorScheme = "light", medium = "screen" } = {}) {
  const rules = page.$$('link[rel="stylesheet"]').map((l) => l.getAttribute("href").split("?")[0]).filter((h) => !/^https?:/.test(h)).flatMap((href) => {
    if (!sheets.has(href)) sheets.set(href, parseStylesheet(readRepo("next/" + href).replace(/\/\*[\s\S]*?\*\//g, "").replace(/([^{}]+)\{/g, (all, prelude) => (/^\s*@/.test(prelude) ? all : (cut(prelude).filter((s) => !s.includes(":has(")).flatMap(writeOut).map(tight).join(",") || "none") + "{"))));
    return sheets.get(href);
  });
  const paper = (q) => /^print\b/.test(q);
  const model = new StyleModel([rules.filter((r) => medium === "print" || !r.media.some(paper)).map((r) => ({ ...r, media: r.media.filter((q) => !paper(q)) }))], { width, colorScheme });
  model.shows = (node) => [node, ...node.ancestors()].every((n) => !n.hidden && model.computed(n, "display") !== "none") &&
    node.ancestors().every((n, i, up) => n.localName !== "details" || n.open || (up[i - 1] || node).localName === "summary");
  return model;
}

async function open(day, { hash = "", saved, role = "learner", width = 1280, stored = {} } = {}) {
  const setup = SETUP + readRepo("next/data.js"), asked = [];
  const page = await openPage(`next/${day}.html`, {
    imports: flow(asked),
    run: [...RUN, `${day}-data.js`, `${day}-viz.js`, `${day}.js`], identity: role && { role, name: "Avery Example" }, hash, width, files: { "data.js": setup },
    stored: { ...stored, ...(saved ? { "fde-d:v1": JSON.stringify(saved) } : {}) }, now: new Date(2026, 11, 23, 12).getTime(),
    answer: (route, init) => (route === "/me/day-part" ? { ok: true, kept: true, day: JSON.parse(init.body).day } : { ok: true }),
  });
  await page.wait(400);
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.on = () => page.$("#steps > .step[data-active]").id;
  page.lesson = () => JSON.parse(page.window.localStorage.getItem("fde-d:v1")).lesson[day];
  page.go = async (id) => { await page.goToHash("#" + id); await page.wait(400); };
  page.chapters = page.$$("#steps > .step.core").map((s) => s.id);
  page.asked = asked;
  // Where a part is on the screen, told to every watcher by its own margins.
  page.place = async (node, top, bottom) => {
    for (const w of page.window.__watch.filter((x) => x.seen.includes(node))) {
      const [up, , down] = (w.margin + " 0px 0px").split(" ").map((v) => (v.endsWith("%") ? (parseFloat(v) / 100) * H : parseFloat(v)));
      w.run([{ target: node, isIntersecting: bottom > -up && top < H + down }]);
    }
    await page.wait(200);
  };
  // Tells every watcher what was drawn since, as a browser does by itself.
  page.drew = (nodes) => page.window.__changes.filter((w) => w.at && nodes.some((n) => w.at.contains(n))).forEach((w) => w.run([{ addedNodes: nodes }]));
  page.drew(page.$$(".ed-ln"));
  page.onePage = async () => { page.$("#mode-switch").click(); await page.wait(200); };
  // Reads down to a part in one-page mode: everything above it has gone past the top.
  page.readTo = async (node) => {
    const parts = page.$$("#steps > .step"), box = parts.find((s) => s.contains(node));
    for (const s of parts) if (s !== box) await page.place(s, s === parts[0] ? -3000 : 3000, s === parts[0] ? -2000 : 4000);
    await page.place(box, -100, 2000);
    if (node !== box) await page.place(node, 100, 900);
  };
  return page;
}
const viz = (day) => { const box = {}; new Function("window", readRepo(`next/viz/${day.startsWith("w04") ? "w4" : "w3"}/${day}-viz.js`))(box); return box.W3VIZ; };

test("AC-LESSON-TOP: the row says which chapter you are on, names the next one, and ticks what you reached", async () => {
  for (const day of DAYS) {
    const page = await open(day), named = () => page.$$("#stepper li[data-named] .step-a").map((a) => a.getAttribute("href"));
    assert.equal(page.on(), "start", day);
    assert.deepEqual(named(), ["#" + page.chapters[0]], day + ": the first page points at the first chapter");
    assert.match(words(page.$("[data-first]")), /Start: /);
    for (const [i, id] of page.chapters.entries()) {
      await page.go(id);
      const now = page.$$('#stepper [aria-current="step"]');
      assert.deepEqual(now.map((a) => a.getAttribute("href")), ["#" + id], day + ": one chapter is current");
      assert.match(words(now[0]), /\d+ min/, day + ": with its minutes");
      assert.deepEqual(named(), ["#" + (page.chapters[i + 1] || "board")], day + ": the next one has its name");
    }
    const last = page.$$("#stepper .step-a").slice(0, page.chapters.length);
    assert.ok(last.every((a) => a.hasAttribute("data-reached")), day + ": every chapter read is marked");
  }
});

test("AC-LESSON-TOP: title, week and reading time share a line, and the rest of today's top is under the more button", async () => {
  for (const day of DAYS) {
    const page = await open(day), more = page.$("#row-more");
    assert.match(words(page.$(".lede-line")), new RegExp(`^Week ${weekOf(day)}, ${WEEKDAYS[dayOf(day) - 1]}\\. About \\d+ minutes to read$`));
    assert.equal(page.$$(".lede > *").length, 2);
    assert.ok(more.contains(page.$("#mode-switch")) && more.contains(page.$("#keys-open")) && more.contains(page.$(".tour-btn")), "one page, shortcuts and the tour");
    for (const fact of [`Day ${weekOf(day) * 5 - 5 + dayOf(day)} of 50`, "Phase", "Client project", "Core 30, required", "This week"]) assert.ok(words(more).includes(fact), `${day}: ${fact}`);
    assert.ok(more.querySelector('.lede-ask a[href^="client-lead.html"]'), "the client ask keeps its link");
    assert.equal(page.$$(".lesson-row [data-dv-open]").length, 1, "the video opens from the row");
  }
});

each("AC-LESSON-BOARD: one board with a button for each view the day has, and Full flow", async (day) => {
  const page = await open(day);
  await page.go(page.chapters[1]);
  const pressed = () => page.$$('#board-seg [aria-pressed="true"]').map(words);
  assert.deepEqual(page.$$("#board-seg > *").map(words), LADDERS.includes(day) ? ["Diagram", "Full flow"] : ["Diagram", "Lanes", "Full flow"]);
  assert.equal(page.$$('#wb [role="tab"]').length, 0, "no second set of tabs");
  assert.deepEqual(pressed(), ["Diagram"]);
  assert.equal(page.$("#panel-window").hidden, false);
  assert.ok(page.$("#panel-board").hidden && page.$("#panel-notes").hidden, "one panel at a time");
  await page.go("board");
  assert.equal(page.$("#panel-board").hidden, false, "the full flow has the board");
  await page.go("finish");
  assert.equal(page.$("#panel-notes").hidden, false, "the last page has what's left today");
});

each("AC-LESSON-BOARD: the way back from the full flow names the chapter you left, and only then", async (day) => {
  const page = await open(day);
  await page.go("board");
  assert.ok(!page.$("#flow-back") || page.$("#flow-back").hidden, "not opened from a chapter's board");
  await page.go(page.chapters[2]);
  page.$("#to-flow").dispatch("click", { target: page.$("#to-flow") });
  await page.go("board");
  assert.equal(words(page.$("#flow-back")), "Back to: " + words(page.$(`#${page.chapters[2]} .step-h`)));
  assert.equal(page.$("#flow-back").getAttribute("href"), "#" + page.chapters[2]);
  await page.go(page.chapters[0]);
  await page.go("board");
  assert.ok(page.$("#flow-back").hidden, "gone when the flow is opened from the row");
});

eachLadder("AC-LESSON-BOARD: a day with one view names no Lanes anywhere: not in the switch, the keys, the shortcuts list, the tour or the page", async (day) => {
  const page = await open(day), at = () => [page.on(), page.window.location.hash, page.$$('#board-seg [aria-pressed="true"]').map(words), page.$("#panel-window").hidden];
  await page.go(page.chapters[1]);
  const before = at(), keys = page.window.__keys.slice();
  page.press("2");
  assert.deepEqual([at(), page.window.__keys], [before, keys], "2 does nothing");
  page.press("1");
  assert.deepEqual(at(), before, "1 is the diagram, already there");
  const row = page.$$("dt").find((dt) => /^1 3$/.test(words(dt)));
  assert.equal(words(row.parentNode.children[row.parentNode.children.indexOf(row) + 1]), "Diagram, Full flow");
  const tour = [];
  page.window.FDEViz.walkthrough.start = (id, steps) => { for (const s of steps) tour.push(s.title + " " + s.text); };
  page.$(".tour-btn").click();
  assert.ok(tour.some((t) => /It shows the step you are reading\. <b>Diagram<\/b> draws it, and <b>Full flow<\/b> plays the whole day\./.test(t)), "the tour says what the board does");
  for (const text of [...tour, readRepo(`next/${day}.html`)]) assert.doesNotMatch(text, /\bLanes\b|data-view="lanes"/);
  page.press("3");
  assert.equal(page.window.location.hash.replace("#", ""), "board", "3 opens the full flow, as on every day");
});

eachLadder("AC-LESSON-BOARD: the ladder draws each step's own parts, with the step's own words under it", async (day) => {
  const page = await open(day), [fig, said] = JSON.parse(JSON.stringify([page.window.FDEViz.figs[day].parts, page.window.LESSON.diagrams]));
  assert.equal(fig.length, 1, "one ladder a day");
  assert.equal(page.$$("#panel-window .fk").length, 1);
  for (const id of [...page.chapters, ...page.$$("#steps > .step.try").map((t) => t.id)]) {
    await page.go(id);
    const s = Number(page.$("#" + id).getAttribute("data-fig").split(".")[1]), rungs = page.$$(".fk-rung"), names = (list) => list.map((r) => words(r.querySelector(".fk-rung-t")));
    const want = (test) => fig[0].rungs.filter(test).map((r) => words(new Document(`<p>${r.t}</p>`).root));
    assert.deepEqual(names(rungs.filter((r) => r.hasAttribute("data-on"))), want((r) => r.at <= s), `${day} #${id} reached`);
    assert.deepEqual(names(rungs.filter((r) => r.hasAttribute("data-now"))), want((r) => r.at === s), `${day} #${id} lit`);
    assert.ok(words(page.$(".fk-cap")).length > 20 && words(page.$(".fk-cap")) === words(new Document(`<p>${said[0].captions[s].replace(/\s*\(tap[^)]*\)\s*/gi, " ")}</p>`).root), `${day} #${id} caption`);
    const look = styles(page);
    for (const r of rungs) assert.equal(look.shows(r), r.hasAttribute("data-on"), "a part you have not reached is not drawn yet");
  }
});

eachLadder("AC-LESSON-BOARD: every word of the ladder can be read, lit or not, light and dark", async (day) => {
  const page = await open(day);
  await page.go(page.chapters[2]);
  assert.ok(page.$(".fk-rung[data-now]"), "a lit part");
  for (const colorScheme of ["light", "dark"]) {
    const look = styles(page, { colorScheme });
    for (const node of page.$$(".fk-card, .fk-card-k, .fk-line, .fk-rung[data-on], .fk-rung[data-on] p, .fk-cap")) {
      const block = node.closest(".fk-rung") || node.closest(".fk-card") || page.$("#wb");
      const [ink, ground] = [look.computed(node, "color"), look.computed(block, "background")].map(hexRgb);
      assert.ok(ink && ground && contrast(ink, ground) >= 4.5, `${colorScheme} ${node.className} ${words(node).slice(0, 30)}`);
    }
    const lit = look.computed(page.$(".fk-rung[data-now]"), "background");
    assert.ok(page.$$(".fk-rung[data-on]:not([data-now]), .fk-card").every((n) => look.computed(n, "background") !== lit), "only the lit part has its colour");
  }
});

eachLadder("AC-LESSON-BOARD: a screen reader hears the drawing's own words: what is reached so far, and what is lit", async (day) => {
  const page = await open(day), heard = new Set();
  for (const id of page.chapters) {
    await page.go(id);
    const drawing = page.$("#panel-window .fk-stage"), said = drawing.getAttribute("aria-label");
    assert.equal(drawing.getAttribute("role"), "img");
    for (const r of page.$$(".fk-rung")) assert.equal(said.toLowerCase().includes(words(r.querySelector(".fk-rung-t")).toLowerCase().replace(/[.:]$/, "")), r.hasAttribute("data-on"), `${day} #${id}: ${said}`);
    heard.add(said);
  }
  assert.ok(heard.size > 2, "it changes with the step");
});

test("AC-LESSON-TOP: a long row stays in reach: small tiles that wrap between a phone and a laptop, a grid on a phone, and names that break inside their tile", async () => {
  for (const day of LADDERS) {
    const page = await open(day), n = page.$$("#stepper li").length, most = n >= 10;
    await page.go(page.chapters[1]);
    const row = page.$(".lesson-row"), list = page.$("#stepper ol"), next = page.$("#stepper li[data-named]"), video = page.$(".row-video"), at = (width) => { const look = styles(page, { width }); return (node, name) => look.computed(node, name); };
    assert.equal(row.getAttribute("data-long"), most ? "most" : "", `${day}: ${n} in the row`);
    for (const width of [768, 1023, 1024, 1279]) {
      const look = at(width), why = `${day} at ${width}`;
      assert.equal(look(list, "--tile"), "44px", why);
      assert.equal(look(list, "flex-wrap"), "wrap", why);
      assert.equal(look(next.querySelector(".step-t"), "position"), "absolute", why + ": only the chapter you are on has its name");
      assert.equal(look(page.$('.step-a[aria-current="step"] .step-t'), "overflow-wrap"), "anywhere", why);
      const below = most && width < 1024;
      assert.equal(look(row, "flex-wrap") === "wrap", below, why + ": the buttons go under a row of ten or more");
      assert.equal(look(video.querySelector("span"), "position"), below ? "static" : "absolute", why + ": the video button's word");
    }
    assert.equal(at(1280)(list, "--tile") === "44px", most, day + " on a laptop");
    for (const width of [360, 430, 767]) assert.deepEqual([at(width)(list, "display"), at(width)(list, "grid-template-columns")], ["grid", "repeat(auto-fill, minmax(44px, 1fr))"], `${day} at ${width}`);
  }
  for (const day of MAPS) assert.equal((await open(day)).$(".lesson-row").getAttribute("data-long"), null, day + ": a short row needs none of it");
});

test("AC-LESSON-BOARD: the buttons of the text's own demos are big enough to press", async () => {
  const page = await open("w02d1"), kinds = new Set([...readRepo("next/viz/rag.js").matchAll(/<button type="button" class="(?:chip )?([\w-]+)/g)].map((m) => m[0] + '">Go</button>'));
  assert.ok(kinds.size > 1, "the demos' own buttons");
  const box = page.doc.createElement("div");
  box.innerHTML = [...kinds].join("");
  page.$("#steps > .step.core").appendChild(box);
  for (const width of [390, 1280]) for (const b of box.querySelectorAll("button")) assert.ok(parseFloat(styles(page, { width }).computed(b, "min-height")) >= 44, `${b.className} at ${width}`);
});

test("AC-LESSON-OTHERS: a figure off this layout keeps its full height and never scrolls by itself", async () => {
  const page = await open("w01d2");
  await page.go(page.chapters[0]);
  const board = shortLadder(page, 560, true);
  for (const id of page.chapters.slice(1)) {
    await page.go(id);
    board.down(120); board.pushed(0); board.size(); await page.wait(50); board.down(-120);
    assert.deepEqual([board.panel.style.maxHeight || "", board.panel.scrollTop], ["", 0], id);
  }
});

// A short board for the ladder: the panel starts `from` px down a 900px window; each block is 60px, the caption 60px under the last one.
function shortLadder(page, from, sticky) {
  const panel = page.$("#panel-window"), board = page.$("#wb"), cap = panel.querySelector(".fk-cap");
  const box = (top, height) => ({ top, bottom: top + height, height, left: 0, right: 0, width: 400 });
  const drawn = () => panel.querySelectorAll(".fk-rung").filter((r) => r.hasAttribute("data-on")), tall = () => 100 + drawn().length * 60 + 60;
  const room = () => Math.min(tall(), parseFloat(panel.style.maxHeight) || Infinity);
  let at = 0, wide = 400;
  page.window.getComputedStyle = (n) => ({ position: n === board && sticky ? "sticky" : "fixed", getPropertyValue: () => "" });
  Object.defineProperty(panel, "clientWidth", { configurable: true, get: () => wide });
  Object.defineProperty(panel, "scrollTop", { configurable: true, get: () => at, set: (v) => { at = Math.max(0, Math.min(tall() - room(), v)); } });
  panel.getBoundingClientRect = () => box(from, room());
  board.getBoundingClientRect = () => box(from - 100, room() + 100);
  panel.querySelectorAll(".fk-rung").forEach((r) => { r.getBoundingClientRect = () => box(from + 100 + drawn().indexOf(r) * 60 - at, 60); });
  cap.getBoundingClientRect = () => box(from + tall() - 60 - at, 60);
  return {
    panel, narrow: (to) => { wide = to; page.window.__sizes.filter((o) => o.at === board.parentNode).forEach((o) => o.run([])); }, down: (by) => { from -= by; (page.window.__on.scroll || []).forEach((run) => run()); }, pushed: (by) => { from += by; page.window.__sizes.filter((o) => o.at === board.parentNode).forEach((o) => o.run([])); },
    size: () => (page.window.__on.resize || []).forEach((run) => run()),
    shown: () => { const now = panel.querySelector(".fk-rung[data-now]").getBoundingClientRect(), end = Math.min(H, from + room()); return now.top >= from && cap.getBoundingClientRect().bottom <= end; },
  };
}

eachLadder("AC-LESSON-BOARD: a step's block and words are on the screen however far down the board starts, and a board scrolled by hand stays until the next step", async (day) => {
  const page = await open(day), y = page.window.scrollY;
  await page.go(page.chapters[0]);
  const board = shortLadder(page, 560, true);
  let moved = false;
  for (const id of page.chapters.slice(1)) {
    await page.go(id);
    assert.ok(board.shown(), `${day} ${id}`);
    moved = moved || board.panel.scrollTop > 0;
    board.down(120); assert.ok(board.shown(), `${day} ${id}: as the page moves up`);
    board.down(-120); assert.ok(board.shown(), `${day} ${id}: and back down`);
    board.pushed(40); await page.wait(50); assert.ok(board.shown(), `${day} ${id}: pushed down by a longer name above it`);
    board.pushed(-40); await page.wait(50);
    board.down(120); board.pushed(0); board.down(-120); assert.ok(board.shown(), `${day} ${id}: sized for a board higher up, then back down`);
  }
  assert.ok(moved, "there were steps that needed it");
  board.panel.scrollTop = 5;
  board.down(120);
  assert.equal(board.panel.scrollTop, 5, "scrolled by hand it stays, whatever the page does");
  assert.equal(board.panel.style.maxHeight, H - 16 - (560 - 120) + "px", "and it still ends where the screen does");
  board.down(-90);
  assert.deepEqual([board.panel.scrollTop, board.panel.style.maxHeight], [5, H - 16 - (560 - 30) + "px"]);
  page.window.innerHeight = H - 60;
  board.size(); await page.wait(100);
  assert.ok(board.panel.scrollTop !== 5 && page.window.innerHeight - 16 >= board.panel.getBoundingClientRect().bottom && board.shown(), "a window of another size shows the step again");
  page.window.innerHeight = H;
  board.size(); await page.wait(100);
  const steps = page.$$("#steps > .step[data-fig]").filter((s) => s.id !== "start"), shared = steps.filter((s, i) => i && s.getAttribute("data-fig") === steps[i - 1].getAttribute("data-fig"));
  assert.ok(shared.length, "two chapters share a drawing");
  board.pushed(140);      // low enough that no step fits
  for (const s of shared) {
    await page.go(steps[steps.indexOf(s) - 1].id);
    assert.ok(board.shown(), "the first of the two");
    board.panel.scrollTop = 0;
    assert.ok(!board.shown(), `${day} ${s.id}: scrolled away by hand`);
    await page.go(s.id);
    assert.ok(board.shown(), `${day} ${s.id}: back for the next chapter, though it has the same drawing`);
  }
  Object.defineProperty(page.$(".fk-rung[data-now]"), "offsetTop", { configurable: true, get: () => 777 });
  board.panel.scrollTop = 0;
  board.narrow(300); await page.wait(100);
  assert.ok(board.shown(), "a new width shows the step again");
  assert.match(page.$(".fk-packet").style.transform || "", /785px/, "and the marker moves with the block, which is somewhere else now");
  assert.equal(page.window.scrollY, y, "the page itself is never moved");
  const phone = await open(day, { width: 390 });
  await phone.go(phone.chapters[0]);
  const sheet = shortLadder(phone, 560, false);
  await phone.go(phone.chapters.at(-1));
  assert.equal(sheet.panel.style.maxHeight || "", "", "a phone's sheet keeps its own height");
});

eachMap("AC-LESSON-BOARD: the Lanes button and keys 1, 2 and 3 switch the board, and what's pressed is what's drawn", async (day) => {
  const page = await open(day);
  await page.go(page.chapters[1]);
  const drawn = () => page.$$(".vo-v").filter((v) => !v.hidden).map((v) => v.getAttribute("data-view"));
  const pressed = () => page.$$('#board-seg [aria-pressed="true"]').map(words);
  const is = (view, name) => { assert.deepEqual([drawn(), pressed()], [[view], [name]]); assert.equal(page.window.localStorage.getItem("fde_viz_view"), view, "the visualizer keeps the choice itself"); };
  page.$('#board-seg [data-view="lanes"]').click(); is("lanes", "Lanes");
  assert.equal(words(page.$("#peek-tab")), "Lanes");
  page.$('#board-seg [data-view="trace"]').click(); is("trace", "Diagram");
  page.press("2"); is("lanes", "Lanes");
  page.press("1"); is("trace", "Diagram");
  page.press("3");
  assert.equal(page.window.location.hash.replace("#", ""), "board", "3 opens the full flow");
  await page.go("board");
  assert.equal(page.$("#flow-back").getAttribute("href"), "#" + page.chapters[1], "and it knows the way back");
});

test("AC-LESSON-BOARD: Diagram and Lanes agree on what a step uses, in every step of every day", async () => {
  // Written out from the scenes, so a changed rule shows: what the request stops at, what is lit, and what is beside a stop.
  const said = {
    w03d3: [["write"], ["user", "agent", "model", "approval", "reviewer", "write"], ["approval", "agent", "ckpt"], ["agent", "guard", "approval", "reviewer"], ["approval", "guard"]],
    w04d3: [["apps", "budget", "fan", "struct", "elec", "legal", "merge"], ["apps", "budget", "odette"], ["elec"], ["budget"], ["budget", "fan"]],
  };
  for (const day of MAPS) {
    const page = await open(day), V = viz(day), all = V.nodes.map((n) => n.id);
    for (const [i, id] of [...page.chapters, "finish"].entries()) {
      await page.go(id);
      const used = VM.usedBy(VM.planScene(V, i, {})).slice().sort();
      if (said[day]) assert.deepEqual(used, said[day][i].slice().sort(), `${day} step ${i}`);
      for (const at of ["0", "500", "1000"]) {
        const range = page.$(".vo-track input");
        range.value = at; range.dispatch("input");
        const blocks = page.$$(".oa-n");
        assert.deepEqual(blocks.map((n) => n.getAttribute("data-n")), all, "the day's whole map stays");
        assert.deepEqual(blocks.filter((n) => !n.hasAttribute("data-out")).map((n) => n.getAttribute("data-n")).sort(), used, `${day} step ${i} at ${at}`);
        assert.ok(blocks.every((n) => Number(n.style.opacity) === 1 && n.style.visibility !== "hidden"), "an unused block stays, as an outline");
      }
      assert.deepEqual(page.$$(".ob-lane").map((n) => n.getAttribute("data-l")).sort(), used, `${day} step ${i} lanes`);
    }
  }
});

eachMap("AC-LESSON-BOARD: an outlined block is readable, and every label is sized by its own longest word", async (day) => {
  const page = await open(day);
  await page.go(page.chapters[1]);
  for (const colorScheme of ["light", "dark"]) for (const node of [page.$(".oa-n[data-out] .oa-box"), page.$(".oa-n:not([data-out]) .oa-box")]) {
    const look = styles(page, { colorScheme }), [ink, ground] = ["color", "background"].map((p) => hexRgb(look.computed(node, p)));
    assert.ok(contrast(ink, ground) >= 4.5, `${colorScheme} ${words(node)} ${contrast(ink, ground).toFixed(2)}`);
  }
  for (const n of page.$$(".oa-box")) {
    const most = Math.max(...words(n.querySelector(".oa-l")).split(/[\s-]+/).map((w) => w.length));
    assert.match(n.getAttribute("style"), new RegExp(`--w:${most}\\b`));
    assert.ok(styles(page).computed(n, "font-size").includes(`/ ${most} /`), words(n));
  }
});

test("AC-LESSON-BOARD: the key names the pause only in a step that shows one, and is read outside the picture", async () => {
  for (const day of MAPS) {
    const page = await open(day), key = page.$('ul[aria-label="Key"]');
    assert.ok(!key.closest('[role="img"]'), "a picture hides what is inside it from a screen reader");
    for (const [i, id] of [...page.chapters, "finish"].entries()) {
      await page.go(id);
      const range = page.$(".vo-track input");
      let waits = false;
      for (let k = 0; k <= 40; k += 1) { range.value = String(k * 25); range.dispatch("input"); waits = waits || page.$$(".oa-n").some((n) => n.hasAttribute("data-hold") || n.getAttribute("data-tone") === "wait"); }
      for (const list of [key, page.$(".oa-key")]) {
        const named = list.children.filter((li) => !li.hidden).map(words);
        assert.deepEqual(named, ["This step", "Passed", "Risk or refused", ...(waits ? ["Waiting for a person"] : [])], `${day} step ${i}`);
      }
    }
  }
});

each("AC-LESSON-BOARD: a phone reads the flow in order: heading, runs, board, the step's words, the player, the other steps", async (day) => {
  for (const one of [false, true]) {
    const page = await open(day, { width: 390 });
    if (one) { await page.onePage(); await page.readTo(page.$("#board")); } else await page.go("board");
    await page.wait(400);
    const look = styles(page, { width: 390 }), order = (q) => Number(look.computed(page.$(q), "order"));
    const parts = ["#board .step-h", "#flow-pick", "#board .f3-stage", "#board .play[data-on]", "#board .f3-rec", "#board .play:not([data-on])"];
    const at = parts.map(order);
    assert.ok(at.every((n, i) => !i || n > at[i - 1]), (one ? "one page: " : "") + at);
    for (const wrap of ["#board .board-slot", "#board .f3", "#board .f3-bench", "#board .f3-stagecol", "#plays-wrap", "#plays"]) assert.equal(look.computed(page.$(wrap), "display"), "contents", wrap);
    assert.equal(page.$$("#plays .play[data-on]").length, 1, "one step in words, from the start");
    assert.equal(look.computed(page.$("#board .plays-blurb"), "display"), "block", "what the flow is about is there in full, not cut at two lines");
  }
});

each("AC-LESSON-BOARD: on a phone a press on the player moves nothing, and a step picked from the list brings the board back", async (day) => {
  const page = await open(day, { width: 390 }), moved = () => Array.from(page.window.__scrolled.splice(0), (n) => n.getAttribute("class"));
  await page.go("board");
  await page.wait(400);
  page.$$("#plays .play").forEach((li) => { li.getBoundingClientRect = () => ({ top: 2000, bottom: 2100, height: 100 }); });
  moved();
  page.$('[data-play="2"]').click();
  assert.deepEqual(moved(), ["f3-stage"], "the board, not the words under it");
  assert.equal(page.$("#plays .play[data-on]").id, "play-2");
  const old = await open("w01d2", { width: 390 });
  await old.go("board");
  await old.wait(400);
  old.$$("#plays .play").forEach((li) => { li.getBoundingClientRect = () => ({ top: 2000, bottom: 2100, height: 100 }); });
  old.window.__scrolled.length = 0;
  old.$('[data-play="2"]').click();
  assert.deepEqual(Array.from(old.window.__scrolled, (n) => n.id), ["play-2"], "a day off this layout keeps its own way");
});

const RAG = () => flow([])("./board/specs/w02-rag-pipeline.js").default.scenarios, RAG_RUNS = ["happy", "ingest", "dims", "hybrid", "faith", "harness"];

test("AC-LESSON-BOARD: Week 2's flow has the simple run on every day and each day's own run on that day, and drops none", async () => {
  const seen = new Set();
  assert.deepEqual(RAG().map((s) => s.id), RAG_RUNS);
  for (const day of LADDERS) {
    const page = await open(day), own = RAG_RUNS[dayOf(day)];
    await page.go("board");
    await page.wait(400);
    const runs = page.$$("#flow-pick button");
    assert.deepEqual(runs.map((b) => b.getAttribute("data-run")), ["happy", own], day);
    runs.forEach((b) => seen.add(b.getAttribute("data-run")));
    assert.equal(words(runs[1].querySelector("small")).toLowerCase(), "optional. " + RAG().find((s) => s.id === own).name.replace("Advanced, optional: ", "").toLowerCase(), "in the flow's own words");
    runs[1].click();
    assert.deepEqual({ ...page.lesson().board }, { s: own, v: own, p: 1 }, "a run you pick is kept where it always was");
    assert.match(words(page.$("#board .step-sub")), day === "w02d5" ? /shows a low score, one change, and the same test run again\. Pick one/ : /shows what happens when something goes wrong\. Pick one/);
  }
  assert.deepEqual([...seen].sort(), [...RAG_RUNS].sort(), "every run is still on a page");
  const uses = (run) => run.variants.flatMap((v) => v.steps).flatMap((s) => (s.together || [s]).flatMap((t) => [t.go, t.pass].filter(Boolean)));
  const others = new Set(RAG().slice(1).flatMap(uses));
  assert.ok(uses(RAG()[0]).every((part) => others.has(part)), "the simple run goes only where another run goes");
});

test("AC-LESSON-SAVED: a Week 2 day opens on the run saved there; one that is another day's now is left alone until you pick a run here", async () => {
  for (const day of LADDERS) for (const s of [...RAG_RUNS, "gone"]) {
    const kept = { s, v: s, p: 1 }, page = await open(day, { saved: { lesson: { [day]: { reached: [0, 1], done: { a: 1 }, board: kept } } } }), here = ["happy", RAG_RUNS[dayOf(day)]], why = `${day} with ${s} saved`;
    await page.go("board");
    await page.wait(400);
    const runs = page.$$("#flow-pick button"), on = () => page.$$('#flow-pick [aria-pressed="true"]').map((b) => b.getAttribute("data-run"));
    assert.deepEqual(on(), [here.includes(s) ? s : "happy"], why);
    assert.deepEqual({ ...page.lesson().board }, s === "gone" ? { s: "happy", v: "happy", p: 1 } : kept, why + ": opening the flow");
    assert.deepEqual([0, 1].map((n) => page.lesson().reached.includes(n)), [true, true], why + ": what was reached");
    runs[1].click();
    assert.deepEqual([on(), page.lesson().board.s], [[here[1]], here[1]], why + ": picking a run");
  }
});

test("AC-LESSON-BOARD: the second run is named Advanced, and its line starts with Optional", async () => {
  for (const day of DAYS) {
    const page = await open(day);
    await page.go("board");
    await page.wait(400);
    const [first, second, ...more] = page.$$("#flow-pick button");
    assert.equal(more.length, 0);
    assert.equal(words(first.querySelector("b")), "Simple");
    assert.equal(words(second.querySelector("b")), "Advanced", day);
    assert.match(words(second.querySelector("small")), /^Optional\. [A-Z]/, day);
    assert.deepEqual([first, second].map((b) => b.getAttribute("aria-pressed")), ["true", "false"]);
    second.click();
    assert.deepEqual(page.$$("#flow-pick button").map((b) => b.getAttribute("aria-pressed")), ["false", "true"], "the run you picked looks picked");
    const spec = page.$$("#plays .play").length;
    assert.ok(spec > 1, "with its own steps");
  }
});

test("AC-LESSON-BOARD: \"Your turn\" stands in the project on the last page, plays its own scene, and goes back to the board after", async () => {
  for (const day of MAPS) {
    const page = await open(day), diagram = page.$(".sd-host"), last = viz(day).scenes.length - 1;
    const at = () => VM.planScene(viz(day), Number(page.$("#project").getAttribute("data-fig").split(".")[1]), {}).sceneCaption;
    assert.equal(Number(page.$("#project").getAttribute("data-fig").split(".")[1]), last, day);
    await page.go(page.chapters[0]);
    await page.go("finish");
    assert.ok(page.$("#project").contains(diagram), day + ": beside the work it is about");
    assert.ok(styles(page).shows(page.$(".vo-body")) && styles(page, { width: 390 }).shows(page.$(".vo-body")), day + ": in view, wide and small");
    assert.ok(styles(page).shows(page.$("#turn-board .vo-view")), "with its own Diagram and Lanes");
    assert.equal(words(page.$(".vo-cap")), at(), day);
    assert.equal(page.$("#panel-notes").hidden, false, "what's left today keeps its place");
    page.press("2");
    assert.equal(page.window.location.hash.replace("#", ""), "finish", "a number key switches it here");
    assert.equal(page.$('.vo-v[data-view="lanes"]').hidden, false);
    await page.go(page.chapters[0]);
    assert.ok(page.$("#panel-window").contains(diagram), day + ": back on the board");
    await page.go("finish");
    await page.onePage();
    assert.ok(page.$("#panel-window").contains(diagram), day + ": one page keeps the board beside the text");
    await page.readTo(page.$("#project"));
    assert.equal(page.$("#panel-window").hidden, false);
    assert.equal(words(page.$(".vo-cap")), at(), day + ": and shows it there when the project is read");
  }
});

test("AC-LESSON-TOP: the board and the phone bar name the chapter you are on, as the row does, in both reading modes", async () => {
  for (const day of DAYS) for (const width of [1280, 390]) {
    const page = await open(day, { width }), look = styles(page, { width }), at = page.$(width < 1024 ? "#peek-cap" : "#board-at");
    const name = (id) => { const i = [...page.chapters, "board", "finish"].indexOf(id); return `${i + 1}. ${id === "board" ? "Full flow" : words(page.$(`#${id} .step-h`))}`; };
    for (const id of [...page.chapters, "board", "finish"]) {
      await page.go(id);
      assert.equal(words(at), name(id), `${day} ${width}`);
      assert.ok(look.shows(at), `${day} ${width} ${id}: in view`);
      if (width < 1024) assert.equal(words(page.$("#peek-tab")), page.chapters.includes(id) ? "Diagram" : "What’s left today", `${day} ${id}: the bar says what it opens`);
    }
    for (const t of page.$$("#steps > .step.try")) { await page.go(t.id); assert.equal(words(at), name(t.id.replace(/-try$/, "")), "practice belongs to its chapter"); }
    if (width < 1024) assert.equal(look.computed(at, "white-space"), "normal", "a long name wraps, never cut");
    await page.go("start");
    await page.onePage();
    for (const id of [...page.chapters, "board", "finish"]) { await page.readTo(page.$("#" + id)); assert.equal(words(at), name(id), `${day} ${width} one page`); }
    assert.equal(!page.$("#project"), LADDERS.includes(day), "Week 2 has no project page");
    if (page.$("#project")) { await page.readTo(page.$("#project")); assert.equal(words(at), "Now on your project"); }
    assert.notEqual(look.computed(page.$(".lesson-row"), "position"), "sticky", "the row scrolls away");
  }
});

each("AC-LESSON-TOP: the minutes are the source's own, and the builder stops when a day has none", (one) => {
  for (const day of DAYS) {
    const said = /~(\d+)\s*min read/.exec(readRepo(source(day)))[1];
    assert.match(words(new Document(readRepo(`next/${day}.html`)).querySelector(".lede-line")), new RegExp(`About ${said} minutes to read$`), day);
  }
  const build = (from, to) => spawnSync(process.execPath, ["-e", `
    const fs = require("fs"), read = fs.readFileSync;
    fs.readFileSync = (f, ...o) => { const s = read(f, ...o); return String(f).endsWith("${one}.html") && /weeks/.test(String(f)) ? String(s).replace(${from}, ${JSON.stringify(to)}) : s; };
    process.argv = [process.argv[0], "x", "${one}"];
    process.stdout.write(require("./next/tools/build-lessons.cjs").outputs["next/${one}.html"].match(/<p class="lede-line">.*<.p>/)[0]);`], { cwd: ROOT, encoding: "utf8" });
  const none = build("/~\\d+\\s*min read/g", "");
  assert.notEqual(none.status, 0);
  assert.match(none.stderr, new RegExp(one + "\\.html: gives no minutes for the day"));
  assert.match(build("/~\\d+\\s*min read/g", "~55 min required").stdout, /About <span class="num">55<\/span> minutes of required work/, "required work is called that, as Home does");
});

each("AC-LESSON-TOP: the row, its chapters and the way to the next day show at every width; without scripts every chapter has its name", async (day) => {
  const page = await open(day);
  await page.go("finish");
  for (const width of [1920, 1280, 768, 390, 320]) {
    const look = styles(page, { width });
    for (const q of [".lesson-row", "#row-more summary", "#finish .next"]) assert.ok(look.shows(page.$(q)), `${width} ${q}`);
    assert.ok(page.$$("#stepper .step-a").every((a) => look.shows(a)), `${width} chapters`);
  }
  page.doc.documentElement.classList.remove("js");
  for (const width of [1280, 390, 320]) {
    const look = styles(page, { width });
    assert.ok(page.$$("#stepper .step-t").every((t) => look.shows(t) && !/inset/.test(look.computed(t, "clip-path") || "")), `${width}: names without scripts`);
  }
});

test("AC-LESSON-KEEP: paper has the day's facts, the client ask, how the flow works, the deliverable and the notes, once each", async () => {
  for (const day of DAYS) {
    const page = await open(day), tell = (type) => (page.window.__on[type] || []).forEach((run) => run());
    await page.onePage();      // the whole day on paper
    const folds = page.$$("#row-more, .flow-how, .finish-notes"), notes = MAPS.includes(day) || day === "w02d5";      // the first four of Week 2 have no notes
    assert.ok(folds.length === (notes ? 3 : 2) && folds.every((d) => !d.open), "folded on screen");
    tell("beforeprint");
    const paper = styles(page, { medium: "print" }), printed = (q) => page.$$(q).filter((n) => paper.shows(n)).length;
    for (const q of [".facts", ".lede-ask", ".deliv", "#lesson-title"]) assert.equal(printed(q), 1, `${day} ${q}`);
    assert.ok(printed(".flow-how p") > 0 && (printed(".finish-notes .prose") > 0) === notes, day);
    assert.equal(printed(".goal-list"), 1, day + ": goals");
    for (const q of [".row-video", "#row-more summary", "#mode-switch", "#flow-pick", "#turn-board"]) assert.equal(printed(q), 0, `${day} ${q} is for pressing`);
    tell("afterprint");
    assert.ok(folds.every((d) => !d.open), "and folds again");
    folds[1].open = true;
    tell("beforeprint"); tell("afterprint");
    assert.ok(folds[1].open, "what you opened stays open");
  }
});

test("AC-LESSON-KEEP: the last page says only what is true, on every day, with and without scripts and in the trainer's file", async () => {
  for (const day of DAYS) {
    const page = await open(day), look = styles(page), seen = () => page.$$("#finish > *").filter((n) => look.shows(n)).map(words).join(" ");
    await page.go("finish");
    if (MAPS.includes(day)) {
      assert.match(seen(), /Today’s checks are in the chapters, and your cloud cert check is below\./, day);
      assert.match(words(page.$("#finish")), /Your cloud cert check, about 5 minutes/);
      const inChapters = page.$$("#steps > .step.core fieldset.q").length + page.$$("#steps > .try fieldset.q").length;
      assert.ok(inChapters > 0 && page.$$("#finish .cloudpath fieldset.q").length > 0, day + ": both halves hold");
    } else {
      assert.ok(page.$$("#finish > .checks fieldset.q").length > 0, day + ": the checks this page has are on it");
      assert.doesNotMatch(words(page.$("#finish")), /cloud cert|are in the chapters/, day + ": and it promises no others");
    }
    assert.equal(page.$$("#finish .deliv").filter((n) => look.shows(n)).length, 1);
    const row = page.$(`#panel-notes .left-list a[href="${MAPS.includes(day) ? "#project" : "#deliverable"}"]`), to = page.$(row.getAttribute("href"));
    assert.ok(page.$("#finish").contains(to) && look.shows(to), day + ": the list leads to something on this page");
    assert.match(words(row), /^Today’s deliverable ?Commit it to your project repo\. This page can’t tell when you have\.$/);
    assert.ok(!/<circle/.test(row.querySelector("svg").innerHTML), "no empty circle: nothing here can tick it");
    const sum = () => words(page.$(".left-sum")), n = page.chapters.length, checks = page.window.QUIZ.questions.filter((q) => !q.cloud || q.cloud === "aws").length;
    assert.equal(sum(), `Done: 0 of ${n} chapters reached, 0 of ${checks} checks answered. Checks aren’t graded.`, day);
    for (const id of page.chapters) await page.go(id);
    await page.go("finish");
    assert.match(sum(), new RegExp(`^Done: ${n} of ${n} chapters reached`), "the flow and this page are not chapters");
    const plain = new Document(readRepo(`next/${day}.html`)), off = words(plain.querySelector("#finish")).replace(words(plain.querySelector("#finish .js-only")), "");
    if (MAPS.includes(day)) assert.match(off, /your cloud cert check is below\./);
    assert.doesNotMatch(off, /What’s left today/, "there is no such list without scripts");
  }
  for (const week of new Set(DAYS.map(weekOf))) {
    const file = QC.weekToMarkdown(DAYS.filter((d) => weekOf(d) === week).map((d) => ({ day: dayOf(d), html: readRepo(`next/${d}.html`) })), { week, data: {} }).md;
    const certs = week === 2 ? 0 : 5;
    assert.equal((file.match(/Today’s checks are in the chapters, and your cloud cert check is below\./g) || []).length, certs);
    assert.equal((file.match(/Your cloud cert check, about 5 minutes/g) || []).length, certs);
    assert.doesNotMatch(file, /What’s left today/, "nor in a file");
    for (const [i, weekday] of WEEKDAYS.entries()) assert.ok(file.includes(`Week ${week}, ${weekday}. Day ${week * 5 - 4 + i} of 50.`), weekday);
  }
});

each("AC-LESSON-TOP: the menu closes on a press, and Escape closes it and keeps your place", async (day) => {
  const page = await open(day), more = page.$("#row-more");
  more.open = true;
  page.$("#mode-switch").click();
  assert.equal(more.open, false, "reading as one page starts with the page in view");
  more.open = true;
  page.$("#mode-switch").dispatch("keydown", { key: "Escape" });
  assert.equal(more.open, false);
  assert.ok(page.doc.activeElement === more.querySelector("summary"));
});

each("AC-LESSON-BOARD: a block on the picture carries the number of its step", async (day) => {
  const page = await open(day);
  await page.go("board");
  await page.wait(400);
  const host = page.$("#board-host"), spec = page.$$("#plays .play").length;
  for (const id of flow([])(JSON.parse(JSON.stringify(page.window.LESSON.boards[0].spec))).default.nodes.slice(0, spec).map((n) => n.id)) host.insertAdjacentHTML("beforeend", `<span class="f3-chip" data-id="${id}"></span>`);
  page.drew(page.$$(".f3-chip"));
  await page.wait(100);
  assert.deepEqual(page.$$(".f3-chip").map((c) => c.getAttribute("data-num")), Array.from({ length: spec }, (_, i) => String(i + 1)));
});

each("AC-LESSON-BOARD: code wraps under its own indent and the wrap is never in the text", async (day) => {
  const page = await open(day), look = styles(page);
  const lines = page.$$(".ed-ln");
  assert.ok(lines.some((l) => /^ {4}/.test(l.textContent)), "there is indented code to check");
  for (const line of lines) assert.equal(line.style["--in"], line.textContent.match(/^ */)[0].length + 2 + "ch");
  const plain = new Document(readRepo(`next/${day}.html`));
  assert.deepEqual(page.$$("pre").map((p) => p.textContent), plain.querySelectorAll("pre").map((p) => p.textContent), "the text to copy is the file's own");
  assert.deepEqual(["white-space", "overflow-wrap"].map((p) => look.computed(page.$(".ed-ln"), p)), ["pre-wrap", "anywhere"]);
});

test("AC-LESSON-KEEP: every question, source, step number and address of the day is on its page", () => {
  for (const day of DAYS) {
    const doc = new Document(readRepo(`next/${day}.html`)), src = new Document(readRepo(source(day))), box = {};
    new Function("window", readRepo(`next/${day}-data.js`))(box);
    const quiz = box.QUIZ.questions;
    assert.equal(doc.querySelectorAll(".q[id]").length, quiz.length, day);      // a match or an open question is not a fieldset
    quiz.forEach((q, i) => {
      const at = doc.getElementById("q" + i), said = words(at);
      assert.ok(at, `${day} #q${i}`);
      if (q.options) assert.equal(at.querySelectorAll("input").length, q.options.length, `${day} #q${i} options`);
      assert.ok(said.includes(new Document(`<p>${q.stem}</p>`).root.textContent.replace(/\s+/g, " ").trim()), `${day} #q${i} stem`);
    });
    const links = (d, q) => new Set(d.querySelectorAll(q).map((x) => x.getAttribute("href")).filter((h) => /^https:/.test(h)));
    const here = links(doc, "main a[href]");
    const sources = links(src, ".reading-sources a[href]");
    assert.ok(sources.size > 2, day + " has sources to keep");
    for (const href of sources) assert.ok(here.has(href), `${day} keeps the source ${href}`);
    const own = MAPS.includes(day), n = doc.querySelectorAll("#steps .step.core").map((s) => Number(s.getAttribute("data-core"))), chapters = n.length - (own ? 1 : 0);
    assert.deepEqual(n, [...Array(chapters).keys(), ...(own ? [chapters + 2] : [])], day + ": chapters, then the project, if the day has one, after the flow and the last page");
    assert.equal(doc.getElementById("board").getAttribute("data-core"), String(chapters));
    assert.equal(doc.getElementById("finish").getAttribute("data-core"), String(chapters + 1));
    if (own) assert.ok(doc.getElementById("finish").contains(doc.getElementById("project")), "the project is on the last page");
    const ids = doc.querySelectorAll("[id]").map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length, day + ": no address twice");
  }
});

test("AC-LESSON-KEEP: every address opens its page, the project's own opens the last one, and Next names what comes", async () => {
  for (const day of DAYS) {
    const page = await open(day);
    for (const node of page.$$("#steps .step, #steps .q[id], #steps details.deep-dive[id]")) {
      await page.go(node.id);
      const top = [node, ...node.ancestors()].filter((e) => e.classList.contains("step")).pop();
      assert.equal(page.on(), top.id, `${day} #${node.id}`);
    }
    await page.go(MAPS.includes(day) ? "project" : "deliverable");
    assert.equal(page.on(), "finish");
    const next = page.$$("#steps .step-nav .btn-primary");
    assert.ok(next.length && next.every((a) => /^Next: ./.test(words(a))), day);
    await page.go("start");
  }
});

each("AC-LESSON-KEEP: the last page lists each check not done and today's deliverable; a finished check moves out", async (day) => {
  const page = await open(day);
  await page.go("finish");
  const open0 = page.$$("#panel-notes > div > .left-list a, #notes-bottom > .left-list a").map((a) => a.getAttribute("href"));
  assert.ok(open0.includes("#q0") && open0.includes(MAPS.includes(day) ? "#project" : "#deliverable"));
  await page.go("q0");
  const pick = page.$("#q0 input");
  pick.checked = true;
  pick.dispatch("change");
  await page.go("finish");
  const left = page.$$("#notes-bottom > .left-list a").map((a) => a.getAttribute("href"));
  assert.ok(!left.includes("#q0"), "done");
  assert.deepEqual(page.$$(".left-done a").map((a) => a.getAttribute("href")), ["#q0"], "and still reachable");
});

each("AC-LESSON-SAVED: a half-finished day saved before this layout opens where it was, and nothing in it is rewritten", async (day) => {
  const chapters = (await open(day)).chapters;
  const mine = { reached: [0, 1], check: { 0: { done: true, right: true, sel: 0 } }, step: chapters[1], predict: { text: "The third read waits", revealed: true }, board: { s: "advanced", v: "a", p: 1 }, dayFlow: { s: "restart", v: "restart", p: 1 }, boardIdx: 0, extra: "kept" };
  const page = await open(day, { saved: { lesson: { [day]: mine, w03d2: { reached: [0] } }, days: { w03d2: "done" }, other: 1 } });
  assert.equal(page.on(), chapters[1]);
  const all = JSON.parse(page.window.localStorage.getItem("fde-d:v1")), { pct, ...now } = page.lesson();
  assert.deepEqual(now, mine);
  assert.equal(typeof pct, "number");
  assert.deepEqual([all.lesson.w03d2, all.days.w03d2, all.other], [{ reached: [0] }, "done", 1]);
  const reached = page.$$("#stepper .step-a[data-reached]").map((a) => a.getAttribute("data-step"));
  assert.deepEqual(reached, ["0", "1"]);
});

test("AC-LESSON-SAVED: a run picked on a Week 3 day is saved as the day's own, and a run of the week's earlier flow stays as it was", async () => {
  for (const day of MAPS.filter((d) => weekOf(d) === 3)) {
    const before = { s: "happy", v: "earlier", p: 1 }, page = await open(day, { saved: { lesson: { [day]: { reached: [0], board: before } } } });
    await page.go("board");
    await page.wait(400);
    page.$$("#flow-pick button")[1].click();
    const now = page.lesson();
    assert.deepEqual(now.board, before, day);
    assert.equal(now.dayFlow.s, page.$$("#flow-pick button")[1].getAttribute("data-run"), day);
  }
});

eachMap("AC-LESSON-SAVED: a day left at the project opens the last page, and reaching the project marks its own number", async (day) => {
  const back = await open(day, { saved: { lesson: { [day]: { reached: [0], step: "project" } } } });
  assert.equal(back.on(), "finish");
  const page = await open(day), project = page.$("#project"), n = Number(project.getAttribute("data-core"));
  await page.go("finish");
  assert.ok(!page.lesson().reached.includes(n), "not before it is in view");
  await page.place(project, 1000, 2000);
  assert.ok(!page.lesson().reached.includes(n), "nor while it is still below the screen");
  await page.place(project, 300, 1300);
  assert.ok(page.lesson().reached.includes(n));
  assert.equal(page.lesson().step, "project");
  assert.ok(back.window.__scrolled.includes(back.$("#project")), "and it opens at the project itself");
});

test("AC-LESSON-SAVED: a jump to the bottom marks the project too, and one page saves the last part you read to", async () => {
  for (const day of MAPS) {
    const page = await open(day), project = page.$("#project"), n = Number(project.getAttribute("data-core"));
    await page.go("finish");
    await page.place(project, -1500, -100);
    assert.deepEqual([page.lesson().reached.includes(n), page.lesson().step], [true, "project"], day + ": gone past in one jump");
    const one = await open(day);
    await one.onePage();
    await one.readTo(one.$("#finish"));
    assert.equal(one.lesson().step, "finish");
    await one.readTo(one.$("#project"));
    assert.deepEqual([one.lesson().reached.includes(n), one.lesson().step], [true, "project"], day + ": one page, at the end");
    await one.place(one.$("#project"), 2000, 3000);
    await one.readTo(one.$("#" + one.chapters[1]));
    assert.equal(one.lesson().step, one.chapters[1], day + ": and back up");
  }
});

each("AC-LESSON-SAVED: using the layout stores nothing new and asks for nothing new; the day sends the same three counts", async (one) => {
  const kept = async (day, use) => { const page = await open(day); await page.go(page.chapters[0]); await use(page); await page.wait(4000); return page; };
  const page = await kept(one, async (p) => {
    for (const q of [...(MAPS.includes(one) ? ['#board-seg [data-view="lanes"]'] : []), '#board-seg [data-view="trace"]', "#mode-switch", "#mode-switch"]) p.$(q).click();
    for (const k of ["2", "1", "3"]) p.press(k);
    await p.go("board"); await p.wait(400);
    p.$('[data-play="1"]').click(); p.$$("#flow-pick button")[1].click();
    await p.go("finish");
  });
  const old = await kept("w01d2", async (p) => {
    p.$("#mode-switch").click(); p.$("#mode-switch").click();
    await p.go("board"); await p.wait(400);
    p.$('[data-play="1"]').click(); await p.go("finish");
  });
  assert.deepEqual([...page.window.__keys].sort(), [...old.window.__keys, ...(MAPS.includes(one) ? ["fde_viz_view"] : [])].sort(), "the storage keys of a day off this layout, and the visualizer's own choice where there is one");
  const asks = (p) => [...new Set(p.requests.map((r) => new URL(r.url, "https://site.test/").pathname))].sort();
  assert.deepEqual(asks(page), asks(old), "and the same requests");
  const sent = page.requests.filter((r) => /day-part/.test(r.url)).map((r) => JSON.parse(r.init.body));
  assert.ok(sent.length > 0);
  for (const body of sent) {
    assert.deepEqual(Object.keys(body).sort(), ["chapters", "checks", "day"]);
    assert.equal(body.chapters.total, page.chapters.length + (MAPS.includes(one) ? 1 : 0), "chapters, and the project where there is one, as before");
  }
});

each("AC-LESSON-BOARD: the window keeps no more clear at its foot than the gap under the board, so Tab to the player leaves the page alone", async (day) => {
  const page = await open(day), px = (v) => Number(/^(\d+)px$/.exec(v)[1]);
  const [, gaps] = /max-height: calc\(100dvh - var\(--bar-h\) - (\d+)px\)/.exec(readRepo("next/lesson-board.css"));
  const top = Number(/top: calc\(var\(--bar-h\) \+ (\d+)px\)/.exec(readRepo("next/lesson-board.css"))[1]);
  const kept = (width) => px(styles(page, { width }).computed(page.doc.documentElement, "scroll-padding-bottom"));
  assert.ok(kept(1440) <= gaps - top && kept(1024) <= gaps - top, `${kept(1440)}px kept, ${gaps - top}px under the board`);
  assert.equal(kept(390), 96, "a phone keeps its own, for the bar and Ask");
});

test("AC-LESSON-OTHERS: only Weeks 2, 3 and 4 are on this layout; every other day loads none of it and keeps its own parts", () => {
  assert.deepEqual(OTHERS.slice().sort(), [1, 5].flatMap((w) => [1, 2, 3, 4, 5].map((d) => `w0${w}d${d}.html`)));
  for (const f of OTHERS) {
    const s = readRepo("next/" + f);
    assert.doesNotMatch(s, /lesson-board|board-seg|row-more|lesson-row|flow-how|deliv-now/, f);
    for (const id of ["wb-tabs", "tab-window", "tab-board", "tab-notes", "follow", "mode-bar"]) assert.ok(s.includes(`id="${id}"`), `${f} keeps #${id}`);
    assert.match(s, /<p class="lede-where">/, f);
    if (fs.existsSync(path.join(ROOT, "next", f.replace(".html", "-data.js")))) assert.doesNotMatch(readRepo("next/" + f.replace(".html", "-data.js")), /"layout"/, f);
  }
  for (const day of DAYS) assert.match(readRepo(`next/${day}.html`), /href="lesson-board\.css"[\s\S]*<body class="lesson-board"[\s\S]*src="lesson-board\.js"/);
});

test("AC-LESSON-OTHERS: a page off this layout runs the shared script on its own tabs, with today's names", async () => {
  const page = await open("w01d2");
  assert.deepEqual(page.$$('#wb-tabs [role="tab"]').map(words), ["Visualizer", "Flow", "Progress"]);
  await page.go(page.chapters[0]);
  assert.equal(page.$("#tab-window").getAttribute("aria-selected"), "true");
  await page.go("finish");
  assert.equal(page.$("#tab-notes").getAttribute("aria-selected"), "true");
  assert.equal(words(page.$("#panel-notes h2")), "Progress");
  assert.equal(page.$("#project"), null, "only Weeks 3 and 4 have a project page, so a practice stands in for one here");
  const own = page.$("#steps > .step.try").id;
  await page.go(own);
  assert.equal(page.on(), own, "a practice stays a page of its own");
});

test("AC-LESSON-OTHERS: without this layout's option the visualizer keeps every part in both views, its moving map, its names, and no key", async () => {
  let moved = false;
  for (const day of MAPS.filter((d) => weekOf(d) === 3)) {
    const page = await open(day), V = viz(day), host = page.doc.createElement("div"), all = (q) => [...host.querySelectorAll(q)];
    page.doc.body.appendChild(host);
    const drawn = page.window.FDEViz.stepDiagram(host, []);
    assert.deepEqual(all(".vo-opt").map(words), ["Live trace", "Sequence lanes"]);
    assert.equal(all(".oa-key, .key-wait").length, 0, "no key");
    for (const id of page.chapters) {
      const scene = Number(page.$("#" + id).getAttribute("data-fig").split(".")[1]);
      drawn.set(0, scene);
      const range = host.querySelector(".vo-track input");
      for (let k = 0; k <= 10; k += 1) { range.value = String(k * 100); range.dispatch("input"); moved = moved || /scale/.test(host.querySelector(".oa-world").style.transform || ""); }
      assert.deepEqual(all(".ob-lane").map((n) => n.getAttribute("data-l")).sort(), VM.planScene(V, scene, {}).shown.slice().sort(), `${day} ${id} lanes`);
      assert.equal(all(".oa-n[data-out]").length, 0, "nothing outlined");
    }
  }
  assert.ok(moved, "the map moves in on a step");
});

test("AC-LESSON-BOARD: on every day's map the blocks stand clear of each other, of the edges and of every line", () => {
  const W = 23.5, H = 23;   // a block on a phone, its widest, in % of the map
  assert.match(readRepo("next/lesson-board.css"), /23\.5%/);
  for (const day of MAPS) {
    const { nodes, edges } = viz(day), at = (id) => nodes.find((n) => n.id === id);
    for (const [i, a] of nodes.entries()) {
      assert.ok(a.x - W / 2 >= 0 && a.x + W / 2 <= 100, `${day} ${a.id} is inside`);
      for (const b of nodes.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= W || Math.abs(a.y - b.y) >= H, `${day}: ${a.id} is on ${b.id}`);
    }
    for (const [from, to] of edges) for (const n of nodes.filter((x) => x.id !== from && x.id !== to)) {
      const a = at(from), b = at(to);
      const through = Array.from({ length: 201 }, (_, k) => k / 200).some((p) => Math.abs(a.x + (b.x - a.x) * p - n.x) < W / 2 && Math.abs(a.y + (b.y - a.y) * p - n.y) < H / 2);
      assert.ok(!through, `${day}: the line from ${from} to ${to} runs through ${n.id}`);
    }
  }
});

test("AC-LESSON-BOARD: each step lights the parts its own words are about, on every day", () => {
  const detail = require("../next/viz/w3/viz-opt-detail.js");
  require("../next/viz/w4/w4-viz-detail.js").addTo(detail);
  for (const day of MAPS) viz(day).scenes.forEach((scene, i) => {
    const about = (detail.DAYS[weekOf(day) === 4 ? "w4d" + dayOf(day) : dayOf(day)].chapters[i].focus || []).map((f) => f.id);
    for (const id of about) assert.ok(scene.l.includes(id), `${day} step ${i}: its words are about ${id}, which is not lit`);
    for (const id of scene.l) assert.ok(about.includes(id) || scene.p.includes(id), `${day} step ${i}: ${id} is lit, and neither its words nor its request go there`);
  });
});

// A board too short for its step: the panel shows 400px, the map or the lanes take 300 of it, and the player stands on what is left.
function shortBoard(page, width) {
  const look = styles(page, { width }), panel = page.$("#panel-window"), bar = panel.querySelector(".vo-bar"), list = panel.querySelector(".oa-list"), detail = panel.querySelector(".ob-detail");
  const css = new Map(), size = (node, get) => Object.defineProperty(node, "offsetHeight", { configurable: true, get });
  page.window.getComputedStyle = (node) => {
    if (!css.has(node)) css.set(node, { position: look.computed(node, "position"), overflowY: look.computed(node, "overflow-y"), getPropertyValue: () => "" });
    return css.get(node);
  };
  const text = (node) => 28 + 20 * Math.ceil(words(node).length / 45);
  const cards = () => list.children.filter((li) => li.hasAttribute("data-cur") || li.hasAttribute("data-holding"));
  const tall = (box) => (box === detail ? text(detail) : cards().reduce((sum, li) => sum + text(li) + 12, -12));
  const box = (top, height) => ({ top, bottom: top + height, height, left: 0, right: 0, width: 0 });
  let at = 0;
  Object.defineProperty(panel, "scrollTop", { configurable: true, get: () => at, set: (v) => { at = Math.max(0, Math.min(500, v)); } });
  panel.getBoundingClientRect = () => box(100, 400);
  bar.getBoundingClientRect = () => box(440, 60);
  for (const node of [list, detail]) node.getBoundingClientRect = () => box(420 - at, tall(node));
  size(panel.querySelector(".vo-body"), () => 600);
  size(detail, () => text(detail));
  const sizeCards = () => list.children.forEach((li) => size(li, () => text(li)));
  const shown = () => (panel.querySelector('.vo-v[data-view="lanes"]').hidden ? cards().pop() && [list, text(cards().pop())] : words(detail) && [detail, text(detail)]);
  return {
    panel, press: (act) => { sizeCards(); panel.querySelector(`[data-act="${act}"]`).click(); },
    spare: () => { const now = shown(); return now ? 440 - now[0].getBoundingClientRect().bottom : 0; },
    // How far the newest words are under the player or above the board; null with no words.
    hidden: () => { const now = shown(); if (!now) return null; const end = now[0].getBoundingClientRect().bottom; return Math.max(0, end - 440, 100 - (end - now[1])); },
  };
}

eachMap("AC-LESSON-BOARD: a step's words are never left under the player, and a board scrolled by hand stays until the next step", async (day) => {
  for (const view of ["trace", "lanes"]) {
    const page = await open(day);
    await page.go(page.chapters[0]);
    page.$(`#board-seg [data-view="${view}"]`).click();
    const board = shortBoard(page, 1280), range = board.panel.querySelector(".vo-track input");
    let moved = false, looks = 0;
    for (const id of page.chapters) {
      await page.go(id);
      for (const act of ["fwd", "back"]) for (let k = 0; k < 8; k += 1) {
        const step = () => words(board.panel.querySelector(".vo-count")), was = step();
        board.press(act);
        if (step() === was || board.hidden() == null) continue;
        looks += 1;
        moved = moved || ![0, 7, 500].includes(board.panel.scrollTop);
        assert.equal(board.hidden(), 0, `${day} ${id} ${view}, ${act} to ${step()}`);
        const now = range.value, hand = looks % 2 ? 7 : 500;
        board.panel.scrollTop = hand;
        range.value = now; range.dispatch("input");
        assert.equal(board.panel.scrollTop, hand, "drawn again, the board stays where the hand put it");
        page.window.__sizes.filter((o) => o.at === board.panel.querySelector(".vo-body")).forEach((o) => o.run([]));
        assert.equal(board.hidden(), 0, "a board that changed size shows them again");
      }
      for (let at = 0; at <= 1000; at += 10) {      // as Play goes: a wait for a person comes in after its own step's card
        range.value = String(at); range.dispatch("input");
        assert.ok(!board.hidden(), `${day} ${id} ${view}, played to ${at}`);
        if (at) assert.ok(!board.panel.scrollTop || board.spare() === 0, `${day} ${id} ${view}, played to ${at}: no further up than the words need`);
      }
    }
    assert.ok(moved && looks > page.chapters.length, view + ": there were steps that needed it");
    const phone = await open(day, { width: 390 });
    await phone.go(phone.chapters[1]);
    const sheet = shortBoard(phone, 390);
    for (let k = 0; k < 8; k += 1) { sheet.press("fwd"); assert.equal(sheet.panel.scrollTop, 0, "a phone's sheet is the reader's to scroll"); }
  }
});

test("AC-LESSON-BOARD: a step taller than the board keeps its player in reach; code indented past 25 characters still fits a phone", async () => {
  const page = await open("w03d4"), look = styles(page), bar = page.$("#panel-window .vo-bar");
  assert.equal(look.computed(bar, "position"), "sticky");
  assert.equal(look.computed(bar, "bottom"), "-" + look.computed(page.$("#panel-window"), "padding"), "at the board's own edge");
  for (const colorScheme of ["light", "dark"]) {
    const [ground, board] = [bar, page.$("#wb")].map((n) => styles(page, { colorScheme }).computed(n, "background"));
    assert.ok(hexRgb(ground) && ground === board, "words that pass under the player don't show through it");
  }
  assert.notEqual(styles(page, { width: 390 }).computed(bar, "position"), "sticky", "a sheet scrolls as one");
  const deep = page.$$(".ed-ln").filter((l) => /^ {40}/.test(l.textContent));
  assert.ok(deep.length, "this day has such a line");
  assert.match(look.computed(deep[0], "--hang"), /^min\(.+, 25ch\)$/);
  assert.match(readRepo("next/lesson-board.css"), /padding: 0 12px 0 calc\(var\(--num\) \+ var\(--hang\)\); text-indent: calc\(-1 \* var\(--hang\)\)/);
});

test("AC-LESSON-TOP: the phone's bar grows for a chapter's name on three lines, and only then", async () => {
  const page = await open("w03d3", { width: 320 }), peek = page.$("#wb-peek"), wb = page.$("#wb"), cap = page.$("#peek-cap");
  const LINE = 15.6, wide = { 320: 27, 568: 58 };      // px a line takes, and the letters that fit on one
  let width = 320, was = "";
  const room = () => wide[width] + (wb.hasAttribute("data-open") ? 7 : 0), lines = () => Math.ceil(words(cap).length / room());      // open, the bar gives the name more width
  Object.defineProperty(cap, "offsetHeight", { configurable: true, get: () => Math.round(lines() * LINE) });
  page.window.getComputedStyle = () => ({ lineHeight: LINE + "px", getPropertyValue: () => "" });
  // A browser tells whoever watches the name when its box has changed.
  const layout = () => { const now = room() + " " + lines(); if (now !== was) page.window.__sizes.filter((o) => o.at === cap).forEach((o) => o.run([])); was = now; return wb.hasAttribute("data-tall"); };
  const tap = () => { peek.click(); return layout(); }, turn = (to) => { width = to; return layout(); };
  await page.go(page.chapters[3]);
  assert.equal(lines(), 3, "this day has such a name");
  assert.equal(layout(), true);
  await page.go(page.chapters[1]);
  assert.equal(lines(), 2);
  assert.equal(layout(), false);
  await page.go(page.chapters[3]);
  layout();
  assert.equal(turn(568), false, "turned on its side the name fits");
  assert.equal(turn(320), true, "and turned back it doesn't");
  assert.deepEqual([tap(), lines()], [true, 2], "the open sheet's bar is wider, so it says nothing about the closed one");
  assert.equal(tap(), true, "closed again");
  tap(); turn(568);
  assert.equal(tap(), false, "turned while open, then closed");
  tap(); turn(320);
  assert.equal(tap(), true, "and the other way");
  assert.match(readRepo("next/lesson-board.css"), /\.wb\[data-tall\] \{ --peek: calc\(92px/);
});

test("AC-LESSON-TOP: a group's note stands right under the row, shows on the first page only, and the menu leads back to it", async () => {
  for (const day of DAYS) {
    const page = await open(day), note = page.$(".cohort-note"), look = () => styles(page, { width: 390 });
    if (LADDERS.includes(day)) { assert.ok(!note && !page.$(".row-note"), day + ": Week 2 has no such note, and no link to one"); continue; }
    const beside = note.parentNode.children;
    assert.ok(beside[beside.indexOf(note) - 1] === page.$(".lesson-row"), day + ": right under the row");
    assert.equal(look().shows(note), false, day + ": hidden until the group is known");
    note.hidden = false;
    assert.ok(look().shows(note) && look().shows(page.$(".row-note")) === false, day + ": in view, and its link is in the closed menu");
    assert.equal(page.$("#row-more .row-note").getAttribute("href"), "#start");
    await page.go(page.chapters[1]);
    assert.equal(look().shows(note), false, day + ": not over a chapter");
  }
});

for (const day of ["w01d2", ...LADDERS]) test(`AC-LESSON-OTHERS: a matching question still takes a match and saves it (${day})`, async () => {
  const page = await open(day), i = page.window.QUIZ.questions.findIndex((q) => q.type === "match");
  await page.go(page.chapters[0]);
  const box = page.$("#q" + i);
  box.querySelector('.dd-chip[data-r="0"]').click();
  box.querySelector('.dd-drop[data-j="0"]').click();
  assert.equal(box.querySelector(".dd-slot").getAttribute("data-mark"), "right");
  assert.equal(JSON.parse(page.window.localStorage.getItem("fde-d:v1")).lesson[day].check[i].sel[0], 0);
});

test("AC-LESSON-BOARD: on the 3D board a label gives way to one that matters more, and the block in focus always has its name", () => {
  // The scene needs WebGL to load, so its label rule runs here by itself.
  const rule = new Function(/function tidy\(cb\) \{[\s\S]*?\n  \}/.exec(readRepo("next/board/flow3d-scene.js"))[0] + " return tidy;")();
  const label = (at, marks = [], off = false) => ({ at, off, el: { style: {}, hasAttribute: (n) => marks.includes(n) } });
  const plain = label([0, 0, 50, 20]), clear = label([200, 0, 250, 20]), away = label([400, 0, 450, 20], [], true), numbered = label([40, 10, 90, 30], ["data-num"]), focus = label([80, 20, 130, 40], ["data-focus"], true);
  rule([plain, clear, away, numbered, focus]);
  assert.deepEqual([plain, clear, away, numbered, focus].map((c) => c.el.style.visibility !== "hidden"), [true, true, false, false, true]);
});

test("AC-LESSON-OTHERS: only this layout asks the 3D board for its label and camera options", async () => {
  const given = async (day) => { const page = await open(day); await page.go("board"); await page.wait(400); return [page.asked[0].tidyLabels, page.asked[0].wholeBoard]; };
  for (const day of ["w02d1", "w03d1", "w04d3"]) assert.deepEqual(await given(day), [true, true], day);
  assert.deepEqual(await given("w01d2"), [false, false]);
  const asks = fs.readdirSync(path.join(ROOT, "next")).filter((f) => f.endsWith(".js") && /wholeBoard/.test(readRepo("next/" + f)));
  assert.deepEqual(asks, ["lesson.js"]);
});

test("Core 30 and no JavaScript: the whole day reads in order in the page itself", () => {
  for (const day of DAYS) {
    const doc = new Document(readRepo(`next/${day}.html`)), steps = doc.querySelectorAll("#steps > .step");
    assert.ok(steps.length > 5 && steps.every((s) => !s.hidden && words(s).length > 40), day);
    assert.ok(doc.querySelectorAll("#finish .goal-list li").length && doc.querySelectorAll("#finish .deliv li").length, day + ": goals and deliverable");
    assert.equal(doc.querySelectorAll("#finish .deliv").length, 1, day + ": the deliverable is there once");
    assert.ok(doc.querySelector(".row-video").classList === undefined || /js-only/.test(doc.querySelector(".row-video").className), "no dead video button");
  }
});

test("AC-LESSON-BOARD: the board's width stops at a share of the window, so large text never puts it over the lesson", () => {
  const widths = [...readRepo("next/lesson-board.css").matchAll(/--wb-w:\s*([^;]+);/g)].map((m) => m[1]);
  assert.ok(widths.length >= 2);
  for (const w of widths) assert.match(w, /^min\([\d.]+rem, (?:[1-4]?\d)vw\)$/);
});
