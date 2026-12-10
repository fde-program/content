/* flow3d-core.js: the run recorder and the workflow model.
   Copy for direction D, pass 3 (d/board/). Changed from shared/board: the recorder UI below (session cards, manual
   stepping with a paced Play, a run-details drawer, host hooks). The model and computeState are unchanged.
   No outside dependencies (it imports flow3d-vendors.js from this folder). The 3D board (flow3d-scene.js) is loaded on top; if WebGL or
   the CDN fails, everything here still works: pick, play, scrub, step, read.

   mount(element, spec, options) -> { load(spec), select(id), destroy() }
   The spec format is documented in README.md. */

import { vendorTable, vendorsIn, markEl } from "./flow3d-vendors.js";

const SIZES = { s: [1.7, 0.36, 1.2], m: [2.1, 0.5, 1.4], l: [2.5, 0.6, 1.5] };
const NODE_VERBS = ["run", "pass", "fail", "recover", "trigger", "wait"];
const STATE_OF = { run: "run", pass: "ok", fail: "fail", recover: "warn", trigger: "trig", wait: "wait" };
const TONE_WORD = { run: "run", normal: "run", pass: "ok", ok: "ok", fail: "fail", recover: "warn", warn: "warn", retry: "warn", trigger: "trig", trig: "trig" };
const PART_WORD = { idle: "idle", wait: "idle", run: "run", pass: "ok", ok: "ok", fail: "fail", recover: "warn", warn: "warn" };
const DUR = { run: 520, pass: 520, fail: 820, recover: 640, trigger: 520, wait: 520, go: 560, arc: 950, decide: 1550, retry: 1500, skip: 200, end: 1600 };
/* Block kinds: [category, plain name]. Each draws a standard icon on the block (flow3d-icons.js),
   coloured by its category, so a reader knows what a block is before reading its name. */
export const KINDS = {
  llm: ["model", "Model call"],
  db: ["data", "Database"], vector: ["data", "Vector search (semantic)"], keyword: ["data", "Keyword index (BM25)"],
  cache: ["data", "Cache"], ledger: ["data", "Ledger or money"],
  shield: ["guard", "Guard"], lock: ["guard", "Redaction or privacy"], key: ["guard", "Secret check"], check: ["guard", "Check"],
  schema: ["guard", "Schema check"], dedupe: ["guard", "Duplicate check"],
  input: ["flow", "Input"], doc: ["flow", "Document or answer"], queue: ["flow", "Queue or topic"], service: ["flow", "Service"],
  router: ["flow", "Router"], timer: ["flow", "Delay"], envelope: ["flow", "Dead letter"], flag: ["flow", "Checkpoint"],
  bell: ["flow", "Alert"], chart: ["flow", "Evals or metrics"], pr: ["flow", "Pull request"], person: ["flow", "Person"],
};
export const CATEGORIES = { model: "model call", data: "data and search", guard: "guard or check", flow: "flow, people, alerts" };
export const STATE_WORD = { idle: "", run: "working", ok: "passed", warn: "recovered", wait: "waiting", fail: "failed", trig: "triggered", skip: "not run" };

/* ---------- model ---------- */
export function buildModel(spec) {
  const errors = [];
  const spacing = spec.spacing ?? 3.2;
  const lanes = (spec.lanes || [{ id: "main", label: "" }]).map((l, i) => ({ side: false, ...l, z: l.z ?? -i * 2.8 }));
  const laneById = Object.fromEntries(lanes.map(l => [l.id, l]));
  const vendors = vendorTable(spec);
  const nodes = spec.nodes.map(n0 => {
    const n = { parts: [], ...n0 };
    let lane = laneById[n.lane];
    if (!lane) { errors.push(`Block "${n.id}" names a lane that doesn't exist: "${n.lane}"`); lane = lanes[0]; }
    if (n.kind && !KINDS[n.kind]) errors.push(`Block "${n.id}" has an unknown kind "${n.kind}". Kinds: ${Object.keys(KINDS).join(", ")}`);
    const [w, h, d] = SIZES[n.size || "m"] || SIZES.m;
    n.w ??= w; n.h ??= h; n.d ??= d;
    n.X = (n.col ?? 0) * spacing; n.z ??= lane.z; n.laneRef = lane;
    n.runsBy = vendorsIn(vendors, n.runs); n.partsBy = n.parts.map(p => vendorsIn(vendors, p));
    return n;
  });
  const N = Object.fromEntries(nodes.map(n => [n.id, n]));
  const edges = [], E = {};
  const addEdge = e => {
    if (!N[e.from] || !N[e.to]) { errors.push(`Path ${e.from}>${e.to} names a block that doesn't exist`); return null; }
    if (E[e.id]) return E[e.id];
    const edge = { kind: e.arc ? "arc" : "trace", hidden: !!e.hidden, ...e };
    edge.side = !!(N[edge.from].laneRef.side || N[edge.to].laneRef.side);
    edge.route = routeEdge(edge, N);
    edges.push(edge); E[edge.id] = edge; return edge;
  };
  for (const e of spec.edges || []) addEdge({ ...e, id: e.id || `${e.from}>${e.to}` });

  const scenarios = (spec.scenarios || []).map(sc => {
    const variants = sc.variants || [{ id: "only", name: sc.name, steps: sc.steps }];
    return { ...sc, variants: variants.map(v => ({ ...v, beats: null })) };
  });
  const model = { spec, vendors, spacing, title: spec.title, lanes, nodes, N, edges, E, scenarios, errors, addEdge };
  for (const sc of scenarios) for (const v of sc.variants) v.beats = compileSteps(v.steps || [], model, `${sc.id}/${v.id}`);
  const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const n of nodes) { box.minX = Math.min(box.minX, n.X - n.w / 2); box.maxX = Math.max(box.maxX, n.X + n.w / 2); box.minZ = Math.min(box.minZ, n.z - n.d / 2); box.maxZ = Math.max(box.maxZ, n.z + n.d / 2); }
  for (const e of edges) if (e.kind === "trace") for (const [x, z] of e.route.pts) { box.minX = Math.min(box.minX, x); box.maxX = Math.max(box.maxX, x); box.minZ = Math.min(box.minZ, z); box.maxZ = Math.max(box.maxZ, z); }
  box.minX -= 2.2; box.maxX += 1.2; box.minZ -= 1.4; box.maxZ += 1.4;
  model.box = box;
  return model;
}

/* Paths are drawn as board traces (orthogonal, rounded corners) or lifted arcs. */
export function routeEdge(e, N) {
  const A = N[e.from], B = N[e.to];
  if (e.kind === "arc") {
    const dx = B.X - A.X, dz = B.z - A.z, len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len;
    const off = e.back ? 0.34 : 0;
    const ra = Math.min(A.w, A.d) * 0.32, rb = Math.min(B.w, B.d) * 0.32;
    return {
      a: [A.X + ux * ra, A.h + 0.02, A.z + uz * ra + off],
      b: [B.X - ux * rb, B.h + 0.02, B.z - uz * rb + off],
      peak: Math.max(A.h, B.h) + (e.peak ?? (1.0 + len * 0.1)),
    };
  }
  const side = (n, s) => [n.X + s * n.w / 2, n.z];
  const face = (n, s) => [n.X, n.z + s * n.d / 2];
  if (Math.abs(A.z - B.z) < 1e-6) { const s = Math.sign(B.X - A.X) || 1; return { pts: [side(A, s), side(B, -s)] }; }
  if (e.via !== undefined) return { pts: [face(A, Math.sign(e.via - A.z)), [A.X, e.via], [B.X, e.via], face(B, Math.sign(e.via - B.z))] };
  const sz = Math.sign(B.z - A.z);
  if (Math.abs(A.X - B.X) < 1e-6) return { pts: [face(A, sz), face(B, -sz)] };
  const sx = Math.sign(B.X - A.X);
  if (e.route === "hv") return { pts: [side(A, sx), [B.X, A.z], face(B, -sz)] };
  return { pts: [face(A, sz), [A.X, B.z], side(B, -sx)] };
}

function compileSteps(steps, model, where) {
  const { N, E } = model, beats = [];
  const bad = msg => model.errors.push(`${where}: ${msg}`);
  let tracks = 0, blocks = 0;
  // Steps run one after another. A `together` step holds lists of steps (tracks) that start at the same moment,
  // like a refusal to the visitor and a notice to the owner; the run carries on once the longest track ends.
  function lay(list, p, ms, track, blk) {
    for (const s of list) {
      if (s && "together" in s) {
        if (blk) { bad("a together step can't hold another together step"); continue; }
        if (!Array.isArray(s.together) || s.together.length < 2) { bad("a together step needs two or more lists of steps"); continue; }
        const id = ++blocks; let P = p, MS = ms;
        for (const t of s.together) { const [q, m] = lay(Array.isArray(t) ? t : [t], p, ms, ++tracks, id); P = Math.max(P, q); MS = Math.max(MS, m); }
        p = P; ms = MS; continue;
      }
      const b = one(s); if (!b) continue;
      Object.assign(b, { p, sAt: ms, track, blk }); beats.push(b); p += b.d; ms += b.s;
    }
    return [p, ms];
  }
  function one(s) {
    const b = { log: s.log, say: s.say, att: s.attempt, s: s.ms ?? 0 };
    const verb = NODE_VERBS.find(k => k in s);
    if (verb) {
      if (!N[s[verb]]) { bad(`unknown block "${s[verb]}"`); return null; }
      Object.assign(b, { t: "node", n: s[verb], st: STATE_OF[verb], tone: STATE_OF[verb] === "wait" ? "warn" : STATE_OF[verb], note: s.note, open: s.open, hop: s.hop, d: s.dur ?? DUR[verb] });
      if (s.parts) b.parts = s.parts.map(p => PART_WORD[p] || "idle");
    } else if ("go" in s) {
      const e = E[s.go];
      if (!e) { bad(`unknown path "${s.go}"`); return null; }
      Object.assign(b, { t: "go", e: e.id, tone: TONE_WORD[s.tone] || (e.side ? "trig" : "run"), d: s.dur ?? (e.kind === "arc" || e.hidden ? DUR.arc : DUR.go), s: s.ms ?? 2 });
    } else if ("decide" in s) {
      if (!N[s.decide]) { bad(`unknown block "${s.decide}"`); return null; }
      if (s.why && (!Array.isArray(s.why) || s.why.length !== (s.options || []).length)) bad(`decision at "${s.decide}" needs one reason in why for each option`);
      Object.assign(b, { t: "gate", n: s.decide, q: s.question, options: s.options || [], pick: s.pick ?? 0, why: Array.isArray(s.why) ? s.why : null, tone: TONE_WORD[s.tone] || "warn", d: s.dur ?? DUR.decide });
    } else if ("retry" in s) {
      if (!N[s.retry] || (s.to && !N[s.to])) { bad(`unknown block in retry "${s.retry}"`); return null; }
      let edge = null;
      if (s.to) edge = model.addEdge({ id: `retry:${s.retry}>${s.to}`, from: s.retry, to: s.to, arc: true, hidden: true, back: true, peak: s.peak });
      Object.assign(b, { t: "retry", n: s.retry, to: s.to, e: edge?.id, label: s.label || (s.to ? `Back to ${N[s.to].name}` : "Retry"), sub: s.why || "", note: s.note, tone: TONE_WORD[s.tone] || "warn", d: s.dur ?? DUR.retry });
    } else if ("skip" in s) {
      const ids = s.skip.filter(id => N[id] || bad(`unknown block "${id}"`));
      const set = new Set(ids);
      const es = model.edges.filter(e => !e.hidden && (set.has(e.from) || set.has(e.to))).map(e => e.id);
      for (const id of s.edges || []) if (E[id]) es.push(id); else bad(`unknown path "${id}"`);
      Object.assign(b, { t: "skip", ns: ids, es, d: s.dur ?? DUR.skip });
    } else if ("end" in s) {
      Object.assign(b, { t: "end", tone: TONE_WORD[s.end] || "ok", title: s.title, text: s.text, d: s.dur ?? DUR.end });
    } else { bad(`a step with no action: ${JSON.stringify(s).slice(0, 80)}`); return null; }
    if (b.say && !b.say.tone) b.say = { ...b.say };
    return b;
  }
  const [total] = lay(steps, 0, 0, 0, 0);
  beats.sort((x, y) => x.p - y.p);
  beats.total = total;
  return beats;
}

/* ---------- state at a position: state = f(beats, position) ---------- */
export function beatAt(beats, p) { let i = 0; while (i + 1 < beats.length && beats[i + 1].p <= p) i++; return i; }

/* held: beat indices of decisions the reader has not answered yet. They draw with no option chosen. */
export function computeState(model, beats, p, reduce = false, held = null) {
  const st = { nodes: {}, edges: {}, packets: [], gates: [], retries: [], hops: [], callout: null, ms: 0, att: "", beat: 0, end: null };
  for (const n of model.nodes) st.nodes[n.id] = { st: "idle", tone: "idle", note: "", open: false, parts: n.parts.map(() => "idle"), u: 1 };
  for (const e of model.edges) st.edges[e.id] = { st: e.hidden ? "hidden" : "idle", draw: e.hidden ? 0 : 1, tone: "idle" };
  if (!beats.length) return st;
  const bi = beatAt(beats, p); st.beat = bi;
  { const fb = beats[bi]; st.focus = fb.n || (fb.e ? model.E[fb.e].to : null); }
  // which step of an open staircase an arc leaves from or lands on, fixed when the arc is used
  const lastFail = id => { const nd = st.nodes[id]; if (!model.N[id].parts.length || !nd.open) return null; let k = -1; (nd.parts || []).forEach((q, j) => { if (q === "fail") k = j; }); return k < 0 ? null : k; };
  const stepsOf = id => { const E = model.E[id], f = lastFail(E.from), t = lastFail(E.to); return [f, t == null ? null : Math.min(t + 1, model.N[E.to].parts.length - 1)]; };
  // the beats playing now: the latest one, or inside a together step the latest of each of its tracks
  const latest = {};
  for (let i = 0; i <= bi; i++) latest[beats[i].track] = i;
  const blk = beats[bi].blk, now = new Set(blk ? Object.values(latest).filter(i => beats[i].blk === blk) : [bi]);
  const frame = new Set();
  for (const i of now) { const b = beats[i]; if (b.n) frame.add(b.n); if (b.to) frame.add(b.to); if (b.e) { frame.add(model.E[b.e].from); frame.add(model.E[b.e].to); } }
  st.frame = [...frame];
  for (let i = 0; i <= bi; i++) {
    const b = beats[i], cur = now.has(i);
    const u = reduce ? 1 : Math.min(1, Math.max(0, (p - b.p) / b.d));
    const live = cur && u < 1;
    if (b.att) st.att = b.att;
    if (b.t === "node") {
      const n = st.nodes[b.n];
      n.st = b.st; n.tone = b.tone; n.note = b.note ?? STATE_WORD[b.st];
      if (b.open !== undefined) n.open = b.open;
      if (b.parts) n.parts = b.parts.slice();
      n.u = cur ? u : 1;
      if (b.hop) st.hops = st.hops.filter(h => h.n !== b.n).concat({ n: b.n, u: cur ? u : 1, step: lastFail(b.n) });
    } else if (b.t === "go") {
      const e = st.edges[b.e];
      e.tone = b.tone; e.st = live ? "lit" : "done"; e.at = stepsOf(b.e);
      if (model.E[b.e].hidden) e.draw = cur ? Math.min(1, u * 1.7) : 1;
      if (live) st.packets.push({ e: b.e, u, tone: b.tone });
    } else if (b.t === "gate") {
      st.gates = st.gates.filter(g => g.n !== b.n);
      st.gates.push({ n: b.n, q: b.q, options: b.options, pick: held && held.has(i) ? -1 : b.pick, tone: b.tone, u: cur ? u : 1, current: cur });
    } else if (b.t === "retry") {
      st.retries = st.retries.filter(r => r.n !== b.n);
      st.retries.push({ n: b.n, to: b.to, e: b.e, step: lastFail(b.n), label: b.label, sub: b.sub, tone: b.tone, u: cur ? u : 1, live, current: cur });
      const n = st.nodes[b.n];
      n.st = "wait"; n.tone = "warn"; n.note = b.note ?? (b.to ? "sent back" : "retrying");
      if (b.e) { const e = st.edges[b.e]; e.tone = b.tone; e.st = live ? "lit" : "done"; e.at = stepsOf(b.e); e.draw = cur ? Math.min(1, u * 1.9) : 1; }
    } else if (b.t === "skip") {
      for (const id of b.ns) Object.assign(st.nodes[id], { st: "skip", tone: "skip", note: "not run", open: false });
      for (const id of b.es) st.edges[id].st = "skip";
    } else if (b.t === "end") {
      st.end = { tone: b.tone, title: b.title, text: b.text };
    }
    if (cur && b.say) st.callout = { ...b.say, tone: b.tone === "run" ? "" : (b.tone || ""), u, anchor: anchorOf(b) };
  }
  // retries that a later step has moved past stay drawn, but quietly
  for (const r of st.retries) if (!r.current) r.settled = true;
  const tb = beats[bi];
  st.ms = tb.sAt + (reduce ? 1 : Math.min(1, Math.max(0, (p - tb.p) / tb.d))) * tb.s;
  return st;
}
function anchorOf(b) {
  if (b.t === "node") return { node: b.n };
  if (b.t === "gate") return { gate: b.n };
  if (b.t === "retry") return b.e ? { edge: b.e } : { loop: b.n };
  if (b.t === "go") return { edge: b.e };
  return null;
}

/* ---------- the recorder UI ----------
   Direction D, pass 3 (this copy only): built to live in a side panel.
   - Session cards: every scenario variant is one card, with a small cue where two versions of a story split.
   - Manual stepping by default. Play walks the steps at a readable pace (at least 2.6 s a step, slower on "Slow")
     and can be paused; Next plays one step and stops; Previous cuts back. Reduced motion: every move is a cut.
   - The run log, the block detail and the legend sit in a drawer under the board (tabs, scrolling inside),
     closed by default when the host page shows the play-by-play itself (opts.drawer = "closed").
   - Host hooks: opts.onStep(info) and opts.onVariant(info); inst.playlist(), inst.goTo(k), inst.useVariant(),
     inst.step(dir), inst.current(). The 3D scene frames the active blocks and quiets the rest (inst.focusMode). */
const fmt = ms => ms >= 10000 ? "+" + Math.round(ms / 1000) + " s" : ms >= 1000 ? "+" + (ms / 1000).toFixed(2) + " s" : "+" + Math.round(ms) + " ms";
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const PACE = { normal: 2600, slow: 4200 };          // the least time one step stays on screen while playing
const ANIM = { normal: 1, slow: 0.6 };              // how fast the beats inside a step animate

const SHELL = `
<div class="f3-bench">
  <section class="f3-pick" aria-label="Sessions to play">
    <div class="f3-cards" role="group" aria-label="Pick a session"></div>
  </section>
  <div class="f3-stagecol">
    <div class="f3-stage">
      <div class="f3-overlay"></div>
      <div class="f3-nowebgl"><p class="f3-why">The 3D view didn't load. The steps and run log still play every step.</p></div>
      <div class="f3-cam" role="group" aria-label="Camera">
        <button type="button" class="f3-ib" data-act="tilt" aria-pressed="true">Tilted</button>
        <button type="button" class="f3-ib" data-act="top" aria-pressed="false">Top down</button>
        <button type="button" class="f3-ib" data-act="zOut" aria-label="Zoom out">−</button>
        <button type="button" class="f3-ib" data-act="zIn" aria-label="Zoom in">+</button>
        <button type="button" class="f3-ib" data-act="fit">Fit</button>
      </div>
      <div class="f3-hint">Drag to orbit. Click a block to open it.</div>
    </div>
    <div class="f3-rec" role="group" aria-label="Run recorder">
      <button type="button" class="f3-ib f3-stepbtn" data-act="back" aria-label="Previous step" aria-keyshortcuts="ArrowLeft">◀&#xFE0E;</button>
      <button type="button" class="f3-play" data-act="play">Play</button>
      <button type="button" class="f3-ib f3-stepbtn" data-act="fwd" aria-label="Next step" aria-keyshortcuts="ArrowRight">▶&#xFE0E;</button>
      <div class="f3-track">
        <div class="f3-rail"></div><div class="f3-fill"></div><div class="f3-ticks"></div><div class="f3-knob"></div>
        <input type="range" min="0" max="1000" step="1" value="0" aria-label="Run position">
      </div>
      <p class="f3-readout"><span class="f3-pos"></span><span class="f3-clock"></span><span class="f3-att"></span></p>
      <div class="f3-group" role="group" aria-label="Pace">
        <button type="button" class="f3-ib" data-act="sp1" aria-pressed="true">Normal</button>
        <button type="button" class="f3-ib" data-act="sp2" aria-pressed="false">Slow</button>
      </div>
    </div>
  </div>
  <section class="f3-drawer" aria-label="Run details">
    <div class="f3-dhead">
      <div class="f3-dtabs" role="tablist" aria-label="Run details">
        <button type="button" role="tab" class="f3-dtab" data-tab="log" aria-selected="true">Run log</button>
        <button type="button" role="tab" class="f3-dtab" data-tab="block" aria-selected="false" tabindex="-1">Block</button>
        <button type="button" role="tab" class="f3-dtab" data-tab="key" aria-selected="false" tabindex="-1">Key</button>
      </div>
      <button type="button" class="f3-dtoggle" aria-expanded="false">Show</button>
    </div>
    <div class="f3-dbody">
      <div class="f3-dpanel" role="tabpanel" data-panel="log" tabindex="0">
        <div class="f3-outcome" hidden></div>
        <ol class="f3-events" aria-label="Steps"></ol>
      </div>
      <div class="f3-dpanel" role="tabpanel" data-panel="block" tabindex="0" hidden>
        <div class="f3-detail" hidden>
          <h3 class="f3-h f3-dname"></h3>
          <dl></dl>
          <div class="f3-actions"></div>
        </div>
        <p class="f3-empty">Click any block on the board to see what it does and how it fails.</p>
      </div>
      <div class="f3-dpanel" role="tabpanel" data-panel="key" tabindex="0" hidden>
        <div class="f3-legend" role="group" aria-label="Path colours">
          <span><i data-tone="run"></i>request</span>
          <span><i data-tone="ok"></i>passed</span>
          <span><i data-tone="warn"></i>retry or detour</span>
          <span><i data-tone="fail"></i>failed or stopped</span>
          <span><i data-tone="trig"></i>workflow it triggers</span>
        </div>
        <div class="f3-legend f3-kinds" role="group" aria-label="Block colours"></div>
        <div class="f3-legend f3-kinds f3-vendors" role="group" aria-label="Who runs each model or service"></div>
        <div class="f3-errors" hidden></div>
      </div>
    </div>
    <p class="f3-sr" aria-live="polite"></p>
  </section>
</div>`;

/* retry steps climb to the "side" (across the screen, the default) or "away" (up the stairs, away from the camera); older "left"/"right" values still work */
const stairMode = v => (v === "away" || v === "left" ? "away" : "side");

/* The steps a reader moves between: every beat with a log line, and the closing outcome. */
function playlistOf(model, beats) {
  const out = [];
  beats.forEach((b, i) => {
    if (!b.log && b.t !== "end") return;
    const id = b.n || (b.e ? model.E[b.e].to : null);
    const n = id ? model.N[id] : null;
    out.push({
      i, at: b.p + b.d - 0.5, t: b.t, tone: b.tone, log: b.log || "", ms: b.sAt,
      node: n ? n.id : null, name: n ? n.name : "", note: b.note || (b.t === "node" ? STATE_WORD[b.st] : ""),
      att: b.att || "", say: b.say || null, q: b.q || "", options: b.options || null, pick: b.pick, why: b.why || null,
      label: b.label || "", sub: b.sub || "", to: b.to ? model.N[b.to].name : "",
      title: b.title || "", text: b.text || "", together: !!b.blk,
    });
  });
  return out;
}
/* Where two versions of one story stop matching: the first step whose log differs. */
function splitIndex(a, b) {
  const n = Math.min(a.length, b.length);
  for (let k = 0; k < n; k++) if (a[k].log !== b[k].log || a[k].t !== b[k].t) return k;
  return n;
}

export function mount(root, spec, opts = {}) {
  const PACE_ = { ...PACE, ...(opts.pace || {}) }, ANIM_ = { ...ANIM, ...(opts.anim || {}) };   // a host can slow the run down
  root.classList.add("f3");
  root.innerHTML = SHELL;
  const q = s => root.querySelector(s);
  const ui = {
    stage: q(".f3-stage"), overlay: q(".f3-overlay"), hint: q(".f3-hint"),
    cards: q(".f3-cards"), play: q('[data-act="play"]'),
    range: q(".f3-track input"), fill: q(".f3-fill"), knob: q(".f3-knob"), ticks: q(".f3-ticks"),
    pos: q(".f3-pos"), clock: q(".f3-clock"), att: q(".f3-att"), events: q(".f3-events"), outcome: q(".f3-outcome"), live: q(".f3-sr"),
    kinds: q(".f3-kinds:not(.f3-vendors)"), vendors: q(".f3-vendors"), detail: q(".f3-detail"), empty: q(".f3-empty"), dname: q(".f3-dname"), dl: q(".f3-detail dl"), dact: q(".f3-actions"), errors: q(".f3-errors"),
    drawer: q(".f3-drawer"), dtoggle: q(".f3-dtoggle"), dtabs: q(".f3-dtabs"),
  };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const inst = { root, ui, reduce, model: null, scene: null, selected: null, stairs: stairMode(opts.stairs || spec.stairs),
    focusMode: opts.focus !== false, callout: opts.callout !== false };
  let scn, variant, beats = [], list = [], pos = 0, pace = "normal", lastK = -2, lastBeat = -1, raf = 0, last = 0, lastState = null;
  let run = null;                                    // { kind: "play" | "one", target, start, holdUntil }
  /* Decisions the reader makes (opts.askGates): a decision step that carries a reason for each option waits for the
     reader's pick before the board shows the run's choice. Play stops there. Moving past it shows the run's choice. */
  const askGates = opts.askGates === true;
  const answered = () => (variant ? (variant.answered ||= new Set()) : new Set());
  function isHeld(k) { const it = list[k]; return askGates && !!it && it.t === "gate" && !!it.why && !answered().has(k) && k >= stepAt(pos); }
  function heldBeats() { const s = new Set(); if (askGates) list.forEach((it, k) => { if (isHeld(k)) s.add(it.i); }); return s; }
  const logOf = (it, k) => it.t === "end" ? it.title : isHeld(k) ? it.q : it.log;

  /* ---------- the drawer: run log, block detail, key ---------- */
  let drawerTab = "log", drawerOpen = opts.drawer !== "closed";
  function setDrawer(open, tab) {
    if (tab) drawerTab = tab;
    drawerOpen = open;
    ui.drawer.toggleAttribute("data-open", open);
    ui.dtoggle.setAttribute("aria-expanded", String(open));
    ui.dtoggle.textContent = open ? "Hide" : "Show";
    for (const t of ui.dtabs.children) {
      const on = t.dataset.tab === drawerTab;
      t.setAttribute("aria-selected", String(on && open)); t.tabIndex = on ? 0 : -1;
    }
    for (const p of root.querySelectorAll(".f3-dpanel")) p.hidden = !open || p.dataset.panel !== drawerTab;
  }
  ui.dtabs.addEventListener("click", e => {
    const t = e.target.closest(".f3-dtab"); if (!t) return;
    setDrawer(!(drawerOpen && drawerTab === t.dataset.tab), t.dataset.tab);
  });
  ui.dtabs.addEventListener("keydown", e => {
    const tabs = [...ui.dtabs.children], i = tabs.findIndex(t => t.dataset.tab === drawerTab);
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const n = tabs[(i + d + tabs.length) % tabs.length]; setDrawer(true, n.dataset.tab); n.focus();
  });
  ui.dtoggle.addEventListener("click", () => setDrawer(!drawerOpen));

  function load(newSpec, autoplay = false) {
    stop();
    inst.model = buildModel(newSpec);
    inst.selected = null; showDetail(null);
    scn = inst.model.scenarios[0]; variant = scn?.variants[0];
    showErrors();
    const cats = [...new Set(inst.model.nodes.map(n => KINDS[n.kind]?.[0]).filter(Boolean))];
    ui.kinds.replaceChildren(...cats.map(c => { const s = h("span"); const i = h("i", "f3-kdot"); i.dataset.cat = c; s.append(i, CATEGORIES[c]); return s; }));
    ui.kinds.hidden = !cats.length;
    const used = [...new Map(inst.model.nodes.flatMap(n => n.runsBy).map(v => [v.id, v])).values()];
    ui.vendors.replaceChildren(...used.map(v => { const s = h("span"); s.append(markEl(v), v.name); return s; }));
    ui.vendors.hidden = !used.length;
    for (const s of inst.model.scenarios) for (const v of s.variants) v.list = playlistOf(inst.model, v.beats);
    inst.scene?.rebuild(inst.model);
    useVariant(autoplay);
  }
  function useVariant(autoplay) {
    stop(); beats = variant ? variant.beats : []; list = variant ? variant.list : []; pos = 0; lastK = -2; lastBeat = -1;
    renderCards(); renderEvents(); draw();
    opts.onVariant?.(variantInfo());
    if (autoplay) play();
  }
  function variantInfo() {
    const sibs = scn ? scn.variants.filter(v => v !== variant) : [];
    const split = sibs.length ? { at: splitIndex(list, sibs[0].list), other: sibs[0].name, otherId: sibs[0].id } : null;
    return { scenario: scn?.id, scenarioName: scn?.name, blurb: scn?.blurb || "", variant: variant?.id, variantName: variant?.name, list, split };
  }
  function showErrors() {
    const errs = inst.model.errors;
    ui.errors.hidden = !errs.length; ui.errors.replaceChildren();
    if (!errs.length) return;
    ui.errors.append(h("h3", "f3-h", "Spec problems"));
    const ul = h("ul"); for (const e of errs) ul.append(h("li", null, e)); ui.errors.append(ul);
    console.warn("[flow3d]", errs);
    setDrawer(true, "key");
  }
  function renderCards() {
    const had = root.contains(document.activeElement) && document.activeElement.closest?.(".f3-card");
    const where = had ? [...ui.cards.querySelectorAll(".f3-card")].indexOf(had) : -1;
    const cards = [];
    for (const s of inst.model.scenarios) for (const v of s.variants) {
      const b = h("button", "f3-card"); b.type = "button";
      const on = s === scn && v === variant;
      b.setAttribute("aria-pressed", String(on));
      const end = v.list[v.list.length - 1];
      const dot = h("i", "f3-cdot"); dot.dataset.tone = end?.t === "end" ? end.tone : ""; dot.setAttribute("aria-hidden", "true");
      const head = h("span", "f3-ctop"); head.append(dot, h("b", null, s.name));
      b.append(head, h("span", "f3-cv", s.variants.length > 1 ? v.name : (s.blurb || "").split(/(?<=[.!?])\s/)[0]));
      if (s.variants.length > 1) {
        const other = s.variants.find(x => x !== v), k = splitIndex(v.list, other.list);
        b.append(h("span", "f3-csplit", "Splits from the other version at step " + (k + 1)));
      }
      b.append(h("span", "f3-sr", ", " + v.list.length + " steps" + (end?.t === "end" ? ". Ends: " + end.title : "")));
      b.onclick = () => { if (on) return; scn = s; variant = v; useVariant(false); };
      cards.push(b);
    }
    ui.cards.replaceChildren(...cards);
    if (where > -1) ui.cards.children[where]?.focus();
    ui.cards.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
  function renderEvents() {
    ui.events.replaceChildren(); ui.ticks.replaceChildren();
    const total = beats.total || 1;
    list.forEach((it, k) => {
      const b = beats[it.i];
      const tone = it.t === "gate" || it.t === "retry" ? it.tone : (it.tone === "run" ? "" : it.tone || "");
      const li = h("li"); li.dataset.k = k; li.dataset.tone = tone || "";
      const btn = h("button"); btn.type = "button";
      const txt = h("span", null, (it.t === "end" ? it.title : askGates && it.t === "gate" && it.why && !answered().has(k) ? it.q : it.log) + " ");
      const tag = it.t === "gate" ? "decision" : it.t === "retry" ? (b.to ? "redirect" : "retry") : it.tone === "trig" ? "triggered" : it.together ? "same time" : "";
      if (tag) txt.append(h("em", null, tag));
      btn.append(h("span", "f3-t", fmt(b.sAt)), txt);
      btn.onclick = () => goTo(k);
      li.append(btn); ui.events.append(li);
      const tk = h("i", "f3-tick"); tk.dataset.tone = tone || ""; tk.style.left = (b.p / total * 100) + "%"; ui.ticks.append(tk);
    });
    ui.range.max = String(Math.round(beats.total || 0));
  }
  /* which step of the playlist the run is on: -1 before the first one has played */
  function stepAt(p) { if (p <= 0) return -1; let k = -1; for (let j = 0; j < list.length; j++) if (list[j].at <= p + 0.6) k = j; return k; }
  function draw() {
    const st = computeState(inst.model, beats, pos, reduce, heldBeats());
    st.selected = inst.selected; st.idle = pos <= 0; lastState = st;
    updatePanel(st);
    inst.scene?.apply(st);
    for (const c of ui.overlay.querySelectorAll(".f3-chip")) c.setAttribute("aria-pressed", String(c.dataset.id === inst.selected));
  }
  function updatePanel(st) {
    const total = beats.total || 0;
    ui.range.value = String(Math.round(pos));
    const f = total ? pos / total : 0;
    ui.fill.style.transform = `scaleX(${f})`; ui.knob.style.left = (f * 100) + "%";
    ui.clock.replaceChildren(h("b", null, fmt(st.ms)), " run time");
    ui.att.textContent = st.att;
    const k = stepAt(pos);
    ui.pos.textContent = k < 0 ? "Ready, " + list.length + " steps" : "Step " + (k + 1) + " of " + list.length;
    for (const li of ui.events.children) {
      const j = +li.dataset.k;
      li.toggleAttribute("data-past", j <= k);
      if (j === k) {
        if (li.getAttribute("aria-current") !== "step") {
          li.setAttribute("aria-current", "step");
          const box = li.closest(".f3-dpanel");
          if (box && !box.hidden) { const top = li.offsetTop; if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 36) box.scrollTop = Math.max(0, top - 48); }
        }
      } else li.removeAttribute("aria-current");
    }
    const o = ui.outcome;
    if (st.end) { o.hidden = false; o.dataset.tone = st.end.tone; o.replaceChildren(h("b", null, st.end.title), h("span", null, st.end.text)); }
    else o.hidden = true;
    const b = beats[st.beat];
    ui.range.setAttribute("aria-valuetext", (k < 0 ? "Start" : "Step " + (k + 1) + " of " + list.length) + `, ${fmt(st.ms)}. ${b?.log || ""}`);
    if (st.beat !== lastBeat) lastBeat = st.beat;
    if (k !== lastK) {
      lastK = k;
      const it = list[k];
      if (it && (!run || run.kind !== "play" || reduce)) ui.live.textContent = "Step " + (k + 1) + ". " + logOf(it, k);
      opts.onStep?.({ k, total: list.length, item: it || null, playing: !!run && run.kind === "play", held: isHeld(k) });
    }
  }
  function showDetail(id) {
    ui.empty.hidden = !!id;
    if (!id) { ui.detail.hidden = true; return; }
    const n = inst.model.N[id]; ui.detail.hidden = false; ui.dname.textContent = n.name;
    ui.dl.replaceChildren();
    const row = (k, v, by) => { if (!v) return; const dd = h("dd"); for (const x of by || []) dd.append(markEl(x)); dd.append(v); ui.dl.append(h("dt", null, k), dd); };
    row("Kind", KINDS[n.kind]?.[1]); row("Does", n.does); row("Runs on", n.runs, n.runsBy);
    if (n.parts.length) row("Inside", n.parts.join(", "));
    row("If it fails", n.fails);
    ui.dact.replaceChildren();
    for (const sid of n.scenarios || []) {
      const s = inst.model.scenarios.find(x => x.id === sid); if (!s) continue;
      const b = h("button", "f3-link", "Play: " + s.name); b.type = "button";
      b.onclick = () => { scn = s; variant = s.variants[0]; useVariant(false); };
      ui.dact.append(b);
    }
  }
  function select(id) {
    inst.selected = inst.selected === id || !id ? null : id; showDetail(inst.selected);
    if (inst.selected) setDrawer(true, "block");
    draw();
  }

  /* ---------- running: play walks the steps at a readable pace; Next plays one step ---------- */
  function nextTarget() { const k = stepAt(pos); return k + 1 < list.length ? list[k + 1].at : null; }
  function frame(now) {
    raf = 0;
    if (!run) return;
    const dt = Math.min(64, now - (last || now)); last = now;
    if (run.holdUntil) {
      if (now < run.holdUntil) { raf = requestAnimationFrame(frame); return; }
      run.holdUntil = 0;
      const t = nextTarget();
      if (t == null) { stop(); return; }
      run.target = t; run.start = now;
    }
    pos = reduce ? run.target : Math.min(run.target, pos + dt * ANIM_[pace]);
    draw();
    if (pos >= run.target) {
      if (run.kind === "one" || nextTarget() == null || isHeld(stepAt(pos))) { stop(); return; }
      run.holdUntil = now + Math.max(reduce ? PACE_[pace] : 600, PACE_[pace] - (now - run.start));
    }
    raf = requestAnimationFrame(frame);
  }
  function setPlayLabel() {
    const playing = !!run && run.kind === "play";
    ui.play.textContent = playing ? "Pause" : pos >= (beats.total || 0) && pos > 0 ? "Replay" : "Play";
    root.toggleAttribute("data-playing", playing);
  }
  function start(kind) {
    if (!list.length) return;
    let t = nextTarget();
    if (t == null) { if (kind === "one") return; pos = 0; t = list[0].at; }
    run = { kind, target: t, start: performance.now(), holdUntil: 0 }; last = 0;
    inst.scene?.refocus?.();
    setPlayLabel();
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function play() { start("play"); }
  function stop() { run = null; if (raf) { cancelAnimationFrame(raf); raf = 0; } if (ui.play) setPlayLabel(); }
  const pause = stop;
  function seek(p) { pos = Math.max(0, Math.min(beats.total || 0, p)); draw(); setPlayLabel(); }
  function step(dir) {
    const k = stepAt(pos);
    if (dir > 0) {
      if (k + 1 >= list.length) return false;
      if (run && run.kind === "one") { stop(); seek(list[k + 1].at); return true; }   // a second press finishes the step at once
      stop();
      if (reduce) seek(list[k + 1].at); else start("one");
      inst.scene?.refocus?.();
      return true;
    }
    stop();
    if (k < 0) return false;
    seek(k - 1 >= 0 ? list[k - 1].at : 0);
    inst.scene?.refocus?.();
    return true;
  }
  function goTo(k) {
    const cur = stepAt(pos);
    if (k === cur && !run) return;
    if (k === cur + 1 && !reduce) { stop(); start("one"); return; }
    stop(); seek(k < 0 ? 0 : list[Math.min(k, list.length - 1)].at);
    inst.scene?.refocus?.();
  }

  const onClick = e => {
    const act = e.target.closest("[data-act]")?.dataset.act; if (!act) return;
    if (act === "play") run && run.kind === "play" ? pause() : play();
    else if (act === "fwd") step(1);
    else if (act === "back") step(-1);
    else if (act === "sp1" || act === "sp2") {
      pace = act === "sp1" ? "normal" : "slow";
      q('[data-act="sp1"]').setAttribute("aria-pressed", String(pace === "normal"));
      q('[data-act="sp2"]').setAttribute("aria-pressed", String(pace === "slow"));
    } else inst.scene?.camera(act);
  };
  root.addEventListener("click", onClick);
  ui.range.addEventListener("input", e => { stop(); seek(+e.target.value); });
  ui.range.addEventListener("keydown", e => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); step(d); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); stop(); seek(e.key === "Home" ? 0 : beats.total || 0); }
  });
  const onKey = e => { if (e.key === "Escape" && inst.selected) select(null); };
  const onVis = () => { if (document.hidden) pause(); };
  document.addEventListener("keydown", onKey);
  document.addEventListener("visibilitychange", onVis);

  // which way the steps inside a block climb: "right" or "left"
  const setStairs = d => { inst.stairs = stairMode(d); inst.scene?.setStairs(inst.stairs); };
  Object.assign(inst, {
    load, select, setStairs, redraw: draw, step, goTo, play, pause,
    get state() { return lastState; },
    playlist: () => list,
    current: () => ({ k: stepAt(pos), total: list.length, playing: !!run && run.kind === "play", held: isHeld(stepAt(pos)), ...variantInfo() }),
    isHeld,
    /* the reader answered decision k (or asked to see the run's choice): the board shows the choice from now on */
    answerGate(k) {
      if (!list[k] || list[k].t !== "gate" || answered().has(k)) return false;
      answered().add(k); renderEvents(); lastK = -2; draw(); return true;
    },
    useVariant(scnId, varId) {
      const s = inst.model.scenarios.find(x => x.id === scnId); if (!s) return false;
      const v = s.variants.find(x => x.id === varId) || s.variants[0];
      if (s === scn && v === variant) return true;
      scn = s; variant = v; useVariant(false); return true;
    },
  });
  setDrawer(drawerOpen);
  load(spec, false);

  // one orchestrated moment: play the first failure once when the board comes into view (off unless asked)
  let io = null;
  if (opts.autoplay === true && "IntersectionObserver" in window) {
    io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); io = null; setTimeout(() => { if (!run && pos === 0) play(); }, 700); } }, { threshold: 0.35 });
    io.observe(ui.stage);
  }
  // the 3D board loads on top; the recorder never waits for it
  const sceneUrl = opts.sceneUrl || new URL("./flow3d-scene.js", import.meta.url).href;
  let destroyed = false;
  const failTimer = setTimeout(() => { if (!inst.scene) fail("The 3D view is taking a while to load. The steps and run log already work."); }, 9000);
  function fail(msg) { ui.stage.classList.add("f3-failed"); ui.hint.hidden = true; if (msg) ui.stage.querySelector(".f3-why").textContent = msg; }
  import(sceneUrl).then(m => destroyed ? null : m.attach(inst).then(s => s ?? "nowebgl"))
    .then(s => {
      clearTimeout(failTimer);
      if (destroyed || !s) { s?.destroy?.(); return; }
      if (s === "nowebgl") return fail("This browser didn't start WebGL, so the 3D view is off. The steps and run log still play every step.");
      inst.scene = s; ui.stage.classList.remove("f3-failed"); ui.hint.hidden = false; draw();
    })
    .catch(err => { clearTimeout(failTimer); if (destroyed) return; console.warn("[flow3d] 3D view unavailable:", err); fail("The 3D view didn't load. The steps and run log still play every step."); });

  inst.destroy = () => {
    destroyed = true; clearTimeout(failTimer); stop(); io?.disconnect(); inst.scene?.destroy(); inst.scene = null;
    root.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey); document.removeEventListener("visibilitychange", onVis);
    root.replaceChildren(); root.classList.remove("f3");
  };
  return inst;
}
