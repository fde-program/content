/* flow3d-scene.js: the lit 3D board for flow3d-core.js.
   three.js, an orthographic (isometric) camera, and a DOM layer for every label
   so text stays crisp, selectable and readable by screen readers.
   It draws only while something moves, and pauses when the tab is hidden.
   Copy for direction D, pass 3 (d/board/). Changed from shared/board: with inst.focusMode the camera frames the
   blocks of the active step on every screen size (a cut under reduced motion) and returns to the overview before
   the first step; labels of blocks outside the step are quieted, step labels show only for the blocks in play,
   and the in-scene callout is left to the host page when inst.callout is false. */
import * as THREE from "three";
import { markEl } from "./flow3d-vendors.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { STATE_WORD, KINDS } from "./flow3d-core.js";
import { makeIcon } from "./flow3d-icons.js";

const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* Inner parts (attempts, a model and its fallback) rise as a staircase beside the block.
   `a` is the stair axis on the ground, one of [1,0] [-1,0] [0,1] [0,-1]: each step sits up and one run along it.
   "away" climbs away from the viewer, so you look up the stairs at each step's front; "side" climbs across the
   screen, which spreads the step labels sideways. The axis follows the camera's preset view (see stairAxis). */
export const STAIR = { run: 0.5, y: 0.62, base: 0.6, rise: 0.42 };
export const plateSize = n => [n.w * 0.82, 0.12, n.d * 0.72];
const extent = (n, a) => { const [pw, , pd] = plateSize(n); return a[0] ? pw : pd; };
/* Retry steps work like real stairs. The block is the landing: the first step rises from its middle,
   each step's tread ends where the next riser goes up, and nothing reaches under the next step.
   A block marked `parallel: true` keeps overlapping floating steps instead, for work that really runs side by side. */
// the flight stays within half a block's length plus a short reach past its edge, so it never runs into the next block
export const tread = (n, a) => { if (n.parallel) return extent(n, a) * STAIR.run; const half = (a[0] ? n.w : n.d) / 2; return Math.min(half, (half + 0.5) / n.parts.length); };
/* how far a step reaches from its centre toward v: half the tread along the climb, half the plate across it */
export const halfAlong = (n, a, v) => (v[0] ? a[0] : a[1]) ? tread(n, a) / 2 : extent(n, v) / 2;
export function plateScale(n, a) { if (n.parallel) return [1, 1, 1]; const k = (tread(n, a) - 0.03) / extent(n, a); return a[0] ? [k, 1, 1] : [1, 1, k]; }
export function plateOffset(n, i, a) {
  if (n.parallel) { const r = (i - (n.parts.length - 1) / 2) * STAIR.run * extent(n, a); return [a[0] * r, n.h + STAIR.base + i * STAIR.y, a[1] * r]; }
  const r = (i + 0.5) * tread(n, a);
  return [a[0] * r, n.h + (i + 1) * STAIR.rise - plateSize(n)[1] / 2, a[1] * r];
}
/* the icon moves onto the half of the block the steps leave free */
export function iconShift(n, a) { if (n.parallel) return [0, 0]; const k = -tread(n, a) / 2; return [a[0] * k, a[1] * k]; }
export function stairAxis(mode, azDeg) {
  const az = azDeg * Math.PI / 180, away = [-Math.sin(az), -Math.cos(az)], right = [Math.cos(az), -Math.sin(az)];
  const want = mode === "side" ? right : mode === "left" ? [-right[0], -right[1]] : away;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((best, c) => (c[0] * want[0] + c[1] * want[1] > best[0] * want[0] + best[1] * want[1] ? c : best));
}
const along = (v, a, k) => { v.x += a[0] * k; v.z += a[1] * k; return v; };
/* the loop back from a failed step up onto the next one, swinging out on the open side `s` (block-local) */
export function curlCurve(n, i, a, s) {
  const e = halfAlong(n, a, s) * 2, o = plateOffset(n, i, a), q = plateOffset(n, i + 1, a);
  // leaves the failed step's open edge, swings out and over, and drops onto the middle of the next step
  const A = along(new THREE.Vector3(o[0], o[1] + 0.08, o[2]), s, e / 2 - 0.1);
  const B = new THREE.Vector3(q[0], q[1] + 0.26, q[2]);
  const c1 = along(A.clone(), s, 1.25); c1.y -= 0.15;
  const c2 = along(B.clone(), s, 1.1 + (s[0] === -a[0] && s[1] === -a[1] ? tread(n, a) : e / 2)); c2.y += 1.5;
  return new THREE.CubicBezierCurve3(A, c1, c2, B);
}
/* a riser under each step's back edge, so the attempts read as one staircase (plate-local position and size) */
export function riserFor(n, i, a) {
  const [pw, ph, pd] = plateSize(n);
  if (!n.parallel) {
    // a solid step: from under the tread down to the landing (plate-local, before the plate's scale)
    const H = (i + 1) * STAIR.rise - ph;
    return { pos: [0, -ph / 2 - H / 2, 0], size: [a[0] ? pw : pw * 0.98, H, a[0] ? pd * 0.98 : pd] };
  }
  const rise = (i ? STAIR.y : STAIR.base) - ph / 2, e = extent(n, a) / 2 - 0.03;
  return { pos: [-a[0] * e, -ph / 2 - rise / 2, -a[1] * e], size: [a[0] ? 0.05 : pw * 0.92, rise, a[0] ? pd * 0.92 : 0.05] };
}
/* an arc to or from a block whose steps are open: it leaves the failed step or lands on the next one,
   swinging out on opposite sides so the way out and the way back read as one loop (world space) */
export function stairArcCurve(A, B, outFrom, backTo, s, peak) {
  A = new THREE.Vector3(...A); B = new THREE.Vector3(...B);
  const top = Math.max(peak ?? 0, A.y + 1.2, B.y + 1.2);
  const c1 = A.clone().lerp(B, 0.2), c2 = A.clone().lerp(B, 0.8); c1.y = top; c2.y = top;
  if (outFrom) { along(c1, s, 2.1); c1.y = A.y + 0.8; }
  if (backTo) { along(c2, s, -2.1); c2.y = B.y + 1.3; }
  return new THREE.CubicBezierCurve3(A, c1, c2, B);
}
export function plateTop(n, i, a) { const o = plateOffset(n, i, a); return [n.X + o[0], o[1] + 0.1, n.z + o[2]]; }
/* a retry of the same step: a near-full circle with an arrow, like the reload sign, drawn in its own plane */
export class RingCurve extends THREE.Curve {
  constructor(r = 0.34, from = -0.3 * Math.PI, sweep = 1.72 * Math.PI) { super(); Object.assign(this, { r, from, sweep }); }
  getPoint(t, o = new THREE.Vector3()) { const a = this.from + t * this.sweep; return o.set(Math.cos(a) * this.r, Math.sin(a) * this.r, 0); }
}
/* where a ring sits: beside the failed step when the block is open, otherwise above the block (block-local) */
export function ringCenter(n, i, a, s) {
  if (i == null) return [0, n.h + 0.85, 0];
  const o = plateOffset(n, i, a), v = along(new THREE.Vector3(o[0], o[1] + 0.2, o[2]), s, halfAlong(n, a, s) + 0.5);
  return [v.x, v.y, v.z];
}

class Rounded extends THREE.Curve {
  constructor(pts, y = 0.07, r = 0.55) {
    super(); this.path = new THREE.CurvePath();
    const P = pts.map(([x, z]) => new THREE.Vector3(x, y, z));
    let cur = P[0];
    for (let i = 1; i < P.length; i++) {
      const a = P[i], next = P[i + 1];
      if (!next) { this.path.add(new THREE.LineCurve3(cur, a)); break; }
      const din = a.clone().sub(cur).normalize(), dout = next.clone().sub(a).normalize();
      const rr = Math.min(r, a.distanceTo(cur) / 2, a.distanceTo(next) / 2);
      const p1 = a.clone().addScaledVector(din, -rr), p2 = a.clone().addScaledVector(dout, rr);
      this.path.add(new THREE.LineCurve3(cur, p1)); this.path.add(new THREE.QuadraticBezierCurve3(p1, a, p2)); cur = p2;
    }
  }
  getPoint(t, o = new THREE.Vector3()) { return o.copy(this.path.getPointAt(clamp(t, 0, 1))); }
  getTangent(t, o = new THREE.Vector3()) { const a = this.getPoint(t - 0.002), b = this.getPoint(t + 0.002); return o.copy(b).sub(a).normalize(); }
}
function arcCurve({ a, b, peak }) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const c1 = A.clone().lerp(B, 0.18); c1.y = peak; const c2 = A.clone().lerp(B, 0.82); c2.y = peak;
  return new THREE.CubicBezierCurve3(A, c1, c2, B);
}

export async function attach(inst) {
  const { ui, reduce } = inst, stage = ui.stage, overlay = ui.overlay, root = inst.root;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); }
  catch { return null; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.className = "f3-canvas";
  stage.prepend(renderer.domElement);
  /* a see-through layer above the labels for the retry loops, so a loop reads over a block's name instead of under it.
     It redraws the loops on a second canvas, with the board written to depth first so blocks still hide what's behind them. */
  let fx = null;
  try { fx = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { fx = null; }
  let fxEnv = null, fxPm = null;
  const fxObjs = new Set(), depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
  if (fx) {
    fx.outputColorSpace = THREE.SRGBColorSpace; fx.toneMapping = THREE.ACESFilmicToneMapping; fx.setClearColor(0x000000, 0);
    fx.domElement.setAttribute("aria-hidden", "true"); fx.domElement.className = "f3-fx";
    overlay.after(fx.domElement);
    fxPm = new THREE.PMREMGenerator(fx);
    fx.domElement.addEventListener("webglcontextlost", e => e.preventDefault());
    fx.domElement.addEventListener("webglcontextrestored", () => { fxEnv = null; wake(); });
  }
  const onTop = (...objs) => { for (const o of objs) { o.layers.enable(1); fxObjs.add(o); } };
  let fxClear = true;
  function renderFx() {
    if (!fx) return;
    try {
      const shown = [...fxObjs].filter(o => o.parent && o.visible && (!o.parent.isGroup || o.parent.visible));
      if (!shown.length) { if (!fxClear) { fx.clear(); fxClear = true; } return; }
      if (!fxEnv) { const room = new RoomEnvironment(); fxEnv = fxPm.fromScene(room, 0.04).texture; room.dispose(); }
      const bg = scene.background, env = scene.environment;
      scene.background = null; scene.environment = fxEnv; fx.toneMappingExposure = renderer.toneMappingExposure;
      for (const o of shown) o.visible = false;
      scene.overrideMaterial = depthOnly; fx.autoClear = true; fx.render(scene, camera);
      scene.overrideMaterial = null; for (const o of shown) o.visible = true;
      camera.layers.set(1); fx.autoClear = false; fx.clearColor(); fx.render(scene, camera);
      camera.layers.set(0); scene.background = bg; scene.environment = env; fxClear = false;
    } catch (err) {
      // if the extra layer can't draw, drop it: the loops are still on the main canvas, under the labels
      scene.overrideMaterial = null; camera.layers.set(0); fx.domElement.remove(); fx.dispose(); fx = null;
    }
  }
  const coarse = matchMedia("(pointer: coarse)").matches;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTex = null;
  const makeEnv = () => { const room = new RoomEnvironment(); envTex?.dispose(); envTex = pmrem.fromScene(room, 0.04).texture; room.dispose(); scene.environment = envTex; };
  makeEnv();
  const onLost = e => e.preventDefault();
  const onRestored = () => { makeEnv(); wake(); };
  renderer.domElement.addEventListener("webglcontextlost", onLost);
  renderer.domElement.addEventListener("webglcontextrestored", onRestored);

  /* palette, read from the page's tokens */
  const C = {};
  function readPalette() {
    const cs = getComputedStyle(root);
    const v = (n, fb) => { const c = cssColor(cs.getPropertyValue(n).trim()); return c || new THREE.Color(fb); };
    C.bg = v("--bg", "#0f0e0c"); C.text = v("--text", "#ece6d9"); C.muted = v("--text-muted", "#a59e90"); C.hair = v("--hairline", "#2f2c26");
    C.ok = v("--healthy", "#5fd08a"); C.warn = v("--degraded", "#e5a43a"); C.fail = v("--fault", "#ff6a5c"); C.trig = v("--advisor", "#86c3e6");
    C.board = v("--f3-board", "#191814"); C.block = v("--f3-block", "#2a2722"); C.trace = v("--f3-trace", "#3d3932"); C.lane = v("--surface-2", "#211f1b");
    C.dark = C.bg.getHSL({}).l < 0.3;
    C.kind = { model: v("--f3-k-model", C.dark ? "#a98bf5" : "#7a52d9"), data: v("--f3-k-data", C.dark ? "#4cc2d6" : "#1d8aa0"),
      guard: v("--f3-k-guard", C.dark ? "#e879a6" : "#c2477a"), flow: v("--f3-k-flow", C.dark ? "#cdbfa6" : "#8a7a60") };
  }
  readPalette();
  const TONE = t => ({ run: C.text, ok: C.ok, warn: C.warn, fail: C.fail, trig: C.trig, skip: C.muted, idle: C.trace })[t] || C.text;

  /* lights */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444033, 0.55); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4e6, 2.1);
  key.castShadow = true;
  const sm = coarse ? 1024 : 2048; key.shadow.mapSize.set(sm, sm);
  key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 0.35); scene.add(rim);
  for (const l of [hemi, key, rim]) l.layers.enable(1);

  /* camera */
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !reduce; controls.dampingFactor = 0.12;
  controls.screenSpacePanning = true;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(74);
  controls.touches = { ONE: -1, TWO: THREE.TOUCH.DOLLY_ROTATE };
  renderer.domElement.style.touchAction = "pan-y";

  let M = null, world = null, blocks = {}, paths = {}, stairPaths = {}, curveNow = {}, loops = {}, hops = {}, gates = {}, packetPool = [], icons = [], iconMats = {};
  const stairMode = v => (v === "away" || v === "left" ? "away" : "side");
  let stairPick = stairMode(inst.stairs ?? inst.model?.spec?.stairs), stairDir = [-1, 0], stairSide = [0, 1];
  let chips = {}, partTags = {}, laneTags = [], gateTags = {}, retryTags = {}, callout = null, bounds = null;
  let S = null, viewMode = "tilt", camTween = null, rafId = 0, follow = false, userMoved = false, camDir = new THREE.Vector3(), lastFocus = null;

  const mats = [];
  const mat = (Kind, o) => { const m = new Kind(o); mats.push(m); return m; };

  function clearWorld() {
    if (world) {
      world.traverse(o => { o.geometry?.dispose(); });
      scene.remove(world);
    }
    for (const m of mats.splice(0)) m.dispose();
    overlay.replaceChildren();
    blocks = {}; paths = {}; stairPaths = {}; curveNow = {}; loops = {}; hops = {}; gates = {}; packetPool = []; icons = []; iconMats = {};
    chips = {}; partTags = {}; laneTags = []; gateTags = {}; retryTags = {}; callout = null;
  }

  function build(model) {
    clearWorld(); M = model; world = new THREE.Group(); scene.add(world);
    const bx = model.box, cx = (bx.minX + bx.maxX) / 2, cz = (bx.minZ + bx.maxZ) / 2, W = bx.maxX - bx.minX, D = bx.maxZ - bx.minZ;
    const center = new THREE.Vector3(cx, 0, cz);
    key.position.set(cx - 9, 22, cz + 14); key.target.position.copy(center);
    const R = Math.max(W, D) * 0.62;
    Object.assign(key.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 90 }); key.shadow.camera.updateProjectionMatrix();
    rim.position.set(cx + 20, 8, cz - 20);

    const boardM = mat(THREE.MeshStandardMaterial, { roughness: 0.92, metalness: 0 });
    const laneM = mat(THREE.MeshStandardMaterial, { roughness: 0.95, metalness: 0, transparent: true, opacity: 0.6 });
    const board = new THREE.Mesh(new RoundedBoxGeometry(W, 0.4, D, 3, 0.35), boardM);
    board.position.set(cx, -0.2, cz); board.receiveShadow = true; world.add(board);
    world.userData.boardM = boardM; world.userData.laneM = laneM;

    // lane bands, and their labels
    for (const lane of model.lanes) {
      const ns = model.nodes.filter(n => n.laneRef === lane); if (!ns.length) continue;
      const x0 = Math.min(...ns.map(n => n.X - n.w / 2)) - 1.0, x1 = Math.max(...ns.map(n => n.X + n.w / 2)) + 0.8;
      const d = Math.max(...ns.map(n => n.d)) + 1.0;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, d), laneM);
      m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.004, lane.z); m.receiveShadow = true; world.add(m);
      if (lane.label) { const t = h("span", "f3-lane", lane.label); t.setAttribute("aria-hidden", "true"); overlay.append(t); laneTags.push({ el: t, at: new THREE.Vector3(x0 + 0.15, 0, lane.z - d / 2 + 0.15) }); }
    }

    // blocks
    for (const n of model.nodes) {
      const g = new THREE.Group(); g.position.set(n.X, 0, n.z);
      const bodyM = mat(THREE.MeshStandardMaterial, { roughness: 0.5, metalness: 0.04 });
      const body = new THREE.Mesh(new RoundedBoxGeometry(n.w, n.h, n.d, 4, 0.1), bodyM);
      body.position.y = n.h / 2; body.castShadow = true; body.receiveShadow = true;
      const capM = mat(THREE.MeshStandardMaterial, { roughness: 0.35, metalness: 0 });
      const cap = new THREE.Mesh(new RoundedBoxGeometry(n.w - 0.26, 0.05, n.d - 0.26, 2, 0.02), capM);
      cap.position.y = n.h + 0.012;
      const stripM = mat(THREE.MeshBasicMaterial, { toneMapped: false });
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(n.w - 0.5, 0.06), stripM);
      strip.position.set(0, n.h * 0.5, n.d / 2 + 0.003);
      const inner = new THREE.Group(); inner.add(body, cap, strip); g.add(inner);
      body.userData.id = n.id; cap.userData.id = n.id;
      const [pw, ph, pd] = plateSize(n);
      const plates = n.parts.map(() => {
        const pm = mat(THREE.MeshStandardMaterial, { roughness: 0.4, metalness: 0.02, transparent: true, opacity: 0 });
        const p = new THREE.Mesh(new RoundedBoxGeometry(pw, ph, pd, 2, 0.045), pm);
        const rm = mat(THREE.MeshStandardMaterial, { roughness: 0.55, metalness: 0.02, transparent: true, opacity: 0 });
        const riser = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), rm); riser.castShadow = true; riser.receiveShadow = true; p.add(riser); p.userData.riser = riser;
        p.castShadow = true; p.visible = false; g.add(p); return p;
      });
      // the block's kind, as a small lit icon on its top
      let icon = null;
      if (n.kind) {
        const cat = KINDS[n.kind]?.[0] || "flow";
        const im = iconMats[cat] || (iconMats[cat] = {
          main: mat(THREE.MeshStandardMaterial, { roughness: 0.32, metalness: 0.08 }),
          accent: mat(THREE.MeshStandardMaterial, { roughness: 0.3, metalness: 0.05 }),
          dark: mat(THREE.MeshStandardMaterial, { roughness: 0.6, metalness: 0 }),
        });
        icon = makeIcon(n.kind, im); icon.userData.base = n.size === "s" ? 0.82 : 1; icon.userData.z = -n.d * 0.06;
        icon.position.set(0, n.h + 0.03, -n.d * 0.06); icon.scale.setScalar(icon.userData.base);
        icon.traverse(o => { if (o.isMesh) o.userData.id = n.id; });
        inner.add(icon); icons.push(icon);
      }
      world.add(g);
      blocks[n.id] = { n, g, inner, body, cap, bodyM, capM, stripM, plates, icon, lift: 0, open: 0 };

      const chip = h("button", "f3-chip f3-fade"); chip.type = "button"; chip.dataset.id = n.id;
      const st = h("span", "f3-st");
      const nm = h("span", "f3-nm", n.name); for (const v of n.runsBy || []) nm.append(markEl(v));
      chip.append(nm, st); overlay.append(chip);
      chip.addEventListener("click", () => inst.select(n.id));
      chips[n.id] = { el: chip, st };
      partTags[n.id] = n.parts.map((p, k) => { const t = h("span", "f3-part f3-fade"); t.style.opacity = "0"; t.setAttribute("aria-hidden", "true"); const s = h("b"); const by = n.partsBy?.[k] || []; for (const v of by) t.append(markEl(v)); t.append(p + " ", s); overlay.append(t); return { el: t, s }; });
    }

    // paths
    for (const e of model.edges) addPath(e);

    callout = h("div", "f3-callout f3-fade"); callout.setAttribute("aria-hidden", "true"); callout.style.opacity = "0";
    const k = h("div", "f3-k"); k.append(h("b"), h("span"));
    const meter = h("div", "f3-meter"); meter.append(h("i"));
    callout.append(k, h("h3"), h("p"), meter);
    overlay.append(callout);

    bounds = new THREE.Box3(new THREE.Vector3(bx.minX + 0.6, 0, bx.minZ + 0.4), new THREE.Vector3(bx.maxX, 2.4, bx.maxZ));
    retheme(false);
    setCamera(viewMode, false);
  }

  function addPath(e) {
    const curve = e.kind === "trace" ? new Rounded(e.route.pts) : arcCurve(e.route);
    const len = curve.getLength();
    const geo = new THREE.TubeGeometry(curve, Math.max(24, Math.round(len * 10)), e.kind === "trace" ? 0.05 : 0.058, 8, false);
    const m = mat(THREE.MeshStandardMaterial, { roughness: 0.4, metalness: 0.1, transparent: true });
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = e.kind === "arc"; world.add(mesh);
    const head = arrowHead(); placeHead(head.mesh, curve, 1);
    const crossLane = e.kind === "arc" || e.route.pts.length > 2;
    if (e.kind === "arc") onTop(mesh, head.mesh);
    paths[e.id] = { e, curve, mesh, m, count: geo.index.count, head, crossLane };
  }
  function arrowHead(scale = 1) {
    const m = mat(THREE.MeshStandardMaterial, { roughness: 0.4 });
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.16 * scale, 0.38 * scale, 14), m); mesh.castShadow = true; world.add(mesh);
    return { mesh, m };
  }
  function placeHead(mesh, curve, t) {
    mesh.position.copy(curve.getPoint(t));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(clamp(t, 0.001, 0.999)).normalize());
  }
  /* a retry of the same step: a ring with an arrow, turned to face the camera */
  function ringFor(id, i) {
    const key = id + ":" + (i ?? "top");
    if (loops[key]) return loops[key];
    const n = M.N[id], curve = new RingCurve();
    const geo = new THREE.TubeGeometry(curve, 72, 0.055, 8, false);
    const m = mat(THREE.MeshStandardMaterial, { roughness: 0.35, transparent: true });
    const grp = new THREE.Group(); grp.position.set(...ringCenter(n, i, stairDir, stairSide));
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; grp.add(mesh);
    const head = arrowHead(0.95); grp.remove(head.mesh); world.remove(head.mesh); grp.add(head.mesh); placeHead(head.mesh, curve, 1);
    onTop(mesh, head.mesh);
    blocks[id].g.add(grp); grp.rotation.y = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    return (loops[key] = { grp, curve, mesh, m, count: geo.index.count, head, base: grp.position.y, top: new THREE.Vector3(0, curve.r + 0.12, 0) });
  }
  /* a loop back from a failed step up onto the next step of the staircase */
  function curlFor(id, i) {
    const key = id + ":" + i;
    if (hops[key]) return hops[key];
    const n = M.N[id], curve = curlCurve(n, i, stairDir, stairSide);
    const geo = new THREE.TubeGeometry(curve, 48, 0.055, 8, false);
    const m = mat(THREE.MeshStandardMaterial, { roughness: 0.35, transparent: true });
    const grp = new THREE.Group(), mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; grp.add(mesh);
    const head = arrowHead(0.85); world.remove(head.mesh); grp.add(head.mesh); placeHead(head.mesh, curve, 1);
    onTop(mesh, head.mesh);
    blocks[id].g.add(grp);
    return (hops[key] = { grp, curve, mesh, m, count: geo.index.count, head, apex: curve.getPoint(0.55) });
  }
  /* an arc whose end is a block with open steps leaves the failed step, or lands on the next one */
  function stairEnds(e) {
    const at = S.edges[e.id].at; if (e.kind !== "arc" || !at) return null;
    const iFrom = at[0] != null && blocks[e.from].open >= 0.6 ? at[0] : null, iTo = at[1] != null && blocks[e.to].open >= 0.6 ? at[1] : null;
    return iFrom == null && iTo == null ? null : [iFrom, iTo];
  }
  function stairPathFor(id, iFrom, iTo) {
    const key = `${id}|${iFrom}|${iTo}`;
    if (stairPaths[key]) return stairPaths[key];
    const e = paths[id].e, nf = M.N[e.from], nt = M.N[e.to];
    const A = iFrom != null ? plateTop(nf, iFrom, stairDir) : e.route.a, B = iTo != null ? plateTop(nt, iTo, stairDir) : e.route.b;
    const curve = stairArcCurve(A, B, iFrom != null, iTo != null, stairSide, e.route.peak);
    const geo = new THREE.TubeGeometry(curve, Math.max(40, Math.round(curve.getLength() * 10)), 0.058, 8, false);
    const m = mat(THREE.MeshStandardMaterial, { roughness: 0.4, metalness: 0.1, transparent: true });
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; world.add(mesh);
    const head = arrowHead(); placeHead(head.mesh, curve, 1);
    onTop(mesh, head.mesh);
    return (stairPaths[key] = { e, curve, mesh, m, count: geo.index.count, head, crossLane: true });
  }
  const curveOf = id => curveNow[id] || paths[id].curve;
  function setStairs(dir) {
    stairPick = stairMode(dir); applyStairs();
  }
  // the axis depends on the preset view, so a phone (tall view) and a desktop (wide view) both climb the way picked
  function applyStairs() {
    const az = VIEWS[layoutKind()].az, d = stairAxis(stairPick, az);
    if (d[0] === stairDir[0] && d[1] === stairDir[1]) return;
    stairDir = d; stairSide = stairAxis("left", az);
    for (const o of [...Object.values(loops), ...Object.values(hops)]) { o.grp.parent?.remove(o.grp); o.mesh.geometry.dispose(); fxObjs.delete(o.mesh); fxObjs.delete(o.head.mesh); }
    for (const o of Object.values(stairPaths)) { world.remove(o.mesh, o.head.mesh); o.mesh.geometry.dispose(); fxObjs.delete(o.mesh); fxObjs.delete(o.head.mesh); }
    loops = {}; hops = {}; stairPaths = {}; wake();
  }

  /* a decision point: a diamond on a stem, in front of the block that decides */
  function gateFor(id) {
    if (gates[id]) return gates[id];
    const n = M.N[id];
    const m = mat(THREE.MeshStandardMaterial, { roughness: 0.3, metalness: 0.05 });
    const stemM = mat(THREE.MeshBasicMaterial, { transparent: true, opacity: 0.6 });
    const g = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), m); gem.scale.set(1, 1.3, 1); gem.castShadow = true; gem.position.y = 1.35;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.35, 6), stemM); stem.position.y = 0.675;
    const foot = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.17, 24), stemM); foot.rotation.x = -Math.PI / 2; foot.position.y = 0.01;
    g.add(gem, stem, foot);
    g.position.set(n.X + n.w * 0.5 + 0.15, 0, n.z + n.d / 2 + 0.55);
    world.add(g);
    return (gates[id] = { g, gem, m, stemM, top: new THREE.Vector3(g.position.x, 1.9, g.position.z) });
  }
  function packet(i) {
    if (packetPool[i]) return packetPool[i];
    const parts = [];
    for (let k = 0; k < 6; k++) {
      const m = mat(THREE.MeshBasicMaterial, { transparent: true, toneMapped: false, opacity: 1 - k * 0.16 });
      const s = new THREE.Mesh(new THREE.SphereGeometry(k ? 0.1 - k * 0.012 : 0.15, 18, 12), m);
      world.add(s); parts.push(s);
    }
    return (packetPool[i] = parts);
  }
  function tagEl(cls) { const t = h("div", cls + " f3-fade"); t.setAttribute("aria-hidden", "true"); overlay.append(t); return t; }

  /* ---------- paint a recorder state ---------- */
  const drawRange = (mesh, count, f) => mesh.geometry.setDrawRange(0, Math.floor(count * clamp(f, 0, 1) / 6) * 6);
  function glow(m, col, k) { m.emissive.copy(col).multiplyScalar(C.dark ? k : k * 0.35); }

  function paint() {
    if (!S || !M) return false;
    // upright icons and retry rings turn to face the camera
    const yaw = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    for (const ic of icons) ic.rotation.y = yaw;
    for (const id in loops) loops[id].grp.rotation.y = yaw;
    let busy = false;
    const k = reduce ? 1 : 0.2;
    for (const n of M.nodes) {
      const b = blocks[n.id], s = S.nodes[n.id];
      const tone = s.st === "idle" ? "idle" : s.tone;
      const col = tone === "idle" ? C.hair : TONE(tone);
      b.bodyM.color.copy(C.block); if (s.st === "skip") b.bodyM.color.lerp(C.board, 0.55);
      b.capM.color.copy(col); glow(b.capM, col, { run: 0.25, ok: 0.25, warn: 0.4, fail: 0.45, trig: 0.35 }[tone] || 0);
      b.stripM.color.copy(tone === "idle" ? C.trace : col);
      const sel = S.selected === n.id;
      const liftT = (s.st === "run" || s.st === "wait" ? 0.22 : 0) + (sel ? 0.3 : 0);
      const openT = (s.open || sel) && n.parts.length ? 1 : 0;
      b.lift += (liftT - b.lift) * k; b.open += (openT - b.open) * k;
      if (Math.abs(liftT - b.lift) > 0.002 || Math.abs(openT - b.open) > 0.002) busy = true; else { b.lift = liftT; b.open = openT; }
      let shake = 0;
      if (!reduce && s.st === "fail" && s.u < 0.35) { shake = Math.sin(s.u * 80) * 0.06 * (1 - s.u / 0.35); }
      b.inner.position.set(shake, b.lift, 0);
      if (b.icon) { const [ix, iz] = iconShift(n, stairDir); b.icon.scale.setScalar(b.icon.userData.base * (1 - 0.45 * b.open)); b.icon.position.x = ix * b.open; b.icon.position.z = b.icon.userData.z + iz * b.open; }
      b.plates.forEach((p, i) => {
        const ps = s.parts[i] || "idle";
        p.visible = b.open > 0.01;
        const [ox, oy, oz] = plateOffset(n, i, stairDir);
        p.position.set(ox * b.open, oy * (0.3 + 0.7 * b.open) + b.lift, oz * b.open); p.scale.set(...plateScale(n, stairDir));
        const R = riserFor(n, i, stairDir), r = p.userData.riser;
        r.position.set(R.pos[0], R.pos[1] * b.open, R.pos[2]); r.scale.set(R.size[0], Math.max(0.001, R.size[1] * b.open), R.size[2]);
        p.material.opacity = b.open;
        p.material.color.copy(C.block); if (ps !== "idle") p.material.color.lerp(TONE(ps), 0.65);
        r.material.opacity = b.open; r.material.color.copy(C.block); if (ps !== "idle") r.material.color.lerp(TONE(ps), 0.22);
      });
      const ch = chips[n.id];
      ch.el.dataset.tone = s.st === "idle" ? "" : s.st === "wait" ? "warn" : s.tone;
      ch.el.toggleAttribute("data-focus", S.focus === n.id || S.selected === n.id);
      const inStep = !inst.focusMode || S.idle || S.selected === n.id || (S.frame || []).includes(n.id);
      ch.el.toggleAttribute("data-dim", !inStep);
      const word = s.note || STATE_WORD[s.st] || "";
      if (ch.st.textContent !== word) ch.st.textContent = word;
      ch.el.setAttribute("aria-label", `${n.name}${word ? ", " + word : ""}. Show details`);
      partTags[n.id].forEach((t, i) => { const ps = s.parts[i] || "idle"; t.el.style.opacity = b.open > 0.6 && inStep ? "1" : "0"; t.el.dataset.tone = ps; t.s.textContent = { idle: "waiting", run: "running", ok: "passed", warn: "recovered", fail: "failed" }[ps]; });
    }
    for (const k in stairPaths) { stairPaths[k].mesh.visible = false; stairPaths[k].head.mesh.visible = false; }
    curveNow = {};
    for (const id in paths) {
      const s = S.edges[id], ends = s.draw > 0.001 ? stairEnds(paths[id].e) : null;
      let p = paths[id];
      if (ends) { p.mesh.visible = false; p.head.mesh.visible = false; p = stairPathFor(id, ends[0], ends[1]); curveNow[id] = p.curve; }
      const col = s.st === "idle" || s.st === "skip" ? C.trace : TONE(s.tone);
      p.m.color.copy(col); glow(p.m, col, s.st === "lit" ? 0.5 : s.st === "done" ? 0.15 : 0);
      p.m.opacity = s.st === "skip" ? 0.3 : 1;
      p.mesh.visible = s.draw > 0.001; drawRange(p.mesh, p.count, s.draw);
      const on = s.st === "lit" || s.st === "done";
      p.head.mesh.visible = p.crossLane && (p.e.hidden ? s.draw > 0.97 : on);
      p.head.m.color.copy(col); glow(p.head.m, col, 0.3);
    }
    packetPool.forEach(pp => pp.forEach(m => (m.visible = false)));
    let pi = 0;
    const runPacket = (curve, u, col, lift = 0.04, space = null) => {
      const parts = packet(pi++), t0 = easeInOut(u);
      space?.updateMatrixWorld(true);
      parts.forEach((m, j) => { const t = t0 - j * 0.028; m.visible = t > 0; if (m.visible) { m.position.copy(curve.getPoint(t)); if (space) space.localToWorld(m.position); m.position.y += lift; m.material.color.copy(col); } });
    };
    if (!reduce) for (const pk of S.packets) { runPacket(curveOf(pk.e), pk.u, TONE(pk.tone)); }

    // retries: a loop over the block, or a redirect arc back to an earlier block
    for (const id in loops) loops[id].grp.visible = false;
    for (const id in hops) hops[id].grp.visible = false;
    for (const id in retryTags) retryTags[id].style.opacity = "0";
    const show = (L, col, r, draw) => {
      L.grp.visible = true; L.m.color.copy(col); glow(L.m, col, r.live ? 0.5 : r.settled ? 0.08 : 0.2);
      L.m.opacity = r.settled ? 0.5 : 1; drawRange(L.mesh, L.count, draw);
      L.head.mesh.visible = draw > 0.97; L.head.m.color.copy(col); glow(L.head.m, col, 0.3); L.head.m.transparent = true; L.head.m.opacity = L.m.opacity;
    };
    for (const r of S.retries) {
      const col = TONE(r.tone), draw = reduce ? 1 : Math.min(1, r.u * 2.2);
      let curve, at, space = null;
      if (r.e) { curve = curveOf(r.e); at = curve.getPoint(0.5).add(new THREE.Vector3(0, 0.3, 0)); }
      else {
        const n = M.N[r.n], b = blocks[r.n], i = b.open >= 0.6 ? r.step ?? null : null;
        if (i != null && i + 1 < n.parts.length) {
          const L = curlFor(r.n, i); show(L, col, r, draw); L.grp.position.y = b.lift; curve = L.curve; space = L.grp;
          at = b.g.localToWorld(L.apex.clone().add(new THREE.Vector3(0, b.lift + 0.2, 0)));
        } else {
          const L = ringFor(r.n, i); show(L, col, r, draw); L.grp.position.y = L.base + b.lift; curve = L.curve; space = L.grp;
          at = b.g.localToWorld(L.grp.position.clone().add(L.top));
        }
      }
      if (r.live && !reduce) runPacket(curve, Math.min(1, r.u * 1.05), col, 0, space);
      const tag = retryTags[r.n] || (retryTags[r.n] = tagEl("f3-tag"));
      tag.dataset.tone = r.tone; tag.style.opacity = r.settled ? "0" : "1";
      const rk = r.label + "|" + r.sub;
      if (tag._k !== rk) { tag._k = rk; tag.replaceChildren(h("b", null, r.label)); if (r.sub) tag.append(h("span", null, r.sub)); }
      tag._at = at;
    }
    // a fallback inside a block (a model, then its backup) climbs the same staircase
    for (const hp of S.hops) {
      const i = blocks[hp.n].open >= 0.6 ? hp.step ?? null : null; if (i == null || i + 1 >= M.N[hp.n].parts.length) continue;
      const H = curlFor(hp.n, i), draw = reduce ? 1 : Math.min(1, hp.u * 1.8);
      show(H, C.warn, { live: hp.u < 1, settled: false }, draw); H.grp.position.y = blocks[hp.n].lift;
    }
    for (const id in gates) gates[id].g.visible = false;
    for (const id in gateTags) gateTags[id].style.opacity = "0";
    for (const gs of S.gates) {
      const G = gateFor(gs.n), col = TONE(gs.tone);
      G.g.visible = true;
      const a = reduce ? 1 : easeOut(Math.min(1, gs.u * 3));
      G.g.scale.setScalar(gs.current ? 0.4 + 0.6 * a : 0.7);
      G.m.color.copy(col); glow(G.m, col, gs.current ? 0.45 : 0.05);
      G.stemM.color.copy(col); G.stemM.opacity = gs.current ? 0.6 : 0.25;
      G.gem.rotation.y = reduce ? 0 : easeOut(Math.min(1, gs.u * 1.4)) * Math.PI / 2;
      const tag = gateTags[gs.n] || (gateTags[gs.n] = tagEl("f3-tag f3-gate"));
      tag.dataset.tone = gs.tone; tag.style.opacity = gs.current ? "1" : "0";
      if (gs.current) {
        const chosen = reduce || gs.u > 0.45, gk = gs.q + "|" + gs.options.join("|") + "|" + (chosen ? gs.pick : -1);
        if (tag._k !== gk) {
          tag._k = gk; tag.replaceChildren(h("b", null, gs.q));
          gs.options.forEach((o, i) => { const line = h("span", "f3-opt", o); if (chosen) line.dataset.state = i === gs.pick ? "chosen" : "dropped"; tag.append(line); });
        }
      }
      tag._at = G.top;
    }
    for (const l of laneTags) l.el.toggleAttribute("data-dim", !!(inst.focusMode && !S.idle));
    const co = inst.callout === false ? null : S.callout;
    if (co && co.anchor) {
      callout.style.opacity = "1"; callout.dataset.tone = co.tone || "";
      const cr = callout._r || (callout._r = { k: callout.querySelector(".f3-k b"), a: callout.querySelector(".f3-k span"), t: callout.querySelector("h3"), p: callout.querySelector("p"), m: callout.querySelector(".f3-meter") });
      const setT = (el, s) => { if (el.textContent !== s) el.textContent = s; };
      setT(cr.k, { ok: "passed", warn: "recovering", fail: "failed", trig: "triggered" }[co.tone] || "step");
      setT(cr.a, S.att || ""); setT(cr.t, co.title || ""); setT(cr.p, co.detail || "");
      cr.m.style.display = co.meter ? "block" : "none";
      cr.m.firstChild.style.transform = `scaleX(${co.u})`;
      callout._at = anchorPoint(co.anchor);
    } else callout.style.opacity = "0";
    return busy;
  }
  function anchorPoint(a) {
    if (a.node) { const n = M.N[a.node]; return new THREE.Vector3(n.X, n.h + blocks[a.node].lift, n.z); }
    if (a.gate) return gateFor(a.gate).top.clone();
    if (a.loop) { const b = blocks[a.loop], n = M.N[a.loop]; return b.g.localToWorld(new THREE.Vector3(0, n.h + 1.3 + b.lift, 0)); }
    if (a.edge) return curveOf(a.edge).getPoint(0.6);
    return new THREE.Vector3();
  }

  /* ---------- DOM layer: project each label onto the board ---------- */
  const v3 = new THREE.Vector3();
  const toScreen = p => { v3.copy(p).project(camera); return [(v3.x + 1) / 2 * stage.clientWidth, (1 - v3.y) / 2 * stage.clientHeight]; };
  const at = (el, x, y) => { el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };
  // opts.tidyLabels: a label shows only while its block is in the frame and no label that matters more is in its place
  function tidy(cb) {
    const rank = c => c.el.hasAttribute("data-focus") ? 0 : c.el.hasAttribute("data-num") ? 1 : 2, kept = [];
    for (const c of cb.slice().sort((a, b) => rank(a) - rank(b))) {
      const [l, t, r, b] = c.at, show = !rank(c) || !c.off && !kept.some(k => l < k[2] + 2 && k[0] < r + 2 && t < k[3] + 2 && k[1] < b + 2);
      if (show) kept.push(c.at);
      c.el.style.visibility = show ? "" : "hidden";
    }
  }
  function layoutOverlay() {
    const W = stage.clientWidth, H = stage.clientHeight;
    // chips sit under their block; overlapping ones are nudged apart, then kept inside the frame
    const cb = M.nodes.map(n => {
      const [x, y] = toScreen(new THREE.Vector3(n.X, 0, n.z + n.d / 2 + 0.1)), el = chips[n.id].el, w = el.offsetWidth, hh = el.offsetHeight;
      return { el, x: x - w / 2, y: y + 3, w, h: hh, off: x < 0 || x > W || y < 0 || y > H };
    });
    for (let pass = 0; pass < 4; pass++) {
      cb.sort((a, b) => a.y - b.y);
      for (let i = 0; i < cb.length; i++) for (let j = i + 1; j < cb.length; j++) {
        const a = cb[i], b = cb[j];
        if (b.y >= a.y + a.h + 2) break;
        if (a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4) b.y = a.y + a.h + 3;
      }
    }
    const tagBoxes = [];
    for (const c of cb) { const x = clamp(c.x, 4, W - c.w - 4), y = clamp(c.y, 4, H - c.h - 4); at(c.el, x, y); tagBoxes.push([x, y, x + c.w, y + c.h]); c.at = tagBoxes[tagBoxes.length - 1]; }
    if (inst.tidyLabels) tidy(cb);
    for (const n of M.nodes) {
      const b = blocks[n.id];
      if (b.open < 0.6) continue;
      const half = tread(n, stairDir) / 2;
      partTags[n.id].forEach((t, i) => {
        if (t.el.style.opacity === "0") return;
        // each step's label sits beside its leading edge, on whichever side of the step that edge shows on screen
        const [ox, oy, oz] = plateOffset(n, i, stairDir), y = oy * (0.3 + 0.7 * b.open) + b.lift + 0.06;
        const c = new THREE.Vector3(n.X + ox * b.open, y, n.z + oz * b.open);
        const [cx] = toScreen(c), [px, py] = toScreen(c.clone().add(new THREE.Vector3(stairDir[0] * half, 0, stairDir[1] * half)));
        const right = px >= cx - 1, w = t.el.offsetWidth, hh = t.el.offsetHeight;
        const x = right ? Math.max(px, cx + 30) + 10 : Math.min(px, cx - 30) - w - 10;
        const tx = clamp(x, 4, W - w - 4), ty = clamp(py - hh / 2, 4, H - hh - 4);
        at(t.el, tx, ty); tagBoxes.push([tx, ty, tx + w, ty + hh]);
      });
    }
    for (const l of laneTags) {
      const [x, y] = toScreen(l.at), hh = l.el.offsetHeight; at(l.el, x, y - hh);
      if (inst.tidyLabels) l.el.style.visibility = cb.some(c => c.el.style.visibility !== "hidden" && x < c.at[2] && c.at[0] < x + l.el.offsetWidth && y - hh < c.at[3] && c.at[1] < y) ? "hidden" : "";
    }
    // gate and retry labels take the first spot around their anchor that covers no other label
    const boxes = tagBoxes;
    const overlap = (px, py, w, hh) => boxes.reduce((sum, [a, b, c, d]) => sum + Math.max(0, Math.min(c, px + w) - Math.max(a, px)) * Math.max(0, Math.min(d, py + hh) - Math.max(b, py)), 0);
    const placeTag = (t, spots) => {
      const w = t.offsetWidth, hh = t.offsetHeight; let best = null, bestHit = Infinity;
      for (const [x, y] of spots) { const px = clamp(x, 4, W - w - 4), py = clamp(y, 4, H - hh - 4), hit = overlap(px, py, w, hh); if (hit < bestHit) { bestHit = hit; best = [px, py]; if (!hit) break; } }
      at(t, best[0], best[1]); boxes.push([best[0], best[1], best[0] + w, best[1] + hh]);
    };
    for (const id in gateTags) { const t = gateTags[id]; if (t.style.opacity === "0" || !t._at) continue; const [x, y] = toScreen(t._at), w = t.offsetWidth, hh = t.offsetHeight;
      placeTag(t, [[x + 18, y - hh / 2], [x - w - 18, y - hh / 2], [x - w / 2, y - hh - 14], [x + 18, y + 10]]); }
    for (const id in retryTags) { const t = retryTags[id]; if (t.style.opacity === "0" || !t._at) continue; const [x, y] = toScreen(t._at), w = t.offsetWidth, hh = t.offsetHeight;
      placeTag(t, [[x - w / 2, y - hh - 6], [x + 16, y - hh / 2], [x - w - 16, y - hh / 2], [x - w / 2, y - hh - 40]]); }
    if (callout && callout.style.opacity !== "0" && callout._at) {
      const [x, y] = toScreen(callout._at), cw = callout.offsetWidth, chh = callout.offsetHeight;
      // try the four corners around the anchor; take the first that misses the gate and retry labels
      const tries = [[x + 60, y - chh - 60], [x - cw - 60, y - chh - 60], [x + 60, y + 50], [x - cw - 60, y + 50]];
      let best = tries[0], bestHit = Infinity;
      for (const [tx, ty] of tries) {
        const px = clamp(tx, 8, W - cw - 8), py = clamp(ty, 8, H - chh - 8);
        const hit = boxes.reduce((s, [a, b, c, d]) => s + Math.max(0, Math.min(c, px + cw) - Math.max(a, px)) * Math.max(0, Math.min(d, py + chh) - Math.max(b, py)), 0);
        if (hit < bestHit) { bestHit = hit; best = [px, py]; if (!hit) break; }
      }
      at(callout, best[0], best[1]);
    }
  }

  /* ---------- camera ---------- */
  const VIEWS = { wide: { az: 24, el: 37 }, tall: { az: 84, el: 42 } };
  const layoutKind = () => stage.clientWidth / Math.max(1, stage.clientHeight) < 1.25 ? "tall" : "wide";
  function frameFor(mode) {
    const v = VIEWS[layoutKind()];
    const az = THREE.MathUtils.degToRad(v.az), el = THREE.MathUtils.degToRad(mode === "top" ? 89 : v.el);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const target = bounds.getCenter(new THREE.Vector3()); target.y = 0.6;
    const pos = target.clone().addScaledVector(dir, 80);
    const w = stage.clientWidth, hh = Math.max(1, stage.clientHeight), aspect = w / hh, half = 10;
    camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half;
    camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const inv = camera.matrixWorldInverse; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(inv); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    const zoom = Math.min((2 * half * aspect) / ((x1 - x0) * 1.06), (2 * half) / ((y1 - y0) * 1.12));
    const off = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0).applyQuaternion(camera.quaternion);
    return { pos: pos.add(off), target: target.add(off), zoom };
  }
  function applyCam(s) { camera.position.copy(s.pos); controls.target.copy(s.target); camera.zoom = s.zoom; camera.updateProjectionMatrix(); controls.update(); }
  function setCamera(mode, animate) {
    const from = { pos: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom };
    applyStairs();
    const to = frameFor(mode);
    const limits = [to.zoom * 0.7, to.zoom * 3.5];
    // when blocks are close together on screen, chips show their state word only for the block in focus
    const px = (M.spacing || 3.2) * to.zoom * stage.clientHeight / 20;
    overlay.classList.toggle("f3-compact", px < 150);
    // focus mode (this copy): frame the step in play on every screen size, from the overview
    overview = { target: to.target.clone(), zoom: to.zoom };
    if (inst.focusMode && mode !== "top") { follow = true; followZoom = to.zoom * (layoutKind() === "tall" ? 2.3 : 2.1); userMoved = false; lastFocus = null; }
    else {
      // on a narrow screen the whole board is too small to read: zoom in and follow the step in focus
      follow = layoutKind() === "tall" && stage.clientWidth < 620 && mode !== "top";
      if (follow) { to.zoom *= 1.9; followZoom = to.zoom; userMoved = false; lastFocus = null; }
    }
    camDir.copy(to.pos).sub(to.target);
    if (follow) limits[1] = Math.max(limits[1], to.zoom * 1.2);
    if (!animate || reduce) { setLimits(limits); applyCam(to); camTween = null; }
    else { setLimits([Math.min(limits[0], from.zoom), Math.max(limits[1], from.zoom)]); applyCam(from); camTween = { from, to, t0: performance.now(), dur: 650, limits }; }
    wake();
  }
  function setLimits([a, b]) { controls.minZoom = a; controls.maxZoom = b; }
  function tweenTo(to, dur) { camTween = { from: { pos: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom }, to, t0: performance.now(), dur: reduce ? 1 : dur }; wake(); }
  // on a phone the camera follows the action. It frames every block the current beat touches, from where a packet
  // leaves to where it lands, and when two things run at once it zooms out just enough to show both.
  let followZoom = 1, overview = null;
  const invQ = new THREE.Quaternion();
  function stepFollow() {
    if (!follow || userMoved || camTween || !S) return false;
    if (inst.focusMode && (S.idle || inst.wholeBoard && stage.clientWidth >= 620) && overview) {
      // before the first step, or on a wide stage with opts.wholeBoard: the whole board
      const d0 = overview.target.clone().sub(controls.target), dz0 = overview.zoom - camera.zoom;
      if (d0.length() < 0.01 && Math.abs(dz0) < 0.002) return false;
      const k0 = reduce ? 1 : 0.12;
      controls.target.addScaledVector(d0, k0); camera.position.copy(controls.target).add(camDir);
      camera.zoom += dz0 * k0; camera.updateProjectionMatrix();
      return true;
    }
    const ids = S.frame?.length ? S.frame : (S.focus || lastFocus) ? [S.focus || lastFocus] : null; if (!ids) return false;
    lastFocus = S.focus || lastFocus;
    invQ.copy(camera.quaternion).invert();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const goal = new THREE.Vector3(), box = new THREE.Box3();
    for (const id of ids) { const n = M.N[id]; if (!n) continue; const r = Math.max(n.w, n.d) / 2 + (blocks[id]?.open > 0.3 ? 1.2 : 0.3);
      box.expandByPoint(new THREE.Vector3(n.X - r, 0, n.z - r)); box.expandByPoint(new THREE.Vector3(n.X + r, n.h + (blocks[id]?.open > 0.3 ? 1.6 : 0.6), n.z + r)); }
    if (box.isEmpty()) return false;
    box.getCenter(goal); goal.y = 0.6;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const v = new THREE.Vector3(x, y, z).sub(goal).applyQuaternion(invQ); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    const fit = Math.min((camera.right - camera.left) / ((x1 - x0) * 1.15), (camera.top - camera.bottom) / ((y1 - y0) * 1.3));
    const zGoal = clamp(Math.min(followZoom, fit), controls.minZoom, controls.maxZoom);
    const d = goal.clone().sub(controls.target), dz = zGoal - camera.zoom;
    if (d.length() < 0.01 && Math.abs(dz) < 0.002) return false;
    const k = reduce ? 1 : 0.12;
    controls.target.addScaledVector(d, k); camera.position.copy(controls.target).add(camDir);
    camera.zoom += dz * k; camera.updateProjectionMatrix();
    return true;
  }
  function stepTween(now) {
    if (!camTween) return false;
    const t = Math.min(1, (now - camTween.t0) / camTween.dur), e = easeOut(t), a = camTween.from, b = camTween.to;
    camera.position.lerpVectors(a.pos, b.pos, e); controls.target.lerpVectors(a.target, b.target, e); camera.zoom = a.zoom + (b.zoom - a.zoom) * e;
    camera.updateProjectionMatrix(); controls.update();
    if (t >= 1) { if (camTween.limits) setLimits(camTween.limits); camTween = null; }
    return true;
  }
  function cameraAction(act) {
    const press = (a, b) => { root.querySelector(`[data-act="${a}"]`)?.setAttribute("aria-pressed", "true"); root.querySelector(`[data-act="${b}"]`)?.setAttribute("aria-pressed", "false"); };
    if (act === "tilt" || act === "top") { viewMode = act; press(act, act === "tilt" ? "top" : "tilt"); setCamera(act, true); }
    else if (act === "fit") { userMoved = false; setCamera(viewMode, true); if (inst.focusMode) userMoved = true; }   // the whole board, until the next step
    else if (act === "rotL" || act === "rotR") {
      userMoved = true;
      const off = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(act === "rotL" ? -20 : 20));
      tweenTo({ pos: controls.target.clone().add(off), target: controls.target.clone(), zoom: camera.zoom }, 380);
    } else if (act === "zIn" || act === "zOut") {
      userMoved = true;
      tweenTo({ pos: camera.position.clone(), target: controls.target.clone(), zoom: clamp(camera.zoom * (act === "zIn" ? 1.25 : 0.8), controls.minZoom, controls.maxZoom) }, 260);
    }
  }

  /* ---------- picking ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const downs = new Map(); let multi = false;
  const onDown = e => { downs.set(e.pointerId, [e.clientX, e.clientY]); if (downs.size > 1) multi = true; };
  const onCancel = e => { downs.delete(e.pointerId); if (!downs.size) multi = false; };
  const onUp = e => {
    const downAt = downs.get(e.pointerId), wasMulti = multi; onCancel(e);
    if (wasMulti || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(Object.values(blocks).flatMap(b => [b.body, b.cap, ...(b.icon ? [b.icon] : [])]), true)[0];
    if (hit) inst.select(hit.object.userData.id);
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);
  renderer.domElement.addEventListener("pointercancel", onCancel);
  // the page scrolls over the board; only a pinch (ctrl or cmd + wheel) zooms it
  const onWheel = e => { if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); };
  stage.addEventListener("wheel", onWheel, { capture: true });
  // two fingers orbit the board instead of scrolling the page
  const onTouch = e => { if (e.touches.length > 1) e.preventDefault(); };
  renderer.domElement.addEventListener("touchmove", onTouch, { passive: false });

  /* ---------- draw only while something moves ---------- */
  function wake() { if (!rafId && !document.hidden) rafId = requestAnimationFrame(loop); }
  function loop(now) {
    rafId = 0;
    if (!M) return;
    const tw = stepTween(now), fol = stepFollow(), moved = controls.update(), busy = paint() || fol;
    renderer.render(scene, camera); renderFx();
    layoutOverlay();
    if (tw || busy || moved || camTween) wake();
  }
  controls.addEventListener("change", wake);
  controls.addEventListener("start", () => { userMoved = true; });
  const onVis = () => wake();
  document.addEventListener("visibilitychange", onVis);

  function resize() {
    const w = stage.clientWidth, hh = stage.clientHeight; if (!w || !hh) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2));
    renderer.setSize(w, hh, false);
    if (fx) { fx.setPixelRatio(renderer.getPixelRatio()); fx.setSize(w, hh, false); fxClear = false; }
    if (!M) return;
    const kind = layoutKind();
    if (kind !== lastKind || !userMoved) { lastKind = kind; setCamera(viewMode, false); }
    else { const a = w / hh; camera.left = -10 * a; camera.right = 10 * a; camera.top = 10; camera.bottom = -10; camera.updateProjectionMatrix(); }
    paint(); renderer.render(scene, camera); renderFx(); layoutOverlay();
  }
  let lastKind = null;
  const ro = new ResizeObserver(resize); ro.observe(stage);

  function retheme(redraw = true) {
    readPalette();
    scene.background = C.bg;
    if (world) { world.userData.boardM.color.copy(C.board); world.userData.laneM.color.copy(C.lane); }
    for (const cat in iconMats) {
      const k = C.kind[cat] || C.kind.flow, im = iconMats[cat];
      im.main.color.copy(k); im.accent.color.copy(k).lerp(C.dark ? new THREE.Color(1, 1, 1) : C.text, C.dark ? 0.45 : 0.35);
      im.dark.color.copy(C.block).lerp(C.bg, 0.4); glow(im.main, k, 0.12);
    }
    hemi.groundColor.copy(C.board); key.intensity = C.dark ? 2.1 : 2.6; hemi.intensity = C.dark ? 0.55 : 0.9;
    renderer.toneMappingExposure = C.dark ? 1.0 : 0.95;
    if (redraw) wake();
  }
  const mq = matchMedia("(prefers-color-scheme: dark)"); const onScheme = () => retheme();
  mq.addEventListener("change", onScheme);
  const mo = new MutationObserver(() => retheme()); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  if (coarse) ui.hint.textContent = "Two fingers to orbit. Tap a block to open it.";

  build(inst.model);
  resize();
  document.fonts?.ready.then(() => wake());

  return {
    apply(st) { S = st; wake(); },
    rebuild(model) { build(model); wake(); },
    setStairs,
    camera: cameraAction,
    // a step chosen from outside the board: follow it again, keeping the angle the reader orbited to
    refocus() { if (!follow) return; userMoved = false; camDir.copy(camera.position).sub(controls.target); wake(); },
    destroy() {
      cancelAnimationFrame(rafId); ro.disconnect(); mo.disconnect(); mq.removeEventListener("change", onScheme);
      document.removeEventListener("visibilitychange", onVis); stage.removeEventListener("wheel", onWheel, { capture: true });
      controls.dispose(); clearWorld(); envTex?.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
      if (fx) { fxEnv?.dispose(); fxPm.dispose(); fx.dispose(); fx.forceContextLoss(); fx.domElement.remove(); } depthOnly.dispose();
    },
  };
}
/* any CSS colour (hex, rgb with spaces, oklch, color-mix) through a 1x1 canvas; null if it isn't one */
let probe = null;
function cssColor(s) {
  if (!s) return null;
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!probe) return null;
  probe.fillStyle = "#010203"; probe.fillStyle = s;
  if (probe.fillStyle === "#010203" && s.replace(/\s/g, "").toLowerCase() !== "#010203") return null;
  probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}
function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
