"use strict";
// Week 2 retrieval widgets (next/viz/rag.js): each one has to show a real trade-off, when to pick each option,
// and what goes wrong. Runs the widget code against a small stand-in for the page and reads what it renders.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const SRC = fs.readFileSync(path.join(root, "next", "viz", "rag.js"), "utf8");
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// A stand-in element: enough of the DOM for rag.js (innerHTML, querySelector by class, data-*, value, events).
class El {
  constructor(attrs = {}) {
    this.dataset = attrs.dataset || {};
    this.value = attrs.value;
    this.attrs = attrs.raw || {};
    this._html = ""; this._kids = new Map(); this.handlers = {};
    this.textContent = ""; this.disabled = false; this.hidden = false;
    const cls = new Set((attrs.cls || "").split(/\s+/).filter(Boolean));
    this.classList = { add: (...c) => c.forEach((x) => cls.add(x)), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) };
  }
  set innerHTML(h) { this._html = h; this._kids.clear(); }
  get innerHTML() { return this._html; }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); }
  fire(ev) { (this.handlers[ev] || []).forEach((f) => f({ target: this, preventDefault() {} })); }
  appendChild() {}
  querySelectorAll(sel) {
    if (this._kids.has(sel)) return this._kids.get(sel);
    const m = sel.match(/^\.([\w-]+)(?:\[([\w-]+)\])?$/);
    if (!m) throw new Error("selector not supported: " + sel);
    const [, want, needAttr] = m;
    const out = [];
    const re = /<(\w+)((?:[^>"]|"[^"]*")*)>/g; let t;
    while ((t = re.exec(this._html))) {
      const raw = {}; t[2].replace(/([\w-]+)="([^"]*)"/g, (_, k, v) => { raw[k] = unesc(v); });
      if (!(raw.class || "").split(/\s+/).includes(want)) continue;
      if (needAttr && !(needAttr in raw)) continue;
      const dataset = {}; Object.keys(raw).filter((k) => k.startsWith("data-")).forEach((k) => {
        dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = raw[k]; });
      let value = raw.value;
      if (t[1] === "select") { const o = this._html.slice(re.lastIndex).match(/<option>([^<]*)<\/option>/); value = o ? unesc(o[1]) : ""; }
      out.push(new El({ dataset, value, cls: raw.class, raw }));
    }
    this._kids.set(sel, out);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

// Runs rag.js with one widget element of the given class and data-* settings; returns that element.
function mount(cls, dataset = {}) {
  const el = new El({ cls, dataset });
  const document = {
    readyState: "complete",
    querySelectorAll: (sel) => (sel.split(",").map((s) => s.trim()).includes("." + cls) ? [el] : []),
    addEventListener() {},
    createElement: () => new El(),
  };
  vm.runInNewContext(SRC, { document, Math, Array, Object, String, Number });
  return el;
}
// the visible words: tags removed until none are left (assertions match plain words, so entities stay as they are)
const text = (h) => { let s = h, prev; do { prev = s; s = s.replace(/<[^>]*>/g, ""); } while (s !== prev); return s; };
const drag = (input, v) => { input.value = String(v); input.fire("input"); };

test("dimension dial shows absolute storage that changes with corpus size, not 100% and 100%", () => {
  const el = mount("ix-dims");
  const out = el.querySelector(".dz-out"), dial = el.querySelector(".dz");
  assert.match(text(out.innerHTML), /4\.1 GB/, "1M chunks at 1024 dims = 1e6 × 1024 × 4 bytes");
  assert.doesNotMatch(out.innerHTML, /storage<\/span>[\s\S]*?100%/, "storage is no longer a percent of 1024");
  drag(dial, 2);
  assert.match(text(el.querySelector(".dz-out").innerHTML), /1\.0 GB/);
  assert.match(text(el.querySelector(".dz-out").innerHTML), /97%/);
  assert.match(text(el.querySelector(".dz-out").innerHTML), /re-embedding all 1M chunks/, "names the pain of changing size later");
  const tabs = el.querySelectorAll(".rag-tab[data-n]");
  tabs[0].fire("click");
  assert.match(text(el.querySelector(".dz-out").innerHTML), /102 MB[\s\S]*Not worth it at this scale/, "small corpus: shrinking is not worth it");
  tabs[2].fire("click");
  assert.match(text(el.querySelector(".dz-out").innerHTML), /10 GB[\s\S]*saves 31 GB/, "large corpus: shrinking changes the bill");
});

test("shorter vectors: the right match loses its margin, then a wrong phrase ties or wins", () => {
  const el = mount("ix-sim", { mode: "dims" });
  assert.match(text(el.querySelector(".sim-out").innerHTML), /Clear margin/);
  drag(el.querySelector(".dm"), 4);
  assert.match(text(el.querySelector(".sim-out").innerHTML), /Thin margin/);
  drag(el.querySelector(".dm"), 2);
  assert.match(text(el.querySelector(".sim-out").innerHTML), /Cut too far/);
  assert.equal(mount("ix-sim", { mode: "metric" }).innerHTML.includes("L2"), false, "the metric view is gone");
});

for (const [scenario, exact, para] of [["apikey", [2, 1, 1], [1, 4, 1]], ["partno", [5, 1, 1], [1, 3, 1]]]) {
  test(`hybrid (${scenario}): each single search fails one query, hybrid gets both`, () => {
    const el = mount("ix-retrieve", { scenario, mode: "hybrid" });
    const note = text(el.querySelector(".rt-body").innerHTML);
    assert.match(note, new RegExp(`exact-words query: dense #${exact[0]}, BM25 #${exact[1]}, hybrid #${exact[2]}`));
    assert.match(note, new RegExp(`reworded query: dense #${para[0]}, BM25 #${para[1]}, hybrid #${para[2]}`));
    assert.doesNotMatch(note, /Neither alone/, "the old claim was false: BM25 alone ranked the answer first");
    el.querySelectorAll(".rag-tab[data-q]")[1].fire("click");
    assert.match(text(el.querySelector(".rt-body").innerHTML), /BM25 drops it and dense wins/);
  });
}

for (const [scenario, from, to] of [["apikey", "0.45", "0.90"], ["partno", "0.40", "0.55"]]) {
  test(`blend slider (${scenario}): a band of α serves both queries; outside it one breaks`, () => {
    const el = mount("ix-retrieve", { scenario, mode: "alpha" });
    const body = el.querySelector(".rt-body");
    assert.match(text(body.innerHTML), new RegExp(`α from ${from} to ${to}`));
    const al = body.querySelector(".al");
    drag(al, 0);
    assert.match(body.querySelector(".al-hint").innerHTML, /class="bad"/, "all-sparse breaks the reworded query");
    drag(al, +from * 100);
    assert.doesNotMatch(body.querySelector(".al-hint").innerHTML, /class="bad"/);
  });
}

test("re-rank: lifts the answer from #4 when the shortlist holds it, and can't when it doesn't", () => {
  const el = mount("ix-retrieve", { scenario: "apikey", mode: "rerank" });
  const body = el.querySelector(".rt-body");
  const out = () => text(body.querySelector(".rr-out").innerHTML);
  assert.match(out(), /Lifted[\s\S]*entered at #4[\s\S]*to #1/);
  assert.match(out(), /6 cross-encoder passes/);
  body.querySelectorAll(".rag-tab[data-k]")[0].fire("click");
  assert.match(out(), /Cut before re-ranking[\s\S]*No re-ranker can fix a recall miss/);
});

test("chunking starts on Fixed with Fixed shown, always warns on a split fact, and counts overlap cost", () => {
  const el = mount("ix-chunk");
  const fixed = el.querySelectorAll(".rag-tab")[0];
  assert.equal(fixed.attrs["aria-pressed"], "true", "the pressed tab is the one that runs");
  for (let size = 60; size <= 300; size += 10) {
    drag(el.querySelector(".cz"), size);
    assert.notEqual(text(el.querySelector(".cz-note").innerHTML).trim(), "", `no blank note at size ${size}`);
  }
  drag(el.querySelector(".cz"), 160);
  assert.match(text(el.querySelector(".cz-note").innerHTML), /Split fact/);
  drag(el.querySelector(".ov"), 80);
  assert.match(text(el.querySelector(".cz-note").innerHTML), /Recovered[\s\S]*characters twice/);
  el.querySelectorAll(".rag-tab")[1].fire("click");
  drag(el.querySelector(".ov"), 0);
  assert.match(text(el.querySelector(".cz-note").innerHTML), /Intact/);
});

test("Week 2 pages: the metric widget is gone and the practice lines match the widgets", () => {
  const d2 = fs.readFileSync(path.join(root, "next", "w02d2.html"), "utf8");
  const d3 = fs.readFileSync(path.join(root, "next", "w02d3.html"), "utf8");
  assert.doesNotMatch(d2, /data-mode="metric"/);
  assert.match(d2, /class="ix-dims"/);
  assert.match(d2, /Pick a corpus size, then drag the dial/);
  assert.match(d3, /switch between the exact and reworded queries/);
});
