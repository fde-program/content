/* The flat figure stays in the page: it is the fallback when WebGL or the CDN is missing, and its label is what
   screen readers get. The chips are the keyboard path. Renders only while something moves. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const W = 3, D = 1.7, H = 4.4;
const SW = 2.66, SD = 1.42, GAP = 0.04, BASE = 0.05;

// Bottom to top. at is the figure state where a piece enters.
const ITEMS = [
  { id: "sys", name: "System prompt", tone: "guard", h: 0.6, at: 1 },
  { id: "shots", name: "Few-shot examples", tone: "model", h: 0.45, at: 2 },
  { id: "ctx1", name: "Retrieved context", tone: "data", h: 0.37, at: 3, part: 0 },
  { id: "ctx2", name: "Retrieved context", tone: "data", h: 0.37, at: 3, part: 1 },
  { id: "ctx3", name: "Retrieved context", tone: "data", h: 0.37, at: 3, part: 2 },
  ...[1, 2, 3, 4, 5, 6].map(n => ({ id: "h" + n, name: "Conversation history", tone: "flow", h: 0.34, at: 4, turn: n })),
  { id: "q", name: "User question", tone: "accent", h: 0.28, at: 5 }
];
const EVICT = ["sys", "h1"];                    // the oldest tokens go first
const WHAT = {
  sys: "The rules, paid for on every single call.",
  shots: "Teaches format by example. Every example is tokens, forever.",
  ctx: "Retrieved documents usually dwarf everything else. More text is budget spent, not intelligence.",
  hist: "Re-sent on every turn, so it grows until something has to leave.",
  q: "The actual question. Often the smallest slice in the room.",
  ans: "Whatever the input left. Overfill the input and there is no room to think.",
  tok: "Written one token at a time. Temperature and top-p shape each pick.",
  fact: "Never placed in the window, so the model fills the gap with plausible text.",
  evicted: "Pushed out of the front when history overflowed. The model no longer sees it.",
  ceil: "The hard limit. Nothing goes past it; something older has to leave instead."
};
const keyOf = id => id.startsWith("ctx") ? "ctx" : /^h\d$/.test(id) ? "hist" : id;
const NAMES = { sys: "System prompt", shots: "Few-shot examples", ctx: "Retrieved context", hist: "Conversation history",
  q: "User question", ans: "Room to answer", tok: "Sampled tokens", fact: "Needed fact", ceil: "Hard limit" };

export function mount(fig, opts = {}) {
  const reduce = opts.reduce || { matches: false };
  const stage = fig.querySelector(".cw-stage");
  if (!stage) return null;
  const test = document.createElement("canvas");
  if (!(test.getContext("webgl2") || test.getContext("webgl"))) return null;

  const wrap = h("div", "cw3");
  const view = h("div", "cw3-view");
  const tags = h("div", "cw3-tags"); tags.setAttribute("aria-hidden", "true");
  const meter = h("div", "cw3-meter");
  meter.innerHTML = '<span class="cw3-meter-bar"><i class="cw3-used"></i><i class="cw3-over"></i></span><span class="cw3-meter-t num"></span>';
  const hint = h("p", "cw3-hint", window.matchMedia("(pointer: coarse)").matches ? "Drag to turn it. Tap a slice to read it." : "Drag to turn it. Hover or click a slice to read it.");
  const reset = h("button", "cw3-reset", "Straighten"); reset.type = "button"; reset.hidden = true;
  view.append(tags, reset);
  const chips = h("div", "cw3-chips"); chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "What is in the window");
  const line = h("p", "cw3-line"); line.setAttribute("aria-live", "polite");
  wrap.append(view, meter, chips, line, hint);
  stage.before(wrap);
  fig.setAttribute("data-3d", "");

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = "cw3-canvas";
  renderer.domElement.setAttribute("aria-hidden", "true");
  view.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const pivot = new THREE.Group(); scene.add(pivot);
  const world = new THREE.Group(); world.position.y = -H / 2; pivot.add(world);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-3, 7, 6); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(4, 2, -3); scene.add(fill);

  const C = {};
  const css = (n, f) => getComputedStyle(fig).getPropertyValue(n).trim() || f;   // the figure's own ground: a lesson's board is dark in both themes
  function readColors() {
    C.text = css("--text", "#1c1e22"); C.muted = css("--text-muted", "#5b6170"); C.hair = css("--hairline", "#dadee4");
    C.accent = css("--accent", "#e8590c"); C.fault = css("--fault", "#c22a2a"); C.amber = css("--degraded", "#a35200");
    C.guard = css("--f3-k-guard", "#c2477a"); C.model = css("--f3-k-model", "#7a52d9"); C.data = css("--f3-k-data", "#1d8aa0"); C.flow = css("--f3-k-flow", "#8a7a60");
    C.surface = css("--surface-1", "#ffffff"); C.dark = !!opts.dark || (document.documentElement.getAttribute("data-theme") || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
  }
  readColors();

  const glassMat = new THREE.MeshPhysicalMaterial({ color: C.surface, transparent: true, opacity: 0.1, roughness: 0.15, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), glassMat); glass.position.y = H / 2; glass.renderOrder = 2; world.add(glass);
  const edgeMat = new THREE.LineBasicMaterial({ color: C.muted, transparent: true, opacity: 0.55 });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)), edgeMat); edges.position.y = H / 2; world.add(edges);
  const floorMat = new THREE.MeshStandardMaterial({ color: C.hair, roughness: 0.9, transparent: true, opacity: 0.6 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, D), floorMat); floor.position.y = 0.015; world.add(floor);
  const ceilMat = new THREE.MeshStandardMaterial({ color: C.accent, emissive: C.accent, emissiveIntensity: 0.35, roughness: 0.4, transparent: true, opacity: 0.9 });
  const ceil = new THREE.Mesh(new RoundedBoxGeometry(W + 0.12, 0.06, D + 0.12, 2, 0.02), ceilMat); ceil.position.y = H + 0.03; ceil.userData.key = "ceil"; world.add(ceil);

  const geoCache = {};
  const geo = hh => geoCache[hh] || (geoCache[hh] = new RoundedBoxGeometry(SW, hh, SD, 3, Math.min(0.06, hh / 3)));
  const pieces = ITEMS.map((it, i) => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05, transparent: true, opacity: 0, emissiveIntensity: 0 });
    const m = new THREE.Mesh(geo(it.h), mat);
    m.userData = { ...it, key: keyOf(it.id), i };
    m.visible = false;
    world.add(m);
    return { it, m, cur: { y: BASE + it.h / 2 + 2.2, z: 0, o: 0, s: 1 }, to: null, from: null, t0: 0, dur: 0 };
  });
  const ansMat = new THREE.MeshBasicMaterial({ color: C.muted, transparent: true, opacity: 0, depthWrite: false });
  const ans = new THREE.Mesh(new THREE.BoxGeometry(SW, 1, SD), ansMat); ans.userData = { key: "ans" }; ans.visible = false; world.add(ans);
  const ansLineMat = new THREE.LineDashedMaterial({ color: C.muted, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0 });
  const ansLine = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(SW, 1, SD)), ansLineMat); ansLine.computeLineDistances(); world.add(ansLine);
  const TOK = 16, tokGeo = new RoundedBoxGeometry(0.15, 0.13, 0.15, 2, 0.03);
  const tokMat = new THREE.MeshStandardMaterial({ color: C.text, roughness: 0.4, transparent: true, opacity: 0 });
  const toks = Array.from({ length: TOK }, (_, k) => { const t = new THREE.Mesh(tokGeo, tokMat); t.userData = { key: "tok" }; t.visible = false; world.add(t); return t; });
  const factMat = new THREE.MeshStandardMaterial({ color: C.amber, emissive: C.amber, emissiveIntensity: 0.25, roughness: 0.35, transparent: true, opacity: 0 });
  const fact = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.42, 0.42, 3, 0.07), factMat); fact.userData = { key: "fact" }; fact.position.set(W / 2 + 0.95, H * 0.62, 0.2); fact.visible = false; world.add(fact);
  const tetherMat = new THREE.LineDashedMaterial({ color: C.amber, dashSize: 0.07, gapSize: 0.06, transparent: true, opacity: 0 });
  const tether = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(W / 2 + 0.74, H * 0.62, 0.2), new THREE.Vector3(W / 2 + 0.04, H * 0.62, 0.2)]), tetherMat);
  tether.computeLineDistances(); world.add(tether);

  function paint() {
    glassMat.color.set(C.surface); glassMat.opacity = C.dark ? 0.07 : 0.16;
    edgeMat.color.set(C.muted); floorMat.color.set(C.hair); ceilMat.color.set(C.accent); ceilMat.emissive.set(C.accent);
    pieces.forEach(p => {
      const c = new THREE.Color(C[p.it.tone] || C.text);
      if (p.it.part != null) c.lerp(new THREE.Color(C.dark ? "#ffffff" : C.surface), p.it.part * 0.12);
      if (p.it.turn != null) c.lerp(new THREE.Color(C.dark ? "#ffffff" : C.surface), (6 - p.it.turn) * 0.035);
      p.m.material.color.copy(c); p.m.material.emissive = p.m.material.emissive || new THREE.Color(); p.m.material.emissive.copy(c);
    });
    ansMat.color.set(C.muted); ansLineMat.color.set(C.muted); factMat.color.set(C.amber); factMat.emissive.set(C.amber); tetherMat.color.set(C.amber);
    tokMat.color.set(state >= 8 ? C.amber : C.text);
    wake();
  }

  let state = -1, phase = 7, phaseTimer = 0, over = false;
  function layout(s, ph) {
    const out = {}; let y = BASE, top = BASE;
    const evicting = s > 4 || (s === 4 && ph >= 7);
    // where everything sits before eviction, so the evicted slices leave from where they were
    ITEMS.forEach(it => {
      const shown = s > it.at || (s === it.at && (it.turn == null || it.turn <= ph));
      if (!shown) { out[it.id] = { y: Math.max(y, H * 0.75) + 1.6 + it.h, z: 0, o: 0, s: 1, hide: true }; return; }
      out[it.id] = { y: y + it.h / 2, z: 0, o: 1, s: 1 };
      y += it.h + GAP;
    });
    top = y;
    if (evicting) {
      y = BASE;
      ITEMS.forEach(it => {
        const o = out[it.id];
        if (o.hide) return;
        if (EVICT.includes(it.id)) { o.z = D * 1.55; o.o = 0; o.s = 0.9; o.gone = true; return; }
        o.y = y + it.h / 2; y += it.h + GAP;
      });
      top = y;
    }
    return { at: out, top };
  }

  const answerBox = { y0: 0, y1: 0 };
  function apply(s, ph, instant) {
    const L = layout(s, ph);
    const now = performance.now();
    over = L.top - GAP > H + 0.001;
    pieces.forEach((p, i) => {
      const t = L.at[p.it.id];
      const entering = !p.m.visible && !t.hide;
      if (entering) { p.cur = { y: t.y + 1.4, z: 0, o: 0, s: 1 }; p.m.visible = true; }
      p.from = { ...p.cur }; p.to = t; p.t0 = now + (entering && p.it.at === s ? 0 : 0); p.dur = instant ? 0 : t.gone ? 900 : entering ? 620 : 520;
    });
    const showAns = s >= 6;
    answerBox.y0 = L.top; answerBox.y1 = H - 0.02;
    const hgt = Math.max(0.05, answerBox.y1 - answerBox.y0);
    ans.scale.y = hgt; ansLine.scale.y = hgt; ans.position.y = ansLine.position.y = answerBox.y0 + hgt / 2;
    fadeTo(ansMat, showAns ? (C.dark ? 0.12 : 0.09) : 0, instant); fadeTo(ansLineMat, showAns ? 0.9 : 0, instant);
    ans.visible = showAns;
    const per = 8, sx = SW / per, rows = 2;
    toks.forEach((t, k) => {
      const show = s >= 7 && k < per * rows;
      const r = Math.floor(k / per), c = k % per;
      t.position.set(-SW / 2 + sx * (c + 0.5), answerBox.y0 + 0.09 + r * 0.16, 0);
      t.userData.delay = instant ? 0 : k * 110;
      t.userData.show = show;
    });
    tokMat.color.set(s >= 8 ? C.amber : C.text);
    fadeTo(tokMat, s >= 7 ? 1 : 0, instant);
    toks.forEach(t => { t.visible = s >= 7; });
    tokStart = now;
    fact.visible = s >= 8; fadeTo(factMat, s >= 8 ? 1 : 0, instant); fadeTo(tetherMat, s >= 8 ? 0.95 : 0, instant);
    ceilMat.emissiveIntensity = over ? 1.1 : 0.35;
    updateMeter(L, s);
    renderChips(s, L);
    wake();
  }

  const fades = new Map();
  function fadeTo(mat, o, instant) { if (instant) { mat.opacity = o; fades.delete(mat); } else fades.set(mat, { from: mat.opacity, to: o, t0: performance.now(), dur: 520 }); }

  function set(s) {
    if (s === state) return;
    const prev = state;
    state = s;
    clearTimeout(phaseTimer);
    const instant = reduce.matches || prev === -1;
    if (s === 4 && prev < 4 && !instant) {
      phase = 0;
      const tick = () => {
        phase++;
        apply(4, phase, false);
        if (phase < 7) phaseTimer = setTimeout(tick, phase === 6 ? 1100 : 420);
      };
      tick();
    } else { phase = 7; apply(s, 7, instant); }
    paint();
  }

  const usedEl = meter.querySelector(".cw3-used"), overEl = meter.querySelector(".cw3-over"), meterT = meter.querySelector(".cw3-meter-t");
  function updateMeter(L, s) {
    const used = Math.max(0, L.top - GAP - BASE) / (H - BASE);
    const pct = Math.round(used * 100);
    usedEl.style.width = Math.min(100, pct) + "%";
    overEl.style.width = pct > 100 ? Math.min(30, pct - 100) + "%" : "0%";
    meter.toggleAttribute("data-over", pct > 100);
    meterT.textContent = s < 1 ? "Empty. Every slice below costs tokens." :
      pct > 100 ? "Over the limit by " + (pct - 100) + "%. Something has to leave." :
      s >= 6 ? pct + "% used by the input, " + (100 - pct) + "% left to answer" : pct + "% of the window used";
  }

  let picked = null, hovered = null;
  function chipList(s, L) {
    const list = [];
    if (s >= 1 && !(s >= 4 && phase >= 7)) list.push("sys");
    if (s >= 2) list.push("shots");
    if (s >= 3) list.push("ctx");
    if (s >= 4) list.push("hist");
    if (s >= 4 && phase >= 7) list.push("evicted");
    if (s >= 5) list.push("q");
    if (s >= 6) list.push("ans");
    if (s >= 7) list.push("tok");
    if (s >= 8) list.push("fact");
    list.push("ceil");
    return list;
  }
  function renderChips(s, L) {
    const list = chipList(s, L);
    const key = list.join();
    if (chips._k !== key) {
      chips._k = key;
      chips.innerHTML = list.map(k => '<button type="button" class="cw3-chip" data-k="' + k + '"' + (k === picked ? ' aria-pressed="true"' : ' aria-pressed="false"') +
        ' data-tone="' + toneOf(k) + '"><i aria-hidden="true"></i>' + (k === "evicted" ? "Evicted" : NAMES[k]) + "</button>").join("");
      if (picked && !list.includes(picked)) pick(null);
    }
  }
  function toneOf(k) { return { sys: "guard", shots: "model", ctx: "data", hist: "flow", q: "accent", ans: "ghost", tok: "text", fact: "amber", evicted: "fault", ceil: "accent" }[k] || ""; }
  function describe(k) { return k ? (k === "evicted" ? "Evicted: the system prompt and the oldest turn" : NAMES[k]) + ". " + (WHAT[k] || "") : ""; }
  function showLine() {
    const k = hovered || picked;
    line.innerHTML = k ? "<b>" + (k === "evicted" ? "Evicted" : NAMES[k]) + "</b> " + WHAT[k] : "";
    line.toggleAttribute("data-on", !!k);
    highlight(k); wake();
  }
  function pick(k) {
    picked = k === picked ? null : k;
    chips.querySelectorAll(".cw3-chip").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === picked)));
    showLine();
  }
  chips.addEventListener("click", e => { const b = e.target.closest(".cw3-chip"); if (b) pick(b.dataset.k); });
  chips.addEventListener("pointerover", e => { const b = e.target.closest(".cw3-chip"); if (b && e.pointerType === "mouse") { hovered = b.dataset.k; showLine(); } });
  chips.addEventListener("pointerout", e => { if (e.target.closest(".cw3-chip") && e.pointerType === "mouse") { hovered = null; showLine(); } });
  chips.addEventListener("focusin", e => { const b = e.target.closest(".cw3-chip"); if (b) { hovered = b.dataset.k; showLine(); } });
  chips.addEventListener("focusout", () => { hovered = null; showLine(); });

  function highlight(k) {
    pieces.forEach(p => { p.m.material.emissiveIntensity = k && (p.m.userData.key === k || (k === "evicted" && EVICT.includes(p.it.id))) ? 0.55 : 0.0; });
    fact.scale.setScalar(k === "fact" ? 1.15 : 1);
    ceilMat.emissiveIntensity = k === "ceil" ? 1 : over ? 1.1 : 0.35;
    tokMat.emissiveIntensity = 0;
    if (k === "evicted" && state >= 4) ghostEvicted(true); else ghostEvicted(false);
  }
  let showingGhost = false;
  function ghostEvicted(on) {
    if (on === showingGhost) return; showingGhost = on;
    pieces.forEach(p => { if (EVICT.includes(p.it.id) && p.to && p.to.gone) { p.from = { ...p.cur }; p.to = { ...p.to, o: on ? 0.35 : 0 }; p.t0 = performance.now(); p.dur = 320; p.m.visible = true; } });
  }

  const tagEls = { newest: h("span", "cw3-tag"), ceil: h("span", "cw3-tag cw3-tag-ceil", "Hard limit"), fact: h("span", "cw3-tag cw3-tag-fact", "Needed fact"), out: h("span", "cw3-tag cw3-tag-out", "Evicted") };
  Object.values(tagEls).forEach(t => tags.append(t));
  const v3 = new THREE.Vector3();
  function project(x, y, z) {
    v3.set(x, y, z); world.localToWorld(v3); v3.project(camera);
    return [(v3.x + 1) / 2 * vw, (1 - v3.y) / 2 * vh];
  }
  function placeTags() {
    let newest = null;
    if (state >= 1 && state <= 5) {
      for (let i = pieces.length - 1; i >= 0; i--) { const p = pieces[i]; if (p.it.at === state && p.to && !p.to.hide && !p.to.gone) { newest = p; break; } }
    }
    if (newest) tagEls.newest.textContent = state === 4 ? "History, turn " + Math.min(6, phase) : newest.it.name;
    const front = pieces[0], cube = 0.42 * fact.scale.x;
    at(tagEls.newest, newest, () => [[0, newest.cur.y, 0], [SW, newest.it.h, SD]], "right");
    at(tagEls.ceil, true, () => [[0, H + 0.03, 0], [W + 0.12, 0.06, D + 0.12]], "left");
    at(tagEls.fact, state >= 8, () => [fact.position.toArray(), [cube, cube, cube]], "top");
    at(tagEls.out, state >= 4 && phase >= 7 && front.cur.o < 0.5, () => [[0, front.cur.y, front.cur.z], [SW, front.it.h, SD]], project(0, front.cur.y, front.cur.z)[0] < vw / 2 ? "left" : "right");
  }
  // A label stands beside its block, on the far side when the near one has no room, clear of the Straighten button and
  // always whole inside the view.
  function at(el, on, box, side) {
    el.style.opacity = on ? "1" : "0";
    if (!on) return;
    const [mid, size] = box(), tw = el.offsetWidth, th = el.offsetHeight, xs = [], ys = [];
    for (let k = 0; k < 8; k++) {
      const [x, y] = project(...mid.map((c, i) => c + size[i] * (k >> i & 1 ? 0.5 : -0.5)));
      xs.push(x); ys.push(y);
    }
    const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
    const spot = { left: [l - tw - 8, (t + b - th) / 2], right: [r + 8, (t + b - th) / 2], top: [(l + r - tw) / 2, t - th - 4], bottom: [(l + r - tw) / 2, b + 4] };
    const under = reset.offsetTop + reset.offsetHeight + 4, onReset = ([x, y]) => !reset.hidden && x + tw > reset.offsetLeft - 4 && y < under;
    if (onReset(spot.right)) spot.right[1] = under;
    const fits = p => p[0] >= 2 && p[1] >= 2 && p[0] + tw <= vw - 2 && p[1] + th <= vh - 2 && !onReset(p);
    const [x, y] = [side, { left: "right", right: "left", top: "bottom" }[side]].map(s => spot[s]).find(fits) || spot[side];
    const into = (v, max) => Math.round(Math.max(2, Math.min(v, max - 2)));
    el.style.transform = "translate(" + into(x, vw - tw) + "px," + into(y, vh - th) + "px)";
  }

  const REST = { yaw: -0.52, pitch: 0.2 };
  const view3 = { yaw: REST.yaw, pitch: REST.pitch, tyaw: REST.yaw, tpitch: REST.pitch };
  let vw = 1, vh = 1;
  function fit() {
    vw = Math.max(1, view.clientWidth); vh = Math.max(1, view.clientHeight);
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    const half = THREE.MathUtils.degToRad(camera.fov / 2), tan = Math.tan(half);
    const needH = H / 2 + 0.75, needW = W / 2 + 1.5;
    const dist = Math.max(needH / tan, needW / (tan * camera.aspect)) + D;
    camera.position.set(0, 0.35, dist); camera.lookAt(0, 0.05, 0);
    camera.updateProjectionMatrix();
    wake();
  }
  const ro = new ResizeObserver(fit); ro.observe(view);

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function hitAt(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const targets = pieces.filter(p => p.m.visible && p.cur.o > 0.5).map(p => p.m).concat(state >= 8 ? [fact] : [], state >= 7 ? toks : [], state >= 6 ? [ans] : [], [ceil]);
    const hit = ray.intersectObjects(targets, false)[0];
    return hit ? hit.object.userData.key : null;
  }
  let drag = null;
  const canvas = renderer.domElement;
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("pointerdown", e => {
    drag = { x: e.clientX, y: e.clientY, yaw: view3.tyaw, pitch: view3.tpitch, moved: false, id: e.pointerId };
  });
  window.addEventListener("pointermove", e => {
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; try { canvas.setPointerCapture(e.pointerId); } catch (_) {} view.setAttribute("data-dragging", ""); }
      if (drag.moved) {
        view3.tyaw = THREE.MathUtils.clamp(drag.yaw + dx * 0.008, -1.25, 1.25);
        view3.tpitch = THREE.MathUtils.clamp(drag.pitch + dy * 0.005, -0.08, 0.6);
        reset.hidden = Math.abs(view3.tyaw - REST.yaw) < 0.05 && Math.abs(view3.tpitch - REST.pitch) < 0.05;
        wake();
      }
      return;
    }
    if (e.pointerType === "mouse" && e.target === canvas) {
      const k = hitAt(e);
      if (k !== hovered) { hovered = k; canvas.style.cursor = k ? "pointer" : "grab"; showLine(); }
    }
  });
  window.addEventListener("pointerup", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const was = drag; drag = null; view.removeAttribute("data-dragging");
    if (!was.moved && e.target === canvas) pick(hitAt(e));
  });
  window.addEventListener("pointercancel", e => { if (drag && drag.id === e.pointerId) { drag = null; view.removeAttribute("data-dragging"); } });
  canvas.addEventListener("pointerleave", () => { if (hovered && !drag) { hovered = null; showLine(); } });
  canvas.addEventListener("dblclick", straighten);
  reset.addEventListener("click", straighten);
  function straighten() { view3.tyaw = REST.yaw; view3.tpitch = REST.pitch; reset.hidden = true; wake(); }

  let raf = 0, tokStart = 0, visible = true;
  const ease = t => 1 - Math.pow(1 - t, 3);
  function wake() { if (!raf && visible) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    let busy = false;
    const k = reduce.matches ? 1 : 0.16;
    view3.yaw += (view3.tyaw - view3.yaw) * k; view3.pitch += (view3.tpitch - view3.pitch) * k;
    if (Math.abs(view3.tyaw - view3.yaw) > 0.0008 || Math.abs(view3.tpitch - view3.pitch) > 0.0008) busy = true;
    pivot.rotation.set(view3.pitch, view3.yaw, 0);
    pieces.forEach(p => {
      if (!p.to) return;
      const t = p.dur ? THREE.MathUtils.clamp((now - p.t0) / p.dur, 0, 1) : 1;
      const e = ease(t);
      for (const f of ["y", "z", "o", "s"]) p.cur[f] = p.from[f] + (p.to[f] - p.from[f]) * e;
      if (t < 1) busy = true;
      p.m.position.set(0, p.cur.y, p.cur.z);
      p.m.scale.setScalar(p.cur.s);
      p.m.material.opacity = p.cur.o;
      p.m.material.depthWrite = p.cur.o > 0.95;
      if (t >= 1 && p.cur.o < 0.01) p.m.visible = false;
    });
    fades.forEach((f, mat) => {
      const t = THREE.MathUtils.clamp((now - f.t0) / f.dur, 0, 1);
      mat.opacity = f.from + (f.to - f.from) * ease(t);
      if (t < 1) busy = true; else fades.delete(mat);
    });
    toks.forEach(t => {
      const tt = THREE.MathUtils.clamp((now - tokStart - t.userData.delay) / 260, 0, 1);
      const sc = t.userData.show ? ease(tt) : 0;
      t.scale.setScalar(Math.max(0.0001, sc));
      if (t.userData.show && tt < 1) busy = true;
    });
    if (over && !reduce.matches) { ceilMat.emissiveIntensity = 0.8 + 0.4 * Math.sin(now / 160); busy = true; }
    renderer.render(scene, camera);
    placeTags();
    if (busy || drag) wake();
  }
  const io = new IntersectionObserver(es => { visible = es.some(x => x.isIntersecting); if (visible) wake(); });
  io.observe(view);

  const themeMo = new MutationObserver(() => { readColors(); paint(); });
  themeMo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { readColors(); paint(); });

  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); fig.removeAttribute("data-3d"); wrap.hidden = true; });

  fit();
  set(opts.state ?? 0);
  return { set, el: wrap };
}

function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
