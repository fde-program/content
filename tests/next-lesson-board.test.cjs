"use strict";
// The board layout of a lesson (next/tools/board-layout.cjs, next/lesson-board.js), on the real pages and page scripts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const vm = require("node:vm");
const { openPage, readRepo, Document, StyleModel, parseStylesheet, hexRgb, contrast, ROOT } = require("./support/page-model.cjs");
const VM = require("../next/viz/w3/viz-motion.js");
const QC = require("../next/qc-export-core.js");

const LADDERS = [1, 2, 3, 4, 5].map((d) => `w02d${d}`);      // Week 2: the figure kit's ladder, one view, no project page, no cloud cert check
const MAPS = [3, 4, 5].flatMap((w) => [1, 2, 3, 4, 5].map((d) => `w0${w}d${d}`));      // Weeks 3 to 5: the visualizer, in Diagram and Lanes
const HOPS = ["w05d1", "w05d2", "w05d3", "w05d4"];      // Week 5, Days 1 to 4: chapters that open one hop at a time (next/viz/w5/w5-hops.js)
const KIT = [2, 3, 4, 5].map((d) => `w01d${d}`), WEEK1 = ["w01d1", ...KIT];      // Week 1: its own context window, then the figure kit's scorecard, budget and ladders in one or two parts
const ONE_VIEW = [...WEEK1, ...LADDERS], DAYS = [...ONE_VIEW, ...MAPS];
// Every numbered day is on this layout now, so the promises about a page off it are kept against the same day built
// without the option (offLayout below), not against a day that happens to be left behind.
const OTHERS = fs.readdirSync(path.join(ROOT, "next")).filter((f) => /^w\d{2}d[1-5]\.html$/.test(f) && !DAYS.includes(f.slice(0, 5)));
const weekOf = (day) => Number(day.slice(1, 3)), dayOf = (day) => Number(day.slice(4)), WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const source = (day) => `weeks/${day.slice(0, 3)}/${WEEK1.includes(day) ? day.slice(3) : day}.html`;
const eachOf = (days) => (name, run) => { for (const day of days) test(`${name} (${day})`, () => run(day)); };
const each = eachOf(["w01d1", "w01d4", "w02d3", "w03d3", "w04d3", "w05d3"]), eachMap = eachOf(["w03d3", "w04d3", "w05d3", "w05d5"]), eachLadder = eachOf(LADDERS), eachKit = eachOf(KIT);
const QUOTES = { "&rsquo;": "’", "&lsquo;": "‘", "&ldquo;": "“", "&rdquo;": "”" };      // the page model leaves these as written
const words = (node) => node.textContent.replace(/&[lr][sd]quo;/g, (q) => QUOTES[q]).replace(/\s+/g, " ").trim();
const VIZ = ["stepdiagram.js", "viz-motion.js", "viz-opt-detail.js", "w4-viz-detail.js", "w5-viz-detail.js", "viz-opt-core.js", "viz-opt-a.js", "viz-opt-b.js", "w3-viz.js", "w5-hops.js", "cloudpath.js", "figkit.js"];      // rag.js, the text's own demos, has its own tests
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
const versionsOf = (run) => run.variants || [{ id: "only", steps: run.steps }];      // buildModel's rule; the versions test holds the two together
function flow(asked) {
  return (target) => {
    if (/window3d/.test(target)) return { mount: (fig, opts) => { asked.window = opts; return { set() {} }; } };
    if (!/flow3d-core/.test(target)) {
      const box = {};
      new Function("module", readRepo("next/" + target.replace("./", "")).replace(/export default/, "module.exports ="))(box);
      return { default: box.exports };
    }
    return { mount(host, spec, opts) {
      asked.push(opts);
      host.innerHTML = '<div class="f3"><div class="f3-bench"><div class="f3-stagecol"><div class="f3-stage"></div><div class="f3-rec"></div></div></div></div>';
      const listOf = () => spec.nodes.slice(0, 4).map((n) => ({ t: "run", node: n.id, name: n.label || n.id, log: "What happens at " + n.id }));
      let list = listOf();
      const board = {
        load(next) { spec = next; list = listOf(); board.useVariant(spec.scenarios[0].id); },
        useVariant(id, version) { const s = spec.scenarios.find((x) => x.id === id), all = versionsOf(s), v = all.find((x) => x.id === version) || all[0]; opts.onVariant({ scenario: s.id, variant: v.id, scenarioName: s.name, blurb: s.blurb || "", list, split: null }); opts.onStep({ k: -1, total: list.length, item: null }); },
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

// The lock file, as a learner gets it once every week here is open. Without it a lesson says it couldn't load (week-lock.part.js).
const WEEKS_OPEN = readRepo("next/open-weeks.js").replace(/FDE_OPEN_WEEKS = \[.*\];/, "FDE_OPEN_WEEKS = [1, 2, 3, 4, 5];");

async function open(day, { hash = "", saved, role = "learner", width = 1280, stored = {}, files = {} } = {}) {
  const setup = SETUP + readRepo("next/data.js"), asked = [];
  const page = await openPage(`next/${day}.html`, {
    imports: flow(asked),
    run: [...RUN, "open-weeks.js", `${day}-data.js`, `${day}-viz.js`, `${day}.js`], identity: role && { role, name: "Avery Example" }, hash, width, files: { "data.js": setup, "open-weeks.js": WEEKS_OPEN, ...files },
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
const viz = (day) => { const box = {}; new Function("window", readRepo(`next/viz/w${weekOf(day)}/${day}-viz.js`))(box); return box.W3VIZ; };

/* The same day built with no layout, so what a page off this layout promises is still proved on a real page. The real
   builder does it, so the two pages differ in the option alone. */
const offLayout = (() => {
  const made = {};
  return (day) => {
    if (!made[day]) {
      const out = require("../next/tools/build-lessons.cjs").build(day, { layout: undefined, counted: false });
      made[day] = { [`${day}.html`]: out[`next/${day}.html`], [`${day}-data.js`]: out[`next/${day}-data.js`] };
    }
    return made[day];
  };
})();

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
    assert.match(words(page.$(".lede-line")), new RegExp(`^Week ${weekOf(day)}, ${WEEKDAYS[dayOf(day) - 1]}\\. About \\d+ minutes of required work$`));
    assert.equal(page.$$(".lede > *").length, 2);
    assert.ok(more.contains(page.$("#mode-switch")) && more.contains(page.$("#keys-open")) && more.contains(page.$(".tour-btn")), "one page, shortcuts and the tour");
    for (const fact of [`Day ${weekOf(day) * 5 - 5 + dayOf(day)} of 50`, "Phase", "Client project", "Core 30, required", "This week"]) assert.ok(words(more).includes(fact), `${day}: ${fact}`);
    assert.ok(more.querySelector('.lede-ask a[href^="client-lead.html"]'), "the client ask keeps its link");
    // a day whose video is published opens it from the row; a day still waiting for one has no button there, only
    // the placeholder on its first page, so nothing in the row is dead
    const published = !!JSON.parse(readRepo("next/tools/media.json")).lessons[day] || day === "w01d1";
    assert.equal(page.$$(".lesson-row [data-dv-open]").length, published ? 1 : 0, `${day}: the video opens from the row`);
    if (!published) assert.ok(page.$(".intro .intro-soon"), day + ": the day's video slot waits on the first page");
  }
});

each("AC-LESSON-BOARD: one board with a button for each view the day has, and Full flow", async (day) => {
  const page = await open(day);
  await page.go(page.chapters[1]);
  const pressed = () => page.$$('#board-seg [aria-pressed="true"]').map(words);
  assert.deepEqual(page.$$("#board-seg > *").map(words), ONE_VIEW.includes(day) ? ["Diagram", "Full flow"] : ["Diagram", "Lanes", "Full flow"]);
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

eachOf(ONE_VIEW)("AC-LESSON-BOARD: a day with one view names no Lanes anywhere: not in the switch, the keys, the shortcuts list, the tour or the page", async (day) => {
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

test("AC-W02-PATH: Week 2 Day 1's board runs from the store to the chunks that come back, lit where chapter 4 teaches it", async () => {
  const page = await open("w02d1"), chapter = "ingestion-load-split-embed";
  const rungs = (mark) => page.$$("#panel-window .fk-rung").filter((r) => r.hasAttribute(mark)).map((r) => words(r.querySelector(".fk-rung-t")));
  const PATH = ["The user's question", "Question → vector", "Search the store: dense + BM25", "Top-k chunks come back"];
  const shown = (where) => {
    assert.deepEqual(rungs("data-now"), PATH, where + ": the path is what is lit");
    assert.deepEqual(rungs("data-on").slice(-6), ["Embeddings → vectors", "Vector store", ...PATH], where + ": it follows the store, in order");
    assert.match(words(page.$("#panel-window .fk-cap")), /same model turns the question into a vector, and the store returns the nearest chunks/);
  };
  await page.go(chapter);
  assert.deepEqual(rungs("data-now"), ["Ingest"]);
  const deeper = page.$(`#${chapter} details.deep-dive`);
  deeper.open = true; page.$("#steps").dispatch("toggle", { target: deeper });
  shown("Go deeper");
  await page.go(chapter + "-try");
  shown("practice");
  for (const [id, lit] of [["two-kinds-of-memory", "Your corpus"], ["retrieval-vs-fine-tuning", "Retrieval vs fine-tuning?"], ["three-families-of-chunking", "Split: recursive ★"], ["overlap-stitching-context-across", "chunk_overlap 10–20%"]]) {
    await page.go(id);
    assert.equal(rungs("data-now")[0], lit, id + " keeps its own step");
  }
});

test("AC-W02-PATH: the source page's own step diagram joins the question, its vector, the search and the chunks", () => {
  const html = fs.readFileSync(path.join(ROOT, source("w02d1")), "utf8"), at = html.indexOf("window.DIAGRAM = {"), window = {};
  vm.runInNewContext(html.slice(at, html.indexOf("\n};", at) + 3), { window });
  const { nodes, edges } = window.DIAGRAM, joined = (from, to) => edges.some((e) => e.from === from && e.to === to && e.step === 7);
  const label = (id) => nodes.find((n) => n.id === id).label;
  for (const [id, says] of [["query", /user's question/], ["qvec", /question → vector\n\(same model\)/], ["dense", /search/], ["topk", /chunks back/]]) assert.match(label(id), says);
  for (const [from, to] of [["query", "qvec"], ["qvec", "dense"], ["store", "dense"], ["dense", "topk"]]) assert.ok(joined(from, to), `${from} to ${to}`);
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

test("AC-LESSON-TOP: a long row stays in reach: small tiles that wrap between a phone and a laptop, a grid on a phone, and a name that holds one line", async () => {
  assert.equal((await open("w04d1")).$(".lesson-row").getAttribute("data-long"), null, "seven in the row need none of it");
  assert.equal((await open("w01d1")).$(".lesson-row").getAttribute("data-long"), "", "but Day 1 asks for it: its names hold long words");
  for (const day of [...KIT, ...LADDERS]) {
    const page = await open(day), n = page.$$("#stepper li").length, most = n >= 10;
    await page.go(page.chapters[1]);
    const row = page.$(".lesson-row"), list = page.$("#stepper ol"), next = page.$("#stepper li[data-named]"), video = page.$(".row-video"), at = (width) => { const look = styles(page, { width }); return (node, name) => look.computed(node, name); };
    assert.equal(row.getAttribute("data-long"), most ? "most" : "", `${day}: ${n} in the row`);
    for (const width of [768, 1023, 1024, 1279]) {
      const look = at(width), why = `${day} at ${width}`;
      assert.equal(look(list, "--tile"), "44px", why);
      assert.equal(look(list, "flex-wrap"), "wrap", why);
      assert.equal(look(next.querySelector(".step-t"), "position"), "absolute", why + ": only the chapter you are on has its name");
      const own = page.$('.step-a[aria-current="step"] .step-t');
      assert.deepEqual([look(own, "white-space"), look(own, "text-overflow")], ["nowrap", "ellipsis"], why + ": one line, cut with an ellipsis where there is no room");
      const below = most && width < 1024;
      assert.equal(look(row, "flex-wrap") === "wrap", below, why + ": the buttons go under a row of ten or more");
      assert.equal(look(video.querySelector("span"), "position"), below ? "static" : "absolute", why + ": the video button's word");
    }
    assert.equal(at(1280)(list, "--tile") === "44px", most, day + " on a laptop");
    for (const width of [360, 430, 767]) assert.deepEqual([at(width)(list, "display"), at(width)(list, "grid-template-columns")], ["grid", "repeat(auto-fill, minmax(44px, 1fr))"], `${day} at ${width}`);
  }
  for (const day of MAPS) {      // the same rule by the row's own length, however many chapters the day has
    const page = await open(day), n = page.$$("#stepper li").length;
    assert.equal(page.$(".lesson-row").getAttribute("data-long"), n >= 10 ? "most" : n >= 8 ? "" : null, `${day}: ${n} in the row`);
  }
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
  // Every day the figure kit draws is on this layout now, so the figure is drawn again as a page without the option draws it.
  const page = await open("w02d1"), host = page.$("#panel-window .sd-host"), panel = page.$("#panel-window");
  page.window.__sizes.length = 0; page.window.__on.resize = []; page.window.__on.scroll = [];
  panel.style.maxHeight = ""; host.innerHTML = "";
  const drawn = page.window.FDEViz.figure(host, page.window.LESSON.diagrams, page.window.FDEViz.figs.w02d1);
  drawn.set(0, 0);
  const board = shortLadder(page, 560, true), steps = page.window.LESSON.diagrams[0].captions.length;
  assert.ok(steps > 3 && !drawn.place);
  for (let s = 1; s < steps; s += 1) {
    drawn.set(0, s); await page.wait(50);
    board.down(120); board.pushed(0); board.size(); await page.wait(50); board.down(-120);
    assert.deepEqual([board.panel.style.maxHeight || "", board.panel.scrollTop], ["", 0], "step " + s);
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
  /* What is really on screen: a hidden parent hides the picture too, and on a chapter that opens one hop at a time the
     branching view stands in for the Diagram (next/viz/w5/w5-hops.js), so neither button can work a hidden picture. */
  const onScreen = (n) => { for (let p = n; p; p = p.parentNode) if (p.hidden) return false; return true; };
  const drawn = () => {
    const hv = page.$(".hv");
    return (hv && onScreen(hv) ? ["trace"] : []).concat(page.$$(".vo-v").filter(onScreen).map((v) => v.getAttribute("data-view")));
  };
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

test("AC-LESSON-BOARD: every word of the branching view reads on the deck, in both themes, in this hop or outside it", async () => {
  for (const day of HOPS) {
    const V = viz(day), page = await open(day);
    const sceneOf = (id) => Number(page.$("#" + id).getAttribute("data-fig").split(".")[1]);
    for (const id of page.chapters.filter((c) => (V.scenes[sceneOf(c)] || {}).hops)) {
      await page.go(id);
      for (let hop = 0; hop < V.scenes[sceneOf(id)].hops.length; hop += 1) {
        if (hop) { page.$('.hv-bar [data-go="1"]').click(); await page.wait(200); }
        for (const colorScheme of ["light", "dark"]) {
          const look = styles(page, { colorScheme });
          const under = (n) => { for (let p = n; p; p = p.parentNode) { const b = look.computed(p, "background"); if (b && /^#/.test(b)) return b; } return null; };
          for (const node of [...page.$$(".hv-title, .hv-cap, .hv-count, .hv-list-h, .hv-list li b, .hv-list li span"),
            ...page.$$(".hv-n:not([hidden])").flatMap((n) => [n.querySelector(".hv-box b"), n.querySelector(".hv-sub"), n.querySelector(".hv-end")])]) {
            if (!node || !words(node)) continue;
            const [ink, ground] = [look.computed(node, "color"), under(node)].map(hexRgb);
            const box = node.closest(".hv-n");
            if (box && box.hasAttribute("data-fade")) assert.equal(look.computed(box, "opacity"), "1", `${day} ${id} hop ${hop}: ${words(node)} is not dimmed away`);
            assert.ok(contrast(ink, ground) >= 4.5, `${day} ${id} hop ${hop} ${colorScheme}: ${words(node).slice(0, 40)} ${contrast(ink, ground).toFixed(2)}`);
          }
        }
      }
    }
  }
});

test("AC-LESSON-BOARD: on a branching chapter Diagram opens the hops and Lanes draws the day's map, so neither button works a hidden picture", async () => {
  for (const day of HOPS) {
    const V = viz(day), page = await open(day);
    const sceneOf = (id) => Number(page.$("#" + id).getAttribute("data-fig").split(".")[1]);
    const hops = page.chapters.filter((id) => (V.scenes[sceneOf(id)] || {}).hops);
    assert.ok(hops.length > 0, day + ": has a branching chapter");
    const shown = () => [!page.$(".hv").hidden, !page.$(".hv-base").hidden];
    const pressed = () => page.$$('#board-seg [aria-pressed="true"]').map(words);
    for (const id of hops) {
      await page.go(id);
      assert.deepEqual([shown(), pressed()], [[true, false], ["Diagram"]], `${day} ${id}: Diagram is this chapter's branching view`);
      assert.equal(words(page.$(".hv-count")), "Hop 1 of " + V.scenes[sceneOf(id)].hops.length, `${day} ${id}: open on its first hop`);
      page.$('#board-seg [data-view="lanes"]').click();
      assert.deepEqual([shown(), pressed()], [[false, true], ["Lanes"]], `${day} ${id}: Lanes draws the day's map instead`);
      assert.deepEqual(page.$$(".vo-v").filter((v) => !v.hidden).map((v) => v.getAttribute("data-view")), ["lanes"], `${day} ${id}`);
      page.$('#board-seg [data-view="trace"]').click();
      assert.deepEqual([shown(), pressed()], [[true, false], ["Diagram"]], `${day} ${id}: and back to the hops`);
    }
    // a chapter with no hops hands the whole board back to the player, in either view
    for (const id of page.chapters.filter((x) => !hops.includes(x))) {
      await page.go(id);
      assert.deepEqual(shown(), [false, true], `${day} ${id}: the day's map, not the hops`);
    }
    // a hop named in the reading brings the branching view back, even from Lanes
    const named = page.$(".w5-hops button[data-h]");
    if (!named) continue;
    await page.go(page.chapters.find((id) => page.$("#" + id).contains(named)));
    page.$('#board-seg [data-view="lanes"]').click();
    named.click();
    assert.deepEqual([shown(), pressed()], [[true, false], ["Diagram"]], day + ": a hop asked for in the reading");
    assert.equal(page.window.localStorage.getItem("fde_viz_view"), "lanes", day + ": and it is this chapter's view, not a new standing choice");
  }
});

test("AC-LESSON-BOARD: a learner who chose Lanes gets the day's map, and the hops only where the chapter has them", async () => {
  for (const day of HOPS) {
    const V = viz(day), page = await open(day, { stored: { fde_viz_view: "lanes" } });
    const sceneOf = (id) => Number(page.$("#" + id).getAttribute("data-fig").split(".")[1]);
    const hops = page.chapters.filter((id) => (V.scenes[sceneOf(id)] || {}).hops);
    for (const id of page.chapters) {
      await page.go(id);
      const hop = hops.includes(id);
      assert.deepEqual([!page.$(".hv").hidden, !page.$(".hv-base").hidden], [false, true], `${day} ${id}: the chosen Lanes still draws the day's map`);
      assert.deepEqual(page.$$('#board-seg [aria-pressed="true"]').map(words), ["Lanes"], `${day} ${id}: and the button says so`);
      if (hop) { page.$('#board-seg [data-view="trace"]').click(); assert.ok(!page.$(".hv").hidden, `${day} ${id}: Diagram then opens the hops`); page.$('#board-seg [data-view="lanes"]').click(); }
    }
    // a hop asked for in the reading opens the hops for that chapter, and the next chapter is back on their Lanes
    const named = page.$(".w5-hops button[data-h]");
    if (named) {
      const on = page.chapters.find((id) => page.$("#" + id).contains(named));
      await page.go(on);
      named.click();
      assert.deepEqual([!page.$(".hv").hidden, page.$$('#board-seg [aria-pressed="true"]').map(words)], [true, ["Diagram"]], day + ": the hop they asked for");
      const next = page.chapters[page.chapters.indexOf(on) + 1];
      if (next) {
        await page.go(next);
        assert.deepEqual([!page.$(".hv").hidden, page.$$('#board-seg [aria-pressed="true"]').map(words)], [false, ["Lanes"]], day + ": and the next chapter is back on their Lanes");
      }
    }
    assert.equal(page.window.localStorage.getItem("fde_viz_view"), "lanes", day + ": the choice is still theirs at the end");
  }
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
  const old = await open("w05d2", { width: 390, files: offLayout("w05d2") });
  await old.go("board");
  await old.wait(400);
  old.$$("#plays .play").forEach((li) => { li.getBoundingClientRect = () => ({ top: 2000, bottom: 2100, height: 100 }); });
  old.window.__scrolled.length = 0;
  old.$('[data-play="2"]').click();
  assert.deepEqual(Array.from(old.window.__scrolled, (n) => n.id), ["play-2"], "the same day built off this layout keeps its own way");
});

const RAG = () => flow([])("./board/specs/w02-rag-pipeline.js").default.scenarios, RAG_RUNS = ["happy", "ingest", "dims", "hybrid", "faith", "harness"], ragVersion = (id) => versionsOf(RAG().find((s) => s.id === id))[0].id;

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
    assert.deepEqual({ ...page.lesson().board }, { s: own, v: ragVersion(own), p: 1 }, "a run you pick is kept where it always was");
    assert.match(words(page.$("#board .step-sub")), day === "w02d5" ? /shows a low score, one change, and the same test run again\. Pick one/ : /shows what happens when something goes wrong\. Pick one/);
  }
  assert.deepEqual([...seen].sort(), [...RAG_RUNS].sort(), "every run is still on a page");
  const uses = (run) => run.variants.flatMap((v) => v.steps).flatMap((s) => (s.together || [s]).flatMap((t) => [t.go, t.pass].filter(Boolean)));
  const others = new Set(RAG().slice(1).flatMap(uses));
  assert.ok(uses(RAG()[0]).every((part) => others.has(part)), "the simple run goes only where another run goes");
});

test("AC-LESSON-SAVED: a Week 2 day opens on the run saved there; one that is another day's now is left alone until you pick a run here", async () => {
  for (const day of LADDERS) for (const s of [...RAG_RUNS, "gone"]) {
    const kept = { s, v: s === "gone" ? s : ragVersion(s), p: 1 }, page = await open(day, { saved: { lesson: { [day]: { reached: [0, 1], done: { a: 1 }, board: kept } } } }), here = ["happy", RAG_RUNS[dayOf(day)]], why = `${day} with ${s} saved`;
    await page.go("board");
    await page.wait(400);
    const runs = page.$$("#flow-pick button"), on = () => page.$$('#flow-pick [aria-pressed="true"]').map((b) => b.getAttribute("data-run"));
    assert.deepEqual(on(), [here.includes(s) ? s : "happy"], why);
    assert.deepEqual({ ...page.lesson().board }, s === "gone" ? { s: "happy", v: ragVersion("happy"), p: 1 } : kept, why + ": opening the flow");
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
    const [first, second, ...more] = page.$$("#flow-pick > button");
    assert.equal(more.length, 0);
    assert.equal(!!page.$("#flow-pick .flow-more"), WEEK1.includes(day), day + ": only Week 1's flows have other runs");
    assert.equal(words(first.querySelector("b")), "Simple");
    assert.equal(words(second.querySelector("b")), "Advanced", day);
    assert.match(words(second.querySelector("small")), /^Optional\. [A-Z]/, day);
    assert.deepEqual([first, second].map((b) => b.getAttribute("aria-pressed")), ["true", "false"]);
    second.click();
    assert.deepEqual(page.$$("#flow-pick button").map((b) => b.getAttribute("aria-pressed")).filter((on, i) => on === "true" || i < 2), ["false", "true"], "the run you picked looks picked, and no other");
    const spec = page.$$("#plays .play").length;
    assert.ok(spec > 1, "with its own steps");
  }
});

const spec = (url) => flow([])(url).default, W1_MORE = {
  "w01d1-agent-session": ["invented", "repo"], "w01d2-system1-cascade": ["nodate", "wrongdate"], "w01d2-resilient-call": ["client", "midstream", "timeout"],
  "w01d3-prompt-template": ["rollback", "inject", "missing"], "w01d4-output-hardening": ["refusal", "ungrounded", "miss"], "w01d5-llm-client": ["budget", "stream", "swap"],
};
const W1_FLOWS = WEEK1.flatMap((day) => { const box = {}; new Function("window", readRepo(`next/${day}-data.js`))(box); return box.LESSON.boards.map((b, i) => ({ day, i, url: b.spec, id: /([^/]+)\.js$/.exec(b.spec)[1] })); });
const flowOf = async (f, saved) => { const page = await open(f.day, { saved: { lesson: { [f.day]: { reached: [0, 1], boardIdx: f.i, ...saved } } } }); await page.go("board"); await page.wait(400); return page; };
const pressedRuns = (page) => page.$$('#flow-pick [aria-pressed="true"]').map((b) => b.getAttribute("data-run"));

test("AC-LESSON-BOARD: a Week 1 flow shows Simple and Advanced, and folds every other run under them, each with its own name and line", async () => {
  assert.deepEqual(W1_FLOWS.map((f) => f.id), Object.keys(W1_MORE));
  for (const f of W1_FLOWS) {
    const all = spec(f.url).scenarios, page = await flowOf(f, {}), fold = page.$("#flow-pick .flow-more"), more = [...fold.querySelectorAll("button")];
    assert.deepEqual(all.slice(2).map((s) => s.id), W1_MORE[f.id], f.id + ": none dropped");
    assert.deepEqual(page.$$("#flow-pick > button").map((b) => b.getAttribute("data-run")), all.slice(0, 2).map((s) => s.id));
    assert.deepEqual(more.map((b) => [b.getAttribute("data-run"), words(b.querySelector("b")), words(b.querySelector("small"))]), all.slice(2).map((s) => [s.id, s.name, s.blurb]));
    assert.equal(words(fold.querySelector("summary")), "More runs");
    assert.deepEqual([fold.open, pressedRuns(page)], [false, [all[0].id]], f.id + ": closed, and the simple run is on");
    for (const width of [390, 1280]) for (const n of [fold.querySelector("summary"), ...more, ...page.$$("#board-pick .chip")]) assert.ok(parseFloat(styles(page, { width }).computed(n, "min-height")) >= 44, `${f.id} at ${width}`);
    const said = words(page.$("#flow-how"));
    assert.ok(/\bSimple\b/.test(said) && /\bAdvanced\b/.test(said) && /More runs has the rest\./.test(said), said);
    fold.open = true;
    more[0].click();
    assert.deepEqual([page.$(".flow-more").open, pressedRuns(page)], [true, [all[2].id]], "one pressed at a time");
    assert.ok(page.doc.activeElement !== more[0], "the list was drawn again");
    const line = words(new Document(`<p>${all[2].blurb}</p>`).root);
    assert.ok(line.length > 20 && words(page.$(".plays-blurb")) === line, f.id + ": its line is above its steps");
    assert.ok(!words(page.$("#flow-pick")).includes(line), f.id + ": and not in the list too");
    page.$$("#flow-pick > button")[1].click();
    assert.deepEqual([page.$(".flow-more").open, pressedRuns(page)], [true, [all[1].id]], "the list stays as you left it");
    page.$(".flow-more").open = false;
    page.$$("#flow-pick > button")[0].click();
    assert.equal(page.$(".flow-more").open, false);
  }
  for (const day of [...LADDERS, ...MAPS]) assert.doesNotMatch(readRepo(`next/${day}.html`), /More runs/, day + ": a flow with no other runs promises none");
});

test("AC-LESSON-BOARD: a run picked with the keyboard keeps the focus, in the cards and in the list", async () => {
  const page = await flowOf(W1_FLOWS[0], {});
  page.$(".flow-more").open = true;
  for (const run of ["repo", "overflow", "invented"]) {
    const b = page.$(`#flow-pick [data-run="${run}"]`);
    b.focus(); b.click();
    assert.equal(page.doc.activeElement.getAttribute("data-run"), run);
    assert.ok(page.$("#flow-pick").contains(page.doc.activeElement), run + ": on a button still in the page, not the one drawn over");
  }
});

// Every version of every run, as saved on the learner's page, and each Simple run step by step: what happens, where, its note, its parts, its try.
const W1_RUNS = {
  "w01d1-agent-session": { runs: { happy: ["only"], overflow: ["chat-only", "pinned"], invented: ["to-spec", "discard"], repo: ["only"] }, simple: [
    "pass launch; signed in", "go launch>memory", "pass memory; loaded", "go memory>plan", "pass plan; 3-line plan", "go plan>context", "pass context; 2 files", "go context>window", "trigger window; small slice",
    "go context>edit", "pass edit; one line; pass idle idle; Attempt 1", "go edit>verify", "pass verify; passed; pass pass", "go verify>keep", "pass keep; kept",
    "end ok: Planned, checked, kept. The observed result matches the plan. Most of the window is still free."] },
  "w01d2-system1-cascade": { runs: { clean: ["only"], lowconf: ["sys2", "person"], nodate: ["only"], wrongdate: ["only"] }, simple: [
    "pass notice; 1 email", "go notice>extract", "run extract; one fast call; run run run", "pass extract; 3 typed values; ok ok ok", "go extract>gate", "pass gate; all clear", "go gate>math", "pass math; in code",
    "go math>decide", "decide decide", "pass decide; fast-track", "go decide>write", "pass write; drafted", "go write>ship", "pass ship; sent",
    "end ok: Fast, cheap and checkable. The expensive model wrote one short reply. Reading and deciding were done by a fast extractor and plain code."] },
  "w01d2-resilient-call": { runs: { happy: ["only"], transient: ["throttled", "exhausted"], client: ["validation", "access"], midstream: ["only"], timeout: ["only"] }, simple: [
    "pass request; user asks", "go request>seam", "pass seam; key k-71f3", "go seam>throttle", "pass throttle; under the limit", "go throttle>call", "run call; attempt 1; run idle idle idle; Attempt 1 of 4",
    "pass call; accepted; ok idle idle idle; Attempt 1 of 4", "pass call", "go call>stream", "pass stream; streaming", "go stream>done", "pass done; answered",
    "end ok: Answered on the first attempt. The user reads the answer as it streams in. No wait, no retry."] },
  "w01d3-prompt-template": { runs: { happy: ["only"], gap: ["structure", "determinism"], rollback: ["regress", "overfit"], inject: ["delimited", "concatenated"], missing: ["null", "invented"] }, simple: [
    "pass repo; v2 pinned; Template v2", "go repo>template", "pass doc; arrived", "go doc>template", "pass template; v2 filled", "go template>model", "pass model; answered", "go model>validate",
    "pass validate; valid; pass pass pass", "go validate>nulls", "pass nulls; none null", "go nulls>record", "pass record; row written",
    "end ok: Valid the first time. The output passed the check, no required field came back null, and the row reached the dashboard."] },
  "w01d4-output-hardening": { runs: { happy: ["clean"], invalid: ["fixed", "bound"], refusal: ["only"], ungrounded: ["regather", "absent"], miss: ["only"] }, simple: [
    "pass assemble; prefix + context", "go assemble>cache", "pass cache; hit", "go cache>model", "pass model; answered", "go model>ledger", "trigger ledger; call logged", "go model>refusal", "pass refusal; no refusal",
    "go refusal>schema", "pass schema; valid", "go schema>grounding", "pass grounding; grounded", "go grounding>guardrail", "pass guardrail; allowed", "go guardrail>ship", "pass ship; shown",
    "end ok: Shipped. The user sees a checked answer, and the ledger shows one call."] },
  "w01d5-llm-client": { runs: { happy: ["only"], layers: ["stacked", "owned"], budget: ["trimmed", "noreserve"], stream: ["keep", "cancel"], swap: ["only"] }, simple: [
    "run app; client.complete()", "go app>adapter", "pass adapter; translated", "go adapter>reqb", "pass reqb; within budget; pass pass pass pass pass", "pass reqb", "go reqb>transport",
    "run transport; attempt 1 of 4; run idle idle idle; Attempt 1 of 4", "go transport>bedrock", "pass bedrock; answered", "pass transport", "skip stream", "go bedrock>valid", "pass valid; valid; pass pass pass", "pass valid",
    "go valid>result + pass result; checked answer | go valid>log + trigger log; logged",
    "end ok: Answered on the first attempt. The app gets a checked answer without ever naming a provider, and the log line has no secrets in it."] },
};

test("AC-LESSON-BOARD: each Week 1 simple run is these steps, and each flow has these versions of its runs, by the names learners have saved", async () => {
  const told = (s) => (s.together ? s.together.map((t) => t.map(told).join(" + ")).join(" | ") : s.end ? `end ${s.end}: ${s.title}. ${s.text}`
    : [`${Object.keys(s)[0]} ${s[Object.keys(s)[0]]}`, s.note, s.parts && s.parts.join(" "), s.attempt].filter(Boolean).join("; "));
  const { buildModel } = await import("../next/board/flow3d-core.js");
  assert.deepEqual(W1_FLOWS.map((f) => f.id), Object.keys(W1_RUNS));
  for (const f of W1_FLOWS) {
    const all = spec(f.url).scenarios, ids = (runs, of) => Object.fromEntries(runs.map((s) => [s.id, of(s).map((v) => v.id)]));
    assert.deepEqual(ids(buildModel(spec(f.url)).scenarios, (s) => s.variants), W1_RUNS[f.id].runs, f.id);
    assert.deepEqual(ids(all, versionsOf), W1_RUNS[f.id].runs, f.id + ": the stand-in names them as the flow does");
    assert.deepEqual(versionsOf(all[0]).map((v) => [...v.steps].map(told)), [W1_RUNS[f.id].simple], f.id);
  }
});

test("AC-LESSON-BOARD: a card is drawn for exactly the runs the builder counts as a level", async () => {
  const { isLevel } = require("../next/tools/lesson-lib.cjs");
  for (const f of W1_FLOWS) {
    const page = await flowOf(f, {});
    assert.deepEqual(page.$$("#flow-pick > button").map((b) => b.getAttribute("data-run")), [...spec(f.url).scenarios].filter(isLevel).map((s) => s.id), f.id);
  }
  const names = ["Simple: a", "Advanced, optional: b", "Advanced: c", "Day 3: d", "Swap, then retry", "Simple:e", "Read the whole repo", "Two, three: f", "\"On the 28th\"", ": g", "One, two, three: h"];
  const page = await open("w01d1"), scenarios = names.map((name, i) => ({ id: "r" + i, name, blurb: "" }));
  await page.go("board"); await page.wait(400);
  page.window.FDE_LESSON_BOARD.runs(scenarios, "r0");
  const cards = page.$$("#flow-pick > button").map((b) => names[Number(b.getAttribute("data-run").slice(1))]);
  assert.ok(cards.length > 2 && cards.length < names.length);
  assert.deepEqual(cards, names.filter((name) => isLevel({ name })));
});

test("AC-LESSON-SAVED: every version of every run saved on a Week 1 flow opens as saved; one from the list is in view and marked, and opening changes nothing saved", async () => {
  for (const f of W1_FLOWS) for (const [s, v] of [...Object.entries(W1_RUNS[f.id].runs).flatMap(([id, all]) => all.map((one) => [id, one])), ["gone", "gone"]]) {
    const kept = { s, v, p: 1 }, page = await flowOf(f, { board: kept, done: { a: 1 } }), [first, [version]] = Object.entries(W1_RUNS[f.id].runs)[0], why = `${f.id} with ${s}, ${v} saved`;
    assert.deepEqual(pressedRuns(page), [s === "gone" ? first : s], why);
    assert.equal(page.$(".flow-more").open, W1_MORE[f.id].includes(s), why + ": the list");
    assert.deepEqual({ ...page.lesson().board }, s === "gone" ? { s: first, v: version, p: 1 } : kept, why);
    assert.deepEqual([page.lesson().boardIdx, page.lesson().done, page.lesson().reached.slice(0, 2)], [f.i, { a: 1 }, [0, 1]], why);
  }
});

test("AC-LESSON-BOARD: Day 2 keeps both its flows, and the list of other runs is closed again for a flow just picked", async () => {
  const page = await flowOf(W1_FLOWS[1], {}), on = () => page.$$("#board-pick button").map((b) => b.getAttribute("aria-pressed"));
  assert.deepEqual(on(), ["true", "false"]);
  page.$(".flow-more").open = true;
  page.$$("#board-pick button")[1].click();
  await page.wait(600);
  assert.deepEqual(on(), ["false", "true"], "the flow you picked looks picked");
  assert.deepEqual([page.$(".flow-more").open, pressedRuns(page), page.lesson().boardIdx], [false, ["happy"], 1]);
  assert.deepEqual([...page.$$(".flow-more button")].map((b) => b.getAttribute("data-run")), W1_MORE["w01d2-resilient-call"]);
});

test("AC-LESSON-BOARD: a Week 1 simple run goes only where the flow's other runs go, and Advanced is the first run each flow had that is not the simple one", () => {
  const before = { "w01d1-agent-session": "overflow", "w01d2-system1-cascade": "lowconf", "w01d2-resilient-call": "transient", "w01d3-prompt-template": "gap", "w01d4-output-hardening": "invalid", "w01d5-llm-client": "layers" };
  const uses = (run) => (run.variants || [run]).flatMap((v) => v.steps).flat().flatMap((s) => s.together || [s]).flatMap((s) => [s.go, s.pass, s.run, s.recover, s.trigger].filter(Boolean));
  for (const f of W1_FLOWS) {
    const [simple, ...rest] = spec(f.url).scenarios, others = new Set(rest.flatMap(uses));
    assert.equal(rest[0].id, before[f.id]);
    assert.ok(uses(simple).length > 4 && uses(simple).every((part) => others.has(part)), f.id + " " + uses(simple).filter((p) => !others.has(p)));
    assert.ok(!/"(fail|retry|decide)":/.test(JSON.stringify((simple.variants || [simple]).map((v) => v.steps))) || f.id === "w01d2-system1-cascade", f.id + ": nothing goes wrong in it");
    assert.match(JSON.stringify(simple), /"end":"ok"/);
  }
});

eachKit("AC-LESSON-BOARD: the board shows the part a step is about, and in it what is reached so far, with the step's own words", async (day) => {
  const page = await open(day), [fig, said] = JSON.parse(JSON.stringify([page.window.FDEViz.figs[day].parts, page.window.LESSON.diagrams])), parts = () => page.$$(".fk-stage > *"), seen = new Set();
  for (const s of page.$$("#steps > .step[data-fig]").filter((x) => x.id !== "start" && x.id !== "board" && x.id !== "finish")) {
    await page.go(s.id);
    const [p, k] = s.getAttribute("data-fig").split(".").map(Number), why = `${day} #${s.id}`, look = styles(page), buttons = page.$$(".fk-part");
    seen.add(p);
    assert.deepEqual(parts().map((x) => look.shows(x)), fig.map((_, i) => i === p), why + ": one part");
    if (fig.length > 1) assert.deepEqual(buttons.map((b) => b.getAttribute("aria-pressed")), fig.map((_, i) => String(i === p)), why + ": and its button");
    for (const n of parts()[p].querySelectorAll("[data-at]").filter((x) => !x.classList.contains("fk-line"))) {
      assert.equal(n.hasAttribute("data-on"), Number(n.getAttribute("data-at")) <= k, why);
      assert.equal(look.shows(n), n.hasAttribute("data-on"), why + ": what you have not reached is not drawn yet");
    }
    const caps = said[p].captions, want = words(new Document(`<p>${caps[Math.min(k, caps.length - 1)].replace(/\s*\(tap[^)]*\)\s*/gi, " ")}</p>`).root);
    assert.ok(want.length > 20);
    assert.equal(words(page.$(".fk-cap")), want, why + ": words");
    assert.equal(page.$(".fk-stage").getAttribute("role"), "img");
    assert.ok(page.$(".fk-stage").getAttribute("aria-label").length > 40);
  }
  assert.equal(seen.size, fig.length, "every part has its steps");
  for (const b of page.$$(".fk-part")) for (const width of [390, 1280]) assert.ok(parseFloat(styles(page, { width }).computed(b, "min-height")) >= 44);
});

test("AC-LESSON-BOARD: a scorecard with nothing lit yet moves up to its answers, so the step's words come into view", async () => {
  const page = await open("w01d2"), panel = page.$("#panel-window"), stage = page.$(".fk-stage"), cap = page.$(".fk-cap"), box = (top, height) => ({ top, bottom: top + height, height, left: 0, right: 0, width: 400 });
  let at = 0, seen = 0;
  page.window.getComputedStyle = () => ({ position: "sticky", getPropertyValue: () => "" });
  Object.defineProperty(panel, "clientWidth", { configurable: true, get: () => 400 });
  Object.defineProperty(panel, "scrollTop", { configurable: true, get: () => at, set: (v) => { at = v; } });
  panel.getBoundingClientRect = () => box(100, 300); page.$("#wb").getBoundingClientRect = () => box(0, 400);
  stage.getBoundingClientRect = () => box(100 - at, 260); cap.getBoundingClientRect = () => box(360 - at, 90);
  page.$$(".fk-cand").forEach((n) => { n.getBoundingClientRect = () => box(220 - at, 60); });
  for (const id of page.chapters) {
    await page.go(id); await page.wait(50);
    if (page.$(".fk-stage > [data-on] [data-now]:not(.fk-line)") || !page.$(".fk-stage > [data-on] .fk-cand")) continue;
    seen += 1; assert.equal(at, 58, id + ": 50px of words were below the board, and 8px of air");
  }
  assert.ok(seen, "some chapters light nothing");
});

test("AC-LESSON-BOARD: a scorecard's names stay in sight as it scrolls: the full ones, or a short one over each column", async () => {
  const page = await open("w01d2"), panel = page.$("#panel-window"), stage = page.$(".fk-stage"), box = (top, height) => ({ top, bottom: top + height, height, left: 0, right: 0, width: 400 });
  const bar = page.$(".fk-names"), short = [...bar.querySelectorAll("span")], cands = page.$$(".fk-cand"), rows = page.$$(".fk-score .fk-axis");
  assert.deepEqual(short.map((n) => [n.getAttribute("data-cand"), words(n)]), cands.map((n, i) => [n.getAttribute("data-cand"), ["Flagship", "Self-hosted", "Mid-tier"][i]]));
  assert.ok(stage.contains(bar) && stage.getAttribute("role") === "img", "the drawing is named as a whole, so the short names are not read twice");
  let at = 0, tall = 300, off = 0, full = 0;
  page.window.getComputedStyle = () => ({ position: "sticky", getPropertyValue: () => "" });
  Object.defineProperty(panel, "clientWidth", { configurable: true, get: () => 400 });
  Object.defineProperty(panel, "scrollTop", { configurable: true, get: () => at, set: (v) => { at = v; } });
  Object.defineProperty(bar.firstChild, "offsetHeight", { configurable: true, get: () => 36 });
  panel.getBoundingClientRect = () => box(100, tall); page.$("#wb").getBoundingClientRect = () => box(0, 100 + tall);
  stage.getBoundingClientRect = () => box(100 - at, 600); page.$(".fk-cap").getBoundingClientRect = () => box(650 - at, 60);
  cands.forEach((n) => { n.getBoundingClientRect = () => box(180 - at, 80); n.querySelector(".fk-cand-n").getBoundingClientRect = () => box(190 - at, 20); });
  page.$$(".fk-stage [data-at]").forEach((n) => { n.getBoundingClientRect = () => box(300 + 60 * rows.findIndex((r) => r.getAttribute("data-at") === n.getAttribute("data-at")) - at, 50); });
  const lit = () => page.$(".fk-stage > [data-on] [data-now]:not(.fk-line)");
  for (const id of page.chapters) {
    await page.go(id); await page.wait(50);
    if (!page.$(".fk-stage > [data-on] .fk-names")) continue;
    assert.equal(bar.hasAttribute("data-show"), at > 90, id + ": the short names are up once the full ones are off the top, and only then");
    if (at > 90) { off += 1; if (lit()) assert.ok(lit().getBoundingClientRect().top >= 136, id + ": the lit row starts under them"); } else full += 1;
    panel.scrollTop = 0; panel.dispatch("scroll");
    assert.ok(!bar.hasAttribute("data-show"), id + ": scrolled back up, the full names are enough");
    panel.scrollTop = 95; panel.dispatch("scroll");
    assert.ok(bar.hasAttribute("data-show"), id);
  }
  assert.ok(off, "some steps scroll the full names away");
  const look = styles(page);
  assert.deepEqual([look.computed(bar, "position"), look.computed(bar, "display")], ["sticky", "block"]);
  assert.equal(look.computed(bar.firstChild, "visibility"), "visible");
  assert.equal(look.computed(bar.firstChild, "background"), look.computed(page.$("#wb"), "background"), "on solid ground");
  bar.removeAttribute("data-show");
  assert.equal(styles(page).computed(bar.firstChild, "visibility"), "hidden");
  for (const id of page.chapters) { await page.go(id); if (bar.querySelector("[data-pick]")) break; }
  assert.equal(words(bar.querySelector("[data-pick]")), "Pick: Mid-tier", "the pick is marked in the short names too");
  for (const day of [...LADDERS, ...MAPS]) assert.equal((await open(day)).$$(".fk-names").length, 0, day);
});

test("AC-LESSON-BOARD: on the smallest phone a scorecard puts each question over its answers, and a budget's words stay on their fill", async () => {
  const score = await open("w01d2"), budget = await open("w01d4");
  await score.go(score.chapters[1]); await budget.go(budget.chapters[1]);
  for (const [width, column] of [[320, "1 / -1"], [390, ""]]) for (const n of score.$$(".fk-axis, .fk-corner")) assert.equal(styles(score, { width }).computed(n, "grid-column") || "", column, width + " " + words(n));
  assert.equal(score.$(".fk-grid").style["--n"], 3);
  for (const row of budget.$$(".fk-brow")) assert.equal(styles(budget).computed(row.querySelector(".in"), "background"), styles(budget).computed(row.querySelector(".fk-bin"), "background"), words(row));
  const fill = (row) => styles(budget).computed(row.querySelector(".fk-bin"), "background"), rows = budget.$$(".fk-stage > [data-on] .fk-brow"), lit = rows.filter((r) => r.hasAttribute("data-now"));
  assert.ok(lit.length && lit.length < rows.length && lit.every((r) => rows.every((o) => lit.includes(o) || fill(o) !== fill(r))), "the bar the step is about has its own fill");
});

eachKit("AC-LESSON-BOARD: no caption or key calls a drawing dark, now that its cards and bars are light", async (day) => {
  const page = await open(day), said = new Set();
  for (const id of page.chapters) { await page.go(id); page.$$(".fk-cap, .fk-bkey").forEach((n) => said.add(words(n))); }
  assert.ok(said.size > 3, "captions read: " + said.size);
  for (const t of said) assert.doesNotMatch(t, /\b(dark|black)\b/i);
  if (day === "w01d4") assert.ok(said.has("Each row is the same window. The filled part is input you pay for; the rest is room to answer."));
});

eachKit("AC-LESSON-BOARD: every word of a scorecard, a budget or a ladder can be read, lit, ruled out or not, light and dark", async (day) => {
  const page = await open(day), kinds = new Set(), all = page.$$("#steps > .step[data-fig]").filter((x) => x.id !== "start"), fig = (x) => x.getAttribute("data-fig"), steps = all.filter((x, i) => all.findIndex((y) => fig(y) === fig(x)) === i);
  for (const s of steps) {
    await page.go(s.id);
    for (const colorScheme of ["light", "dark"]) {
      const look = styles(page, { colorScheme }), hex = (n, name) => { const v = look.computed(n, name); return /^#/.test(v || "") ? hexRgb(v) : null; };
      const ground = (n) => { const at = [n, ...n.ancestors()].find((x) => hex(x, "background")); return at && hex(at, "background"); };
      for (const n of page.$$(".fk *").filter((x) => !x.children.length && words(x) && look.shows(x) && !x.closest("svg"))) {
        const on = n.classList.contains("in") ? hex(n.closest(".fk-bwin").querySelector(".fk-bin"), "background") : ground(n), ink = hex(n, "color");
        kinds.add(n.getAttribute("class") || n.localName);
        assert.ok(ink && on && contrast(ink, on) >= 4.5, `${colorScheme} #${s.id} ${n.getAttribute("class") || n.localName} ${words(n).slice(0, 30)} ${look.computed(n, "color")} on ${on}`);
        for (const x of [n, ...n.ancestors()].filter((e) => e.closest(".fk"))) assert.ok(Number(look.computed(x, "opacity") || 1) === 1, `${words(n)} is see-through`);
      }
    }
  }
  assert.ok(kinds.size > 5, [...kinds].join());
});

eachKit("AC-LESSON-BOARD: a part opened by hand gives way to the next step's own, also when that step has the same drawing", async (day) => {
  const page = await open(day), steps = page.$$("#steps > .step[data-fig]").filter((s) => !["start", "board", "finish"].includes(s.id));
  const state = () => [page.$$(".fk-stage > *").findIndex((x) => x.hasAttribute("data-on")), words(page.$(".fk-cap")), page.$$(".fk-stage > [data-on] [data-now]").length];
  const want = []; for (const s of steps) { await page.go(s.id); want.push(state()); }
  let shared = 0;
  for (const [i, s] of steps.entries()) {
    if (!i) continue;
    await page.go(steps[i - 1].id);
    const other = page.$$(".fk-part").find((b) => b.getAttribute("aria-pressed") === "false");
    if (other) { other.click(); assert.notDeepEqual(state(), want[i - 1], "the other part is there to look at"); }
    if (s.getAttribute("data-fig") === steps[i - 1].getAttribute("data-fig")) shared += 1;
    await page.go(s.id);
    assert.deepEqual(state(), want[i], `${day} #${s.id}`);
  }
  assert.ok(shared, "some steps share a drawing");
});

test("AC-LESSON-BOARD: Day 1's window follows the step, its words stand first with 3D or without, and a new chapter starts at the top of the board", async () => {
  const page = await open("w01d1"), cap = () => words(page.$("#cw-cap")), heard = new Map(), panel = page.$("#panel-window"), look = styles(page);
  for (const id of page.chapters) { panel.scrollTop = 90; await page.go(id); heard.set(page.$("#" + id).getAttribute("data-fig"), cap()); assert.equal(panel.scrollTop, 0, id); assert.ok(look.shows(page.$("#cw-cap")), id); }
  const named = () => panel.getAttribute("aria-label").replace(/^This step, drawn: /, "");
  await page.go("capabilities-limits"); const chapter = named(); await page.go("predict");
  assert.ok(/^2\. /.test(chapter) && named() === chapter, "the page between two chapters keeps the name the row shows");
  assert.ok(heard.size > 3 && new Set(heard.values()).size === heard.size && [...heard.values()].every((t) => t.length > 20), "each state has its own words");
  const box = page.doc.createElement("div"); box.className = "cw3"; box.innerHTML = '<div class="cw3-view"></div><div class="cw3-meter"></div><div class="cw3-chips"></div>';
  page.$("#cw-stage").parentNode.insertBefore(box, page.$("#cw-stage"));
  const order = (q) => Number(look.computed(page.$(".cw " + q), "order") || 0);
  const fig = page.$("#panel-window .cw"), first = (n) => page.$$("#panel-window .cw > *").indexOf(n);
  assert.ok(first(page.$("#cw-cap").closest("figcaption")) === 0 && first(box) > 0 && first(page.$("#cw-stage")) > 0);
  for (const width of [390, 1280]) for (const mounted of [true, false]) {      // window3d.js marks the figure when it draws; the words don't move then
    fig.toggleAttribute("data-3d", mounted);
    const at = styles(page, { width });
    for (const n of page.$$("#panel-window .cw > *")) assert.ok(!Number(at.computed(n, "order")), `${width}, 3D ${mounted}: ${n.className}`);
    assert.ok(at.shows(page.$("#cw-cap")) && !["absolute", "fixed"].includes(at.computed(page.$("#cw-cap").closest("figcaption"), "position")));
  }
  assert.ok(page.$(".lesson-row").hasAttribute("data-long"), "its long words get the row that wraps at large text");
  for (const a of ["data-on", "data-evicted"]) page.$(".slice").setAttribute(a, "");
  assert.equal(Number(styles(page).computed(page.$(".slice"), "opacity") || 1), 1, "a slice that left is struck through, not faded");
  assert.ok(!styles(page).shows(page.$("#cw-follow")), "the board's own heading names the chapter");
  const code = readRepo("next/window3d.js");
  assert.match(code, /const css = \(n, f\) => getComputedStyle\(fig\)\.getPropertyValue/, "its colours are the board's, not the page's");
  assert.match(code, /C\.dark = !!opts\.dark \|\| /, "and it stands on dark ground when the page that mounts it says so");
  assert.doesNotMatch(code, /lesson-board/, "which it does not look up itself");
  assert.equal(page.asked.window.dark, true, "as a lesson with a board does, in both themes");
  const wide = styles(page), size = (q, want) => { const v = wide.computed(page.$(q), "height"), m = want.exec(v); assert.ok(m, q + ": " + v); return m.slice(1).map(Number); };
  const [low, less, high] = size(".cw3-view", /^clamp\((\d+)px, 100dvh - (\d+)px, (\d+)px\)$/), at3d = (h) => Math.max(low, Math.min(h - less, high));
  assert.deepEqual([720, 768, 900].map(at3d), [168, 216, 340], "3D is as tall as the window leaves room for");
  const [units, rem, off, by] = size("#cw-stage", /^calc\((\d+) \* clamp\(([\d.]+)rem, \(100dvh - (\d+)px\) \/ (\d+), 1px\)\)$/), flat = (h) => Math.round(units * Math.max(rem * 16, Math.min((h - off) / by, 1)));
  assert.deepEqual([720, 768, 900].map(flat), [289, 300, 410], "and so is the flat figure");
});

test("AC-LESSON-BOARD: near a chapter's end Day 1's words stop at the top bar, over the picture they are about, and go back after", async () => {
  const page = await open("w01d1"), said = page.$("#panel-window .cw figcaption"), panel = page.$("#panel-window");
  let up = 0, position = "sticky", at = 0;
  const box = (top, height) => ({ top, bottom: top + height, height, left: 0, right: 0, width: 400 }), down = () => Number((/translateY\((\d+)px\)/.exec(said.style.transform || "") || [0, 0])[1]);
  page.window.getComputedStyle = () => ({ position, top: "68px", getPropertyValue: () => "" });
  Object.defineProperty(panel, "scrollTop", { configurable: true, get: () => at, set: (v) => { at = v; } });
  said.getBoundingClientRect = () => box(180 - up + down(), 70); page.$("#panel-window .cw").getBoundingClientRect = () => box(180 - up, 400);
  const pushed = (y) => { up = y; page.window.__on.scroll.forEach((run) => run()); return said.getBoundingClientRect().top; };
  assert.deepEqual([0, 100, 150, 300].map(pushed), [180, 80, 60, 60], "they stop just under the bar");
  assert.equal(pushed(500), 10, "and leave with the picture's own end");
  assert.equal(pushed(0), 180);
  at = 30; assert.equal(pushed(300), -120, "a panel scrolled by hand is left alone");
  at = 0; position = "fixed"; assert.equal(pushed(300), -120, "so is a phone's sheet");
  const look = styles(page);
  assert.equal(look.computed(said, "background"), look.computed(page.$("#wb"), "background"), "on solid ground");
});

test("AC-LESSON-TOP: on a Week 1 start page only Next is solid; Weeks 2 to 5 are as they were, one rule away", async () => {
  for (const day of DAYS) for (const colorScheme of ["light", "dark"]) {
    const page = await open(day), look = styles(page, { colorScheme, width: 1440 }), play = page.$("#start .dv-play"), solid = look.computed(page.$("#start .btn-primary"), "background");
    assert.ok(play && look.shows(page.$("#start .btn-primary")), day);
    const ink = look.computed(play, "color");
    // Week 1 keeps its play quiet by the rule; a day still waiting for its video shows a placeholder, never a solid button
    const quiet = WEEK1.includes(day) || !page.$("#start [data-dv-open]");
    assert.equal(look.computed(play, "background") !== solid, quiet, `${day} ${colorScheme}`);
    if (quiet) assert.ok(contrast(hexRgb(ink), hexRgb(look.computed(play, "background"))) >= 4.5, `${day} ${colorScheme}: the quiet play reads`);
  }
  assert.equal((readRepo("next/lesson-board.css").match(/data-quiet-play\]/g) || []).length, 2, "the rule, and its comment");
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

// On a laptop the strip of chapters already names the chapter on screen, so the board carries that name for a screen
// reader only, as the panel's own name; a phone has no strip in view, so its bar still says it.
test("AC-LESSON-TOP: the board and the phone bar name the chapter you are on, as the row does, in both reading modes", async () => {
  for (const day of DAYS) for (const width of [1280, 390]) {
    const page = await open(day, { width }), look = styles(page, { width }), bar = page.$("#peek-cap"), panel = page.$("#panel-window");
    const said = () => (width < 1024 ? words(bar) : panel.getAttribute("aria-label").replace(/^This step, drawn: /, ""));
    const name = (id) => { const i = [...page.chapters, "board", "finish"].indexOf(id); return `${i + 1}. ${id === "board" ? "Full flow" : words(page.$(`#${id} .step-h`))}`; };
    assert.ok(!page.$("#board-at"), `${day} ${width}: no chapter line over the board`);
    for (const id of [...page.chapters, "board", "finish"]) {
      await page.go(id);
      assert.equal(said(), name(id), `${day} ${width}`);
      if (width < 1024) assert.ok(look.shows(bar), `${day} ${width} ${id}: in view`);
      if (width < 1024) assert.equal(words(page.$("#peek-tab")), page.chapters.includes(id) ? "Diagram" : "What’s left today", `${day} ${id}: the bar says what it opens`);
    }
    for (const t of page.$$("#steps > .step.try")) { await page.go(t.id); const all = page.$$("#steps > .step"), own = all.slice(0, all.indexOf(t)).filter((s) => page.chapters.includes(s.id)).pop().id; assert.ok(!/-try$/.test(t.id) || t.id === own + "-try"); assert.equal(said(), name(own), "practice belongs to its chapter"); }
    if (width < 1024) assert.equal(look.computed(bar, "white-space"), "normal", "a long name wraps, never cut");
    await page.go("start");
    await page.onePage();
    for (const id of [...page.chapters, "board", "finish"]) { await page.readTo(page.$("#" + id)); assert.equal(said(), name(id), `${day} ${width} one page`); }
    assert.equal(!page.$("#project"), ONE_VIEW.includes(day), "Weeks 1 and 2 have no project page");
    if (page.$("#project")) { await page.readTo(page.$("#project")); assert.equal(said(), "Now on your project"); }
    assert.notEqual(look.computed(page.$(".lesson-row"), "position"), "sticky", "the row scrolls away");
  }
});

each("AC-LESSON-TOP: the minutes are the source's own, and the builder stops when a day has none", (one) => {
  for (const day of DAYS) {
    const said = /~(\d+)\s*min required/.exec(readRepo(source(day)))[1];
    assert.match(words(new Document(readRepo(`next/${day}.html`)).querySelector(".lede-line")), new RegExp(`About ${said} minutes of required work$`), day);
  }
  if (one === "w01d1") {      // its own builder writes its files, so only the stop is tried here, with every write turned off
    const stop = spawnSync(process.execPath, ["-e", `
      const fs = require("fs"), read = fs.readFileSync;
      fs.writeFileSync = () => {};
      fs.readFileSync = (f, ...o) => { const s = read(f, ...o); return /weeks.w01.d1\\.html$/.test(String(f)) ? String(s).replace(/~\\d+\\s*min required/g, "") : s; };
      require("./next/tools/build-w01d1.cjs");`], { cwd: ROOT, encoding: "utf8" });
    assert.notEqual(stop.status, 0);
    assert.match(stop.stderr, /weeks\/w01\/d1\.html: gives no reading time, required time or word count/);
    return;
  }
  const build = (from, to) => spawnSync(process.execPath, ["-e", `
    const fs = require("fs"), read = fs.readFileSync;
    fs.readFileSync = (f, ...o) => { const s = read(f, ...o); return String(f).endsWith("${source(one)}") ? String(s).replace(${from}, ${JSON.stringify(to)}) : s; };
    process.argv = [process.argv[0], "x", "${one}"];
    process.stdout.write(require("./next/tools/build-lessons.cjs").outputs["next/${one}.html"].match(/<p class="lede-line">.*<.p>/)[0]);`], { cwd: ROOT, encoding: "utf8" });
  const none = build("/~\\d+\\s*min (read|required)/g", "");
  assert.notEqual(none.status, 0);
  assert.match(none.stderr, new RegExp(source(one).replace(".", "\\.") + ": gives no minutes for the day"));
  assert.match(build("/~\\d+\\s*min (read|required)/g", "~55 min required").stdout, /About <span class="num">55<\/span> minutes of required work/, "required work is called that, as Home does");
});

each("AC-LESSON-TOP: the row, its chapters and the way to the next day show at every width; without scripts every chapter has its name", async (day) => {
  const page = await open(day);
  await page.go("finish");
  for (const width of [1920, 1280, 768, 390, 320]) {
    const look = styles(page, { width });
    for (const q of [".lesson-row", "#row-more summary", "#finish .next"]) assert.ok(look.shows(page.$(q)), `${width} ${q}`);
    assert.ok(page.$$("#stepper .step-a").every((a) => look.shows(a)), `${width} chapters`);
    /* The menu opens leftward from its own right edge, so it has to end the row: a day whose row has no video button
       (next/tools/media.json names none) would otherwise start the row with it, and on a phone the menu would
       open off the left of the window, drawn and unreadable, with nothing cut to show for it. */
    assert.equal(look.computed(page.$("#row-more"), "margin-left"), "auto", `${width}: the menu ends the row`);
    assert.equal(look.computed(page.$("#row-more .row-pop"), "right"), "0", `${width}: and opens from its right edge`);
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
    const folds = page.$$("#row-more, .flow-how, .finish-notes"), notes = MAPS.includes(day) || day === "w02d5";      // Week 1 and the first four of Week 2 have no notes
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
      // Week 1 Day 1's one check here is a written answer, not a choice: a .q, but never a fieldset
      assert.ok(page.$$("#finish > .checks " + (day === "w01d1" ? ".q[id]" : "fieldset.q")).length > 0, day + ": the checks this page has are on it");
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
    const certs = week < 3 ? 0 : 5;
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

eachOf(["w01d4", "w02d3", "w03d3", "w04d3"])("AC-LESSON-BOARD: code wraps under its own indent and the wrap is never in the text", async (day) => {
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
  const kept = async (day, use, files) => { const page = await open(day, { files }); await page.go(page.chapters[0]); await use(page); await page.wait(4000); return page; };
  // The same day built off this layout, so only the layout differs. Day 1 has its own builder and no off-layout build,
  // so it is measured against a Week 5 day built off it.
  const off = one === "w01d1" ? "w05d2" : one;
  const page = await kept(one, async (p) => {
    for (const q of [...(MAPS.includes(one) ? ['#board-seg [data-view="lanes"]'] : []), '#board-seg [data-view="trace"]', "#mode-switch", "#mode-switch"]) p.$(q).click();
    for (const k of ["2", "1", "3"]) p.press(k);
    await p.go("board"); await p.wait(400);
    p.$('[data-play="1"]').click(); p.$$("#flow-pick button")[1].click();
    await p.go("finish");
  });
  const old = await kept(off, async (p) => {
    p.$("#mode-switch").click(); p.$("#mode-switch").click();
    await p.go("board"); await p.wait(400);
    p.$('[data-play="1"]').click(); await p.go("finish");
  }, offLayout(off));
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

test("AC-LESSON-OTHERS: every numbered day is on this layout, and a page built without the option loads none of it and keeps its own parts", () => {
  assert.deepEqual(OTHERS, [], "no numbered day is left off this layout");
  for (const day of [1, 2, 3, 4, 5].map((d) => `w05d${d}`)) {
    const built = offLayout(day), s = built[`${day}.html`];
    assert.doesNotMatch(s, /lesson-board|board-seg|row-more|lesson-row|flow-how|deliv-now/, day);
    for (const id of ["wb-tabs", "tab-window", "tab-board", "tab-notes", "follow", "mode-bar"]) assert.ok(s.includes(`id="${id}"`), `${day} keeps #${id}`);
    assert.match(s, /<p class="lede-where">/, day);
    assert.doesNotMatch(built[`${day}-data.js`], /"layout"/, day);
  }
  for (const day of DAYS) assert.match(readRepo(`next/${day}.html`), /href="lesson-board\.css"[\s\S]*<body class="lesson-board"[\s\S]*src="lesson-board\.js"/);
});

test("AC-LESSON-OTHERS: a page off this layout runs the shared script on its own tabs, with today's names", async () => {
  const page = await open("w05d2", { files: offLayout("w05d2") });
  assert.deepEqual(page.$$('#wb-tabs [role="tab"]').map(words), ["Visualizer", "Flow", "Progress"]);
  await page.go(page.chapters[0]);
  assert.equal(page.$("#tab-window").getAttribute("aria-selected"), "true");
  await page.go("finish");
  assert.equal(page.$("#tab-notes").getAttribute("aria-selected"), "true");
  assert.equal(words(page.$("#panel-notes h2")), "Progress");
  assert.equal(page.$("#project").getAttribute("data-zone"), "window", "Weeks 3 to 5 end on the learner's own project, a page of its own off this layout");
  const kit = await open("w01d2"), own = kit.$("#steps > .step.try").id;      // no day on this layout has a practice now
  await kit.go(own);
  assert.equal(kit.on(), own, "a practice stays a page of its own");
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
  require("../next/viz/w5/w5-viz-detail.js").addTo(detail);
  for (const day of MAPS) viz(day).scenes.forEach((scene, i) => {
    const key = weekOf(day) === 3 ? dayOf(day) : `w${weekOf(day)}d${dayOf(day)}`;      // Week 3 keys its days by number, later weeks by name
    const about = (detail.DAYS[key].chapters[i].focus || []).map((f) => f.id);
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
  assert.deepEqual(DAYS.filter((d) => /cohort-note/.test(readRepo(`next/${d}.html`))).sort(),
    [3, 4].flatMap((w) => [1, 2, 3, 4, 5].map((d) => `w0${w}d${d}`)).concat(["w05d1", "w05d2", "w05d3"]), "Weeks 3 and 4 and the first three days of Week 5 carry a group note; no other day does");
  for (const day of DAYS) {
    const page = await open(day), note = page.$(".cohort-note"), look = () => styles(page, { width: 390 });
    if (!note) { assert.ok(!page.$(".row-note"), day + ": no such note, and no link to one"); continue; }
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

for (const day of ONE_VIEW.filter((d) => d !== "w01d4")) test(`AC-LESSON-KEEP: a matching question still takes a match and saves it (${day})`, async () => {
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
  const given = async (day, files) => { const page = await open(day, { files }); await page.go("board"); await page.wait(400); return [page.asked[0].tidyLabels, page.asked[0].wholeBoard]; };
  for (const day of ["w01d1", "w01d2", "w02d1", "w03d1", "w04d3", "w05d2"]) assert.deepEqual(await given(day), [true, true], day);
  assert.deepEqual(await given("w05d2", offLayout("w05d2")), [false, false], "the same day built off this layout asks for neither");
  const asks = fs.readdirSync(path.join(ROOT, "next")).filter((f) => f.endsWith(".js") && /wholeBoard/.test(readRepo("next/" + f)));
  assert.deepEqual(asks, ["lesson.js"]);
});

test("Core 30 and no JavaScript: the whole day reads in order in the page itself", () => {
  for (const day of DAYS) {
    const doc = new Document(readRepo(`next/${day}.html`)), steps = doc.querySelectorAll("#steps > .step");
    assert.ok(steps.length > 5 && steps.every((s) => !s.hidden && words(s).length > 40), day);
    assert.ok(doc.querySelectorAll("#finish .goal-list li").length && doc.querySelectorAll("#finish .deliv li").length, day + ": goals and deliverable");
    assert.equal(doc.querySelectorAll("#finish .deliv").length, 1, day + ": the deliverable is there once");
    const dv = doc.querySelector(".row-video");      // a day still waiting for its video has no button in the row at all
    assert.ok(!dv || dv.classList === undefined || /js-only/.test(dv.className), day + ": no dead video button");
  }
});

test("AC-LESSON-BOARD: the board's width stops at a share of the window, so large text never puts it over the lesson", () => {
  const widths = [...readRepo("next/lesson-board.css").matchAll(/--wb-w:\s*([^;]+);/g)].map((m) => m[1]);
  assert.ok(widths.length >= 2);
  for (const w of widths) assert.match(w, /^min\([\d.]+rem, (?:[1-4]?\d)vw\)$/);
});
