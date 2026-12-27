// The Mindset atlas map: one solid object per part, its notes circling it, and rods between the parts that connect.
// What is drawn follows from one id: a part, a note, or "" for the whole map. The words come from the page (atlas.js),
// the colors from --map-* in shell.css. Orange is the open place, what is joined to it, and the messages that travel.
import * as THREE from "three";
import { SOLID } from "./atlas-solids.js";

const RAD = Math.PI / 180, FOV = 24, TAN = Math.tan(FOV / 2 * RAD), TURN = Math.PI * 2;
// where the parts stand, for a wide map and for a tall one
const WIDE = { "what-is-fde": [-6.4, 3.6, -2], mindset: [-1.6, 2.7, 1.6], scenarios: [4.8, 4.1, -3.5], decomposition: [2.5, -2.7, 1], graphs: [-3.1, -3.7, -1], appmod: [7.2, -0.9, 0.4], resources: [-8.6, -1.6, -4] };
const TALL = { "what-is-fde": [-3.3, 5.6, -2], mindset: [1.1, 2.7, 1.6], scenarios: [4.4, 6.1, -3], decomposition: [-0.3, -1.5, 1], graphs: [-4.6, 1.1, -2], appmod: [3.9, -4.3, 0], resources: [-3.9, -5.6, -3] };
const REST = { az: 0.1, el: 0.1 }, DOT = 0.18, TAP_PX = 6, SLIDES = [0, 12, -12, 24, -24, 36, -36, 48, -48, 60, -60, 72, -72];
// damping under 1 goes a little past and settles
const SPRING = { camera: { pull: 7.5, damping: 0.95 }, part: { pull: 9, damping: 0.8 }, note: { pull: 10.5, damping: 0.62 } };
// what a computer without graphics help gives up, in this order
const STAGE = { full: 0, plain: 1, paused: 2 }, SLOW_MS = 36, ASLEEP_MS = 400;
const VERT = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
const DASH = "uniform vec3 uC; uniform float uA; uniform float uDash; varying vec2 vUv; void main(){ if(fract(vUv.y*uDash)>0.55) discard; gl_FragColor=vec4(uC,uA);\n#include <colorspace_fragment>\n }";
const ICON = { stop: '<path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>', go: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>' };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createAtlasMap(stage, world, on) {
  const { parts, notes, lines } = world, PART = Object.fromEntries(parts.map((b) => [b.id, b]));
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement, names = document.createElement("div");
  canvas.setAttribute("aria-hidden", "true"); names.className = "at-names";
  stage.prepend(canvas, names);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 200);
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), dark = matchMedia("(prefers-color-scheme: dark)");
  const ground = new THREE.Color(), hot = new THREE.Color(), line = new THREE.Color(), clay = new THREE.Color(), deep = new THREE.Color();
  const sun = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.03;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ depthWrite: false }));
  wall.receiveShadow = true; wall.renderOrder = -10; scene.add(sun, sun.target, rim, rim.target, sky, wall);

  let W = 0, H = 0, layout, at = "", hover = "", last = 0, frame = 0, turn = { az: 0, el: 0 }, plan = null, dead = false;
  // Kept here and not read from calm on each frame: in Chrome, reading `matches` first swallows the change event.
  let still = calm.matches;
  let clock = 0, paused = false, onscreen = true;
  const alive = () => !still && !paused && onscreen && !document.hidden;
  const size = (b) => (W < 360 ? 0.68 : W < 560 ? 0.84 : 1) * (1.12 + Math.min(9, b.notes.length) * 0.03);
  const near = {}; lines.forEach(([a, b]) => { (near[a] ||= []).push(b); (near[b] ||= []).push(a); });
  const seed = {}; [...parts.map((b) => b.id), ...Object.keys(notes)].forEach((id, i) => { seed[id] = (i * 2.399) % TURN; });
  const phase = {}, jolt = {}, beat = {};

  /* shapes */
  const dotG = new THREE.SphereGeometry(1, 28, 18), barG = new THREE.CylinderGeometry(1, 1, 1, 12), ringG = new THREE.TorusGeometry(1, 0.011, 8, 120);
  const solid = (g) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.62 })); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const dashed = () => { const m = new THREE.Mesh(barG, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: DASH, transparent: true, depthWrite: false, uniforms: { uC: { value: hot }, uA: { value: 1 }, uDash: { value: 1 } } })); m.userData.dash = true; scene.add(m); return m; };
  const messages = (n) => Array.from({ length: n }, () => { const m = new THREE.Mesh(dotG, new THREE.MeshStandardMaterial({ roughness: 0.5 })); m.castShadow = true; m.visible = false; scene.add(m); return m; });
  const ball = {}, dot = {}, twig = {}, track = {}, plane = {};
  parts.forEach((b, i) => {
    const o = SOLID[b.id](); scene.add(o.g); ball[b.id] = o;
    const m = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); scene.add(m); track[b.id] = m; phase[b.id] = 0;
    plane[b.id] = { tilt: (20 + (i * 7) % 12) * RAD, roll: [-14, 12, 9, -10, 15, -8, 13][i] * RAD, dir: i % 2 ? -1 : 1 };
  });
  Object.keys(notes).forEach((id) => { dot[id] = solid(dotG); twig[id] = solid(barG); });
  const web = lines.map((l) => ({ l, m: solid(barG), msgs: messages(3) })), runner = messages(1)[0];
  const seen = new Set(), ties = [];
  Object.keys(notes).forEach((a) => notes[a].far.forEach((b) => { const k = [a, b].sort().join("|"); if (!seen.has(k)) { seen.add(k); ties.push({ l: [a, b], m: dashed() }); } }));

  /* values that move toward where they should be */
  const eased = new Map(), speed = new Map(); let busy = false, dt = 0, snap = true, frames = [], stageNow = STAGE.full;
  function ease(k, to, ms = 140) {
    let v = eased.has(k) ? eased.get(k) : to;
    v = snap ? to : v + (to - v) * (1 - Math.exp(-dt / ms));
    if (Math.abs(to - v) < 0.0008) v = to; else busy = true;
    eased.set(k, v); return v;
  }
  function spring(k, to, { pull, damping }) {
    let x = eased.has(k) ? eased.get(k) : to, v = speed.get(k) || 0;
    if (snap) { x = to; v = 0; } else {
      const n = Math.max(1, Math.ceil(dt / 8)), h = dt / n / 1000;
      for (let i = 0; i < n; i++) { v += (pull * pull * (to - x) - 2 * damping * pull * v) * h; x += v * h; }
      if (Math.abs(to - x) < 0.0008 && Math.abs(v) < 0.008) { x = to; v = 0; } else busy = true;
    }
    eased.set(k, x); speed.set(k, v); return x;
  }
  const springV = (k, v, how) => V(spring(k + "x", v.x, how), spring(k + "y", v.y, how), spring(k + "z", v.z, how));
  const basis = (az, el) => { const f = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), r = V(Math.cos(az), 0, -Math.sin(az)); return { f, r, u: f.clone().cross(r) }; };
  const by = (o, b, x, y, z) => o.clone().addScaledVector(b.r, x).addScaledVector(b.u, y).addScaledVector(b.f, z);
  const stand = (c, s) => { const b = basis(s.az, s.el); c.position.copy(by(s.o, b, 0, 0, s.d)); c.up.copy(b.u); c.lookAt(s.o); c.updateMatrixWorld(); };
  const put = (c, v) => { const q = v.clone().applyMatrix4(c.matrixWorldInverse), k = H / (2 * TAN * -q.z); return { x: W / 2 + q.x * k, y: H / 2 - q.y * k, k }; };

  /* where everything stands for one state: positions, camera, and which names show on which side */
  const home = (id) => V(layout[id][0], layout[id][1], layout[id][2] * 0.3);
  const circle = (list, r) => list.map((id, i) => { const a = (212 - ((i + 0.5) / list.length) * 244) * RAD; return [id, Math.cos(a) * r, Math.sin(a) * r, -0.4]; });
  function spread(list, rx, ry) {
    const L = Math.floor(list.length / 2), R = list.length - L;
    return list.map((id, i) => {
      const left = i < L, n = left ? L : R, k = left ? i : i - L, t = n === 1 ? 0.5 : k / (n - 1);
      const y = (left ? -1 + 2 * t : 1 - 2 * t) * ry * (n === 1 ? 0 : n === 2 ? 0.55 : 0.92);
      return [id, (left ? -1 : 1) * rx * Math.sqrt(1 - 0.72 * (y / ry) ** 2), y, [0.5, -0.5, 0.15][i % 3]];
    });
  }
  function wholeMap(p, tmp, small) {
    const s = { ...REST, o: V(0, 0, 0), d: 40 };
    for (let i = 0; i < 24; i++) {
      stand(tmp, s); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      parts.forEach((x) => { const q = put(tmp, p.pos[x.id]), R = (size(x) + 1.05) * q.k, w = Math.max(R, small ? 54 : 78); x0 = Math.min(x0, q.x - w); x1 = Math.max(x1, q.x + w); y0 = Math.min(y0, q.y - R); y1 = Math.max(y1, q.y + R + 14); });
      const z = H / (2 * TAN * s.d), m = small ? 12 : 22;
      s.o = by(s.o, basis(s.az, s.el), ((x0 + x1) / 2 - W / 2) / z, (H / 2 - (y0 + y1) / 2) / z, 0);
      s.d *= Math.max((x1 - x0) / (W - 2 * m), (y1 - y0) / (H - 2 * m)) ** 0.8;
    }
    return s;
  }
  function think() {
    const n = notes[at], b = n ? PART[n.b] : PART[at], parent = n ? (n.up || (n.deep.length ? at : "")) : "", hub = parent || (b ? b.id : "");
    const p = { b: b && b.id, hub, parent, pos: {}, cam: null, out: new Set(), lit: new Set() };
    const small = W < 560, tmp = new THREE.PerspectiveCamera(FOV, W / H, 0.5, 200), stack = (id) => notes[id].deep.forEach((d) => { p.pos[d] = p.pos[id]; });
    parts.forEach((x) => {
      const o = home(x.id); if (b && x !== b) { o.addScaledVector(o.clone().sub(home(b.id)), 0.3); o.z -= 4; }
      p.pos[x.id] = o;
      circle(x.notes, size(x) + 0.56).forEach(([id, dx, dy, dz]) => { p.pos[id] = by(o, basis(REST.az, REST.el), dx, dy, dz); stack(id); });
    });
    if (!b) p.cam = wholeMap(p, tmp, small);
    else {
      const side = layout[b.id][0] > 0 ? -1 : 1, s = { az: REST.az + side * 26 * RAD, el: 14 * RAD }, g = basis(s.az, s.el);
      const z = W < 360 ? 34 : small ? 40 : Math.min(W, H) * 0.115, words = small ? 112 : 186, top = small ? 58 : 48;
      const rx = Math.max(W < 360 ? 52 : small ? 72 : 120, Math.min(W / 2 - words - 16, 250)) / z, ry = Math.min((H - top) / 2 - (small ? 36 : 50), 285) / z;
      let c = by(home(b.id), g, 0, 0, 8); p.pos[b.id] = c;
      spread(b.notes, rx, ry).forEach(([id, dx, dy, dz]) => { p.pos[id] = by(c, g, dx, dy, dz); stack(id); });
      if (parent) {
        c = by(c, g, 0, 0, 7); p.pos[b.id] = by(c, g, 0, ry * 1.02, -9);
        b.notes.forEach((id) => { if (id !== parent) p.pos[id] = by(p.pos[id], g, 0, ry, -8); });
        p.pos[parent] = c;
        spread(notes[parent].deep, rx, ry * (small ? 1.35 : 0.72)).forEach(([id, dx, dy, dz]) => { p.pos[id] = by(c, g, dx, dy, dz); p.out.add(id); });
      }
      p.cam = { ...s, o: by(c, g, 0, top / 2 / z, 0), d: H / (2 * TAN * z) };
      const family = parent ? notes[parent].deep : b.notes;
      if (n && !small) n.far.filter((f) => !family.includes(f)).forEach((f, i, l) => { p.pos[f] = by(p.pos[hub], g, (i - (l.length - 1) / 2) * 176 / z, -ry * 0.74, 0.3); });
      p.lit.add(b.id); family.forEach((i) => p.lit.add(i));
      if (n) { p.lit.add(at); if (n.up) p.lit.add(n.up); if (!small) n.far.forEach((i) => p.lit.add(i)); }
    }
    plan = p; label(tmp);
  }

  /* names: real links over the picture, so Tab reaches them */
  const tag = new Map();
  function make(id, cls) {
    let a = tag.get(id);
    if (!a) {
      a = document.createElement("a"); a.href = "#at-" + id; a.textContent = (notes[id] || PART[id]).t.replace(/(\w)-(\w)/g, W < 360 ? "$1-$2" : "$1\u2011$2");
      names.append(a); tag.set(id, a);
      a.addEventListener("focus", () => point(id)); a.addEventListener("blur", () => point(""));
      a.addEventListener("pointerenter", () => point(id)); a.addEventListener("pointerleave", () => point(""));
    }
    a.className = cls; if (id === at) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
    return a;
  }
  const radius = (id) => PART[id] ? (plan.parent ? 0.55 : 1) * size(PART[id]) : id === plan.parent ? 0.5 : DOT * (id === at ? 1.8 : plan.b ? 1.35 : 1);
  let taken = [];   // the boxes the names and buttons fill, for the tip to keep clear of
  function label(c) {
    const p = plan, small = W < 560, want = [], walls = [], boxes = taken = [], keep = new Set();
    stand(c, { ...p.cam, az: p.cam.az + turn.az, el: p.cam.el + turn.el });
    const add = (id, cls, sides, max, must) => want.push({ id, cls, sides, max, must });
    if (!p.b) parts.forEach((b) => add(b.id, "at-big", ["b"], small ? 134 : 190, true));
    else {
      const here = (id) => id === at ? " is-here" : "";
      const partLast = !p.parent && W < 360 && p.b !== at;   // on a phone with a note open, the notes' names choose first
      if (!p.parent && !partLast) add(p.b, "at-big" + here(p.b), ["b"], small ? 112 : 190, true);
      if (p.parent) add(p.parent, "at-big" + here(p.parent), ["b"], small ? 130 : 220, true);
      (p.parent ? notes[p.parent].deep : PART[p.b].notes).forEach((id) => add(id, here(id), put(c, p.pos[id]).x < W / 2 ? ["l"] : ["r"], 0, true));
      if (p.parent) add(p.b, "at-big", ["r", "l"], small ? 112 : 190, false); else if (partLast) add(p.b, "at-big", ["b"], 112, false);
      if (notes[at] && !small) notes[at].far.forEach((id) => add(id, "is-far", ["b", "t", "r", "l"], 168, true));
    }
    want.forEach((w) => { const q = put(c, p.pos[w.id]); walls.push([q.x, q.y, radius(w.id) * q.k]); });
    [stage.querySelector(".at-back"), pause].forEach((x) => { if (x && !x.hidden) boxes.push([x.offsetLeft, x.offsetTop, x.offsetLeft + x.offsetWidth, x.offsetTop + x.offsetHeight]); });
    // on the whole map the outer names choose first: they have the least room
    const middle = (w) => Math.abs(put(c, p.pos[w.id]).x - W / 2), inTurn = p.b ? want : [...want].sort((a, b) => middle(b) - middle(a));
    inTurn.forEach((w) => {
      const a = make(w.id, w.cls), q = put(c, p.pos[w.id]), r = radius(w.id) * q.k + (PART[w.id] && p.b && !p.parent ? 17 : !p.b && small ? 12 : 7), room = w.sides[0] === "l" ? q.x - r - 6 : W - q.x - r - 6;
      a.hidden = false; a.style.maxWidth = Math.max(70, Math.min(w.max || 210, w.max ? 400 : room)) + "px";
      a.style.minWidth = ""; if (a.scrollWidth > a.clientWidth) a.style.minWidth = a.scrollWidth + "px";
      const bw = a.offsetWidth, bh = a.offsetHeight, last = w.sides[w.sides.length - 1];
      const spot = (s, slide, away = 0) => {
        const x = s === "l" ? q.x - r - bw : s === "r" ? q.x + r : q.x - bw / 2 + slide, y = s === "b" ? q.y + r + 2 + away : s === "t" ? q.y - r - bh - away : q.y - bh / 2 + slide;
        const X = Math.max(4, Math.min(W - bw - 4, x)), Y = Math.max(4, Math.min(H - bh - 4, y));
        return { s, X, Y, moved: Math.abs(X - x) + Math.abs(Y - y) > 2 };
      };
      const covers = (p1, gap) => boxes.some((o) => p1.X < o[2] + gap && o[0] < p1.X + bw + gap && p1.Y < o[3] + gap && o[1] < p1.Y + bh + gap);
      const onShape = (p1) => walls.some((o) => (!p.b || o[0] !== q.x) && Math.hypot(Math.max(p1.X - o[0], 0, o[0] - p1.X - bw), Math.max(p1.Y - o[1], 0, o[1] - p1.Y - bh)) < o[2]);
      // Beside its shape if it can. A name that must show may touch a shape or slide along, and is left out before it covers another.
      const beside = w.sides.map((s) => spot(s, 0));
      const any = w.must ? [spot(last, 0), ...beside, ...SLIDES.flatMap((d) => [...[...w.sides, "t", "b"].map((s) => spot(s, d)), spot("b", 0, d), spot("t", 0, d)])] : [], close = any.slice(0, any.length / 2);
      const place = beside.find((p1) => !p1.moved && !covers(p1, 2) && !onShape(p1)) || close.find((p1) => !covers(p1, 2) && !onShape(p1)) || any.find((p1) => !covers(p1, 2));
      if (place) { w.dx = place.X - q.x; w.dy = place.Y - q.y; a.dataset.side = place.s; boxes.push([place.X, place.Y, place.X + bw, place.Y + bh]); keep.add(w.id); }
      a._at = w;
    });
    tag.forEach((a, id) => { a.hidden = !keep.has(id); });
    const held = document.activeElement;
    want.filter((w) => keep.has(w.id)).forEach((w) => names.append(tag.get(w.id)));
    if (names.contains(held) && document.activeElement !== held) held.focus({ preventScroll: true });
  }

  /* drawing */
  const tone = (m, base, fade, here) => { m.color.copy(base).lerp(hot, here).lerp(ground, fade); m.emissive.copy(hot).multiplyScalar(0.16 * here); };
  function join(m, a, b, ra, rb, c, alpha, w) {
    m.visible = alpha > 0.02; if (!m.visible) return;
    const u0 = b.clone().sub(a).normalize(), s = a.clone().addScaledVector(u0, ra), e = b.clone().addScaledVector(u0, -rb), u = e.clone().sub(s), n = Math.max(0.001, u.length()); u.divideScalar(n);
    m.position.copy(s).add(e).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), u); m.scale.set(w, n, w);
    if (m.userData.dash) { m.material.uniforms.uC.value = c; m.material.uniforms.uA.value = alpha; m.material.uniforms.uDash.value = n / 0.3; } else { m.material.color.copy(ground).lerp(c, alpha); m.castShadow = false; }
  }
  function keepUp(now) {
    if (!alive() || !last) return;
    frames.push(now - last); if (frames.length < 40) return;
    const middle = frames.sort((a, b) => a - b)[20]; frames = []; if (middle <= SLOW_MS || middle >= ASLEEP_MS) return;
    if (stageNow === STAGE.full) { stageNow = STAGE.plain; sun.castShadow = false; renderer.setPixelRatio(1); renderer.setSize(W, H, false); } else if (stageNow === STAGE.plain) { stageNow = STAGE.paused; setPaused(true); }
  }
  function draw(now) {
    frame = 0; if (dead || !plan) return;
    keepUp(now); dt = Math.min(50, now - last || 16); last = now; busy = false; if (alive()) clock += dt; if (still) snap = true;
    const p = plan, c = p.cam, move = still ? 0 : 1;
    const s = { o: springV("c", c.o, SPRING.camera), d: spring("cd", c.d, SPRING.camera), az: ease("caz", c.az + turn.az, 190), el: ease("cel", c.el + turn.el, 190) };
    stand(cam, s);
    const px = (2 * TAN * s.d) / H, P = {}, R = {}, top = hover && (notes[hover] ? notes[hover].b : hover), inMap = ease("inMap", p.b ? 0 : 1, 200);
    const g = basis(ease("waz", c.az, 170), ease("wel", c.el, 170));
    wall.position.copy(by(s.o, g, 0, 0, -ease("wd", p.b ? 1.5 : 1.9, 170))); wall.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(g.r, g.u, g.f));
    const half = TAN * s.d * Math.max(1, W / H) * 1.25, cs = sun.shadow.camera; sun.target.position.copy(s.o); sun.position.copy(by(s.o, g, -8, 12, 25)); sun.target.updateMatrixWorld();
    cs.left = cs.bottom = -half; cs.right = cs.top = half; cs.near = 1; cs.far = 60; cs.updateProjectionMatrix();
    rim.position.copy(by(s.o, g, 14, 7, -16)); rim.target.position.copy(s.o); rim.target.updateMatrixWorld();
    // whatever is pointed at or open holds still, so it is easy to press
    const held = (id) => id === hover || id === at || (notes[hover] && notes[hover].b === id && !p.b);
    const sway = {}, bob = (id, amp) => { const k = amp * move * ease("k" + id, held(id) ? 0 : 1, 260), q = seed[id]; return sway[id] = g.r.clone().multiplyScalar(Math.sin(clock * 0.00062 + q) * k * 0.6).addScaledVector(g.u, Math.sin(clock * 0.00087 + q * 1.7) * k).addScaledVector(g.f, Math.sin(clock * 0.00047 + q * 2.3) * k); };
    Object.keys(jolt).forEach((id) => { jolt[id] *= Math.exp(-dt / 330); if (still || jolt[id] < 0.01) delete jolt[id]; else busy = true; });
    const kin = top && !p.b ? new Set([top, ...(near[top] || [])]) : null;
    parts.forEach((b) => {
      const id = b.id, m = ball[id], shown = !p.b || p.lit.has(id), o = P[id] = springV(id, p.pos[id], SPRING.part).add(bob(id, p.b ? 0.05 : 0.17));
      const up = ease("h" + id, hover === id || at === id ? 1 : 0, 110), here = ease("a" + id, at === id ? 1 : 0, 110), r = R[id] = ease("r" + id, shown ? radius(id) : 0.001, 120);
      m.g.visible = r > 0.02; m.g.position.copy(o).addScaledVector(g.f, 0.35 * up); m.g.scale.setScalar(r * (1 + 0.06 * up));
      m.g.rotation.set(-c.el + 0.2, c.az - 0.5 + (m.face || 0) + 0.3 * up * move + 0.12 * move * Math.sin(clock * 0.0005 + seed[id]), 0);
      const hit = jolt[id] ? Math.sin(Math.min(1, 1 - jolt[id]) * Math.PI) : 0; m.act(Math.min(1.25, up + hit)); if (hit) m.g.scale.multiplyScalar(1 + 0.05 * hit);
      const dim = ease("dim" + id, kin && !kin.has(id) ? 0.62 : 0, 130);
      m.mats.forEach((x) => tone(x, x.userData.base, dim, x.userData.lit ? here : 0));
      const w = plane[id], open = ease("op" + id, top === id && !p.b ? 1 : 0, 200);
      if (alive()) phase[id] += dt * 0.00034 * w.dir * (1 - 0.97 * open);
      const lift = g.u.clone().multiplyScalar(Math.cos(w.roll)).addScaledVector(g.r, -Math.sin(w.roll));
      w.X = g.r.clone().multiplyScalar(Math.cos(w.roll)).addScaledVector(g.u, Math.sin(w.roll)); w.Y = g.f.clone().multiplyScalar(Math.cos(w.tilt)).addScaledVector(lift, -Math.sin(w.tilt));
      w.c = m.g.position.clone(); w.r = (size(b) + 0.5) * (1 + 0.16 * open) * inMap; w.dim = dim;
      const t = track[id]; t.visible = inMap > 0.03; t.position.copy(w.c); t.scale.setScalar(Math.max(0.001, w.r)); t.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(w.X, w.Y, w.X.clone().cross(w.Y)));
      t.material.color.copy(line).lerp(deep, open); t.material.opacity = inMap * (0.6 + 0.4 * open) * (1 - 0.8 * dim);
    });
    const circling = (id, n) => {
      const rest = springV(id, p.pos[id], SPRING.note).add(bob(id, 0.055)); if (inMap < 0.002) return rest;
      const list = PART[n.b].notes, i = Math.max(0, list.indexOf(n.up || id)), a = phase[n.b] + (i / list.length) * TURN, w = plane[n.b];
      return rest.lerp(w.c.clone().addScaledVector(w.X, Math.cos(a) * w.r).addScaledVector(w.Y, Math.sin(a) * w.r), inMap);
    };
    Object.keys(notes).forEach((id) => {
      const n = notes[id], out = !n.up || p.out.has(id) || !!(notes[at] && W >= 560 && notes[at].far.includes(id)), shown = !p.b || p.lit.has(id), o = P[id] = circling(id, n);
      const up = ease("h" + id, id === at || id === hover ? 1 : 0, 90), here = ease("a" + id, id === at ? 1 : 0, 90), m = dot[id];
      const r = R[id] = ease("r" + id, out && shown ? radius(id) * (id === hover ? 1.45 : 1) : 0.001, 110) * (1 + 0.5 * (jolt[id] || 0));
      m.visible = r > 0.01; m.position.copy(o); m.scale.setScalar(r); tone(m.material, clay, !p.b ? plane[n.b].dim : 0, here);
      const from = n.up || n.b;
      join(twig[id], P[from] || p.pos[from], o, (R[from] || 0.2) * (notes[from] ? 0.9 : 0.25), r * 0.9, up > 0.5 ? (id === at ? hot : deep) : clay, m.visible ? ease("t" + id, up ? 1 : 0.72) * (1 - inMap) * (p.b && n.b !== p.b ? 0 : 1) : 0, px * (id === at ? 2 : 1.35));
    });
    // Messages: one crosses each link in turn, and the part it reaches reacts. Pointing at a part sends them out from it.
    const run = (m, a, b, k, r, show) => {
      m.visible = show; if (!show) return;
      const u = P[b].clone().sub(P[a]), n = u.length(), s0 = R[a] * 0.7, s1 = n - R[b] * 0.7; u.divideScalar(n);
      m.position.copy(P[a]).addScaledVector(u, s0 + (s1 - s0) * k); m.scale.setScalar(r * Math.sin(Math.PI * Math.min(1, Math.max(0.04, Math.min(k, 1 - k) * 5)) / 2)); m.material.color.copy(hot); m.material.emissive.copy(hot).multiplyScalar(0.25);
    };
    web.forEach(({ l: [a, b], m, msgs }, i) => {
      const mine = !p.b && (top === a || top === b), quiet = p.b || (top && !mine) || !move;
      join(m, P[a], P[b], R[a] * 0.25, R[b] * 0.25, mine ? clay : line, p.b ? 0 : ease("w" + a + b, mine ? 1 : 0.62), px * ease("W" + a + b, mine ? 3 : 2));
      msgs.forEach((x, j) => {
        const t = clock * (mine ? 0.00075 : 0.0003) + (mine ? j / 3 : i * 0.41), lap = Math.floor(t), k = mine ? t - lap : (t - lap) * 2, from = mine ? top : lap % 2 ? b : a, to = from === a ? b : a, key = a + b + j;
        run(x, from, to, k, 0.15, !quiet && (mine || (j === 0 && k < 1)));
        const now1 = mine ? "m" + lap : "q" + lap + (k >= 1 ? "x" : "");
        if (beat[key] !== now1) { const was = beat[key]; beat[key] = now1; if (was && was[0] === now1[0] && !quiet && (mine || now1.endsWith("x"))) jolt[to] = 1; }
      });
    });
    const list = p.b && move ? (p.parent ? notes[p.parent].deep : PART[p.b].notes) : [], lap = clock / 1150, k = (lap % 1) * 1.6, to = list.length ? list[Math.floor(lap) % list.length] : "";
    run(runner, p.hub, to, k, 0.12, !!to && k < 1 && dot[to].visible && !hover);
    const reached = to && k >= 1 ? to + Math.floor(lap) : ""; if (reached && beat.hub !== reached && !hover) { beat.hub = reached; jolt[to] = 1; }
    ties.forEach(({ l: [a, b], m }) => { const mine = a === at || b === at || hover === a || hover === b; join(m, P[a], P[b], R[a], R[b], hot, dot[a].visible && dot[b].visible ? ease("e" + a + b, mine ? 1 : 0, 90) : 0, px * 1.3); });
    snap = false;
    // a name stands still beside its floating shape, so two names never float into each other
    tag.forEach((a, id) => { if (a.hidden) return; const q = put(cam, P[id].clone().sub(sway[id])); a.style.transform = `translate(${(q.x + a._at.dx).toFixed(1)}px,${(q.y + a._at.dy).toFixed(1)}px)`; a.classList.toggle("is-dim", !!kin && !kin.has(id)); });
    tipAt(P); renderer.render(scene, cam);
    if (busy || alive()) kick();
  }
  const kick = () => { if (!frame && !dead && onscreen && !document.hidden) frame = requestAnimationFrame(draw); };

  /* pointing: how many notes a part holds, or the name of a note that shows none */
  const tip = document.createElement("span"); tip.className = "at-tip"; tip.hidden = true; tip.setAttribute("aria-hidden", "true"); stage.append(tip);
  function tipAt(P) {
    const part = hover && !plan.b && PART[hover], show = hover && (part || (notes[hover] && (!tag.get(hover) || tag.get(hover).hidden))); tip.hidden = !show; if (!show) return;
    tip.textContent = part ? part.notes.length + " notes. Click to open" : notes[hover].t;
    const q = put(cam, P[hover]), w = tip.offsetWidth, h = tip.offsetHeight, r = radius(hover) * q.k + 8;
    // above its shape if it can, else the nearest place around it that covers no name
    const round = [0, 16, 32, 48, 64, 80, 96].flatMap((d) => [[q.x - w / 2, q.y - r - h - d], [q.x - w / 2, q.y + r + d], [q.x + r + d, q.y - h / 2], [q.x - r - w - d, q.y - h / 2]]);
    const free = round.map(([x, y]) => [Math.max(6, Math.min(W - w - 6, x)), Math.max(6, Math.min(H - h - 6, y))]).find(([x, y]) => !taken.some((o) => x < o[2] && o[0] < x + w && y < o[3] && o[1] < y + h));
    tip.hidden = !free; if (free) tip.style.transform = `translate(${free[0].toFixed(1)}px,${free[1].toFixed(1)}px)`;
  }
  function point(id) { if (id === hover) return; hover = id; stage.classList.toggle("is-over", !!id); kick(); }
  function under(e) {
    const box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, touch = e.pointerType === "touch"; let best = "", least = 1e9;
    [...Object.keys(notes).filter((id) => dot[id].visible), ...parts.map((b) => b.id).filter((id) => ball[id].g.visible)].forEach((id) => {
      const q = put(cam, (dot[id] || ball[id].g).position), r = radius(id) * q.k, reach = PART[id] ? Math.max(r, 22) : Math.max(r + 4, plan.b && plan.lit.has(id) ? 22 : touch ? 9 : 12), d = Math.hypot(q.x - x, q.y - y);
      if (d > reach) return;
      const cost = d / reach + (PART[id] && d > r * 0.9 ? 1 : 0) + (plan.b && !plan.lit.has(id) ? 2 : 0); if (cost < least) { least = cost; best = id; }
    });
    return touch && !plan.b && notes[best] ? notes[best].b : best;
  }
  let grab = null;
  const relabel = () => { label(new THREE.PerspectiveCamera(FOV, W / H, 0.5, 200)); kick(); };
  function letGo() { const g = grab; grab = null; stage.classList.remove("is-turning"); if (g && g.moved) relabel(); return g; }
  canvas.addEventListener("pointerdown", (e) => { if (e.button) return; if (!e.isPrimary) { letGo(); return; } grab = { x: e.clientX, y: e.clientY, az: turn.az, el: turn.el, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!grab) { if (e.pointerType !== "touch") point(under(e)); return; }
    const dx = e.clientX - grab.x, dy = e.clientY - grab.y; if (!grab.moved && Math.hypot(dx, dy) < TAP_PX) return;
    grab.moved = true; point(""); stage.classList.add("is-turning");
    const soft = (v, m) => m * Math.tanh(v / m); turn = { az: soft(grab.az - dx * 0.005, 0.7), el: soft(grab.el + dy * 0.004, 0.32) }; kick();
  });
  const drop = (e) => {
    const g = letGo(); if (!g || g.moved) return;
    const id = e.type === "pointerup" ? under(e) : ""; if (id) { point(""); on.open(id); }
  };
  canvas.addEventListener("pointerup", drop); canvas.addEventListener("pointercancel", drop);
  canvas.addEventListener("pointerleave", () => { if (!grab) point(""); });
  canvas.addEventListener("webglcontextlost", () => { if (!dead) on.lost(); });

  /* one button stops everything that moves by itself */
  const pause = document.createElement("button"); pause.type = "button"; pause.className = "at-pause"; stage.append(pause);
  function setPaused(v) {
    paused = v;
    const say = v ? "Start the motion" : "Pause the motion"; pause.hidden = still; pause.setAttribute("aria-label", say); pause.title = say;
    pause.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">${v ? ICON.go : ICON.stop}</svg>`; kick();
  }
  pause.addEventListener("click", () => setPaused(!paused));

  function paint() {
    const css = getComputedStyle(stage), v = (k) => css.getPropertyValue(k).trim(), [sunI, skyI, rimI, shade] = v("--map-light").split(/\s+/).map(Number);
    ground.set(v("--map-ground")); hot.set(v("--accent")); line.set(v("--map-line")); clay.set(v("--map-clay")); deep.set(v("--map-deep"));
    scene.background = ground; wall.material.color.set(v("--map-shadow")); wall.material.opacity = shade;
    sun.intensity = sunI; rim.intensity = rimI; sky.groundColor.set(v("--map-bounce")); sky.intensity = skyI;
    parts.forEach((b) => ball[b.id].mats.forEach((x) => x.userData.base.set(v("--map-" + x.userData.role)))); kick();
  }
  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; layout = W / H > 1.12 ? WIDE : TALL; renderer.setPixelRatio(stageNow ? 1 : Math.min(2, devicePixelRatio || 1)); renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); snap = true; think(); kick();
  }
  const io = new IntersectionObserver((e) => { onscreen = e[e.length - 1].isIntersecting; kick(); }), ro = new ResizeObserver(fit), mo = new MutationObserver(paint);
  const wake = () => kick(), motionChanged = (e) => { still = e.matches; setPaused(paused); };
  io.observe(stage); ro.observe(stage); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  document.addEventListener("visibilitychange", wake); calm.addEventListener("change", motionChanged); dark.addEventListener("change", paint);
  const api = {
    show(id, { animate }) { at = id; hover = ""; turn = { az: 0, el: 0 }; if (!animate) snap = true; if (W) { think(); kick(); } },
    stop() {
      dead = true; cancelAnimationFrame(frame); io.disconnect(); ro.disconnect(); mo.disconnect();
      document.removeEventListener("visibilitychange", wake); calm.removeEventListener("change", motionChanged); dark.removeEventListener("change", paint);
      renderer.dispose(); [canvas, names, tip, pause].forEach((x) => x.remove());
    },
  };
  setPaused(false); paint(); fit(); return api;
}
