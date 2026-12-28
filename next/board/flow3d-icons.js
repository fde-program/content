import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function makeIcon(kind, M) {
  const g = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); return o;
  };
  const box = (w, h, d, m, x, y, z, r = 0.025) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), m, x, y, z);
  const cyl = (r, h, m, x, y, z, rx = 0, rz = 0, seg = 32) => add(new THREE.CylinderGeometry(r, r, h, seg), m, x, y, z, rx, 0, rz);
  const sph = (r, m, x, y, z) => add(new THREE.SphereGeometry(r, 20, 14), m, x, y, z);
  const rod = (a, b, r, m) => {
    const d = b.clone().sub(a), o = add(new THREE.CylinderGeometry(r, r, d.length(), 10), m);
    o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o;
  };
  const ext = (shape, depth, m, x = 0, y = 0, z = 0) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2, curveSegments: 18 });
    geo.translate(0, 0, -depth / 2); return add(geo, m, x, y, z);
  };
  const poly = pts => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.lineTo(...p); s.closePath(); return s; };
  const lines = (x, y0, n, w, m, z, gap = 0.1) => { for (let i = 0; i < n; i++) box(w * (i === n - 1 ? 0.6 : 1), 0.035, 0.03, m, x - (i === n - 1 ? w * 0.2 : 0), y0 - i * gap, z, 0.01); };
  const checkShape = (k = 1, dx = 0, dy = 0) => poly([[-0.3, 0.34], [-0.08, 0.06], [0.32, 0.6], [0.24, 0.68], [-0.08, 0.22], [-0.22, 0.42]].map(([x, y]) => [x * k + dx, y * k + dy]));
  const docShape = (w, h, c) => poly([[-w / 2, 0], [w / 2, 0], [w / 2, h - c], [w / 2 - c, h], [-w / 2, h]]);
  const { main: m, accent: a, dark: k } = M;

  switch (kind) {
    case "db":
      for (let i = 0; i < 3; i++) { cyl(0.28, 0.13, m, 0, 0.07 + i * 0.165, 0); cyl(0.285, 0.018, a, 0, 0.14 + i * 0.165, 0); }
      break;
    case "vector":
      for (let i = 0; i < 2; i++) cyl(0.28, 0.12, m, 0, 0.06 + i * 0.15, 0);
      { const P = [V(-0.3, 0.5, 0.02), V(-0.02, 0.7, -0.06), V(0.3, 0.56, 0.04), V(0.1, 0.42, 0.14), V(-0.12, 0.86, 0.1)];
        P.forEach(p => sph(0.055, a, p.x, p.y, p.z));
        [[0, 1], [1, 2], [2, 3], [3, 0], [1, 4]].forEach(([i, j]) => rod(P[i], P[j], 0.012, a)); }
      break;
    case "keyword": {
      ext(docShape(0.46, 0.6, 0.12), 0.06, m, -0.06, 0.02, -0.04);
      lines(-0.08, 0.48, 4, 0.28, k, 0.02);
      add(new THREE.TorusGeometry(0.13, 0.035, 12, 32), a, 0.12, 0.26, 0.1);
      rod(V(0.21, 0.17, 0.1), V(0.33, 0.04, 0.1), 0.035, a);
      break; }
    case "cache": {
      ext(poly([[0.06, 0.62], [-0.2, 0.26], [-0.02, 0.26], [-0.1, 0], [0.2, 0.38], [0.02, 0.38], [0.12, 0.62]]), 0.12, m);
      break; }
    case "llm": {
      box(0.5, 0.09, 0.5, m, 0, 0.06, 0, 0.03); box(0.3, 0.03, 0.3, k, 0, 0.115, 0, 0.01);
      for (let i = -1; i <= 1; i++) for (const [x, z] of [[0.3, i * 0.14], [-0.3, i * 0.14], [i * 0.14, 0.3], [i * 0.14, -0.3]]) box(0.06, 0.03, 0.06, a, x, 0.04, z, 0.01);
      const s = new THREE.Shape(); const R = 0.2, r = 0.05;
      for (let i = 0; i < 8; i++) { const ang = Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? r : R; s[i ? "lineTo" : "moveTo"](Math.cos(ang) * rr, Math.sin(ang) * rr); }
      s.closePath(); ext(s, 0.07, a, 0, 0.42, 0);
      break; }
    case "shield": {
      const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.28, 0.1, 0.28, 0.4); s.lineTo(0.28, 0.58); s.quadraticCurveTo(0.14, 0.58, 0, 0.66); s.quadraticCurveTo(-0.14, 0.58, -0.28, 0.58); s.lineTo(-0.28, 0.4); s.quadraticCurveTo(-0.28, 0.1, 0, 0);
      ext(s, 0.12, m);
      ext(checkShape(0.42, 0, 0.18), 0.04, a, 0, 0, 0.07);
      break; }
    case "lock": // redaction and privacy
      box(0.46, 0.36, 0.2, m, 0, 0.18, 0, 0.05);
      add(new THREE.TorusGeometry(0.15, 0.04, 12, 28, Math.PI), a, 0, 0.36, 0);
      cyl(0.045, 0.12, k, 0, 0.19, 0.1, Math.PI / 2);
      break;
    case "key": { // a secret token
      add(new THREE.TorusGeometry(0.13, 0.05, 12, 28), m, -0.18, 0.3, 0);
      box(0.4, 0.07, 0.07, m, 0.13, 0.3, 0, 0.02); box(0.06, 0.12, 0.07, m, 0.22, 0.22, 0, 0.02); box(0.06, 0.09, 0.07, m, 0.31, 0.235, 0, 0.02);
      break; }
    case "check":
      ext(checkShape(), 0.12, m);
      break;
    case "schema":
      ext(docShape(0.46, 0.6, 0.12), 0.06, m, -0.04, 0.02, -0.04); lines(-0.06, 0.48, 3, 0.26, k, 0.02);
      ext(checkShape(0.45, 0.16, 0.02), 0.06, a, 0, 0, 0.06);
      break;
    case "dedupe":
      ext(docShape(0.4, 0.52, 0.1), 0.05, a, -0.1, 0.12, -0.08); ext(docShape(0.4, 0.52, 0.1), 0.05, m, 0.08, 0.02, 0.04); lines(0.06, 0.42, 3, 0.22, k, 0.08);
      break;
    case "doc":
      ext(docShape(0.48, 0.64, 0.13), 0.06, m); lines(-0.02, 0.5, 4, 0.3, k, 0.05);
      break;
    case "input": {
      const s = new THREE.Shape(); const w = 0.62, hh = 0.42, r = 0.1, y0 = 0.14;
      s.moveTo(-w / 2 + r, y0); s.lineTo(w / 2 - r, y0); s.quadraticCurveTo(w / 2, y0, w / 2, y0 + r); s.lineTo(w / 2, y0 + hh - r); s.quadraticCurveTo(w / 2, y0 + hh, w / 2 - r, y0 + hh);
      s.lineTo(-w / 2 + r, y0 + hh); s.quadraticCurveTo(-w / 2, y0 + hh, -w / 2, y0 + hh - r); s.lineTo(-w / 2, y0 + r); s.quadraticCurveTo(-w / 2, y0, -w / 2 + r, y0);
      const tail = poly([[-0.2, y0 + 0.02], [-0.22, 0], [-0.06, y0 + 0.02]]);
      ext(s, 0.12, m); ext(tail, 0.12, m);
      for (let i = -1; i <= 1; i++) sph(0.04, k, i * 0.13, y0 + hh / 2, 0.08);
      break; }
    case "bell": {
      const prof = [V(0, 0.62), V(0.05, 0.6), V(0.12, 0.54), V(0.17, 0.4), V(0.2, 0.22), V(0.29, 0.1), V(0.3, 0.07), V(0, 0.07)].map(p => new THREE.Vector2(p.x, p.y));
      add(new THREE.LatheGeometry(prof, 36), m); sph(0.06, a, 0, 0.04, 0); sph(0.04, a, 0, 0.65, 0);
      break; }
    case "chart": // evals and scores
      box(0.62, 0.04, 0.3, k, 0, 0.02, 0, 0.015);
      [[-0.2, 0.26, a], [0, 0.42, m], [0.2, 0.6, m]].forEach(([x, h, mm]) => box(0.14, h, 0.16, mm, x, 0.04 + h / 2, 0, 0.03));
      break;
    case "router": {
      const A = V(0, 0.08, 0), B = V(0, 0.34, 0), L = V(-0.22, 0.6, 0), R = V(0.22, 0.6, 0);
      rod(A, B, 0.04, m); rod(B, L, 0.04, m); rod(B, R, 0.04, m);
      sph(0.08, m, A.x, A.y, A.z); sph(0.09, a, L.x, L.y, L.z); sph(0.09, a, R.x, R.y, R.z);
      break; }
    case "pr": {
      const t = V(-0.18, 0.56, 0), b = V(-0.18, 0.1, 0), rb = V(0.18, 0.1, 0), rt = V(0.18, 0.46, 0);
      rod(t, b, 0.035, m); rod(rb, rt, 0.035, m); rod(V(0.18, 0.46, 0), V(0.02, 0.56, 0), 0.035, m);
      add(new THREE.ConeGeometry(0.07, 0.14, 14), m, -0.02, 0.58, 0, 0, 0, Math.PI / 2 + 0.55);
      sph(0.075, a, t.x, t.y, t.z); sph(0.075, a, b.x, b.y, b.z); sph(0.075, a, rb.x, rb.y, rb.z);
      break; }
    case "person":
      sph(0.13, m, 0, 0.52, 0);
      add(new THREE.SphereGeometry(0.24, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.06, 0).scale.set(1, 1.1, 0.8);
      break;
    case "queue":
      for (let i = 0; i < 4; i++) box(0.09, 0.42, 0.34, i === 3 ? a : m, -0.27 + i * 0.15, 0.25, 0, 0.025);
      add(new THREE.ConeGeometry(0.08, 0.16, 16), a, 0.33, 0.25, 0, 0, 0, -Math.PI / 2);
      break;
    case "service": {
      const s = new THREE.Shape(), T = 9, Ro = 0.3, Ri = 0.23;
      for (let i = 0; i < T * 4; i++) { const ang = i / (T * 4) * Math.PI * 2, r = (i % 4 < 2) ? Ro : Ri; s[i ? "lineTo" : "moveTo"](Math.cos(ang) * r, Math.sin(ang) * r + 0.32); }
      s.closePath(); const hole = new THREE.Path(); hole.absarc(0, 0.32, 0.09, 0, Math.PI * 2, true); s.holes.push(hole);
      ext(s, 0.12, m);
      break; }
    case "ledger": // money: a stack of coins
      for (let i = 0; i < 4; i++) { cyl(0.22, 0.07, i === 3 ? a : m, (i % 2 ? 0.025 : -0.02), 0.04 + i * 0.085, 0); }
      break;
    case "flag": // a saved position: commit, checkpoint
      cyl(0.025, 0.66, k, -0.2, 0.33, 0);
      ext(poly([[-0.18, 0.62], [0.26, 0.5], [-0.18, 0.36]]), 0.05, m);
      break;
    case "timer":
      cyl(0.28, 0.1, m, 0, 0.34, 0, Math.PI / 2); cyl(0.23, 0.02, a, 0, 0.34, 0.055, Math.PI / 2);
      box(0.03, 0.15, 0.02, k, 0, 0.4, 0.07, 0.01); box(0.12, 0.03, 0.02, k, 0.05, 0.34, 0.07, 0.01);
      box(0.08, 0.06, 0.08, m, 0, 0.66, 0, 0.02);
      break;
    case "envelope": // a dead letter
      box(0.62, 0.42, 0.08, m, 0, 0.25, 0, 0.03);
      rod(V(-0.29, 0.44, 0.045), V(0, 0.24, 0.045), 0.02, k); rod(V(0.29, 0.44, 0.045), V(0, 0.24, 0.045), 0.02, k);
      break;
    default:
      add(new THREE.OctahedronGeometry(0.22, 0), m, 0, 0.26, 0);
  }

  const bb = new THREE.Box3().setFromObject(g), size = bb.getSize(V(0, 0, 0));
  const s = Math.min(0.78 / Math.max(size.x, size.z * 0.9, 0.01), 0.6 / Math.max(size.y, 0.01));
  const inner = new THREE.Group(); inner.add(...g.children); inner.scale.setScalar(s);
  const c = bb.getCenter(V(0, 0, 0));
  inner.position.set(-c.x * s, -bb.min.y * s, -c.z * s);
  const outer = new THREE.Group(); outer.add(inner);
  return outer;
}
