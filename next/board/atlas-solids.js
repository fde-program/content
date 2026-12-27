// One solid object per part, about one unit in radius, built here from plain shapes.
// Each returns { g, mats, act }: act(k) is its one small move, k from 0 (resting) to 1 (pointed at or open).
import * as THREE from "three";

// Roles, not colors: next/shell.css says what clay, deep and mid look like.
const CLAY = "clay", DEEP = "deep", MID = "mid";
const box = (w, h, d, r = 0.1) => {
  const b = Math.min(0.05, d / 3), x = w / 2 - b, y = h / 2 - b, q = Math.max(0.01, r - b), s = new THREE.Shape();
  s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.quadraticCurveTo(x, -y, x, -y + q); s.lineTo(x, y - q); s.quadraticCurveTo(x, y, x - q, y); s.lineTo(-x + q, y); s.quadraticCurveTo(-x, y, -x, y - q); s.lineTo(-x, -y + q); s.quadraticCurveTo(-x, -y, -x + q, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 8 }); g.translate(0, 0, -d / 2 + b); return g;
};
const ball = r => new THREE.SphereGeometry(r, 48, 32), rod = (r, h) => new THREE.CylinderGeometry(r, r, h, 24);
const lathe = pts => new THREE.LatheGeometry([...pts].sort((a, b) => a[1] - b[1]).map(p => new THREE.Vector2(...p)), 56);

function kit() {
  const g = new THREE.Group(), mats = [];
  const mat = (role, lit = false) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 }); m.userData = { role, base: new THREE.Color(), lit }; mats.push(m); return m; };
  const add = (geo, m, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const link = (a, b, m, r = 0.055) => { const o = add(rod(1, 1), m); o.userData.set = () => { const u = b.position.clone().sub(a.position), n = u.length(); o.position.copy(a.position).addScaledVector(u, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), u.normalize()); o.scale.set(r, n, r); }; o.userData.set(); return o; };
  return { g, mats, mat, add, link };
}

export const SOLID = {
  // a person: the head lifts and looks round
  "what-is-fde"() {
    const k = kit(), w = k.mat(CLAY), lit = k.mat(DEEP, true);
    const head = k.add(ball(0.4), w, 0, 0.5, 0);
    k.add(lathe([[0, -0.86], [0.74, -0.86], [0.8, -0.8], [0.8, -0.62], [0.72, -0.32], [0.52, -0.08], [0.26, 0.03], [0, 0.05]]), lit);
    return { ...k, act: v => { head.position.y = 0.5 + 0.13 * v; } };
  },
  // a light bulb: it comes on
  mindset() {
    const k = kit(), lit = k.mat(CLAY, true), n = k.mat(DEEP), w = k.mat(CLAY);
    const glass = k.add(lathe([[0, 0.92], [0.24, 0.89], [0.46, 0.76], [0.6, 0.55], [0.64, 0.32], [0.58, 0.08], [0.42, -0.14], [0.32, -0.32], [0.3, -0.42], [0, -0.42]]), lit);
    k.add(rod(0.31, 0.13), n, 0, -0.51, 0); k.add(rod(0.33, 0.08), w, 0, -0.62, 0); k.add(rod(0.29, 0.13), n, 0, -0.73, 0); k.add(ball(0.17), n, 0, -0.8, 0);
    return { ...k, act: v => glass.scale.setScalar(1 + 0.07 * v) };
  },
  // two speech boxes: they draw apart, one point of view each
  scenarios() {
    const k = kit(), w = k.mat(CLAY), lit = k.mat(DEEP, true), n = k.mat(DEEP);
    const tail = s => { const t = new THREE.Shape(); t.moveTo(0, 0); t.lineTo(0.3 * s, 0); t.lineTo(0, -0.3); return new THREE.ExtrudeGeometry(t, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }); };
    const a = new THREE.Group(), b = new THREE.Group(); k.g.add(a, b);
    k.add(box(1.3, 0.78, 0.3, 0.2), w, 0, 0, 0, a); k.add(tail(1), w, -0.4, -0.36, -0.07, a); [-0.3, 0, 0.3].forEach(x => k.add(ball(0.085), n, x, 0, 0.15, a));
    k.add(box(1.15, 0.7, 0.3, 0.2), lit, 0, 0, 0, b); k.add(tail(-1), lit, 0.36, -0.32, -0.07, b);
    return { ...k, act: v => { a.position.set(-0.2 - 0.1 * v, 0.36 + 0.06 * v, 0.2); b.position.set(0.32 + 0.12 * v, -0.36 - 0.06 * v, -0.14); } };
  },
  // one block split into three: the pieces drop clear
  decomposition() {
    const k = kit(), w = k.mat(CLAY), lit = k.mat(DEEP, true), s = k.mat(MID);
    const top = k.add(box(0.72, 0.72, 0.6, 0.12), lit, 0, 0.5, 0), kids = [-0.68, 0, 0.68].map(x => k.add(box(0.5, 0.5, 0.46, 0.1), w, x, -0.5, 0)), rods = kids.map(c => k.link(top, c, s));
    return { ...k, act: v => { kids.forEach((c, i) => c.position.set((i - 1) * (0.68 + 0.08 * v), -0.5 - 0.14 * v, 0)); rods.forEach(r => r.userData.set()); } };
  },
  // three layers of a system: they lift apart
  appmod() {
    const k = kit(), w = k.mat(CLAY), lit = k.mat(MID, true), n = k.mat(DEEP), in3 = new THREE.Group(); k.g.add(in3); in3.rotation.set(-1.02, 0, 0.72, "XYZ");
    const L = [n, lit, w].map(m => k.add(box(1.28, 1.28, 0.22, 0.2), m, 0, 0, 0, in3));
    return { ...k, act: v => L.forEach((o, i) => { o.position.z = (i - 1) * (0.42 + 0.16 * v); }) };
  },
  // a small graph: it opens out
  graphs() {
    const k = kit(), w = k.mat(CLAY), lit = k.mat(DEEP, true), s = k.mat(MID);
    const at = [[-0.52, 0.5, 0.1, 0.36, w], [0.62, 0.3, -0.1, 0.28, lit], [0.02, -0.56, 0.15, 0.32, w], [-0.72, -0.36, -0.2, 0.19, s]];
    const N = at.map(([x, y, z, r, m]) => k.add(ball(r), m, x, y, z)), J = [[0, 1], [0, 2], [1, 2], [2, 3]].map(([a, b]) => k.link(N[a], N[b], s));
    return { ...k, act: v => { N.forEach((o, i) => o.position.set(at[i][0], at[i][1], at[i][2]).multiplyScalar(1 + 0.16 * v)); J.forEach(r => r.userData.set()); } };
  },
  // a book: it opens wider, with a marker down the middle
  resources() {
    const k = kit(), w = k.mat(CLAY), n = k.mat(DEEP), lit = k.mat(MID, true), side = [-1, 1].map(d => { const h = new THREE.Group(); k.g.add(h); k.add(box(0.92, 1.3, 0.1, 0.08), n, d * 0.46, 0, -0.1, h); k.add(box(0.82, 1.18, 0.16, 0.05), w, d * 0.43, 0, 0.02, h); return h; });
    const mark = k.add(box(0.16, 1.42, 0.05, 0.03), lit, 0.32, -0.12, 0.14, side[1]);
    return { ...k, face: 0.32, act: v => { side.forEach((h, i) => { h.rotation.y = (i ? -1 : 1) * (0.42 - 0.26 * v); }); mark.position.y = -0.12 - 0.08 * v; } };
  },
};
