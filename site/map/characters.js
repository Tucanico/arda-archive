// ours: the travellers on the journeys: Frodo, Pippin, Bilbo, Gandalf, Strider and Gimli, Théoden, and on the earlier ages' maps
// (their journeys and directions) Beren, Lúthien, Túrin, Fingolfin and Tuor, Elendil, Isildur and Gil-galad, on Quaternius's CC0 bodies
// (public/models/people, its LICENSE.txt), put together on one skeleton, the outfits' (the base body gives only the
// head and neck, and a hobbit's bare shins; the woman's base body, Lúthien's head and hands). Each has a build of its own (bones scaled, the face reshaped and painted),
// its outfit repainted, and its own cloaks, coats, mail, hats, beards and gear made here. What each wears comes from the
// books where they say; some shapes are after the films, as the project allows (CLAUDE.md), and each figure's comment
// says which. Bind space: metres, y up, +z forward, +x the figure's left.
// The map draws without colour management, so colours and textures are taken as they are.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const DIR = "/models/people/";
const loader = new GLTFLoader();
const files = new Map();
const gltf = (u) => { if (!files.has(u)) files.set(u, loader.loadAsync(DIR + u)); return files.get(u); };
const HAIR = { Hair_Long: "hair-long", Hair_Beard: "hair-beard", Hair_Buzzed: "hair-buzzed", Eyebrows_Regular: "eyebrows" };
const URL = { base: "body.gltf", woman: "woman.gltf", ranger: "ranger.gltf", peasant: "peasant.gltf", hair: (n) => `${HAIR[n]}.gltf` };
// the walk and the stand, fitted ahead of time to the outfits' skeleton (each bone turned as the library's is, from its
// own bind pose)
let clipsP;
const clips = () => (clipsP ??= fetch(DIR + "clips.json").then((r) => r.json()).then((list) => Object.fromEntries(list.map((j) => [j.name, THREE.AnimationClip.parse(j)]))));

// keep only the triangles whose three corners pass the test
function cut(geo, keep) {
  const p = geo.attributes.position, idx = geo.index.array, out = [];
  for (let i = 0; i < idx.length; i += 3) if (keep(p, idx[i]) && keep(p, idx[i + 1]) && keep(p, idx[i + 2])) out.push(idx[i], idx[i + 1], idx[i + 2]);
  const g = geo.clone(); g.setIndex(out); return g;
}
const skinned = (root, test = () => true) => { const a = []; root.traverse((o) => o.isSkinnedMesh && test(o) && a.push(o)); return a; };

// spec: { outfit, hide: [names], extra: [{ url, only: (mesh) => bool, cut: (pos, i) => bool }] }
export async function person(spec) {
  const root = clone((await gltf(spec.outfit)).scene);
  const own = skinned(root), skeleton = own[0].skeleton, bones = new Map(skeleton.bones.map((b) => [b.name, b]));
  const armature = own[0].parent;
  for (const m of own) if (spec.hide?.some((h) => m.name.includes(h))) m.visible = false;
  for (const e of spec.extra ?? []) {
    const src = clone((await gltf(e.url)).scene);
    for (const m of skinned(src, e.only ?? (() => true))) {
      if (e.cut) m.geometry = cut(m.geometry, e.cut);
      const sk = new THREE.Skeleton(m.skeleton.bones.map((b) => bones.get(b.name)), m.skeleton.boneInverses);
      m.userData.src = e; armature.add(m); m.bind(sk, m.bindMatrix);
    }
  }
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    for (const t of ["map", "emissiveMap"]) if (o.material[t]) o.material[t].colorSpace = THREE.NoColorSpace;
  });
  return { root, skeleton, bones, meshes: skinned(root) };
}

const INK = 0x2a1f15;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (a, b, x) => { const t = (x - a) / (b - a); return t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t); };

// --- paint -------------------------------------------------------------------------------------------------------
// a copy of a material whose texture has its colours changed pixel by pixel: rule(h 0-360, s, v) -> [h, s, v]; then
// post(context, size) may paint on it
const painted = new Map();
function hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx]; }
function rgb(h, s, v) { const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [r + m, g + m, b + m]; }
function repaint(material, key, rule, post, size = 1024) {
  const id = material.map.uuid + key;
  if (!painted.has(id)) {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(material.map.image, 0, 0, size, size);
    const im = x.getImageData(0, 0, size, size), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const [h, s, v] = rule(...hsv(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255));
      const [r, g, b] = rgb(((h % 360) + 360) % 360, Math.min(1, Math.max(0, s)), Math.min(1, Math.max(0, v)));
      d[i] = r * 255; d[i + 1] = g * 255; d[i + 2] = b * 255;
    }
    x.putImageData(im, 0, 0);
    post?.(x, size);
    const t = new THREE.CanvasTexture(c); t.flipY = material.map.flipY; t.colorSpace = THREE.NoColorSpace; t.channel = material.map.channel;
    painted.set(id, t);
  }
  const m = material.clone(); m.map = painted.get(id); return m;
}
const near = (h, c, w) => Math.abs((((h - c) % 360) + 540) % 360 - 180) < w;
const RULES = {
  // Strider's tunic and leggings: "a stained cloak of heavy dark-green cloth", boots "caked with mud" (FotR I.9)
  strider: (h, s, v) => near(h, 115, 50) ? [100, s * 0.42, v * 0.62] : near(h, 25, 25) && s > 0.25 ? [h + 4, s * 0.8, v * 0.8] : [h, s * 0.85, v * 0.95],
  // Gimli: the green cloth a dark red-brown, the leather darker
  gimli: (h, s, v) => near(h, 115, 50) ? [8, s * 0.55, v * 0.62] : [h, s * 0.85, v * 0.8],
  // the hobbits: a cream shirt, and breeches dark green (Frodo), brown (Pippin) or olive (Bilbo)
  frodo: (h, s, v) => v < 0.3 && s > 0.15 ? [95, s * 0.7, v * 1.1] : [h, s, v],
  pippin: (h, s, v) => v < 0.3 && s > 0.15 ? [28, s * 0.85, v * 1.2] : [h, s, v],
  bilbo: (h, s, v) => v < 0.3 && s > 0.15 ? [70, s * 0.6, v * 1.05] : [h, s, v],
  // Gandalf: all grey
  gandalf: (h, s, v) => [h, s * 0.12, v * 0.85 + 0.06],
  // Gandalf's "immense black boots" (The Hobbit, ch. 1)
  black: (h, s, v) => [h, s * 0.3, v * 0.32],
  // the earlier ages' travellers (ours): Beren's woodland brown, Túrin's black, Fingolfin's and Elendil's blues, Isildur's
  //    dark red, Gil-galad's pale blue-grey
  beren: (h, s, v) => near(h, 115, 50) ? [52, s * 0.42, v * 0.55] : near(h, 25, 25) && s > 0.25 ? [h, s * 0.75, v * 0.72] : [h, s * 0.8, v * 0.9],
  turin: (h, s, v) => near(h, 115, 50) ? [h, s * 0.12, v * 0.3] : [h, s * 0.5, v * 0.5],
  fingolfin: (h, s, v) => near(h, 115, 50) ? [216, s * 0.62, v * 0.62] : [h, s * 0.7, v * 0.75],
  elendil: (h, s, v) => near(h, 115, 50) ? [226, s * 0.5, v * 0.45] : [h, s * 0.6, v * 0.6],
  isildur: (h, s, v) => near(h, 115, 50) ? [356, s * 0.55, v * 0.5] : [h, s * 0.6, v * 0.6],
  gilgalad: (h, s, v) => near(h, 115, 50) ? [208, s * 0.28, v * 0.95] : [h, s * 0.5, v * 0.85],
  // Théoden: the green of Rohan's banner, a white horse on green (The Two Towers, Book III ch. 6)
  theoden: (h, s, v) => near(h, 115, 50) ? [118, s * 0.55, v * 0.55] : [h, s * 0.7, v * 0.75],
  // Tuor: the sea's grey-green (ours, for Ulmo who sent him)
  tuor: (h, s, v) => near(h, 115, 50) ? [186, s * 0.32, v * 0.6] : [h, s * 0.6, v * 0.7],
  // Lúthien: all of it the gown's sky blue
  luthien: (h, s, v) => [210, 0.4 + 0.2 * s, Math.min(1, 0.5 + 0.5 * v)],
};
// the face on the skin texture (its first 400 pixels of 1024 each way): where the cheeks, the nose and the mouth are
const FACE = { cheeks: [[105, 242], [275, 242]], nose: [190, 236], mouth: [190, 273], chin: [190, 318] };
// o: { shave, stubble (strength 0-1), cheeks, nose (redder), lines (an old face's) }
const face = (o) => (x, size) => {
  const k = size / 1024;
  const blob = (cx, cy, rx, ry, col, a) => {
    x.save(); x.translate(cx * k, cy * k); x.scale(1, ry / rx);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, rx * k); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.55, `rgba(${col},${a * 0.75})`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.fillRect(-rx * k, -rx * k, 2 * rx * k, 2 * rx * k); x.restore();
  };
  // the lips are kept as they are under what is painted round them
  const keep = document.createElement("canvas"); keep.width = keep.height = size; keep.getContext("2d").drawImage(x.canvas, 0, 0);
  const t = x.getImageData(190 * k, 150 * k, 1, 1).data, tone = `${t[0]},${t[1]},${t[2]}`;
  if (o.shave) blob(...FACE.chin, 150, 82, tone, o.shave);
  if (o.stubble) blob(...FACE.chin, 145, 78, "48,34,26", o.stubble);
  x.save(); x.beginPath(); x.ellipse(FACE.mouth[0] * k, FACE.mouth[1] * k, 36 * k, 11 * k, 0, 0, Math.PI * 2); x.clip(); x.drawImage(keep, 0, 0); x.restore();
  if (o.cheeks) for (const c of FACE.cheeks) blob(...c, 46, 38, "214,92,76", o.cheeks);
  if (o.nose) blob(...FACE.nose, 26, 22, "205,86,70", o.nose);
  if (o.lines) {
    x.strokeStyle = `rgba(78,50,38,${o.lines})`; x.lineWidth = 2.4 * k; x.lineCap = "round";
    const line = (pts) => { x.beginPath(); x.moveTo(pts[0] * k, pts[1] * k); x.quadraticCurveTo(pts[2] * k, pts[3] * k, pts[4] * k, pts[5] * k); x.stroke(); };
    for (const y of [112, 126, 140]) line([128, y + 4, 190, y - 6, 252, y + 4]);   // the brow
    for (const s of [-1, 1]) {
      const ex = 190 + s * 82;
      for (const d of [-9, 0, 9]) line([ex, 184 + d * 0.4, ex + s * 9, 184 + d, ex + s * 18, 184 + d * 1.8]);   // the eyes' corners
      line([190 + s * 62, 200, 190 + s * 50, 207, 190 + s * 34, 202]);   // under the eyes
      line([190 + s * 24, 246, 190 + s * 40, 266, 190 + s * 44, 292]);   // nose to mouth
    }
  }
};

// --- ink -----------------------------------------------------------------------------------------------------------
// an ink outline: the mesh again, pushed out along its normals by uInk (metres) and drawn from behind
const inked = (after, ink) => {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uInk = ink;
    sh.vertexShader = "uniform float uInk;\n" + sh.vertexShader.replace(after, `${after}\n transformed += normalize(objectNormal) * uInk;`);
  };
  m.customProgramCacheKey = () => "ink" + after;
  return m;
};
export function inkAll(root, ink) {
  const list = []; root.traverse((o) => o.isMesh && o.visible && !o.userData.ink && list.push(o));
  for (const o of list) {
    if (o.userData.noInk) continue;
    let h;
    if (o.isSkinnedMesh) { h = new THREE.SkinnedMesh(o.geometry, inked("#include <skinning_vertex>", ink)); h.bind(o.skeleton, o.bindMatrix); h.frustumCulled = false; o.parent.add(h); }
    else { h = new THREE.Mesh(o.geometry, inked("#include <begin_vertex>", ink)); h.frustumCulled = false; o.add(h); }
    h.userData.ink = true;
  }
}

// --- pieces ---------------------------------------------------------------------------------------------------------
export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide, map: o.map ?? null });
const V = (a) => new THREE.Vector3(...a);
function mesh(geo, material, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const m = new THREE.Mesh(geo, material); m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scale); m.castShadow = m.receiveShadow = true; return m;
}
function rod(a, b, r, material, rb = r) {
  const A = V(a), B = V(b), m = mesh(new THREE.CylinderGeometry(rb, r, A.distanceTo(B), 10), material);
  m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return m;
}
const tube = (pts, r, material, seg = 20) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)), seg, r, 8), material);
const noInk = (o) => { o.traverse((c) => (c.userData.noInk = true)); return o; };
// a lathe of [radius, height] in bind space, oval (sx, sz), with folds that grow toward the hem, and an opening of
// `gap` radians centred on `face` (0: the front, PI: the back), narrowing to `gapTop` at the top; `close` draws the
// front in toward the neck at the top (a cloak fastened at the throat)
function lathe(profile, { sx = 1, sz = 0.85, gap = 0, gapTop, close = 0, face = 0, folds = 0, amp = 0, z = 0, back = 0, bend, seg = 56 } = {}) {
  // listed from the bottom up, so that the faces look outward
  const pts = (profile[0][1] > profile[profile.length - 1][1] ? [...profile].reverse() : profile).map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, seg, face + gap / 2, Math.PI * 2 - gap);
  const p = geo.attributes.position, ys = profile.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), zz = p.getZ(i);
    const t = Math.min(1, Math.max(0, (y1 - y) / (y1 - y0 || 1)));   // (the stored heights are 32-bit)
    if (gapTop !== undefined) {
      const r = Math.hypot(x, zz), g = gapTop + (gap - gapTop) * t ** 0.7, a = face + g / 2 + (Math.floor(i / pts.length) / seg) * (Math.PI * 2 - g);
      x = r * Math.sin(a); zz = r * Math.cos(a);
    }
    const f = 1 + amp * t * Math.sin(folds * Math.atan2(x, zz));
    x *= sx * f; zz = zz * sz * f + z; if (zz < 0) zz -= back * t * t * Math.min(1, -zz / 0.15);
    if (close && zz > 0) zz *= 1 - close * (1 - Math.min(1, t * 2.2)) ** 2;
    if (bend) [x, y, zz] = bend(x, y, zz, t);
    p.setXYZ(i, x, y, zz);
  }
  geo.computeVertexNormals(); return geo;
}
// a skinned piece of cloth: weights from height (spine above, pelvis at the hips, the thighs toward the hem)
function cloth(P, geo, material, { leg = 0.55, legFrom = 0.95, legTo = 0.25, calf = 0 } = {}) {
  const bones = P.skeleton.bones, ix = (n) => bones.indexOf(P.bones.get(n));
  const p = geo.attributes.position, si = [], sw = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), w = new Map();
    const add = (n, v) => v > 1e-4 && w.set(n, (w.get(n) ?? 0) + v);
    const up = ss(1.12, 1.34, y), mid = ss(0.98, 1.12, y) * (1 - up), low = 1 - up - mid;
    add("spine_03", up); add("spine_01", mid);
    const lw = leg * ss(legFrom, legTo, y) * low, side = ss(-0.07, 0.07, x);
    const cw = Math.min(lw, calf * ss(0.5, 0.12, y) * low), tw = lw - cw;
    add("pelvis", low - lw); add("thigh_l", tw * side); add("thigh_r", tw * (1 - side)); add("calf_l", cw * side); add("calf_r", cw * (1 - side));
    const e = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), tot = e.reduce((s, q) => s + q[1], 0);
    for (let k = 0; k < 4; k++) { si.push(e[k] ? ix(e[k][0]) : 0); sw.push(e[k] ? e[k][1] / tot : 0); }
  }
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  const m = new THREE.SkinnedMesh(geo, material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  P.armature.add(m); m.bind(P.skeleton, P.bindMatrix); return m;
}
// fix a piece built in bind space to a bone
function fix(P, bone, obj) {
  P.skeleton.pose(); P.root.updateMatrixWorld(true);
  const b = P.bones.get(bone); obj.applyMatrix4(b.matrixWorld.clone().invert()); b.add(obj); return obj;
}
// a piece that follows a bone's place but keeps its own upright angle (a staff, an axe in the hand)
function carry(P, bone, obj, grip) { P.carried.push({ bone: P.bones.get(bone), obj, grip: V(grip) }); P.root.add(obj); return obj; }
// the head's own shape: fn(x, y, z) -> [x, y, z] on the head, its hair and brows (not the neck below y 1.52); the normals
// are kept, the changes being small
function reshape(P, fn) {
  for (const m of P.meshes) {
    const s = m.userData.src;
    if (!s?.url || s.url === URL.ranger || s.url === URL.peasant) continue;
    m.geometry = m.geometry.clone();
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 1.52) continue; const [a, b, c] = fn(p.getX(i), y, p.getZ(i), ss(1.52, 1.6, y)); p.setXYZ(i, a, b, c); }
  }
}
// noses: grown (k > 0) or made smaller, and dropped at the tip
const nose = (x, y, z, k, drop = 0) => {
  const w = ss(0.034, 0.012, Math.abs(x)) * bump(1.625, 1.72, y) * ss(0.072, 0.095, z);
  return [x * (1 + 0.6 * k * w), y - drop * w * ss(0.09, 0.12, z), z + (z - 0.072) * k * w];
};

// a beard hanging from the chin (top), first coming forward over the chest by fwd
function beard(top, len, width, color, { sz = 0.45, fwd = 0.1, folds = 13, fork = 0 } = {}) {
  const prof = [[0, 0], [0.25, 0.04], [0.6, 0.16], [0.85, 0.36], [1, 0.58], [0.92, 0.78], [0.6, 0.93], [0, 1]].map(([r, y]) => [r * width, -y * len]);
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 72);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = -y / len, a = Math.atan2(x, z), f = 1 + (0.13 * Math.sin(folds * a) + 0.06 * Math.sin(folds * 2.3 * a + 1)) * Math.min(1, t * 3);
    // a fork: the lower part parted in two
    const parted = fork * ss(0.55, 1, t) * (1 - Math.min(1, Math.abs(x) / (width * 0.45)));
    p.setXYZ(i, x * f + top[0], y + top[1] + parted * len * 0.25, z * sz * f + top[2] + fwd * (1 - (1 - Math.min(1, t / 0.32)) ** 2));
  }
  geo.computeVertexNormals();
  return mesh(geo, std(color, { rough: 1 }));
}
// a moustache from under the nose, drooping to either side of the mouth
function moustache(color, { len = 0.05, droop = 0.04, r = 0.011, strands = 1 } = {}) {
  const g = new THREE.Group(), m = std(color, { rough: 1 });
  for (const s of [-1, 1]) for (let k = 0; k < strands; k++) {
    const o = strands > 1 ? (k / (strands - 1) - 0.5) : 0, dy = o * 0.008, dz = -Math.abs(o) * 0.006;
    g.add(tube([[s * 0.004, 1.652 + dy, 0.113 + dz], [s * 0.022, 1.645 + dy, 0.11 + dz], [s * (0.016 + len * 0.6), 1.632 - droop * 0.3 + dy, 0.1 + dz], [s * (0.02 + len * (0.7 + 0.2 * o)), 1.625 - droop * (1 + 0.3 * o), 0.09 + dz]], r, m, 12));
  }
  return g;
}
// a braid: beads down from a point, ending in a clasp
function braid(from, n, color, clasp) {
  const g = new THREE.Group(), m = std(color, { rough: 1 });
  for (let k = 0; k < n; k++) g.add(mesh(new THREE.SphereGeometry(0.016, 10, 8), m, { pos: [from[0] + (k % 2 ? 0.004 : -0.004), from[1] - k * 0.026, from[2] + k * 0.004], scale: [1, 1.35, 0.9] }));
  g.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.026, 12), std(clasp, { metal: 0.7, rough: 0.3 }), { pos: [from[0], from[1] - n * 0.026, from[2] + n * 0.004] }));
  return g;
}
// a cloak from the shoulders, to the hem at y `hem`, open in front by `gap` (or fastened at the throat: gapTop and close)
const cloakGeo = (hem, { gap = 2.3, gapTop, close = 0, width = 1, folds = 8, amp = 0.06, back = 0 } = {}) => {
  const prof = [[0.1, 1.56], [0.2, 1.52], [0.26, 1.45], [0.27, 1.3], [0.28, 1.1], [0.3, 0.85], [0.33, 0.6], [0.36, 0.35], [0.38, 0.15]].filter(([, y]) => y > hem);
  prof.push([prof[prof.length - 1][0] + 0.01, hem]);
  return lathe(prof.map(([r, y]) => [r * width, y]), { sz: 0.9, gap, gapTop, close, folds, amp, z: -0.02, back });
};
// a hood down on the shoulders behind
const hoodDown = (color, s = 1) => mesh(new THREE.SphereGeometry(0.1 * s, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), std(color, { double: true }), { pos: [0, 1.47, -0.255], rot: [-2.5, 0, 0], scale: [1.15, 0.8, 0.75] });
// the Lórien brooch: "a brooch like a green leaf veined with silver" (FotR II.8)
function leafBrooch(at, s = 1) {
  const leaf = new THREE.Shape();
  leaf.moveTo(0, -0.028); leaf.quadraticCurveTo(0.017, -0.006, 0, 0.03); leaf.quadraticCurveTo(-0.017, -0.006, 0, -0.028);
  const g = new THREE.Group();
  g.add(mesh(new THREE.ExtrudeGeometry(leaf, { depth: 0.004, bevelEnabled: false }), std(0x3f7d3c, { rough: 0.4, metal: 0.2 })));
  g.add(mesh(new THREE.BoxGeometry(0.0025, 0.05, 0.002), std(0xd8dde3, { metal: 0.8, rough: 0.25 }), { pos: [0, 0.001, 0.0045] }));
  g.position.set(...at); g.rotation.set(-0.25, 0, 0.5); g.scale.setScalar(s);
  return noInk(g);
}
// a sword in its sheath at the left hip, hanging down and back from `at`: the sheath `len` long, then the grip, guard and
// pommel above
function sword({ at = [0.19, 1.0, 0.09], dir = [0.07, -0.66, -0.34], len = 0.75, r = 0.018, grip = 0.13, guard = 0.11, sheath = 0x2e241c, chape = 0x9a9ca2, metal = 0x9a9ca2, wrap = 0x3a2c22 } = {}) {
  const g = new THREE.Group(), steel = std(metal, { metal: 0.7, rough: 0.35 });
  g.add(rod([0, 0, 0], [0, -len, 0], r * 0.75, std(sheath, { rough: 0.6, metal: sheath === 0x2e241c ? 0 : 0.5 }), r));
  g.add(mesh(new THREE.ConeGeometry(r * 0.8, 0.05, 10), std(chape, { metal: 0.7, rough: 0.35 }), { pos: [0, -len - 0.02, 0], rot: [Math.PI, 0, 0] }));
  g.add(mesh(new THREE.BoxGeometry(guard, 0.016, 0.024), steel, { pos: [0, 0.01, 0] }));
  g.add(rod([0, 0.018, 0], [0, 0.018 + grip, 0], 0.011, std(wrap)));
  g.add(mesh(new THREE.SphereGeometry(0.019, 10, 8), steel, { pos: [0, 0.03 + grip, 0] }));
  g.position.set(...at); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), V(dir).normalize());
  return g;
}
// a pack with a flap, its straps over the shoulders, and a rolled blanket on top
function rucksack({ y = 1.26, z = -0.25, w = 0.3, h = 0.36, d = 0.15, color = 0x6a4b2d, roll = 0x8a7a58 } = {}) {
  const g = new THREE.Group(), leather = std(color), strap = std(0x4a3420);
  // a rounded box: a sphere pushed out toward its corners
  const box = (bw, bh, bd, mat, pos) => {
    const geo = new THREE.SphereGeometry(1, 24, 16), p = geo.attributes.position, e = (v) => Math.sign(v) * Math.abs(v) ** 0.4;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, e(p.getX(i)) * bw / 2, e(p.getY(i)) * bh / 2, e(p.getZ(i)) * bd / 2);
    geo.computeVertexNormals(); return mesh(geo, mat, { pos });
  };
  g.add(box(w, h, d, leather, [0, y, z]));
  g.add(box(w * 0.96, h * 0.3, d * 1.08, std(0x5a3f26), [0, y + h * 0.33, z + 0.006]));
  g.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, w + 0.06, 16), std(roll), { pos: [0, y + h / 2 + 0.05, z + 0.01], rot: [0, 0, Math.PI / 2] }));
  for (const s of [-1, 1]) {
    g.add(tube([[s * 0.09, y + h / 2 - 0.02, z + d / 2], [s * 0.1, 1.53, -0.07], [s * 0.11, 1.5, 0.07], [s * 0.13, 1.36, 0.115], [s * 0.17, 1.24, 0.03], [s * 0.11, y - h / 2 + 0.04, z + d / 2]], 0.009, strap, 24));
    g.add(rod([s * 0.13, y + 0.1, z], [s * 0.13, y - h / 2 + 0.04, z], 0.008, strap));
  }
  return g;
}
// --- the earlier ages' pieces ---------------------------------------------------------------------------------------
// a helm over the head: a steel cap (tall: its height), its rim, cheek-guards, and a crest built on its top
function helm({ color = 0x9ea0a6, rim = 0x6a6c72, guards = true, tall = 1, crest } = {}) {
  const steel = std(color, { metal: 0.65, rough: 0.35 }), g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.12, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel, { pos: [0, 1.738, -0.012], scale: [0.95, tall, 1.06] }));
  g.add(mesh(new THREE.TorusGeometry(0.114, 0.011, 8, 32), std(rim, { metal: 0.65, rough: 0.35 }), { pos: [0, 1.74, -0.012], rot: [Math.PI / 2, 0, 0], scale: [0.95, 1.06, 1] }));
  if (guards) for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.114, 0.106, 0.09, 10, 1, true, s > 0 ? 0.55 : Math.PI * 2 - 0.55 - 0.9, 0.9), std(color, { metal: 0.65, rough: 0.35, double: true }), { pos: [0, 1.698, -0.012], scale: [0.95, 1, 1.06] }));
  if (crest) g.add(crest);
  return g;
}
// a dragon's head along a helm's top, its jaws forward, gilded (Túrin's Dragon-helm)
function dragonCrest() {
  const s = new THREE.Shape();
  // its profile (forward, up), from the nape over the horns to the snout and back along the jaw
  s.moveTo(-0.13, 0); s.quadraticCurveTo(-0.1, 0.07, -0.035, 0.085); s.lineTo(-0.01, 0.135); s.lineTo(0.015, 0.082);
  s.quadraticCurveTo(0.08, 0.078, 0.13, 0.052); s.lineTo(0.155, 0.03); s.lineTo(0.105, 0.026); s.lineTo(0.13, 0.004); s.quadraticCurveTo(0.03, 0.03, -0.13, 0);
  return mesh(new THREE.ExtrudeGeometry(s, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 }), std(0xc9a43c, { metal: 0.75, rough: 0.3 }), { pos: [0.013, 1.83, -0.012], rot: [0, -Math.PI / 2, 0] });
}
// a crest from brow to nape, as Gimli's
const ridge = (color) => mesh(new THREE.TorusGeometry(0.12, 0.01, 6, 24, Math.PI), std(color, { metal: 0.65, rough: 0.35 }), { pos: [0, 1.74, -0.012], rot: [0, Math.PI / 2, 0], scale: [1.07, 1.02, 1] });
// a star of `n` points, flat, for a shield's face
function starShape(R, n = 8, inner = 0.4) {
  const s = new THREE.Shape();
  for (let k = 0; k <= 2 * n; k++) { const a = (k / (2 * n)) * Math.PI * 2, rr = k % 2 ? R * inner : R; k ? s.lineTo(Math.sin(a) * rr, Math.cos(a) * rr) : s.moveTo(0, rr); }
  return s;
}
// a swan's wing, flat, from its root at the origin along +x and rising, its feathers' tips along its lower edge
function wingShape(L) {
  const s = new THREE.Shape(), n = 5;
  s.moveTo(0, 0); s.quadraticCurveTo(L * 0.4, L * 0.42, L, L * 0.5);
  for (let k = 1; k <= n; k++) { const t = 1 - k / n; s.lineTo(L * (t + 0.6 / n), L * (0.5 * t + 0.02)); s.lineTo(L * t, L * 0.5 * t - L * 0.1 * Math.sin(Math.PI * t)); }
  return s;
}
// a swan's wing on either side of a helm, rising back from the temples, white
function swanWings() {
  const g = new THREE.Group(), white = std(0xf4f4f0, { rough: 0.6, double: true }), geo = new THREE.ExtrudeGeometry(wingShape(0.24), { depth: 0.008, bevelEnabled: false });
  for (const s of [1, -1]) g.add(mesh(geo, white, { pos: [s * 0.112 - (s < 0 ? 0.008 : 0), 1.75, 0.06], rot: [0, Math.PI / 2, 0.55] }));
  return g;
}
// a round shield on the left forearm, its face out to the left and a little forward, and on it the stars given ([y, z,
// size] in its face's plane), or a swan's wing (its length)
function shield(P, { r = 0.24, color = 0xb8bcc4, rim = 0x8a8e96, metal = 0.6, stars = [], star = 0xf2f4f6, wing } = {}) {
  const g = new THREE.Group(), disc = new THREE.Group(), trim = std(rim, { metal: 0.7, rough: 0.3 });
  disc.add(mesh(new THREE.CylinderGeometry(r, r, 0.018, 40), std(color, { metal, rough: 0.32 }), { rot: [0, 0, Math.PI / 2] }));
  disc.add(mesh(new THREE.TorusGeometry(r, 0.012, 8, 44), trim, { rot: [0, Math.PI / 2, 0] }));
  disc.add(mesh(new THREE.SphereGeometry(0.045, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), trim, { pos: [0.008, 0, 0], rot: [0, 0, -Math.PI / 2] }));
  const lit = std(star, { metal: 0.4, rough: 0.2 });
  for (const [y, z, size] of stars) disc.add(noInk(mesh(new THREE.ExtrudeGeometry(starShape(size), { depth: 0.004, bevelEnabled: false }), lit, { pos: [0.009, y, z], rot: [0, Math.PI / 2, 0] })));
  if (wing) disc.add(noInk(mesh(new THREE.ExtrudeGeometry(wingShape(wing), { depth: 0.004, bevelEnabled: false }), lit, { pos: [0.009, -wing * 0.22, wing * 0.5], rot: [0, Math.PI / 2, 0] })));
  disc.rotation.y = -0.5;
  g.add(disc);
  return carry(P, "hand_l", g, [-0.075, -0.14, 0]);
}
// a spear upright in the right hand, its leaf-shaped head high above
function spear(P, { len = 2.3, r = 0.013, wood = 0x6b5034, head = 0xd2d7de, headLen = 0.24 } = {}) {
  const g = new THREE.Group(), steel = std(head, { metal: 0.75, rough: 0.28 }), top = len - 0.86;
  g.add(rod([0, -0.86, 0], [0, top, 0], r, std(wood, { rough: 0.8 })));
  const leaf = new THREE.Shape();
  leaf.moveTo(0, 0); leaf.quadraticCurveTo(0.04, headLen * 0.32, 0, headLen); leaf.quadraticCurveTo(-0.04, headLen * 0.32, 0, 0);
  g.add(mesh(new THREE.ExtrudeGeometry(leaf, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }), steel, { pos: [0, top - 0.01, -0.003] }));
  g.add(mesh(new THREE.CylinderGeometry(r * 1.3, r * 1.7, 0.06, 10), steel, { pos: [0, top - 0.02, 0] }));
  return carry(P, "middle_01_r", g, [0, 0, 0]);
}
// the Elendilmir: a white gem bound on the brow by a silver fillet (Unfinished Tales, 'The Disaster of the Gladden Fields')
function elendilmir() {
  const g = new THREE.Group(), silver = std(0xd0d5dc, { metal: 0.8, rough: 0.25 });
  g.add(mesh(new THREE.TorusGeometry(0.106, 0.005, 8, 40), silver, { pos: [0, 1.758, -0.01], rot: [Math.PI / 2 + 0.1, 0, 0], scale: [0.95, 1.08, 1] }));
  g.add(noInk(mesh(new THREE.OctahedronGeometry(0.013, 0), std(0xf6f8fa, { rough: 0.08, metal: 0.2 }), { pos: [0, 1.752, 0.121], scale: [1.2, 1.5, 0.7] })));
  return g;
}
// armour over the body: a mail shirt to `hem` (from the waist down only, under plate), and plate from the neck to the hips
const mail = (P, hem = 0.56, under = false) => cloth(P, lathe([[0.07, 1.565], [0.16, 1.54], [0.245, 1.47], [0.25, 1.32], [0.235, 1.12], [0.235, 1.0], [0.255, 0.85], [0.27, 0.7], [0.28, hem]].filter(([, y]) => !under || y < 1.13), { sz: 0.85, folds: 22, amp: 0.012 }),
  std(0xa4a7ad, { metal: 0.5, rough: 0.6, map: mailTexture() }), { leg: 0.7, legTo: 0.45 });
const plate = (P, color = 0xb4b8c0) => cloth(P, lathe([[0.075, 1.578], [0.165, 1.552], [0.242, 1.488], [0.254, 1.36], [0.243, 1.2], [0.24, 1.08], [0.246, 1.0]], { sz: 0.84 }), std(color, { metal: 0.55, rough: 0.42 }), { leg: 0 });
// a surcoat over the mail, to the knee, open at the left side
const surcoat = (P, color) => cloth(P, lathe([[0.1, 1.56], [0.2, 1.53], [0.255, 1.46], [0.26, 1.3], [0.245, 1.12], [0.255, 0.95], [0.275, 0.75], [0.29, 0.58]], { sz: 0.86, gap: 0.5, gapTop: 0.0, face: Math.PI / 2, folds: 6, amp: 0.02 }), std(color, { double: true }), { leg: 0.7, legTo: 0.45 });
// a belt at the waist
const belt = (P, leather = 0x3a2a1c, buckle = 0xc9a43c) => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(0.236, 0.02, 8, 36), std(leather), { pos: [0, 1.0, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.88, 1] }));
  g.add(mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), std(buckle, { metal: 0.7, rough: 0.3 }), { pos: [0, 1.0, 0.212] }));
  fix(P, "spine_01", g);
};
// long hair under a helm: what the helm covers is cut away, so that none shows through it
const helmHair = (color) => ({ ...hair("Hair_Long", color), cut: (p, i) => p.getY(i) < 1.69 || Math.hypot(p.getX(i), p.getZ(i) + 0.012) > 0.128 });
// a man's or an elf's face, a little longer in the nose (k), and narrower in the cheek
const lordHead = (k0, narrow = 0.035) => (x, y, z, k) => nose(x * (1 - narrow * bump(1.58, 1.7, y) * k), y, z, k0);

// small rings in rows, for the mail
let mailTex;
function mailTexture() {
  if (mailTex) return mailTex;
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
  x.fillStyle = "#7d8087"; x.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 32; row++) for (let col = 0; col < 33; col++) {
    const cx = col * 8 + (row % 2) * 4, cy = row * 8 + 4;
    x.strokeStyle = "#d2d5db"; x.lineWidth = 2.2; x.beginPath(); x.arc(cx, cy, 3.4, Math.PI * 0.95, Math.PI * 2.05); x.stroke();
    x.strokeStyle = "#5c5f66"; x.lineWidth = 1.2; x.beginPath(); x.arc(cx, cy + 0.8, 3.4, 0.1, Math.PI - 0.1); x.stroke();
  }
  mailTex = new THREE.CanvasTexture(c); mailTex.wrapS = mailTex.wrapT = THREE.RepeatWrapping; mailTex.repeat.set(5, 2.5); mailTex.colorSpace = THREE.NoColorSpace;
  return mailTex;
}

// Lúthien's mantle: deep blue, sewn with small golden flowers of five petals (ours)
let flowersTex;
function flowers() {
  if (flowersTex) return flowersTex;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#34508a"; x.fillRect(0, 0, 128, 128);
  for (const [fx, fy] of [[32, 32], [96, 96]]) {
    x.fillStyle = "#d9b24a";
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; x.beginPath(); x.ellipse(fx + Math.cos(a) * 7, fy + Math.sin(a) * 7, 6, 3.6, a, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = "#f4dc8a"; x.beginPath(); x.arc(fx, fy, 3.2, 0, Math.PI * 2); x.fill();
  }
  flowersTex = new THREE.CanvasTexture(c); flowersTex.wrapS = flowersTex.wrapT = THREE.RepeatWrapping; flowersTex.repeat.set(9, 10); flowersTex.colorSpace = THREE.NoColorSpace;
  return flowersTex;
}

// --- building one ---------------------------------------------------------------------------------------------------
const HEAD = { url: URL.base, cut: (p, i) => p.getY(i) > 1.47 && Math.abs(p.getX(i)) < 0.17 };
// the woman's head (her body is shorter: the cut as far below her neck as the man's below his) and her hands from the
// wrists
const WOMAN_HEAD = { url: URL.woman, cut: (p, i) => p.getY(i) > 1.435 && Math.abs(p.getX(i)) < 0.17 };
const WOMAN_HANDS = { url: URL.woman, only: (m) => m.name === "Superhero_Female", cut: (p, i) => Math.abs(p.getX(i)) > 0.56 };
const HANDS = () => ({ url: URL.ranger, only: (m) => m.name === "Male_Ranger_Arms", hands: true });
const hair = (n, color, plain = false) => ({ url: URL.hair(n), color, plain: plain || n === "Eyebrows_Regular" });

// spec: outfit, hide, extra (as person's), rule and ruleName (the outfit's paint), skin [lightness, saturation, hue turn],
// face (face()'s paint), head (reshape's fn), bones { name: scale or [x, y, z] } (a child keeps its parent's scale unless
// given back its own), scale [x, y, z] (the whole figure)
async function build(spec, extra) {
  const P = await person(spec);
  P.carried = [];
  P.armature = P.meshes[0].parent; P.bindMatrix = P.meshes[0].bindMatrix;
  for (const m of P.meshes) {
    const src = m.userData.src ?? (m.name === "Male_Ranger_Arms" ? { hands: true } : undefined);
    const [L, S, H] = spec.skin ?? [1.25, 0.8, 0];
    const skinRule = (h, s, v) => [h + H, s * S, v * L], skinlike = (h, s, v) => near(h, 22, 18) && s > 0.22 && s < 0.8 && v > 0.25;
    // the base body's own brows are hidden, and the added ones are plain colour (their texture, baked to JPEG, lost its
    //    transparency)
    if (src?.url === URL.base && m.name === "Eyebrows") m.visible = false;
    if (m.material.name === "MI_Superhero_Male" || m.material.name === "MI_Superhero_Female") m.material = repaint(m.material, "skin" + spec.ruleName, skinRule, spec.face);
    else if (src?.color !== undefined) { m.material = m.material.clone(); m.material.color.set(src.color); if (src.plain) m.material.map = null; }
    else if (src?.hands) m.material = repaint(m.material, "hands" + spec.ruleName, (h, s, v) => skinlike(h, s, v) ? skinRule(h, s, v) : spec.rule(h, s, v));
    else if (src?.rule) m.material = repaint(m.material, src.ruleName, src.rule);
    else if (!src || (src.url !== URL.base && src.url !== URL.woman)) m.material = repaint(m.material, spec.ruleName, spec.rule);
  }
  if (spec.head) reshape(P, spec.head);
  await extra(P);
  P.ink = { value: 0.0055 };
  inkAll(P.root, P.ink);
  P.clips = await clips();
  // the build; where the legs are made shorter the figure is let down to stand on its feet again
  P.root.updateMatrixWorld(true);
  const sole = () => P.bones.get("ball_l").getWorldPosition(new THREE.Vector3()).y, y0 = sole();
  for (const [n, s] of Object.entries(spec.bones ?? {})) P.bones.get(n).scale.set(...(Array.isArray(s) ? s : [s, s, s]));
  P.root.updateMatrixWorld(true);
  P.root.position.y -= sole() - y0;
  // the person stands in a group that carries its size and proportions
  const g = new THREE.Group(); g.add(P.root); g.scale.set(...(spec.scale ?? [1, 1, 1]));
  g.userData.person = P;
  g.userData.update = () => {
    for (const c of P.carried) { P.root.updateMatrixWorld(true); const w = c.bone.getWorldPosition(new THREE.Vector3()); P.root.worldToLocal(w); c.obj.position.copy(w).sub(c.grip); }
  };
  return g;
}

// a hobbit's face: broad, round and red-cheeked (the Prologue: "broad, bright-eyed, red-cheeked"), a small nose, a short
// chin, and ears "only slightly pointed" (Letters, no. 27)
const hobbitHead = (x, y, z, k) => {
  const front = ss(-0.02, 0.06, z), side = ss(0.02, 0.06, Math.abs(x));
  // brows raised inside and the mouth's corners (at x ±0.028, y 1.625, z 0.079) turned up ("mouths apt to laughter")
  const brow = ss(0.036, 0.008, Math.abs(x)) * bump(1.685, 1.74, y) * ss(0.05, 0.08, z);
  const smile = bump(0.006, 0.046, Math.abs(x)) * bump(1.605, 1.645, y) * ss(0.058, 0.074, z);
  y += 0.007 * brow + 0.006 * smile; x += Math.sign(x) * 0.002 * smile;
  // broader, and fuller in the cheeks and jaw
  x *= 1 + 0.14 * bump(1.54, 1.78, y) * k + 0.03 * bump(1.6, 1.7, y) * front * k;
  z += 0.01 * bump(1.62, 1.71, y) * side * front * k;
  // a shorter, rounder chin and a lower brow
  if (y < 1.66) y += (1.66 - y) * 0.32 * front * k;
  y -= 0.006 * bump(1.7, 1.78, y) * front * k;
  [x, y, z] = nose(x, y, z, -0.38);
  const w = ss(1.685, 1.74, y) * ss(0.074, 0.092, Math.abs(x)) * (1 - front);
  return [x + Math.sign(x) * 0.007 * w, y + 0.026 * w, z - 0.014 * w];
};

// --- the travellers -------------------------------------------------------------------------------------------------
// A hobbit (the Prologue: brown curling hair on their heads and feet, no shoes, "inclined to be fat in the stomach" (The
// Hobbit, ch. 1)), short in the leg with a big head (ours, after Tolkien's drawings and the films). o: hair, rule,
// waistcoat (colour), buttons (colour), belly (0-1), cloak { color, hem, elven (fastened with the leaf brooch), brooch },
// hood (up: the ranger's hood repainted), pack, sting, sheath (Sting's)
async function hobbit(o) {
  const r = { rule: RULES[o.rule], ruleName: o.rule }, darkGreen = (h, s, v) => [100, s * 0.45, v * 0.55];
  const belly = o.belly ?? 0.5, bx = 1 + 0.12 * belly, bz = 1 + 0.26 * belly;
  return build({ outfit: URL.peasant, ...r, skin: [1.32, 0.78, 2], hide: ["Feet"], scale: [0.6, 0.6, 0.6],
    face: face({ shave: 1, cheeks: 0.36 }), head: hobbitHead,
    bones: { Head: 1.12, spine_01: [bx, 1, bz], spine_02: [1 / bx, 1, 1 / bz], thigh_l: 0.9, thigh_r: 0.9, foot_l: 1.3, foot_r: 1.3 },
    extra: [HEAD, { url: URL.base, cut: (p, i) => p.getY(i) < 0.46 }, HANDS(), hair("Hair_Buzzed", o.hair), hair("Eyebrows_Regular", o.hair),
      ...(o.hood ? [{ url: URL.ranger, only: (m) => m.name === "Male_Ranger_Head_Hood", rule: darkGreen, ruleName: "dark-green" }] : [])] }, async (P) => {
    const hairM = std(o.hair, { rough: 1 });
    // curls over the top, back and sides of the head
    if (!o.hood) {
      const curls = new THREE.Group();
      for (let k = 0; k < 230; k++) {
        const u = (k * 0.618034) % 1, ph = Math.acos(1 - 1.5 * (k / 230)), th = u * Math.PI * 2;
        const x = Math.sin(ph) * Math.sin(th), y = Math.cos(ph), z = Math.sin(ph) * Math.cos(th);
        if (z > 0.3 && y < 0.6) continue;
        curls.add(mesh(new THREE.SphereGeometry(0.0155, 8, 6), hairM, { pos: [x * 0.104, 1.708 + y * 0.104, -0.012 + z * 0.108], scale: [1, 0.8, 1] }));
      }
      fix(P, "Head", noInk(curls));
    }
    // hair on the feet
    for (const [side, x] of [["foot_l", 0.082], ["foot_r", -0.082]]) {
      const tuft = new THREE.Group();
      for (let k = 0; k < 12; k++) tuft.add(mesh(new THREE.SphereGeometry(0.017, 6, 5), hairM, { pos: [x + ((k % 3) - 1) * 0.022, 0.068 - Math.floor(k / 3) * 0.01, -0.01 + Math.floor(k / 3) * 0.03], scale: [1, 0.45, 1.3] }));
      fix(P, side, noInk(tuft));
    }
    // a waistcoat over the shirt, open at the neck, with its buttons down the front
    const wcoat = lathe([[0.12, 1.52], [0.165, 1.48], [0.185, 1.42], [0.19, 1.34], [0.18, 1.26], [0.18, 1.18], [0.185, 1.1], [0.19, 1.04]], { sz: 0.84, gap: 0.9, gapTop: 1.5, folds: 6, amp: 0.01, z: -0.01 });
    cloth(P, wcoat, std(o.waistcoat, { double: true }), { leg: 0 });
    if (o.buttons !== undefined) {
      const bm = std(o.buttons, { metal: 0.75, rough: 0.3 }), bt = new THREE.Group();
      for (const y of [1.12, 1.18, 1.24, 1.3]) bt.add(mesh(new THREE.SphereGeometry(0.011, 10, 8), bm, { pos: [0.055 + (y - 1.12) * 0.12, y, 0.152 + (y > 1.2 ? -0.01 : 0)] }));
      fix(P, "spine_01", noInk(bt));
    }
    // the cloak: a plain one, the elven one fastened at the throat with the leaf brooch, or Dwalin's, too long
    const c = o.cloak, fastened = !!c.elven;
    cloth(P, cloakGeo(c.hem, fastened ? { gap: 1.9, gapTop: 0.3, close: 0.5 } : { gap: 2.3 }), std(c.color, { double: true }), c.hem < 0.4 ? { leg: 0.85, legTo: 0.3, calf: 0.5 } : {});
    if (!o.hood) fix(P, "spine_03", hoodDown(c.color));
    if (fastened && c.brooch !== false) fix(P, "spine_03", leafBrooch([0, 1.515, 0.13]));
    if (o.pack) fix(P, "spine_03", rucksack());
    // Sting at the left hip
    if (o.sting) fix(P, "pelvis", sword({ at: [0.2, 0.96, 0.07], len: 0.5, r: 0.016, grip: 0.1, guard: 0.08, sheath: o.sheath ?? 0x4a3322, chape: 0x8a6a40, metal: 0xc4c8ce }));
  });
}

export const CHARACTERS = {
  // Frodo to Rivendell: no Sting yet (Bilbo gives it to him at Rivendell, FotR II.3); a plain cloak and the pack (ours,
  // the waistcoat's shape after the films)
  frodo: () => hobbit({ rule: "frodo", hair: 0x3b2616, waistcoat: 0x5e4a30, buttons: 0x8a7a5a, belly: 0.35, cloak: { color: 0x5f5b48, hem: 0.55 }, pack: true }),
  // Frodo from Parth Galen: the elven cloak and its brooch (FotR II.8) and Sting in "an old shabby leather scabbard" (FotR II.3)
  "frodo-lorien": () => hobbit({ rule: "frodo", hair: 0x3b2616, waistcoat: 0x5e4a30, buttons: 0x8a7a5a, belly: 0.35, cloak: { color: 0x6c7766, hem: 0.5, elven: true }, pack: true, sting: true }),
  // Pippin with the orcs and the Ents: his elven cloak but no brooch, which he let fall as a sign (TT III.3), and no pack
  //    or blade (the orcs take them); the yellow waistcoat is ours (hobbits are "fond of yellow and green", the Prologue)
  pippin: () => hobbit({ rule: "pippin", hair: 0x7a5430, waistcoat: 0xa07f2e, buttons: 0x6a4a2a, belly: 0.3, cloak: { color: 0x6c7766, hem: 0.5, elven: true, brooch: false } }),
  // Bilbo: Dwalin's dark-green hood and cloak (The Hobbit, ch. 2), too long for him, and no hat, stick or pack; brass
  //    buttons on his waistcoat until he loses them at the goblins' back door (ch. 5); from the trolls' cave on, the knife
  //    "in a leather sheath" (ch. 2) that he later names Sting. The waistcoat's red is ours.
  bilbo: () => hobbit({ rule: "bilbo", hair: 0x5a3a20, waistcoat: 0x7a3626, buttons: 0xc9a43c, belly: 0.75, hood: true, cloak: { color: 0x3a4a30, hem: 0.16 } }),
  "bilbo-sting": () => hobbit({ rule: "bilbo", hair: 0x5a3a20, waistcoat: 0x7a3626, buttons: 0xc9a43c, belly: 0.75, hood: true, cloak: { color: 0x3a4a30, hem: 0.16 }, sting: true }),
  "bilbo-late": () => hobbit({ rule: "bilbo", hair: 0x5a3a20, waistcoat: 0x7a3626, belly: 0.75, hood: true, cloak: { color: 0x3a4a30, hem: 0.16 }, sting: true }),

  // Gandalf (FotR I.1): "a tall pointed blue hat, a long grey cloak, and a silver scarf", a long white beard and bushy
  //    eyebrows sticking out beyond the hat's brim; "immense black boots" (The Hobbit, ch. 1); Glamdring at his side (FotR
  //    II.5). After the films: the hat's wide drooping brim and crooked tip, the tall gnarled staff, the long grey hair.
  //    Ours: the old face's lines and longer nose.
  async gandalf() {
    const r = { rule: RULES.gandalf, ruleName: "gandalf" };
    return build({ outfit: URL.peasant, ...r, skin: [1.36, 0.62, 0], hide: ["Feet"], face: face({ lines: 0.32 }),
      head: (x, y, z, k) => nose(x * (1 - 0.04 * bump(1.6, 1.7, y) * k), y, z, 0.45, 0.008),
      extra: [HEAD, HANDS(), { url: URL.ranger, only: (m) => m.name === "Male_Ranger_Feet_Boots", rule: RULES.black, ruleName: "black" },
        hair("Hair_Long", 0xc9c7c0, true), hair("Hair_Beard", 0xdedcd5, true), hair("Eyebrows_Regular", 0xf0efea)] }, async (P) => {
      const grey = std(0x8c8d90, { double: true });
      // the long robe from the waist to the ground, and the grey cloak behind
      cloth(P, lathe([[0.2, 1.1], [0.225, 0.98], [0.24, 0.8], [0.26, 0.55], [0.29, 0.3], [0.32, 0.1], [0.33, 0.04]], { sz: 0.88, folds: 10, amp: 0.06, back: 0.14 }), grey, { leg: 0.9, legTo: 0.35, calf: 0.55 });
      cloth(P, cloakGeo(0.12, { gap: 2.2, folds: 10, amp: 0.07, width: 1.05, back: 0.16 }), std(0x7d7e82, { double: true }), { leg: 0.85, legTo: 0.3, calf: 0.45 });
      // the beard, to below the waist, with its moustache, lying on the chest
      const white = 0xd6d3cb, head = new THREE.Group();
      head.add(beard([0, 1.64, 0.088], 0.66, 0.092, white, { sz: 0.42, fwd: 0.115, folds: 21 }));
      head.add(moustache(white, { len: 0.05, droop: 0.05, r: 0.0065, strands: 4 }));
      // the bushy eyebrows, out over the eyes
      const brow = std(0xe0ded8, { rough: 1 });
      for (const s of [-1, 1]) for (let j = 0; j < 9; j++) {
        const u = j / 8, l = 0.026 + 0.018 * Math.sin(u * Math.PI), a = 0.15 + 0.75 * u;
        const c = mesh(new THREE.ConeGeometry(0.0055, l, 5), brow, { pos: [s * (0.008 + 0.042 * u), 1.718 + 0.006 * Math.sin(u * Math.PI), 0.094 - 0.012 * u] });
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V([s * Math.sin(a), 0.38 + 0.1 * Math.sin(j * 2.1), Math.cos(a)]).normalize()); c.translateY(l / 2); head.add(c);
      }
      // the tall pointed blue hat, its wide brim drooping, its tip crooked
      const hatG = lathe([[0.0, 1.762], [0.27, 1.752], [0.275, 1.76], [0.112, 1.788], [0.106, 1.81], [0.09, 1.93], [0.066, 2.05], [0.04, 2.17], [0.018, 2.27], [0, 2.3]], { sz: 1, seg: 64, bend: (x, y, z) => {
        const rr = Math.hypot(x, z); if (y < 1.775 && rr > 0.115) y -= 0.034 * ((rr - 0.115) / 0.16) ** 2 * (0.5 + 0.5 * Math.abs(z / rr)) + 0.008 * Math.sin(5 * Math.atan2(x, z)) * ((rr - 0.115) / 0.16);
        if (y > 1.85) { const u = y - 1.85; z -= 2.2 * u * u; x += 0.7 * u * u; if (y > 2.1) z -= 0.9 * (y - 2.1) ** 1.5; } return [x, y, z]; } });
      head.add(mesh(hatG, std(0x4a5878, { double: true }), { pos: [0, 0.032, 0.0] }));
      head.add(mesh(new THREE.TorusGeometry(0.109, 0.011, 8, 28), std(0x33405a), { pos: [0, 1.83, 0.0], rot: [Math.PI / 2, 0, 0] }));
      fix(P, "Head", head);
      // the silver scarf
      const silver = std(0xa9aeb6, { metal: 0.5, rough: 0.5 }), scarf = new THREE.Group();
      scarf.add(mesh(new THREE.TorusGeometry(0.085, 0.028, 10, 28), silver, { pos: [0, 1.535, 0.0], rot: [Math.PI / 2 + 0.25, 0, 0], scale: [1.15, 1, 1] }));
      scarf.add(rod([0.06, 1.52, 0.1], [0.075, 1.3, 0.17], 0.022, silver, 0.026));
      fix(P, "spine_03", scarf);
      // Glamdring at the left hip
      fix(P, "pelvis", sword({ at: [0.235, 1.02, 0.06], dir: [0.06, -0.9, -0.2], len: 0.8, r: 0.019, grip: 0.15, guard: 0.13, sheath: 0x3a2a1e, metal: 0xb8bcc4, wrap: 0x2a221c }));
      // the staff in the right hand, kept upright, taller than he is, with roots knotted at its head
      const staff = new THREE.Group(), wood = std(0x6b4a2e, { rough: 0.9 });
      staff.add(tube([[0, -0.86, 0], [0.01, -0.4, 0.005], [-0.008, 0.2, -0.004], [0.012, 0.75, 0.006], [0, 1.2, 0]], 0.017, wood, 32));
      staff.add(mesh(new THREE.SphereGeometry(0.032, 12, 10), wood, { pos: [0.004, 1.235, 0], scale: [1, 1.5, 0.9] }));
      for (let k = 0; k < 3; k++) {
        const a0 = (k / 3) * Math.PI * 2, pts = [];
        for (let j = 0; j <= 8; j++) { const a = a0 + j * 0.75, rr = 0.03 + 0.012 * Math.sin(j * 0.9 + k); pts.push([Math.sin(a) * rr, 1.17 + j * 0.018, Math.cos(a) * rr]); }
        staff.add(tube(pts, 0.009, wood, 24));
      }
      carry(P, "middle_01_r", staff, [0, 0, 0]);
    });
  },

  // Strider (FotR I.9): "shaggy dark hair flecked with grey", a pale stern face, "a stained cloak of heavy dark-green
  //    cloth", high boots of supple leather; Andúril, reforged at Rivendell (FotR II.3), at his side. After the films: the
  //    long dark leather coat under the cloak, the hood down, the stubble. o.lorien: from Lórien on, the elven cloak with
  //    its leaf brooch, the Elfstone, "a great stone of a clear green" in a silver eagle with outspread wings, on his
  //    breast, and Andúril's sheath overlaid with silver and gold (FotR II.8)
  async strider(o = {}) {
    const r = { rule: RULES.strider, ruleName: "strider" };
    return build({ outfit: URL.ranger, ...r, skin: [1.12, 0.85, 0], hide: ["Pauldron", "Head_Hood"], face: face({ stubble: 0.32 }),
      head: (x, y, z, k) => nose(x * (1 - 0.035 * bump(1.58, 1.7, y) * k), y, z, 0.12),
      extra: [HEAD, hair("Hair_Long", 0x2e2721), hair("Eyebrows_Regular", 0x2a2018)] }, async (P) => {
      // the long coat, open in front, to below the knee, and its standing collar
      cloth(P, lathe([[0.115, 1.585], [0.125, 1.54], [0.2, 1.52], [0.235, 1.46], [0.24, 1.32], [0.225, 1.15], [0.235, 0.98], [0.26, 0.75], [0.28, 0.55], [0.29, 0.46]],
        { sz: 0.82, gap: 1.45, gapTop: 1.0, folds: 8, amp: 0.035, z: -0.01 }), std(0x2c241d, { double: true, rough: 0.7 }), { leg: 0.7, legTo: 0.45 });
      // the cloak, hanging from the shoulders behind
      const color = o.lorien ? 0x6c7766 : 0x313b2c;
      cloth(P, cloakGeo(0.38, { gap: 2.5, folds: 9, amp: 0.07, width: 1.07 }), std(color, { double: true }), { leg: 0.75, legTo: 0.45 });
      fix(P, "spine_03", hoodDown(color, 1.1));
      if (o.lorien) {
        fix(P, "spine_03", leafBrooch([0.17, 1.5, 0.1]));
        // the Elfstone: a silver eagle, its wings spread, round a green stone
        const eagle = new THREE.Shape(); eagle.moveTo(0, -0.02); eagle.lineTo(0.04, 0.012); eagle.lineTo(0.022, 0.006); eagle.lineTo(0.012, 0.016); eagle.lineTo(0, 0.022); eagle.lineTo(-0.012, 0.016); eagle.lineTo(-0.022, 0.006); eagle.lineTo(-0.04, 0.012); eagle.lineTo(0, -0.02);
        const stone = new THREE.Group();
        stone.add(mesh(new THREE.ExtrudeGeometry(eagle, { depth: 0.004, bevelEnabled: false }), std(0xd0d5dc, { metal: 0.8, rough: 0.25 })));
        stone.add(mesh(new THREE.SphereGeometry(0.011, 12, 10), std(0x2fa35a, { rough: 0.15, metal: 0.1 }), { pos: [0, 0.002, 0.006] }));
        stone.position.set(0.06, 1.39, 0.128); stone.rotation.x = -0.15;
        fix(P, "spine_03", noInk(stone));
      }
      // Andúril at the left hip, a long hilt for two hands
      fix(P, "pelvis", sword({ at: [0.2, 0.99, 0.09], len: 0.82, r: 0.019, grip: 0.2, guard: 0.15, sheath: o.lorien ? 0x9a8c62 : 0x2e241c, chape: o.lorien ? 0xc9a43c : 0x9a9ca2 }));
    });
  },

  // Gimli (FotR II.3): "a short shirt of steel-rings" worn openly, "a broad-bladed axe"; from Lórien on, the elven cloak
  //    and its brooch (FotR II.8). After the films: his build, the red-brown braided beard, the helm's crest and cheek-guards.
  async gimli() {
    const r = { rule: RULES.gimli, ruleName: "gimli" }, auburn = 0x6e3b22;
    return build({ outfit: URL.ranger, ...r, skin: [1.22, 0.92, -4], hide: ["Pauldron", "Head_Hood"], scale: [1.1, 0.74, 1.05],
      face: face({ cheeks: 0.26, nose: 0.14 }), head: (x, y, z, k) => nose(x * (1 + 0.05 * bump(1.56, 1.74, y) * k), y, z, 0.4, 0.004),
      bones: { Head: [0.93, 1.36, 0.98] },
      extra: [HEAD, hair("Hair_Long", auburn), hair("Hair_Beard", auburn, true), hair("Eyebrows_Regular", auburn)] }, async (P) => {
      // the short mail shirt, to the top of the thigh
      cloth(P, lathe([[0.07, 1.565], [0.16, 1.54], [0.245, 1.47], [0.25, 1.32], [0.235, 1.12], [0.235, 1.0], [0.25, 0.85], [0.26, 0.76]], { sz: 0.85, folds: 22, amp: 0.012 }),
        std(0xa4a7ad, { metal: 0.5, rough: 0.6, map: mailTexture() }), { leg: 0.4, legTo: 0.6 });
      const belt = new THREE.Group();
      belt.add(mesh(new THREE.TorusGeometry(0.24, 0.026, 8, 36), std(0x4a3020), { pos: [0, 1.0, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.87, 1] }));
      belt.add(mesh(new THREE.BoxGeometry(0.08, 0.07, 0.022), std(0xc9a43c, { metal: 0.7, rough: 0.3 }), { pos: [0, 1.0, 0.21] }));
      fix(P, "spine_01", belt);
      // the elven cloak, to the knee
      cloth(P, cloakGeo(0.5, { gap: 1.9, gapTop: 0.3, close: 0.5, width: 1.08 }), std(0x6c7766, { double: true }));
      fix(P, "spine_03", leafBrooch([0, 1.52, 0.135]));
      // the helm: its crest from brow to nape, the brim and the cheek-guards
      const steel = std(0x9ea0a6, { metal: 0.65, rough: 0.35 }), head = new THREE.Group(), helm = new THREE.Group();
      helm.add(mesh(new THREE.SphereGeometry(0.112, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel, { pos: [0, 1.735, -0.01], scale: [0.93, 0.98, 1.06] }));
      helm.add(mesh(new THREE.TorusGeometry(0.104, 0.012, 8, 32), std(0x6a6c72, { metal: 0.6, rough: 0.4 }), { pos: [0, 1.737, -0.01], rot: [Math.PI / 2, 0, 0], scale: [0.95, 1.08, 1] }));
      helm.add(mesh(new THREE.TorusGeometry(0.108, 0.009, 6, 24, Math.PI), steel, { pos: [0, 1.737, -0.01], rot: [0, Math.PI / 2, 0], scale: [1.07, 1.02, 1] }));
      for (const s of [-1, 1]) helm.add(mesh(new THREE.CylinderGeometry(0.104, 0.098, 0.085, 10, 1, true, s > 0 ? 0.55 : Math.PI * 2 - 0.55 - 0.9, 0.9), std(0x9ea0a6, { metal: 0.65, rough: 0.35, double: true }), { pos: [0, 1.7, -0.01] }));
      helm.position.set(0, 1.72, -0.01); helm.scale.setScalar(1.08); helm.children.forEach((c) => c.position.sub(new THREE.Vector3(0, 1.72, -0.01))); head.add(helm);
      // the great beard over the mail to the belt, forked into two braids with gold clasps, and its moustache
      head.add(beard([0, 1.635, 0.09], 0.5, 0.13, auburn, { sz: 0.38, fwd: 0.13, folds: 17, fork: 0.6 }));
      for (const s of [-1, 1]) head.add(braid([s * 0.045, 1.2, 0.245], 6, auburn, 0xc9a43c));
      head.add(moustache(auburn, { len: 0.06, droop: 0.03, r: 0.014 }));
      fix(P, "Head", head);
      // the broad-bladed axe in the right hand, slanting up past the shoulder
      const axe = new THREE.Group(), wood = std(0x5e4129, { rough: 0.9 });
      axe.add(rod([0, -0.4, 0.05], [0, 0.66, -0.06], 0.02, wood));
      const blade = new THREE.Shape();
      blade.moveTo(0, -0.06); blade.lineTo(0.08, -0.07); blade.quadraticCurveTo(0.19, -0.17, 0.27, -0.24); blade.quadraticCurveTo(0.33, 0, 0.27, 0.22); blade.quadraticCurveTo(0.19, 0.15, 0.08, 0.07); blade.lineTo(0, 0.06); blade.lineTo(0, -0.06);
      axe.add(mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }), steel, { pos: [-0.013, 0.52, -0.06], rot: [0, -Math.PI / 2, 0] }));
      axe.add(mesh(new THREE.BoxGeometry(0.05, 0.09, 0.06), steel, { pos: [0, 0.52, -0.05] }));
      axe.add(mesh(new THREE.ConeGeometry(0.022, 0.08, 8), steel, { pos: [0, 0.52, 0.0], rot: [-Math.PI / 2, 0, 0] }));
      axe.rotation.set(-0.15, 0, -0.25);
      carry(P, "middle_01_r", axe, [0, 0, 0]);
    });
  },
};
CHARACTERS.aragorn = () => CHARACTERS.strider({ lorien: true });

// Théoden King, who leads the Ride of the Rohirrim, built as the earlier ages' travellers below are, on the ranger's
// outfit. From the books: his white hair, long and thick, and his beard like snow (The Two Towers, Book III ch. 6), and
// the golden shield he uncovers on the Pelennor, shining like the Sun (The Return of the King, Book V ch. 5). Ours: the
// mail, the helm's shape, the green surcoat and cloak (the banner's green), the sword.
CHARACTERS.theoden = async () => {
  const white = 0xdcd9d2;
  return build({ outfit: URL.ranger, rule: RULES.theoden, ruleName: "theoden", skin: [1.14, 0.8, 0], hide: ["Pauldron", "Head_Hood"], face: face({ lines: 0.3 }),
    head: lordHead(0.12, 0.04), scale: [1.05, 1.07, 1.05], extra: [HEAD, helmHair(white), hair("Hair_Beard", white, true), hair("Eyebrows_Regular", 0xcfccc4)] }, async (P) => {
    mail(P, 0.5);
    surcoat(P, 0x2f5a32);
    belt(P, 0x3a2a1c, 0xc9a43c);
    cloth(P, cloakGeo(0.3, { gap: 2.5, folds: 10, amp: 0.07, width: 1.08 }), std(0x284a2a, { double: true }), { leg: 0.75, legTo: 0.45 });
    fix(P, "Head", helm({ color: 0xa8adb6, rim: 0xc9a43c, tall: 1.06, crest: ridge(0xc9a43c) }));
    fix(P, "pelvis", sword({ at: [0.2, 0.99, 0.09], len: 0.84, r: 0.019, grip: 0.18, guard: 0.15, sheath: 0x3a2a1c, chape: 0xc9a43c, metal: 0xc4c8ce }));
    shield(P, { color: 0xd4a83a, rim: 0xb08a2a, metal: 0.8 });
  });
};

// The earlier ages' travellers, who walk the directions on their maps. Each is built as the others are, on the ranger's
// outfit; what the books give is said, and the rest is ours (or after the films, where they show the one).
Object.assign(CHARACTERS, {
  // Beren (The Silmarillion, ch. 19): four years an outlaw in Dorthonion, who came into Doriath "grey and bowed as with
  //    many years of woe"; Angrist, the knife he took from Curufin, at his belt. Ours: the woodland brown, the worn grey
  //    cloak, the dark hair and beard gone grey.
  async beren() {
    const hairC = 0x5d5650;
    return build({ outfit: URL.ranger, rule: RULES.beren, ruleName: "beren", skin: [1.12, 0.85, 0], hide: ["Pauldron", "Head_Hood"], face: face({ lines: 0.2 }),
      head: lordHead(0.1, 0.03), extra: [HEAD, hair("Hair_Long", hairC), hair("Hair_Beard", hairC, true), hair("Eyebrows_Regular", 0x413a34)] }, async (P) => {
      cloth(P, cloakGeo(0.42, { gap: 2.4, folds: 9, amp: 0.08, width: 1.06 }), std(0x67655f, { double: true }), { leg: 0.75, legTo: 0.45 });
      fix(P, "spine_03", hoodDown(0x67655f, 1.1));
      fix(P, "pelvis", sword({ at: [0.19, 1.0, 0.1], dir: [0.12, -0.9, -0.2], len: 0.24, r: 0.015, grip: 0.1, guard: 0.05, sheath: 0x3a2a1c, metal: 0xc4c8ce }));
    });
  },

  // Lúthien (The Silmarillion, ch. 19), as Beren first saw her, dancing in Neldoreth: her raiment blue "as the unclouded
  //    heaven", her eyes "grey as the starlit evening", her mantle "sewn with golden flowers", her hair "dark as the
  //    shadows of twilight". On the woman's head and hands. Ours: the gown's cut, its sleeves and silver girdle, the
  //    mantle's deeper blue and its flowers' shape.
  async luthien() {
    const hairC = 0x1c1a22, browC = 0x2c2832;
    return build({ outfit: URL.peasant, rule: RULES.luthien, ruleName: "luthien", skin: [1.34, 0.5, 0], hide: ["Feet", "Legs"], scale: [0.9, 1, 0.9],
      extra: [WOMAN_HEAD, WOMAN_HANDS, hair("Hair_Long", hairC)] }, async (P) => {
      for (const m of P.meshes) {
        if (m.userData.src?.url !== URL.woman) continue;
        // her grey eyes, and the woman's own brows in plain colour (as the others' added ones)
        if (m.name === "Eyes") m.material = repaint(m.material, "eyes-grey", (h, s, v) => [h, s * 0.1, v * 1.08]);
        if (m.name === "Eyebrows") { m.material = m.material.clone(); m.material.color.set(browC); m.material.map = null; }
      }
      const gown = std(0x7aa6d6, { double: true });
      // the gown, from the throat to the ground (its seam behind), and the girdle about it under the breast
      cloth(P, lathe([[0.095, 1.535], [0.13, 1.5], [0.175, 1.45], [0.19, 1.39], [0.18, 1.31], [0.162, 1.23], [0.205, 1.1], [0.222, 0.94], [0.25, 0.7], [0.28, 0.42], [0.305, 0.18], [0.32, 0.03]],
        { sz: 0.85, z: -0.025, face: Math.PI, folds: 12, amp: 0.05, back: 0.1 }), gown, { leg: 0.9, legTo: 0.35, calf: 0.55 });
      fix(P, "spine_01", mesh(new THREE.TorusGeometry(0.165, 0.007, 8, 40), std(0xc8ccd4, { metal: 0.7, rough: 0.3 }), { pos: [0, 1.23, -0.025], rot: [Math.PI / 2, 0, 0], scale: [1, 0.86, 1] }));
      // the sleeves, from the elbows over the forearms, wide at the wrists
      for (const s of [1, -1]) fix(P, s > 0 ? "lowerarm_l" : "lowerarm_r", mesh(new THREE.CylinderGeometry(0.042, 0.07, 0.25, 18, 1, true), gown, { pos: [s * 0.6, 1.425, -0.045], rot: [0, 0, (s * Math.PI) / 2] }));
      // the mantle, sewn with golden flowers
      cloth(P, cloakGeo(0.06, { gap: 2.2, folds: 10, amp: 0.06, width: 1.02, back: 0.14 }), std(0xffffff, { double: true, map: flowers() }), { leg: 0.85, legTo: 0.3, calf: 0.45 });
    });
  },

  // Túrin (The Silmarillion, ch. 21): the Dragon-helm of Dor-lómin, with the gilded image of Glaurung on its crest
  //    (Unfinished Tales, 'Narn i Hîn Húrin'), and Gurthang, the black sword reforged in Nargothrond, whence his name
  //    Mormegil. Ours: the mail and the black cloak, the dark hair, and no beard, as one taken there for an Elf (Adanedhel).
  async turin() {
    return build({ outfit: URL.ranger, rule: RULES.turin, ruleName: "turin", skin: [1.1, 0.82, 0], hide: ["Pauldron", "Head_Hood"], face: face({ stubble: 0.22 }),
      head: lordHead(0.12), scale: [1.03, 1.03, 1.03], extra: [HEAD, helmHair(0x231d19), hair("Eyebrows_Regular", 0x201a16)] }, async (P) => {
      mail(P);
      belt(P, 0x231b15, 0x8a8e96);
      cloth(P, cloakGeo(0.36, { gap: 2.5, folds: 9, amp: 0.07, width: 1.08 }), std(0x24221f, { double: true }), { leg: 0.75, legTo: 0.45 });
      fix(P, "Head", helm({ color: 0x8e9196, rim: 0xc9a43c, crest: dragonCrest() }));
      // Gurthang at the left hip: black from the pommel to the sheath's end
      fix(P, "pelvis", sword({ at: [0.2, 0.99, 0.09], len: 0.84, r: 0.019, grip: 0.19, guard: 0.15, sheath: 0x1c1a18, chape: 0x3a3a3e, metal: 0x2a2a2e, wrap: 0x1a1816 }));
    });
  },

  // Fingolfin (The Silmarillion, ch. 18): High King of the Noldor, who rode alone to Angband on Rochallor his horse and
  //    fought Morgoth at its gates, Ringil his sword glittering like ice. Ours: the silver mail and helm, the blue surcoat
  //    and cloak, the star on his blue shield, the dark hair.
  async fingolfin() {
    return build({ outfit: URL.ranger, rule: RULES.fingolfin, ruleName: "fingolfin", skin: [1.2, 0.72, 0], hide: ["Pauldron", "Head_Hood"], face: face({ shave: 0.6 }),
      head: lordHead(0.08), scale: [1.04, 1.06, 1.04], extra: [HEAD, helmHair(0x1f1a17), hair("Eyebrows_Regular", 0x1d1814)] }, async (P) => {
      mail(P, 0.5);
      surcoat(P, 0x2e4f8a);
      belt(P, 0x2a2420, 0xd0d5dc);
      cloth(P, cloakGeo(0.3, { gap: 2.5, folds: 10, amp: 0.07, width: 1.08 }), std(0x223a68, { double: true }), { leg: 0.75, legTo: 0.45 });
      fix(P, "Head", helm({ color: 0xd8dce2, rim: 0x9aa0aa, tall: 1.12, crest: ridge(0xd8dce2) }));
      fix(P, "pelvis", sword({ at: [0.2, 0.99, 0.09], len: 0.82, r: 0.019, grip: 0.16, guard: 0.15, sheath: 0x223a68, chape: 0xd0d5dc, metal: 0xe2e8ee }));
      shield(P, { color: 0x2e4f8a, rim: 0xd0d5dc, metal: 0.3, stars: [[0, 0, 0.13]] });
    });
  },

  // Elendil the Tall (The Silmarillion, Akallabêth and 'Of the Rings of Power and the Third Age'): Narsil at his side (The
  //    Fellowship of the Ring, Book II ch. 2) and the Elendilmir on his brow (Unfinished Tales, 'The Disaster of the Gladden
  //    Fields'); no beard, as Aragorn his heir (The Nature of Middle-earth, 'Beards'). After the films: the plate and mail,
  //    the long cloak, the grey in his hair. Ours: the blue.
  async elendil() {
    return build({ outfit: URL.ranger, rule: RULES.elendil, ruleName: "elendil", skin: [1.14, 0.8, 0], hide: ["Pauldron", "Head_Hood"], face: face({ stubble: 0.18, lines: 0.16 }),
      head: lordHead(0.14, 0.04), scale: [1.1, 1.13, 1.1], extra: [HEAD, hair("Hair_Long", 0x8a8580), hair("Eyebrows_Regular", 0x6a6560)] }, async (P) => {
      mail(P, 0.52, true);
      plate(P);
      belt(P, 0x2a2420, 0xd0d5dc);
      cloth(P, cloakGeo(0.2, { gap: 2.4, folds: 10, amp: 0.08, width: 1.1 }), std(0x1f2a4a, { double: true }), { leg: 0.8, legTo: 0.35, calf: 0.4 });
      fix(P, "Head", elendilmir());
      fix(P, "pelvis", sword({ at: [0.2, 0.99, 0.09], len: 0.9, r: 0.02, grip: 0.2, guard: 0.17, sheath: 0x2a2420, chape: 0xd0d5dc, metal: 0xd0d5dc }));
    });
  },

  // Isildur, Elendil's elder son, who took the fruit of the White Tree (The Silmarillion, Akallabêth) and founded Minas
  //    Ithil ('Of the Rings of Power and the Third Age'). After the films: the helm, the mail, the sword, the dark hair;
  //    beardless as his father. Ours: the dark red surcoat and cloak.
  async isildur() {
    return build({ outfit: URL.ranger, rule: RULES.isildur, ruleName: "isildur", skin: [1.12, 0.84, 0], hide: ["Pauldron", "Head_Hood"], face: face({ stubble: 0.24 }),
      head: lordHead(0.12), scale: [1.06, 1.08, 1.06], extra: [HEAD, helmHair(0x2a221c), hair("Eyebrows_Regular", 0x261e18)] }, async (P) => {
      mail(P);
      surcoat(P, 0x6a2428);
      belt(P, 0x2a1c16, 0xc9a43c);
      cloth(P, cloakGeo(0.3, { gap: 2.4, folds: 9, amp: 0.07, width: 1.08 }), std(0x5a1f22, { double: true }), { leg: 0.75, legTo: 0.45 });
      fix(P, "Head", helm({ color: 0xa8adb6, rim: 0x7a7e86, tall: 1.06, crest: ridge(0xa8adb6) }));
      fix(P, "pelvis", sword({ at: [0.2, 0.99, 0.09], len: 0.84, r: 0.019, grip: 0.18, guard: 0.15, sheath: 0x3a2a20, chape: 0xc9a43c, metal: 0xc4c8ce }));
    });
  },

  // Gil-galad (The Fellowship of the Ring, Book I ch. 11, the lay Sam recites): "his sword was long, his lance was keen,
  //    his shining helm afar was seen", the stars "mirrored in his silver shield"; his spear Aeglos (The Silmarillion, 'Of
  //    the Rings of Power and the Third Age'). Ours: the helm's shape, the white and pale blue, the dark hair.
  async "gil-galad"() {
    return build({ outfit: URL.ranger, rule: RULES.gilgalad, ruleName: "gilgalad", skin: [1.22, 0.7, 0], hide: ["Pauldron", "Head_Hood"], face: face({ shave: 0.6 }),
      head: lordHead(0.06), scale: [1.04, 1.07, 1.04], extra: [HEAD, helmHair(0x1f1a17), hair("Eyebrows_Regular", 0x1d1814)] }, async (P) => {
      mail(P, 0.5, true);
      plate(P, 0xdfe3e8);
      belt(P, 0x3a4a66, 0xd0d5dc);
      cloth(P, cloakGeo(0.22, { gap: 2.4, folds: 10, amp: 0.08, width: 1.08 }), std(0xc8d2dc, { double: true }), { leg: 0.8, legTo: 0.35, calf: 0.4 });
      fix(P, "Head", helm({ color: 0xe4e8ee, rim: 0xc9a43c, tall: 1.25, guards: false }));
      fix(P, "pelvis", sword({ at: [0.2, 0.99, 0.09], len: 0.9, r: 0.019, grip: 0.17, guard: 0.16, sheath: 0x3a4a66, chape: 0xd0d5dc, metal: 0xe2e8ee }));
      const stars = [[0, 0, 0.05], ...Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * Math.PI * 2; return [Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.03]; })];
      shield(P, { color: 0xd6dbe2, rim: 0xc9a43c, metal: 0.75, stars, star: 0xfafcff });
      spear(P);
    });
  },

  // Tuor (Unfinished Tales, 'Of Tuor and his Coming to Gondolin'), in the arms Turgon left in Vinyamar for Ulmo's
  //    messenger: the long hauberk, as of silver untarnished, the helm with a swan's wing on either side, the sword in its
  //    sheath and the shield with a swan's wing; the fair hair of Hador's house (The Silmarillion, ch. 17). Ours: the
  //    blue of the shield and the sea's grey-green of the cloak and clothes, the helm's shape, the young face.
  async tuor() {
    const hairC = 0xb8954f;
    return build({ outfit: URL.ranger, rule: RULES.tuor, ruleName: "tuor", skin: [1.12, 0.84, 0], hide: ["Pauldron", "Head_Hood"], face: face({ stubble: 0.2 }),
      head: lordHead(0.1), scale: [1.06, 1.08, 1.06], extra: [HEAD, helmHair(hairC), hair("Eyebrows_Regular", 0x8a6a3a)] }, async (P) => {
      mail(P, 0.46);
      belt(P, 0x2a2420, 0xd0d5dc);
      cloth(P, cloakGeo(0.3, { gap: 2.5, folds: 10, amp: 0.07, width: 1.08 }), std(0x3c5a5e, { double: true }), { leg: 0.75, legTo: 0.45 });
      fix(P, "Head", helm({ color: 0xe0e4ea, rim: 0xb8bcc4, tall: 1.08, crest: swanWings() }));
      fix(P, "pelvis", sword({ at: [0.2, 0.99, 0.09], len: 0.86, r: 0.019, grip: 0.18, guard: 0.15, sheath: 0x2a2420, chape: 0xd0d5dc, metal: 0xe2e8ee }));
      shield(P, { color: 0x2c4a7a, rim: 0xd0d5dc, metal: 0.3, wing: 0.34, star: 0xf8f8f4 });
    });
  },
});

// who walks a journey: one of its travellers (and after a stop, another: one who falls or parts there, or the same
// changed, as Bilbo with the trolls' knife and then without his buttons, or Aragorn from Lórien on)
export const TRAVELLER = {
  "frodo-to-rivendell": [["frodo"]],
  "frodo-and-sam-to-mount-doom": [["frodo-lorien"]],
  "fellowship-to-parth-galen": [["gandalf"], ["strider", 4], ["aragorn", 8]],   // Gandalf falls in Moria; past the East-gate, Aragorn leads
  "three-hunters": [["gimli"]],
  "grey-company": [["aragorn"]],
  "merry-and-pippin": [["pippin"]],
  "bilbo-there-and-back": [["bilbo"], ["bilbo-sting", 1], ["bilbo-late", 5]],
  "gandalf-and-pippin": [["gandalf"]],
  "ride-of-the-rohirrim": [["theoden"]],
  "host-of-the-west": [["aragorn"]],
  "hobbits-road-home": [["frodo-lorien"]],
  // the earlier ages' (scripts/ages/journeys.mjs): Beren to Tol-in-Gaurhoth, Lúthien who frees him there on to Angband
  //    (where she sings Morgoth asleep), and Beren from the dell, bringing the Silmaril home
  "tuor-to-gondolin": [["tuor"]],
  "flight-from-gondolin": [["tuor"]],
  "quest-of-the-silmaril": [["beren"], ["luthien", 2], ["beren", 5]],
  "elendil-from-numenor": [["elendil"]],
  "last-alliance": [["gil-galad"]],
};
// the journeys ridden, on the travellers' horses (horses.js): Gandalf on Shadowfax, Théoden on Snowmane, Aragorn at the
// head of the Host, and the hobbits home on their ponies
export const RIDDEN = new Set(["gandalf-and-pippin", "ride-of-the-rohirrim", "host-of-the-west", "hobbits-road-home"]);
// a new figure of one of them: a group standing on its feet at the origin, facing +z, with userData.person (its clips,
// its parts) and userData.update (to call after its mixer each frame)
export const makeTraveller = (who) => CHARACTERS[who]();
