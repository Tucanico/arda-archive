// ours: the horses that carry the travellers on a route of the directions ridden "By horse" (directions.js): a pony for
// the hobbits, who ride ponies out of Buckland (The Fellowship of the Ring, Book I ch. 6), and for Gimli, as Thorin's
// company rides ponies (The Hobbit, ch. 2); a horse for Aragorn; and Shadowfax for Gandalf, his coat like silver by day
// (The Fellowship of the Ring, Book II ch. 2), ridden without saddle or bridle (The Two Towers, Book III). Modelled by
// us from lofted shapes; the coats, the tack and the ponies' build are ours. A horse trots with a gait made here, and
// seat() sits a traveller (characters.js) on its back by bending the figure's bones.
// Bind space as the travellers': metres, y up, +z forward, +x the horse's left.
import * as THREE from "three";
import { inkAll, std } from "./characters.js";

// the builds: size, legs, girth, neck and head against a horse's, the mane's thickness, strides a second at the trot
const KINDS = {
  horse: { scale: 1, legs: 1, girth: 1, neck: 1, head: 1, mane: 1, rate: 1.5 },
  pony: { scale: 0.62, legs: 0.8, girth: 1.12, neck: 0.82, head: 1.14, mane: 1.8, rate: 2 },
  shadowfax: { scale: 1.06, legs: 1.04, girth: 0.97, neck: 1.04, head: 1, mane: 1.15, rate: 1.4 },
};
// who rides what: the build, its size (a pony to the rider's), its coat, mane and tail, lower legs, saddle cloth (ours)
export const MOUNT = {
  frodo: { kind: "pony", coat: 0x6e4a2e, mane: 0x241a14, legs: 0x2a211b, cloth: 0x55603e },       // bay
  pippin: { kind: "pony", coat: 0x93552c, mane: 0xb0804a, legs: 0x93552c, cloth: 0x8a6a2a },      // chestnut, flaxen mane
  bilbo: { kind: "pony", coat: 0x9a8058, mane: 0x3a2c20, legs: 0x3a2c20, cloth: 0x7a3626 },       // dun
  gimli: { kind: "pony", scale: 0.8, coat: 0x77736c, mane: 0x2e2a26, legs: 0x3e3a36, cloth: 0x6a2a22 },   // grey
  aragorn: { kind: "horse", coat: 0x4a3122, mane: 0x1c1612, legs: 0x1e1814, cloth: 0x2e3a3a },    // dark bay
  gandalf: { kind: "shadowfax", coat: 0xc3c6c9, mane: 0xe6e6e4, legs: 0xb4b8bb, tack: false },
  theoden: { kind: "horse", coat: 0xe2e0da, mane: 0xf2f0ea, legs: 0xd2d0ca, cloth: 0x2f5a32 },   // Snowmane: white, as his name (ours)
  // the earlier ages' travellers' (ours: the books give Fingolfin's Rochallor no colour, and Lúthien and Tuor no horse)
  beren: { kind: "horse", coat: 0x6a4a30, mane: 0x2a1e16, legs: 0x2a211b, cloth: 0x4a4a3a },          // brown
  luthien: { kind: "horse", coat: 0xe2e0da, mane: 0xf0eee8, legs: 0xd0cec8, cloth: 0x34508a },        // white
  turin: { kind: "horse", coat: 0x2a2622, mane: 0x16130f, legs: 0x1a1714, cloth: 0x2a2826 },          // black
  fingolfin: { kind: "horse", coat: 0x8f9196, mane: 0x3a3a3c, legs: 0x4a4a4e, cloth: 0x2e4f8a },     // Rochallor, grey
  tuor: { kind: "horse", coat: 0x9c8562, mane: 0x3a2e24, legs: 0x3a2e24, cloth: 0x2c4a7a },          // dun, his shield's blue
  elendil: { kind: "horse", coat: 0xa8a49c, mane: 0xd8d6d0, legs: 0x6a6660, cloth: 0x1f2a4a },       // light grey
  isildur: { kind: "horse", coat: 0x5a3a26, mane: 0x1c1612, legs: 0x1e1814, cloth: 0x6a2428 },       // bay
  "gil-galad": { kind: "horse", coat: 0xd8d8d4, mane: 0xeeeeea, legs: 0xc8c8c4, cloth: 0xc8d2dc },   // white
};
MOUNT["frodo-lorien"] = MOUNT.frodo;
MOUNT["bilbo-sting"] = MOUNT["bilbo-late"] = MOUNT.bilbo;
MOUNT.strider = MOUNT.aragorn;

// a smooth body lofted through sections [z, y, rx, ry] along a curve in the yz plane: rx across, ry in the plane and
//    square to the curve (along a curve going forward, ry is the height); at(u) gives the point, the plane's normal (up,
//    for a curve going forward) and the radii at u (0 to 1, evenly by section)
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function loft(sec, { rings = 40, seg = 16 } = {}) {
  const n = sec.length, curve = new THREE.CatmullRomCurve3(sec.map(([z, y]) => new THREE.Vector3(0, y, z)));
  const rad = (k, u) => {
    const f = u * (n - 1), i = Math.min(n - 2, Math.floor(f)), g = (j) => sec[Math.max(0, Math.min(n - 1, j))][k];
    return Math.max(0.004, cr(g(i - 1), g(i), g(i + 1), g(i + 2), f - i));
  };
  const at = (u) => { const p = curve.getPoint(u), t = curve.getTangent(u); return { p, n: new THREE.Vector3(0, t.z, -t.y).normalize(), rx: rad(2, u), ry: rad(3, u) }; };
  const pos = [], idx = [];
  for (let i = 0; i < rings; i++) {
    const { p, n: N, rx, ry } = at(i / (rings - 1));
    for (let j = 0; j < seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(rx * c, p.y + N.y * ry * s, p.z + N.z * ry * s); }
  }
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
  // closed at both ends
  for (const [i, end] of [[0, false], [rings - 1, true]]) {
    const c = pos.length / 3, { p } = at(i / (rings - 1));
    pos.push(0, p.y, p.z);
    for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); idx.push(...(end ? [a, b, c] : [b, a, c])); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return { geo, at };
}
// a piece of a loft's skin (from u0 to u1, round from angle a0 to a1, 0 being the left side and PI/2 the top), lifted
//    off it by `off` metres: saddle cloths, straps
function skin(L, u0, u1, a0, a1, off, rings = 10, seg = 16) {
  const pos = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const { p, n: N, rx, ry } = L.at(u0 + ((u1 - u0) * i) / rings);
    for (let j = 0; j <= seg; j++) { const a = a0 + ((a1 - a0) * j) / seg, c = Math.cos(a), s = Math.sin(a); pos.push((rx + off) * c, p.y + N.y * (ry + off) * s, p.z + N.z * (ry + off) * s); }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, c = a + seg + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
// where along a loft that runs forward a height of z falls
const uAt = (L, z) => { let best = 0, d = Infinity; for (let k = 0; k <= 200; k++) { const e = Math.abs(L.at(k / 200).p.z - z); if (e < d) { d = e; best = k / 200; } } return best; };
function mesh(geo, material, pos = [0, 0, 0]) { const m = new THREE.Mesh(geo, material); m.position.set(...pos); m.castShadow = m.receiveShadow = true; return m; }
const blob = (r, material, pos, rot = [0, 0, 0]) => { const m = mesh(new THREE.SphereGeometry(1, 14, 10), material, pos); m.scale.set(...r); m.rotation.set(...rot); return m; };
const noInk = (o) => { o.traverse((c) => (c.userData.noInk = true)); return o; };

// a horse's shape, its elbows at 1 m: the barrel from the buttock to the chest, then the neck to the poll and the head
//    down to the muzzle
const BODY = [
  [-0.88, 1.22, 0.04, 0.05], [-0.83, 1.22, 0.15, 0.22], [-0.7, 1.19, 0.235, 0.31], [-0.48, 1.16, 0.265, 0.33], [-0.18, 1.13, 0.285, 0.335],
  [0.14, 1.14, 0.28, 0.34], [0.4, 1.17, 0.245, 0.36], [0.6, 1.14, 0.2, 0.31], [0.73, 1.1, 0.13, 0.22], [0.79, 1.08, 0.04, 0.07],
];
const NECK = [[0.4, 1.28, 0.19, 0.28], [0.58, 1.5, 0.15, 0.25], [0.74, 1.73, 0.11, 0.18], [0.86, 1.88, 0.085, 0.13], [0.95, 1.93, 0.09, 0.115]];
const HEAD = [[1.06, 1.82, 0.085, 0.105], [1.17, 1.65, 0.068, 0.085], [1.25, 1.52, 0.058, 0.07], [1.28, 1.47, 0.03, 0.035]];
const SEAT = 0.06;   // where a rider sits, along the back (z)

// spec: one of MOUNT's. Returns the horse, its update(dt, moving) and what seat() needs in userData.
export function makeHorse(spec) {
  const K = KINDS[spec.kind], fl = K.legs, gi = K.girth, hk = K.head, lift = fl - 1;
  const coat = std(spec.coat, { rough: 0.7 }), hair = std(spec.mane, { rough: 1 }), low = std(spec.legs, { rough: 0.75 });
  const horn = std(0x3b3632, { rough: 0.6 }), dark = std(0x14100c, { rough: 0.3 });
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  // the barrel
  const B = loft(BODY.map(([z, y, rx, ry]) => [z, y + lift, rx * gi, ry * gi]), { rings: 44, seg: 18 });
  body.add(mesh(B.geo, coat));
  // the neck and head, nodding from the neck's root
  const [z0, y0] = NECK[0], P0 = NECK[NECK.length - 1];
  const nk = NECK.map(([z, y, rx, ry]) => [z0 + (z - z0) * K.neck, y0 + lift + (y - y0) * K.neck, rx * gi, ry * gi]);
  const [pz, py] = nk[nk.length - 1];
  const hd = HEAD.map(([z, y, rx, ry]) => [pz + (z - P0[0]) * hk, py + (y - P0[1]) * hk, rx * hk, ry * hk]);
  const NH = loft([...nk, ...hd], { rings: 44, seg: 16 }), neck = new THREE.Group(), head = new THREE.Group();
  neck.position.set(0, y0 + lift, z0); head.position.set(0, -(y0 + lift), -z0);
  neck.add(head); body.add(neck);
  head.add(mesh(NH.geo, coat));
  const poll = new THREE.Vector3(0, py, pz), down = new THREE.Vector3(0, hd[2][1] - py, hd[2][0] - pz).normalize(), face = new THREE.Vector3(0, down.z, -down.y);
  const along = (a, b) => poll.clone().addScaledVector(down, a * hk).addScaledVector(face, b * hk);
  // the jowl, the ears, the eyes and the forelock
  head.add(blob([0.072 * hk, 0.085 * hk, 0.095 * hk], coat, along(0.14, -0.045).toArray(), [Math.atan2(-down.y, down.z), 0, 0]));
  for (const s of [1, -1]) {
    const ear = mesh(new THREE.ConeGeometry(0.024 * hk, 0.1 * hk, 7), coat, poll.clone().add(new THREE.Vector3(s * 0.045 * hk, 0.075 * hk, -0.02 * hk)).toArray());
    ear.rotation.set(0.3, 0, -s * 0.28); head.add(ear);
    head.add(noInk(blob([0.016 * hk, 0.016 * hk, 0.016 * hk], dark, along(0.12, 0.03).add(new THREE.Vector3(s * 0.083 * hk, 0, 0)).toArray())));
  }
  head.add(blob([0.032 * hk * K.mane ** 0.5, 0.06 * hk, 0.022 * hk], hair, along(0.05, 0.1).toArray(), [-0.5, 0, 0]));
  // the mane along the crest, from the withers to the poll
  const crest = [];
  for (let k = 0; k <= 8; k++) {
    const u = 0.04 + (0.5 - 0.04 - 0.035) * (k / 8), { p, n: N, ry } = NH.at(u), c = p.clone().addScaledVector(N, ry * 0.86 + 0.02 * K.mane);
    crest.push([c.z, c.y, 0.022 * K.mane ** 0.6, (0.05 + 0.03 * Math.sin(Math.PI * (k / 8))) * K.mane ** 0.7]);
  }
  head.add(mesh(loft(crest, { rings: 30, seg: 10 }).geo, hair));
  // the tail, hanging from the croup, swishing
  const tail = new THREE.Group(), tl = 0.55 + 0.45 * fl, tw = K.mane ** 0.5;
  tail.position.set(0, 1.37 + lift, -0.84);
  tail.add(mesh(loft([[0, 0, 0.045, 0.05], [-0.07, -0.05, 0.055 * tw, 0.06 * tw], [-0.13, -0.28 * tl, 0.07 * tw, 0.075 * tw], [-0.15, -0.58 * tl, 0.085 * tw, 0.085 * tw], [-0.14, -0.8 * tl, 0.075 * tw, 0.07 * tw], [-0.135, -0.86 * tl, 0.02, 0.02]], { rings: 30, seg: 12 }).geo, hair));
  body.add(tail);
  // the legs, from the elbow and the stifle, each in two parts hinged at the knee or the hock, on the ground and not on
  //    the body, which rises and falls over them (lower parts in the coat's points)
  const legs = [];
  for (const [front, s, off] of [[true, 1, 0], [true, -1, 0.5], [false, 1, 0.5], [false, -1, 0]]) {
    const hip = new THREE.Group(), joint = new THREE.Group();
    hip.position.set(s * (front ? 0.15 : 0.16) * gi, (front ? 1 : 1.04) * fl, front ? 0.45 : -0.52);
    root.add(hip); hip.add(joint);
    const upper = front
      ? [[0, 0.08, 0.085, 0.12], [0.005, -0.12 * fl, 0.078, 0.1], [0.015, -0.34 * fl, 0.052, 0.058], [0.02, -0.48 * fl, 0.045, 0.05]]
      : [[0.04, 0.1, 0.1, 0.2], [0.01, -0.1 * fl, 0.095, 0.16], [-0.07, -0.29 * fl, 0.066, 0.085], [-0.16, -0.47 * fl, 0.045, 0.06]];
    hip.add(mesh(loft(upper.map(([z, y, rx, ry]) => [z, y, rx * gi, ry * gi]), { rings: 16, seg: 12 }).geo, coat));
    // the muscle where the leg leaves the body: the forearm's top under the chest, the stifle and thigh at the flank
    hip.add(front ? blob([0.085 * gi, 0.14, 0.11 * gi], coat, [0, 0.02, 0.01]) : blob([0.095 * gi, 0.17, 0.15 * gi], coat, [0, -0.02, 0.05]));
    const [jz, jy] = upper[upper.length - 1], len = front ? 0.52 * fl : 0.57 * fl;
    joint.position.set(0, jy, jz);
    joint.add(blob([0.048 * gi, 0.055 * gi, 0.052 * gi], front ? coat : low, [0, 0, 0]));
    const r = (k) => k * gi;
    joint.add(mesh(loft([[0, 0.02, r(0.042), r(0.05)], [0, -0.06 * fl, r(0.035), r(0.042)], [0, -(len - 0.16 * fl), r(0.033), r(0.04)], [0.005, -(len - 0.12 * fl), r(0.043), r(0.05)], [0.012, -(len - 0.08 * fl), r(0.035), r(0.037)], [0.015, -(len - 0.055 * fl), r(0.03), r(0.032)]], { rings: 18, seg: 12 }).geo, low));
    const h = new THREE.CylinderGeometry(r(0.043), r(0.054), 0.06 * fl, 12);
    joint.add(mesh(h, horn, [0.018, -(len - 0.03 * fl), 0.01]));
    legs.push({ hip, joint, front, off });
  }
  // the saddle on its cloth, girthed, and the bridle (none for Shadowfax); straps and rings without ink
  const back = B.at(uAt(B, SEAT)), tack = spec.tack !== false;
  if (tack) {
    const leather = std(0x4a2f1e, { rough: 0.6, double: true }), strap = std(0x2e2118, { rough: 0.7, double: true }), cloth = std(spec.cloth, { double: true });
    const u = (z) => uAt(B, z);
    body.add(mesh(skin(B, u(SEAT - 0.27), u(SEAT + 0.27), Math.PI / 2 - 1.15, Math.PI / 2 + 1.15, 0.012), cloth));
    body.add(mesh(skin(B, u(SEAT - 0.19), u(SEAT + 0.19), Math.PI / 2 - 0.8, Math.PI / 2 + 0.8, 0.026), leather));
    const top = (z, dy) => { const q = B.at(u(z)); return q.p.clone().addScaledVector(q.n, q.ry + dy); };
    body.add(blob([0.07 * gi, 0.05, 0.04], leather, top(SEAT + 0.19, 0.04).toArray()), blob([0.1 * gi, 0.055, 0.035], leather, top(SEAT - 0.18, 0.035).toArray()));
    body.add(noInk(mesh(skin(B, u(SEAT + 0.2), u(SEAT + 0.24), 0, Math.PI * 2, 0.008, 2, 24), strap)));
    const uh = 4 / 8, un = 6.6 / 8, band = (a, b, a0 = 0, a1 = Math.PI * 2) => head.add(noInk(mesh(skin(NH, a, b, a0, a1, 0.006, 2, 20), strap)));
    band(uh - 0.012, uh + 0.012); band(un - 0.01, un + 0.01);
    for (const a of [0, Math.PI]) band(uh, un, a - 0.1, a + 0.1);
  }
  const ink = { value: 0.0055 };
  inkAll(root, ink);
  root.scale.setScalar(spec.scale ?? K.scale);
  // the gait: a trot, the diagonal legs together, the body lowest as they bear it; the legs settling as it stops
  let phase = 0, run = 0, time = 0;
  root.userData = {
    ink, tack, bob: 0,
    seat: { z: back.p.z, cy: back.p.y, rx: back.rx, ry: back.ry, top: back.p.y + back.ry + (tack ? 0.03 : 0) },
    bit: [1, -1].map((s) => NH.at(0.9).p.clone().add(new THREE.Vector3(s * 0.05 * hk, -0.02 * hk, 0))),
    head, neck,
    update(dt, moving) {
      time += dt; run += ((moving ? 1 : 0) - run) * (1 - Math.exp(-dt * 5));
      phase = (phase + dt * K.rate * run) % 1;
      for (const L of legs) {
        const v = (phase + L.off) % 1, swing = 0.36 * Math.cos(2 * Math.PI * v) * run, up = v > 0.5 ? Math.sin(2 * Math.PI * (v - 0.5)) * run : 0;
        L.hip.rotation.x = -swing * (L.front ? 1 : 0.85);
        L.joint.rotation.x = L.front ? 1.25 * up : -0.9 * up;
      }
      const k = 4 * Math.PI * phase;
      body.position.y = this.bob = 0.022 * run * Math.cos(k);
      neck.rotation.x = 0.05 * run * Math.sin(k) + 0.025 * (1 - run) * Math.sin(time * 0.8);
      tail.rotation.set(0.25 * run, 0, 0.1 * Math.sin(time * 1.1) * (1 - 0.5 * run));
    },
  };
  return root;
}

// Sits a traveller (makeTraveller's figure, before its animation starts) on a horse: the legs round the barrel and down
//    its sides, the hands forward as if on the reins (and the reins and stirrups to them). Returns the two together, with
//    update(dt, moving) (the horse's gait, the rider rising and falling with it), sit() (the seat put back on the bones
//    after each step of the figure's own animation) and ink(v) (the horse's outline to the figure's).
export function seat(horse, rider) {
  const H = horse.userData, s = horse.scale.x, P = rider.userData.person, fig = rider.scale.y;
  const m = new THREE.Group(), rig = new THREE.Group();
  m.add(horse, rig); rig.add(rider);
  // the barrel where the rider sits, and its half width at a height, in the mount's space
  const zS = H.seat.z * s, cy = H.seat.cy * s, rx = H.seat.rx * s, ry = H.seat.ry * s, top = H.seat.top * s;
  const hw = (y) => { const t = (y - cy) / ry; return Math.abs(t) >= 1 ? 0 : rx * Math.sqrt(1 - t * t); };
  m.updateMatrixWorld(true);
  const W = (n) => P.bones.get(n).getWorldPosition(new THREE.Vector3());
  const aim = (n, child, dir) => {
    const b = P.bones.get(n), cur = W(child).sub(W(n)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize()), pw = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.premultiply(pw.clone().invert().multiply(q).multiply(pw));
    b.updateMatrixWorld(true);
  };
  // where it will sit: the hips over the saddle by the flesh beneath them
  const mid = W("thigh_l").add(W("thigh_r")).multiplyScalar(0.5), T = new THREE.Vector3(0, top + 0.075 * fig, zS).sub(mid);
  for (const [sd, side] of [["l", 1], ["r", -1]]) {   // (+x the figure's left)
    const hip = W(`thigh_${sd}`).add(T), L = W(`calf_${sd}`).distanceTo(W(`thigh_${sd}`)), Lc = W(`foot_${sd}`).distanceTo(W(`calf_${sd}`));
    const kx = hw(hip.y - 0.5 * L) + 0.035 * fig + 0.02 * s, dx = Math.min(0.92 * L, Math.max(0.2 * L, kx - Math.abs(hip.x))), r = Math.sqrt(L * L - dx * dx);
    aim(`thigh_${sd}`, `calf_${sd}`, new THREE.Vector3(side * dx, -0.78 * r, 0.62 * r));
    const knee = W(`calf_${sd}`).add(T), fx = hw(knee.y - 0.6 * Lc) + 0.03 * fig + 0.015 * s;
    aim(`calf_${sd}`, `foot_${sd}`, new THREE.Vector3(side * Math.max(0.05, (fx - Math.abs(knee.x)) / (0.6 * Lc)), -1, -0.15));
    aim(`foot_${sd}`, `ball_${sd}`, new THREE.Vector3(side * 0.15, -0.25, 1));
    aim(`upperarm_${sd}`, `lowerarm_${sd}`, new THREE.Vector3(side * 0.2, -0.85, 0.45));
    aim(`lowerarm_${sd}`, `hand_${sd}`, new THREE.Vector3(-side * 0.25, -0.35, 1));
  }
  const sit = ["thigh", "calf", "foot", "upperarm", "lowerarm"].flatMap((n) => ["l", "r"].map((sd) => { const b = P.bones.get(`${n}_${sd}`); return [b, b.quaternion.clone()]; }));
  rider.position.copy(T);
  m.updateMatrixWorld(true);
  // the reins from the bit to the hands, and the stirrups under the feet
  if (H.tack) {
    const strap = noInk(new THREE.Group()), leather = std(0x2e2118, { rough: 0.7 }), iron = std(0x8a8c90, { metal: 0.6, rough: 0.4 });
    for (const [k, sd, side] of [[0, "l", 1], [1, "r", -1]]) {
      const bit = H.bit[k].clone().applyMatrix4(H.head.matrixWorld), hand = W(`middle_01_${sd}`), sag = bit.clone().lerp(hand, 0.5).add(new THREE.Vector3(0, -0.06 * s, 0));
      strap.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([bit, sag, hand]), 12, 0.006 * s, 5), leather));
      const ball = W(`ball_${sd}`), foot = W(`foot_${sd}`).lerp(ball, 0.5).add(new THREE.Vector3(0, -0.03 * fig, 0));
      const from = new THREE.Vector3(side * (rx + 0.02 * s), top - 0.05 * s, zS + 0.04 * s);
      strap.add(mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, foot), 2, 0.01 * s, 4), leather));
      const ring = mesh(new THREE.TorusGeometry(0.05 * fig, 0.008 * fig, 5, 12), iron, foot.toArray());
      ring.rotation.y = Math.PI / 2; strap.add(ring);
    }
    rig.add(strap);
  }
  m.userData = {
    update(dt, moving) { H.update(dt, moving); rig.position.y = H.bob * s; },
    sit() { for (const [b, q] of sit) b.quaternion.copy(q); },
    ink(v) { H.ink.value = v / s; },
  };
  return m;
}
