"use strict";
// Week 5's visualizer, as the Week 5 day pages load it: the same player and views as Week 3 (next/viz/w3/), with Week 5's
// own day maps (next/viz/w5/w05dN-viz.js) and detail lines (next/viz/w5/w5-viz-detail.js, added to Week 3's detail
// under the keys w5d1 to w5d5). Each test reads the script tags of next/w05d1.html to next/w05d5.html (built by
// next/tools/build-lessons.cjs, w3viz: true) and runs those files, in that order, against a small fake DOM (no browser
// here), the way lesson.js mounts it (FDEViz.stepDiagram). Same checks as tests/w03-visualizer.test.cjs (stage order,
// the toggle, the storage fallback, holds in both views, content rules), plus: each chapter's detail lines up with its
// map, and every id a line names has a short description. It cannot check the look.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const NEXT = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const KEY = "fde_viz_view";
const DAYS = [1, 2, 3, 4, 5];
const W3_JS = ["viz-motion.js", "viz-opt-detail.js", "viz-opt-core.js", "viz-opt-a.js", "viz-opt-b.js", "w3-viz.js"];
const W3_CSS = ["viz-opt-core.css", "viz-opt-a.css", "viz-opt-b.css"];

// The day page's own visualizer scripts, in the page's order: the step diagram it stands in for, then viz/w3/*.
// The branching view stands over the player for chapters that open one hop at a time; W5VIZ-8 and 9 cover it, and the
// player tests leave it out, so they reach every chapter's plain map.
const HOPS_JS = "viz/w5/w5-hops.js";
const KEYOF = (d) => "w5d" + d;
function pageScripts(d) {
  const html = read(`w05d${d}.html`), out = [], re = /<script src="(viz\/(?:stepdiagram\.js|w[35]\/[\w.-]+\.js))"><\/script>/g;
  let m; while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

/* ---------- a tiny fake DOM, enough for the visualizer's drawing code (from the draft's DOM smoke) ---------- */
const VOID = new Set(["input", "br", "img", "meta", "link", "path", "line"]);
class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.attrs = {}; this.kids = []; this.parentNode = null; this.listeners = {}; this._text = ""; this.value = "";
    this.style = { setProperty(k, v) { this[k] = v; } }; const self = this;
    this.classList = { add(c) { const s = new Set((self.attrs.class || "").split(/\s+/).filter(Boolean)); s.add(c); self.attrs.class = [...s].join(" "); } };
  }
  get children() { return this.kids.filter((k) => k.tagName !== "#TEXT"); }
  get firstChild() { return this.kids[0] || null; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === "value" && this.tagName === "INPUT") this.value = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  toggleAttribute(k, on) { if (on === undefined) on = !(k in this.attrs); if (on) this.attrs[k] = ""; else delete this.attrs[k]; return on; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter((x) => x !== f); }
  fire(t, ev) { ev = Object.assign({ type: t, preventDefault() {} }, ev || {}); (this.listeners[t] || []).forEach((f) => f(ev)); return ev; }
  get className() { return this.attrs.class || ""; }
  set className(v) { this.attrs.class = String(v); }
  get textContent() { return this._text + this.kids.map((c) => c.textContent).join(""); }
  set textContent(v) { this.kids = []; this._text = String(v); }
  set innerHTML(h) { this.kids = []; this._text = ""; parse(h, this); }
  appendChild(e) { e.remove(); e.parentNode = this; this.kids.push(e); return e; }
  remove() { if (this.parentNode) this.parentNode.kids = this.parentNode.kids.filter((k) => k !== this); this.parentNode = null; }
  prepend(e) { e.remove(); e.parentNode = this; this.kids.unshift(e); }
  matches(sel) { return sel.split(",").some((s) => matchOne(this, s.trim())); }
  all() { const out = []; const walk = (e) => e.kids.forEach((c) => { out.push(c); walk(c); }); walk(this); return out; }
  querySelectorAll(sel) { return this.all().filter((e) => e.tagName !== "#TEXT" && e.matches(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest() { return null; }
  get hidden() { return "hidden" in this.attrs; }
  set hidden(v) { if (v) this.attrs.hidden = ""; else delete this.attrs.hidden; }
  get checked() { return this._checked !== undefined ? this._checked : "checked" in this.attrs; }
  set checked(v) { this._checked = !!v; }
  get offsetWidth() { return 0; }
  get offsetHeight() { return 0; }
  scrollTo(o) { this.scrollLeft = o.left; }
  animate() { return { cancel() {} }; }
}
function simple(e, s) {
  const m = /^([a-z]*)((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/i.exec(s); if (!m) throw new Error("selector " + s);
  if (m[1] && e.tagName !== m[1].toUpperCase()) return false;
  const cls = (e.attrs.class || "").split(/\s+/);
  for (const c of m[2].split(".").filter(Boolean)) if (!cls.includes(c)) return false;
  for (const a of (m[3].match(/\[[^\]]+\]/g) || [])) { const [, k, v] = /^\[([\w-]+)(?:="(.*)")?\]$/.exec(a); if (!(k in e.attrs)) return false; if (v !== undefined && e.attrs[k] !== v) return false; }
  return true;
}
function matchOne(e, sel) {
  const parts = sel.split(/\s+/); if (!simple(e, parts[parts.length - 1])) return false;
  let i = parts.length - 2, p = e.parentNode;
  while (i >= 0 && p) { if (simple(p, parts[i])) i--; p = p.parentNode; }
  return i < 0;
}
const unent = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function parse(h, root) {
  const re = /<\/?([a-z0-9]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gi; let m, cur = root;
  while ((m = re.exec(h))) {
    if (m[3]) { const t = new El("#text"); t._text = unent(m[3]); t.parentNode = cur; cur.kids.push(t); continue; }
    if (m[0][1] === "/") { cur = cur.parentNode; continue; }
    const e = new El(m[1]); e.parentNode = cur; cur.kids.push(e);
    (m[2].match(/[\w:-]+(?:="[^"]*")?/g) || []).forEach((a) => { const i = a.indexOf("="); e.setAttribute(i < 0 ? a : a.slice(0, i), i < 0 ? "" : unent(a.slice(i + 2, -1))); });
    if (!VOID.has(m[1].toLowerCase()) && !/\/>$/.test(m[0])) cur = e;
  }
}

function memStore(init) { const m = new Map(init == null ? [] : [[KEY, init]]); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }; }

// One fresh window and page, as a day page is: the page's own scripts, in its order, then lesson.js's mount call.
function page(d, reduce, storage) {
  let now = 0, frames = [], ioCb = null;
  const doc = new El("#document"); doc.hidden = false; doc.activeElement = null;
  doc.createElement = (t) => new El(t);
  doc.dispatchEvent = (ev) => doc.fire(ev.type, { detail: ev.detail });
  const win = {
    matchMedia: () => ({ matches: reduce, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: (f) => { frames.push(f); return frames.length; }, cancelAnimationFrame: () => { frames = []; },
    IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} disconnect() {} },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } },
  };
  if (storage === "throws") Object.defineProperty(win, "localStorage", { get() { throw new Error("blocked"); } });
  else if (storage) win.localStorage = storage;
  win.window = win; win.document = doc; win.self = win;
  const ctx = vm.createContext(win);
  for (const src of pageScripts(d).filter((f) => f !== HOPS_JS)) vm.runInContext(read(src), ctx, { filename: src });
  const host = new El("div"), inst = win.FDEViz.stepDiagram(host, []), q = (s) => host.querySelector(s);
  const pump = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) { const f2 = frames; frames = []; now += 1000 / 60; f2.forEach((f) => f(now)); } };
  const radio = (k) => host.querySelectorAll(".vo-view input").find((x) => x.getAttribute("value") === k);
  const toggle = (k) => { const r = radio(k); host.querySelectorAll(".vo-view input").forEach((x) => { x.checked = x === r; }); r.fire("change"); };
  const pane = (k) => host.querySelector(`.vo-v[data-view="${k}"]`);
  return { win, host, inst, q, pump, toggle, pane, radio, frames: () => frames.length, io: (on) => ioCb([{ isIntersecting: on }]), V: win.W3VIZ, DT: win.W3VIZ_DETAIL, VM: win.VizMotion, VO: win.VizOpt };
}

test("W5VIZ-1: each Week 5 page loads the Week 3 visualizer with its own map and detail, through the build", () => {
  const W5_ORDER = (d) => ["viz/stepdiagram.js", `viz/w5/w05d${d}-viz.js`, "viz/w3/viz-motion.js", "viz/w3/viz-opt-detail.js", "viz/w5/w5-viz-detail.js",
    "viz/w3/viz-opt-core.js", "viz/w3/viz-opt-a.js", "viz/w3/viz-opt-b.js", "viz/w3/w3-viz.js", HOPS_JS];
  for (const d of DAYS) {
    const html = read(`w05d${d}.html`);
    assert.match(html, /Generated by next\/tools\/build-lessons\.cjs/, "built, not hand-edited");
    assert.deepEqual(pageScripts(d), W5_ORDER(d), `w05d${d} scripts`);
    const at = (s) => html.indexOf(s);
    assert.ok(at('src="viz/w3/w3-viz.js"') < at('src="lesson.js?v=2"'), "mounted before lesson.js asks for the diagram");
    const css = W3_CSS.map((f) => at(`<link rel="stylesheet" href="viz/w3/${f}">`));
    assert.ok(css.every((x, i) => x > 0 && (!i || x > css[i - 1])) && css[2] < at('href="viz/stepdiagram.css"'), `w05d${d} stylesheets`);
    assert.doesNotMatch(html, /figkit|viz\/figs\//, "no figure kit on the page");
    assert.doesNotMatch(read(`w05d${d}-data.js`), /"fig":/, "no figure id, so lesson.js uses FDEViz.stepDiagram");
    assert.ok(fs.existsSync(path.join(NEXT, "viz", "w5", `w05d${d}-viz.js`)), `w05d${d}-viz.js`);
  }
  assert.ok(fs.existsSync(path.join(NEXT, "viz", "w5", "w5-viz-detail.js")));
  const build = fs.readFileSync(path.join(NEXT, "tools", "build-lessons.cjs"), "utf8");
  for (const d of DAYS) assert.match(build, new RegExp(`w05d${d}: Object\\.assign\\(\\{[^\\n]*\\n\\s*w3viz: true,`), `w05d${d} turns it on in DAYS`);
});

test("W5VIZ-2: stage order: every chapter plays its stages in order, each at least 1.2 s, in both views, full and reduced motion", () => {
  for (const view of ["trace", "lanes"]) for (const d of DAYS) {
    const pg = page(d, false, memStore(view)), { inst, q, pump, VM, VO, V } = pg;
    assert.equal(inst.view, view, `d${d} opens on the stored ${view}`);
    assert.equal(pg.pane(view).hidden, false);
    assert.equal(pg.pane(view === "trace" ? "lanes" : "trace").hidden, true);
    assert.equal(V.scenes.length, (read(`w05d${d}.html`).match(/class="step core"/g) || []).length, `d${d} has one scene per chapter, the project last`);
    for (let s = 0; s < V.scenes.length; s++) {
      const name = `${view} d${d} ch${s + 1}`;
      inst.set(0, s);
      const P = inst.plan;
      for (const reduce of [false, true]) assert.equal(JSON.stringify(VM.checkPlan(P, { reduce, pace: VO.PACES.view }).errors), "[]", `${name}${reduce ? " reduced" : ""}: plan checks`);
      // the views' pace keeps v15's reading order: same kinds, parts and captions
      const shape = (p) => p.stages.map((x) => `${x.kind}:${x.node || ""}:${x.cap}`).join("|");
      assert.equal(shape(VO.plan(V, s, { pace: VO.PACES.view })), shape(VO.plan(V, s, {})), `${name}: stage order differs from v15`);
      const seen = [], at = [];
      let capWrong = 0;
      for (let i = 0; i < 60 * 60 && (pg.frames() || i === 0); i++) {
        pump(1 / 60);
        if (seen[seen.length - 1] !== inst.stage) { seen.push(inst.stage); at.push(inst.t); }
        const want = VM.captionStage(P, inst.t);
        if (q(".vo-now").textContent !== (want >= 0 ? P.stages[want].cap : "")) capWrong++;
      }
      assert.equal(capWrong, 0, `${name}: caption ahead of or behind its stage`);
      assert.equal(seen.filter((k) => k >= 0).join(), Array.from(P.stages, (_, i) => i).join(), `${name}: stages in order`);
      for (let i = 1; i + 1 < seen.length; i++) if (seen[i] >= 0) assert.ok(at[i + 1] - at[i] >= 1.2 - 1 / 60 - 1e-9, `${name}: stage ${seen[i]} on screen ${(at[i + 1] - at[i]).toFixed(2)} s`);
      assert.equal(q(".vo-play").textContent, "Replay", `${name}: ends on Replay`);
      if (view === "lanes") {
        const drawn = pg.pane("lanes").querySelectorAll(".ob-msg").filter((m) => m.style.opacity === "1").length;
        assert.equal(drawn, Math.max(0, P.stops.length - 1), `${name}: every message drawn`);
      }
    }
    inst.destroy();
  }
  // reduced motion: a chapter opens on its last stage, and stepping walks every stage
  for (const d of DAYS) {
    const pg = page(d, true, memStore("trace")), { inst, q, pump } = pg;
    for (let s = 0; s < pg.V.scenes.length; s++) {
      inst.set(0, s); pump(0.2);
      const n = inst.plan.stages.length;
      assert.equal(inst.stage, n - 1, `reduced d${d} ch${s + 1} opens on the last stage`);
      for (let k = 0; k < 30; k++) q('[data-act="back"]').fire("click");
      const steps = [q(".vo-count").textContent];
      for (let k = 1; k < n; k++) { q('[data-act="fwd"]').fire("click"); steps.push(q(".vo-count").textContent); }
      assert.deepEqual(steps, Array.from({ length: n }, (_, k) => `${k + 1} of ${n}`));
    }
    inst.destroy();
  }
});

test("W5VIZ-3: the toggle switches views mid-run without moving the run, and stores the choice", () => {
  for (const reduce of [false, true]) for (const d of DAYS) {
    const store = memStore(null), pg = page(d, reduce, store), { inst, q, pump } = pg;
    assert.equal(inst.view, "trace", "a first visit opens on Live trace");
    assert.equal(pg.radio("trace").checked, true);
    for (let s = 0; s < pg.V.scenes.length; s++) {
      inst.set(0, s);
      const P = inst.plan, name = `d${d} ch${s + 1}${reduce ? " reduced" : ""}`;
      pump(Math.min(P.duration * 0.55, 6));
      for (const to of ["lanes", "trace", "lanes"]) {
        const t0 = inst.t, k0 = inst.stage, play0 = inst.playing, cnt0 = q(".vo-count").textContent, cap0 = q(".vo-now").textContent;
        pg.toggle(to);
        assert.equal(inst.view, to, `${name}: switched to ${to}`);
        assert.equal(pg.pane(to).hidden, false);
        assert.equal(pg.pane(to === "trace" ? "lanes" : "trace").hidden, true);
        assert.equal(q(".vo").getAttribute("data-view"), to);
        assert.ok(inst.t === t0 && inst.stage === k0 && inst.playing === play0 && inst.plan === P, `${name}: switch to ${to} moved the run`);
        assert.equal(q(".vo-count").textContent, cnt0);
        assert.equal(q(".vo-now").textContent, cap0);
        assert.equal(store.getItem(KEY), to, `${name}: stored`);
        pump(0.4);
      }
      if (inst.playing) q(".vo-play").fire("click");
      const t1 = inst.t; pg.toggle("trace");
      assert.ok(!inst.playing && inst.t === t1, `${name}: switching while paused started or moved the run`);
      pg.toggle("lanes");
    }
    inst.destroy();
  }
  // the choice holds on the next chapter and on a fresh page (the next day) that shares the storage
  const store = memStore(null);
  const a = page(3, false, store); a.inst.set(0, 1); a.toggle("lanes");
  a.inst.set(0, 2); assert.equal(a.inst.view, "lanes");
  const b = page(4, false, store); b.inst.set(0, 0);
  assert.equal(b.inst.view, "lanes"); assert.equal(b.radio("lanes").checked, true); assert.equal(b.pane("lanes").hidden, false);
  store.setItem(KEY, "trace"); b.inst.set(0, 1); assert.equal(b.inst.view, "trace", "a change made elsewhere applies on the next chapter");
  assert.deepEqual([...store.map.keys()], [KEY], "nothing but the one key is written");
});

test("W5VIZ-4: fde_viz_view fallback: trace and lanes are kept; anything else, no storage or storage that throws, is Live trace", () => {
  const VO = require(path.join(NEXT, "viz", "w3", "viz-opt-core.js"));
  const mk = (v) => ({ getItem: (k) => (k === VO.KEY ? v : null) });
  assert.equal(VO.KEY, KEY);
  assert.equal(VO.readView(mk("trace")), "trace");
  assert.equal(VO.readView(mk("lanes")), "lanes");
  for (const bad of [null, "", "c", "depth", "LANES", "a", "b", "undefined", "{}", " lanes"]) assert.equal(VO.readView(mk(bad)), "trace", JSON.stringify(bad));
  assert.equal(VO.readView({ getItem() { throw new Error("blocked"); } }), "trace");
  assert.equal(VO.readView(null), "trace");
  for (const v of ["c", "depth", "", "LANES", '{"v":1}']) {
    const pg = page(2, false, memStore(v)); pg.inst.set(0, 0);
    assert.equal(pg.inst.view, "trace", `stored ${JSON.stringify(v)}`);
    assert.equal(pg.radio("trace").checked, true);
    assert.equal(pg.pane("trace").hidden, false);
    pg.inst.destroy();
  }
  for (const st of [undefined, "throws"]) {
    const pg = page(5, false, st); pg.inst.set(0, 0);
    assert.equal(pg.inst.view, "trace", `${st || "no"} storage`);
    pg.toggle("lanes"); pg.inst.set(0, 1);
    assert.equal(pg.inst.view, "lanes", `${st || "no"} storage: the choice on this page holds on the next chapter`);
    pg.inst.destroy();
  }
});

test("W5VIZ-5: holds in both views: every wait for a person is drawn by Sequence lanes and held by Live trace over the same window", () => {
  let holds = 0;
  for (const reduce of [false, true]) for (const d of DAYS) {
    const pl0 = page(d, reduce, memStore("lanes")), chapters = pl0.V.scenes.length; pl0.inst.destroy();
    for (let s = 0; s < chapters; s++) {
      const pl = page(d, reduce, memStore("lanes")), pt = page(d, reduce, memStore("trace"));
      const name = `d${d} ch${s + 1}${reduce ? " reduced" : ""}`;
      pl.inst.set(0, s); pt.inst.set(0, s);
      const P = pl.inst.plan, st = P.stops, es = pl.DT.forPlan(KEYOF(d), P);
      // the waits, found from the plan's stops and their steps' tone, not from the drawing code
      const want = [];
      st.forEach((s0, j) => {
        const e = es.find((x) => x.focus == null && x.node === s0.id && Math.abs(x.at - s0.t) < 1e-9);
        if (!e || e.tone !== "wait") return;
        let back = -1; for (let m = j + 1; m < st.length; m++) if (st[m].id === s0.id) { back = m; break; }
        want.push({ j, node: s0.id, from: s0.t, to: back >= 0 ? st[back].t : j + 1 < st.length ? st[j + 1].t : P.duration, beat: pl.DT.DAYS[KEYOF(d)].chapters[s].beats[j] });
      });
      if (!reduce) holds += want.length;
      const bars = pl.pane("lanes").querySelectorAll(".ob-act").filter((x) => "data-wait" in x.attrs);
      assert.equal(bars.map((x) => +x.getAttribute("data-a")).join(), want.map((w) => w.j).join(), `${name}: lanes draws an amber bar per wait`);
      const hl = pt.pane("trace").querySelectorAll(".oa-hold");
      assert.equal(hl.length, want.length, `${name}: Live trace has a hold line per wait`);
      want.forEach((w, i) => {
        assert.ok(w.beat && w.beat.hold, `${name}: wait ${i} says who and why`);
        assert.ok(hl[i].textContent.includes("Waiting on " + w.beat.hold.who) && hl[i].textContent.includes(w.beat.hold.why), `${name}: hold line says who and why`);
        assert.equal(hl[i].getAttribute("data-tone"), "wait");
      });
      if (!want.length) { pl.inst.destroy(); pt.inst.destroy(); continue; }
      pl.inst.pause(); pt.inst.pause();
      // both views on the same clock, sampled 20 times a second through the chapter
      const n = Math.ceil(P.duration * 20) + 1;
      for (let f = 0; f <= n; f++) {
        const t = Math.min(P.duration, f / 20);
        for (const p of [pl, pt]) { const r = p.q(".vo-track input"); r.value = String(Math.round(t / P.duration * 1000)); r.fire("input"); }
        const T0 = pl.inst.t;
        assert.ok(Math.abs(pt.inst.t - T0) < 1e-9, `${name}: the two views are on one clock`);
        const T = reduce ? P.stages[Math.max(0, pl.VM.captionStage(P, pl.VM.segAt(P.stages, T0).capAt))].capAt : T0;
        want.forEach((w, i) => {
          const open = T >= w.from && (T < w.to || w.to >= P.duration);
          const bar = bars[i], lane = "data-holding" in bar.attrs && bar.style.opacity === "1";
          const node = pt.pane("trace").querySelector(`.oa-n[data-n="${w.node}"]`);
          const nodeHeld = !!node && "data-hold" in node.attrs && /^Waiting on /.test(node.querySelector(".oa-st").textContent);
          const li = hl[i], liHeld = "data-holding" in li.attrs && li.style.visibility !== "hidden" && +li.style.opacity > 0;
          assert.equal(lane, open, `${name}: at ${T0.toFixed(2)} s the lanes bar`);
          assert.equal(nodeHeld, open, `${name}: at ${T0.toFixed(2)} s Live trace holds ${w.node}`);
          if (!(open && !reduce && T - w.from < 1 / 20)) assert.equal(liHeld, open, `${name}: at ${T0.toFixed(2)} s the hold line`);
        });
      }
      pl.inst.destroy(); pt.inst.destroy();
    }
  }
  assert.ok(holds >= 1, `the week has a wait for a person to hold (${holds})`);
});

test("W5VIZ-6: the visualizer's files keep the content rules", () => {
  const dir = path.join(NEXT, "viz", "w5");
  for (const f of fs.readdirSync(dir)) {
    const s = fs.readFileSync(path.join(dir, f), "utf8");
    assert.doesNotMatch(s, /—|&mdash;/, f + ": em dash");
    assert.doesNotMatch(s, /2463/, f + ": says 2463");
    assert.doesNotMatch(s, /Juniper/i, f + ": names the client project");
    assert.doesNotMatch(s, /trainer note|cohort note|cohort-note|DRAFT_SHOW_ALL|draft for review|not built|not live yet|Proposed client ask|\bLTM\b/i, f + ": a note for the trainer");
    assert.doesNotMatch(s.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ""), /https?:\/\//, f + ": a network address");
    assert.doesNotMatch(s, /fetch\(|XMLHttpRequest|sendBeacon/, f + ": sends nothing");
  }
});

test("W5VIZ-7: each chapter's detail lines up with its map, and every id it names comes with its description", () => {
  const VM = require(path.join(NEXT, "viz", "w3", "viz-motion.js"));
  const W5 = require(path.join(NEXT, "viz", "w5", "w5-viz-detail.js"));
  for (const d of DAYS) {
    const ctx = { window: {} }; vm.runInNewContext(read(`viz/w5/w05d${d}-viz.js`), ctx);
    const V = JSON.parse(JSON.stringify(ctx.window.W3VIZ)), D = W5.DAYS[KEYOF(d)];   // out of the sandbox's realm
    assert.equal(ctx.window.W3VIZ_DAY, KEYOF(d), `d${d}: the map names its detail key`);
    assert.equal(D.chapters.length, V.scenes.length, `d${d}: one detail entry per scene`);
    assert.deepEqual([...D.lanes].sort(), V.nodes.map((n) => n.id).sort(), `d${d}: one lane per part of the map`);
    V.scenes.forEach((sc, i) => {
      const stops = VM.planScene(V, i).stages.filter((s) => s.kind === "start" || s.kind === "hop").length;
      assert.equal(D.chapters[i].beats.length, stops, `d${d} scene ${i}: one beat per stop`);
      assert.deepEqual((D.chapters[i].focus || []).map((f) => f.id).sort(), [...(sc.l || [])].sort(), `d${d} scene ${i}: a focus line per highlighted part`);
      for (const b of D.chapters[i].beats.concat(D.chapters[i].focus || [])) {
        const txt = [b.code, b.note, b.t, b.hold && b.hold.why].join(" ");
        for (const id of txt.match(/\bHV-[A-Z]+-[\w-]*\d\b/g) || []) assert.ok(W5.GLOSS[id], `d${d} scene ${i}: ${id} has a description`);
      }
    });
  }
});

/* ---------- the branching view (w5-hops.js) ---------- */
function dayMap(d) { const ctx = { window: {} }; vm.runInNewContext(read(`viz/w5/w05d${d}-viz.js`), ctx); return JSON.parse(JSON.stringify(ctx.window.W3VIZ)); }

test("W5VIZ-8: each branching chapter opens a few parts at a time, says where a branch ends, and matches the list in the reading", () => {
  let scenes = 0;
  for (const d of DAYS) {
    const html = read(`w05d${d}.html`), V = dayMap(d);
    const lists = [...html.matchAll(/<ol class="w5-hops" data-scene="(\d+)">([\s\S]*?)<\/ol>/g)];
    const hopScenes = V.scenes.map((s, i) => (s.hops ? i : -1)).filter((i) => i >= 0);
    assert.deepEqual(lists.map((l) => +l[1]), hopScenes, `d${d}: one list per branching chapter, on its own chapter`);
    for (const [k, i] of hopScenes.entries()) {
      const sc = V.scenes[i], name = `d${d} ch${i + 1}`; scenes++;
      const items = [...lists[k][2].matchAll(/<button type="button" data-h="(\d+)"><b>([\s\S]*?)<\/b><span>([\s\S]*?)<\/span><\/button>/g)];
      assert.deepEqual(items.map((m) => [+m[1], unent(m[2])]), sc.hops.map((h, j) => [j, h.t]), `${name}: the list and the map name the same hops`);
      for (const [j, h] of sc.hops.entries()) {
        assert.ok(h.n.length <= 8, `${name} hop ${j + 1}: ${h.n.length} parts, at most 8`);
        for (const id of h.n) assert.ok(sc.nodes[id], `${name} hop ${j + 1}: ${id} is on the map`);
        for (const [id, why] of Object.entries(h.ends || {})) assert.ok(h.n.includes(id) && /[a-z]{2}/.test(why), `${name}: ${id} ends in plain words`);
      }
      // each chapter's list sits inside the chapter that shows it
      const at = html.indexOf(lists[k][0]), sec = html.slice(html.lastIndexOf("<section ", at), at);
      assert.match(sec, new RegExp(`data-fig="0\\.${i}"`), `${name}: in its own chapter`);
    }
  }
  assert.equal(scenes, 7, "seven branching maps in the week");
  assert.ok(dayMap(1).scenes[0].hops[0].n.length <= 5, "the week opens on one short branch");
});

function hopPage(d, reduce, view) {
  const doc = new El("#document"); doc.hidden = false; doc.createElement = (t) => new El(t); doc.createElementNS = (ns, t) => new El(t);
  doc.dispatchEvent = (ev) => doc.fire(ev.type, { detail: ev.detail }); doc.querySelectorAll = () => [];
  // Stands in for the player w5-hops.js wraps (next/viz/w3/viz-opt-core.js), with the two view fields it offers.
  const calls = [], views = [], base = () => ({ view: view || "trace", set(p, s) { calls.push(s); this.part = p; this.step = s; },
    setView(k) { this.view = k; views.push(k); } });
  const win = { matchMedia: () => ({ matches: reduce }), document: doc, W3VIZ: dayMap(d), FDEViz: { stepDiagram: base },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } } };
  win.window = win;
  vm.runInContext(read(HOPS_JS), vm.createContext(win), { filename: HOPS_JS });
  return { doc, win, calls, views, base };
}

test("W5VIZ-9: the branching view steps with its list and buttons, follows one branch, and hands other chapters to the player", () => {
  for (const d of DAYS) for (const reduce of [false, true]) {
    const { doc, win, calls, base } = hopPage(d, reduce);
    const hopDays = win.W3VIZ.scenes.some((s) => s.hops);
    assert.equal(win.FDEViz.stepDiagram !== base, hopDays, `d${d}: only days with branching chapters change the diagram`);
    if (!hopDays) continue;
    const host = new El("div"), inst = win.FDEViz.stepDiagram(host), hv = host.querySelector(".hv"), plain = host.querySelector(".hv-base");
    win.W3VIZ.scenes.forEach((sc, i) => {
      inst.set(0, i);
      assert.equal(calls[calls.length - 1], i, "the player always knows the chapter");
      assert.equal(hv.hidden, !sc.hops, `d${d} ch${i + 1}`); assert.equal(plain.hidden, !!sc.hops);
      if (!sc.hops) return;
      const shown = () => host.querySelectorAll(".hv-n").filter((n) => !n.hidden).map((n) => n.getAttribute("data-n")).sort();
      sc.hops.forEach((h, j) => {
        doc.dispatchEvent({ type: "w5:hop", detail: { scene: i, hop: j } });
        assert.equal(inst.hop, j); assert.deepEqual(shown(), [...h.n].sort(), `d${d} ch${i + 1} hop ${j + 1}`);
        assert.equal(host.querySelector(".hv-count").textContent, `Hop ${j + 1} of ${sc.hops.length}`);
      });
      const last = host.querySelectorAll(".hv-n").filter((n) => !n.hidden).pop(); last.fire("click");
      assert.equal(last.getAttribute("aria-pressed"), "true"); assert.ok(!last.hasAttribute("data-fade"), "the picked part stays lit");
      last.fire("click"); assert.equal(last.getAttribute("aria-pressed"), "false");
    });
  }
});

test("W5VIZ-10: when every hop has a check list, the list comes before the picture; every other picture stays first", () => {
  const first = [];
  for (const d of DAYS) {
    const { win, base } = hopPage(d, true); if (win.FDEViz.stepDiagram === base) continue;
    const host = new El("div"), inst = win.FDEViz.stepDiagram(host);
    // there and back again, so a chapter's order never depends on the one read before it
    const order = win.W3VIZ.scenes.map((s, i) => i).filter((i) => win.W3VIZ.scenes[i].hops);
    for (const i of order.concat([...order].reverse())) {
      inst.set(0, i);
      const all = host.all(), at = (s) => all.indexOf(host.querySelector(s)), listFirst = at(".hv-list") < at(".hv-stage");
      assert.equal(listFirst, win.W3VIZ.scenes[i].hops.every((h) => h.list), `d${d} ch${i + 1}`);
      assert.equal(at(".hv-bar") < at(".hv-stage"), listFirst, `d${d} ch${i + 1}: Back and Next hop stay put as the list grows`);
      if (listFirst && !first.includes(`d${d} ch${i + 1}`)) first.push(`d${d} ch${i + 1}`);
    }
  }
  assert.deepEqual(first, ["d3 ch3"], "the chapter about the order to check");
});

test("W5VIZ-11: the hop view names the picture on show, and says when that changes", () => {
  for (const d of DAYS) {
    const { doc, win, base } = hopPage(d, true); if (win.FDEViz.stepDiagram === base) continue;
    const host = new El("div"), inst = win.FDEViz.stepDiagram(host); let told = 0, heard = null;
    doc.addEventListener("fde-viz-change", () => { told++; heard = inst.showing; });
    win.W3VIZ.scenes.forEach((sc, i) => {
      inst.set(0, i); assert.equal(inst.showing, sc.hops ? sc.name : "", `d${d} ch${i + 1}`); assert.equal(heard, inst.showing, "the name is right when the change is announced");
      if (!sc.hops) return;
      told = 0; doc.dispatchEvent({ type: "w3:trace" });
      assert.equal(inst.showing, "", "a \"Change one thing\" run is back on the day map"); assert.ok(told > 0);
      told = 0; doc.dispatchEvent({ type: "w5:hop", detail: { scene: i, hop: 0 } });
      assert.equal(inst.showing, sc.name); assert.ok(told > 0);
    });
  }
});

test("W5VIZ-12: a hop asked for in the reading turns this chapter to the branching view, and asks the player not to keep the choice", () => {
  for (const d of DAYS) {
    const { doc, win, base, views } = hopPage(d, true, "lanes");      // the learner chose Lanes earlier
    if (win.FDEViz.stepDiagram === base) continue;
    const host = new El("div"), inst = win.FDEViz.stepDiagram(host);
    const hop = win.W3VIZ.scenes.findIndex((sc) => sc.hops);
    inst.set(0, hop);
    assert.equal(inst.showing, "", `d${d}: Lanes draws the day's map, not the hops`);
    doc.dispatchEvent({ type: "w5:hop", detail: { scene: hop, hop: 0 } });
    assert.equal(inst.showing, win.W3VIZ.scenes[hop].name, `d${d}: and a hop asked for in the reading opens them`);
    assert.deepEqual(views, ["trace"], `d${d}: by setView, which keeps the choice only when the learner clicks the radio`);
  }
});

test("W5D1-ORDER: the week plan sends learners to the chapter that lists the days in order", () => {
  const html = read("w05d1.html"), secs = html.split(/(?=<section )/), start = secs.find((s) => s.includes("How the week runs")), chapter = secs.find((s) => s.includes("Each day answers a question"));
  assert.match(start, /Tuesday to Thursday:<\/strong> build the parts, in the order the first chapter lists them\./);
  assert.match(chapter, /data-core="0"/, "that is the first chapter");
  const days = ["(Tuesday)", "(Wednesday)", "(Thursday)"].map((x) => chapter.indexOf(x));
  assert.ok(days[0] > 0 && days[0] < days[1] && days[1] < days[2], "Tuesday, Wednesday, Thursday, in order");
});
