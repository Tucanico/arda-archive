// ours: the travellers on the journeys: Frodo, Gandalf, Strider, Gimli and other hobbits, on Quaternius's CC0 bodies
// (public/models/people, its LICENSE.txt), put together on one skeleton, the outfits' (the base body gives only the
// head and neck, and a hobbit's bare shins). Their outfits are repainted and their own cloaks, robes, mail, hats,
// beards and gear made here, from the books' descriptions. Bind space: metres, y up, +z forward, +x the figure's left.
// The map draws without colour management, so colours and textures are taken as they are.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const DIR = "/models/people/";
const loader = new GLTFLoader();
const files = new Map();
const gltf = (u) => { if (!files.has(u)) files.set(u, loader.loadAsync(DIR + u)); return files.get(u); };
const HAIR = { Hair_Long: "hair-long", Hair_Beard: "hair-beard", Hair_Buzzed: "hair-buzzed", Eyebrows_Regular: "eyebrows" };
const URL = { base: "body.gltf", ranger: "ranger.gltf", peasant: "peasant.gltf", hair: (n) => `${HAIR[n]}.gltf` };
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

// --- paint -------------------------------------------------------------------------------------------------------
// a copy of a material whose texture has its colours changed pixel by pixel: rule(h 0-360, s, v) -> [h, s, v]
const painted = new Map();
function hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx]; }
function rgb(h, s, v) { const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [r + m, g + m, b + m]; }
function repaint(material, key, rule, size = 1024) {
  const id = material.map.uuid + key;
  if (!painted.has(id)) {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const x = c.getContext("2d"); x.drawImage(material.map.image, 0, 0, size, size);
    const im = x.getImageData(0, 0, size, size), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const [h, s, v] = rule(...hsv(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255));
      const [r, g, b] = rgb(((h % 360) + 360) % 360, Math.min(1, Math.max(0, s)), Math.min(1, Math.max(0, v)));
      d[i] = r * 255; d[i + 1] = g * 255; d[i + 2] = b * 255;
    }
    x.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.flipY = material.map.flipY; t.colorSpace = THREE.NoColorSpace; t.channel = material.map.channel;
    painted.set(id, t);
  }
  const m = material.clone(); m.map = painted.get(id); return m;
}
const near = (h, c, w) => Math.abs((((h - c) % 360) + 540) % 360 - 180) < w;
const RULES = {
  // Strider: "a stained cloak of heavy dark-green cloth", boots "caked with mud" (FotR I.9)
  strider: (h, s, v) => near(h, 115, 50) ? [100, s * 0.42, v * 0.62] : near(h, 25, 25) && s > 0.25 ? [h + 4, s * 0.8, v * 0.8] : [h, s * 0.85, v * 0.95],
  // Gimli: the green cloth becomes mail grey, the leather darker
  gimli: (h, s, v) => near(h, 115, 50) ? [215, 0.06, v * 0.95 + 0.12] : [h, s * 0.85, v * 0.85],
  // Frodo: dark green breeches, a cream shirt, a brown waistcoat
  frodo: (h, s, v) => v < 0.3 && s > 0.15 ? [95, s * 0.7, v * 1.1] : [h, s, v],
  // Gandalf: all grey
  gandalf: (h, s, v) => [h, s * 0.12, v * 0.85 + 0.06],
  // Gandalf's "immense black boots" (The Hobbit, ch. 1)
  black: (h, s, v) => [h, s * 0.3, v * 0.32],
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
function inkAll(root, ink) {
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
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide, map: o.map ?? null });
const V = (a) => new THREE.Vector3(...a);
function mesh(geo, material, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const m = new THREE.Mesh(geo, material); m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scale); m.castShadow = m.receiveShadow = true; return m;
}
function rod(a, b, r, material, rb = r) {
  const A = V(a), B = V(b), m = mesh(new THREE.CylinderGeometry(rb, r, A.distanceTo(B), 10), material);
  m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return m;
}
// a lathe of [radius, height] in bind space, oval (sx, sz), with folds that grow toward the hem, and an opening of
// `gap` radians centred on `face` (0: the front, PI: the back)
function lathe(profile, { sx = 1, sz = 0.85, gap = 0, face = 0, folds = 0, amp = 0, z = 0, back = 0, bend, seg = 56 } = {}) {
  // listed from the bottom up, so that the faces look outward
  const pts = (profile[0][1] > profile[profile.length - 1][1] ? [...profile].reverse() : profile).map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, seg, face + gap / 2, Math.PI * 2 - gap);
  const p = geo.attributes.position, ys = profile.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), zz = p.getZ(i);
    const t = (y1 - y) / (y1 - y0 || 1), f = 1 + amp * t * Math.sin(folds * Math.atan2(x, zz));
    x *= sx * f; zz = zz * sz * f + z; if (zz < 0) zz -= back * t * t * Math.min(1, -zz / 0.15);
    if (bend) [x, y, zz] = bend(x, y, zz, t);
    p.setXYZ(i, x, y, zz);
  }
  geo.computeVertexNormals(); return geo;
}
// a skinned piece of cloth: weights from height (spine above, pelvis at the hips, the thighs toward the hem)
function cloth(P, geo, material, { leg = 0.55, legFrom = 0.95, legTo = 0.25, calf = 0 } = {}) {
  const bones = P.skeleton.bones, ix = (n) => bones.indexOf(P.bones.get(n));
  const p = geo.attributes.position, si = [], sw = [];
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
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

// a beard hanging from the chin (top), first coming forward over the chest by fwd
function beard(top, len, width, color, { sz = 0.45, fwd = 0.1, folds = 13 } = {}) {
  const prof = [[0, 0], [0.25, 0.04], [0.6, 0.16], [0.85, 0.36], [1, 0.58], [0.92, 0.78], [0.6, 0.93], [0, 1]].map(([r, y]) => [r * width, -y * len]);
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 72);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = -y / len, a = Math.atan2(x, z), f = 1 + (0.13 * Math.sin(folds * a) + 0.06 * Math.sin(folds * 2.3 * a + 1)) * Math.min(1, t * 3);
    p.setXYZ(i, x * f + top[0], y + top[1], z * sz * f + top[2] + fwd * (1 - (1 - Math.min(1, t / 0.32)) ** 2));
  }
  geo.computeVertexNormals();
  return mesh(geo, std(color, { rough: 1 }));
}

// --- the four -------------------------------------------------------------------------------------------------------
const HEAD = { url: URL.base, cut: (p, i) => p.getY(i) > 1.47 && Math.abs(p.getX(i)) < 0.17 };
const HANDS = () => ({ url: URL.ranger, only: (m) => m.name === "Male_Ranger_Arms", hands: true });
const hair = (n, color) => ({ url: URL.hair(n), color });

async function build(spec, extra) {
  const P = await person(spec);
  P.carried = [];
  P.armature = P.meshes[0].parent; P.bindMatrix = P.meshes[0].bindMatrix;
  for (const m of P.meshes) {
    const src = m.userData.src ?? (m.name === "Male_Ranger_Arms" ? { hands: true } : undefined);
    const [L, S, H] = spec.skin ?? [1.25, 0.8, 0];
    const skinRule = (h, s, v) => [h + H, s * S, v * L], skinlike = (h, s, v) => near(h, 22, 18) && s > 0.22 && s < 0.8 && v > 0.25;
    if (m.material.name === "MI_Superhero_Male") m.material = repaint(m.material, "skin" + spec.ruleName, skinRule);
    else if (src?.color !== undefined) { m.material = m.material.clone(); m.material.color.set(src.color); }
    else if (src?.hands) m.material = repaint(m.material, "hands" + spec.ruleName, (h, s, v) => skinlike(h, s, v) ? skinRule(h, s, v) : spec.rule(h, s, v));
    else if (src?.rule) m.material = repaint(m.material, src.ruleName, src.rule);
    else if (!src || src.url !== URL.base) m.material = repaint(m.material, spec.ruleName, spec.rule);
  }
  await extra(P);
  P.ink = { value: 0.0055 };
  inkAll(P.root, P.ink);
  P.clips = await clips();
  for (const [n, s] of Object.entries(spec.boneScale ?? {})) P.bones.get(n).scale.setScalar(s);
  // the person stands in a group that carries its size and proportions
  const g = new THREE.Group(); g.add(P.root); g.scale.set(...(spec.scale ?? [1, 1, 1]));
  for (const [n, s] of Object.entries(spec.counter ?? {})) P.bones.get(n).scale.set(...s);
  g.userData.person = P;
  g.userData.update = () => {
    for (const c of P.carried) { P.root.updateMatrixWorld(true); const w = c.bone.getWorldPosition(new THREE.Vector3()); P.root.worldToLocal(w); c.obj.position.copy(w).sub(c.grip); }
  };
  return g;
}

export const CHARACTERS = {
  async strider() {
    const r = { rule: RULES.strider, ruleName: "strider" };
    return build({ outfit: URL.ranger, ...r, skin: [1.12, 0.85, 0], hide: ["Pauldron"],
      extra: [HEAD, hair("Eyebrows_Regular", 0x2a2018)] }, async (P) => {
      // the heavy cloak, hanging from the shoulders behind, open in front
      const cloak = lathe([[0.1, 1.56], [0.2, 1.52], [0.27, 1.45], [0.28, 1.32], [0.29, 1.1], [0.31, 0.85], [0.34, 0.62], [0.37, 0.48], [0.38, 0.42]],
        { sz: 0.9, gap: 2.5, folds: 9, amp: 0.07, z: -0.02 });
      cloth(P, cloak, std(0x313b2c, { double: true }), { leg: 0.75, legTo: 0.45 });
      // the sword in its sheath at the left hip, hanging back
      const sw = new THREE.Group();
      sw.add(rod([0.2, 0.98, 0.08], [0.27, 0.32, -0.26], 0.018, std(0x2e241c)));
      sw.add(rod([0.19, 1.0, 0.09], [0.175, 1.14, 0.16], 0.011, std(0x3a2c22)));
      sw.add(mesh(new THREE.BoxGeometry(0.11, 0.016, 0.022), std(0x9a9ca2, { metal: 0.7, rough: 0.35 }), { pos: [0.19, 1.0, 0.09], rot: [0.5, 0, 0.2] }));
      sw.add(mesh(new THREE.SphereGeometry(0.018, 10, 8), std(0x9a9ca2, { metal: 0.7, rough: 0.35 }), { pos: [0.173, 1.15, 0.165] }));
      fix(P, "pelvis", sw);
    });
  },

  // a hobbit: Frodo by default; Bilbo in the dark-green hood and cloak he borrowed from Dwalin (The Hobbit, ch. 2), with
  // no pack; Merry or Pippin with no Sting
  async frodo({ cloakColor = 0x6b7563, hood = false, pack: withPack = true, sting: withSting = true, hairColor = 0x3b2616 } = {}) {
    const r = { rule: RULES.frodo, ruleName: "frodo" }, darkGreen = (h, s, v) => [100, s * 0.45, v * 0.55];
    return build({ outfit: URL.peasant, ...r, skin: [1.32, 0.78, 2], hide: ["Feet"], scale: [0.6, 0.6, 0.6], boneScale: { Head: 1.1, foot_l: 1.18, foot_r: 1.18 },
      extra: [HEAD, { url: URL.base, cut: (p, i) => p.getY(i) < 0.46 }, HANDS(), hair("Hair_Buzzed", hairColor), hair("Eyebrows_Regular", hairColor),
        ...(hood ? [{ url: URL.ranger, only: (m) => m.name === "Male_Ranger_Head_Hood", rule: darkGreen, ruleName: "dark-green" }] : [])] }, async (P) => {
      // dark curls over the top and back of the head
      const hairM = std(hairColor, { rough: 1 }), curls = new THREE.Group();
      for (let k = 0; k < 70; k++) {
        const u = (k * 0.618034) % 1, ph = Math.acos(1 - 1.3 * (k / 70)), th = u * Math.PI * 2;
        const x = Math.sin(ph) * Math.sin(th), y = Math.cos(ph), z = Math.sin(ph) * Math.cos(th);
        if (z > 0.35 && y < 0.6) continue;
        curls.add(mesh(new THREE.SphereGeometry(0.019, 8, 6), hairM, { pos: [x * 0.088, 1.715 + y * 0.095, -0.01 + z * 0.1] }));
      }
      curls.traverse((o) => (o.userData.noInk = true));
      if (!hood) fix(P, "Head", curls);
      // hair on the feet
      for (const [side, x] of [["foot_l", 0.082], ["foot_r", -0.082]]) {
        const tuft = new THREE.Group();
        for (let k = 0; k < 9; k++) tuft.add(mesh(new THREE.SphereGeometry(0.021, 6, 5), hairM, { pos: [x + ((k % 3) - 1) * 0.026, 0.075 - Math.floor(k / 3) * 0.012, -0.0 + Math.floor(k / 3) * 0.04] }));
        tuft.traverse((o) => (o.userData.noInk = true)); fix(P, side, tuft);
      }
      // the elven cloak, grey-green, to the knee, its hood down at the back
      const cloak = lathe([[0.1, 1.55], [0.2, 1.51], [0.26, 1.44], [0.27, 1.3], [0.28, 1.1], [0.3, 0.85], [0.32, 0.62], [0.33, 0.55]], { sz: 0.9, gap: 2.3, folds: 8, amp: 0.06, z: -0.02 });
      cloth(P, cloak, std(cloakColor, { double: true }));
      if (!hood) fix(P, "spine_03", mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 20, Math.PI * 1.3), std(cloakColor), { pos: [0, 1.52, -0.08], rot: [Math.PI / 2 + 0.3, 0, Math.PI * 0.85 - Math.PI / 2] }));
      if (!withPack) { if (withSting) fixSting(P); return; }
      // the pack and its bedroll
      const pack = new THREE.Group(), leather = std(0x6a4b2d);
      pack.add(mesh(new THREE.BoxGeometry(0.3, 0.36, 0.14, 2, 2, 2), leather, { pos: [0, 1.25, -0.22] }));
      pack.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 14), std(0x8a7a58), { pos: [0, 1.47, -0.2], rot: [0, 0, Math.PI / 2] }));
      for (const x of [-0.12, 0.12]) pack.add(rod([x, 1.42, -0.14], [x * 0.95, 1.42, 0.16], 0.012, std(0x4a3420)));
      fix(P, "spine_03", pack);
      if (withSting) fixSting(P);
    });
  },

  async gandalf() {
    const r = { rule: RULES.gandalf, ruleName: "gandalf" };
    return build({ outfit: URL.peasant, ...r, skin: [1.36, 0.62, 0], hide: ["Feet"],
      extra: [HEAD, HANDS(), { url: URL.ranger, only: (m) => m.name === "Male_Ranger_Feet_Boots", rule: RULES.black, ruleName: "black" },
        hair("Hair_Long", 0xe8e6e0), hair("Hair_Beard", 0xeceae4), hair("Eyebrows_Regular", 0xf0efea)] }, async (P) => {
      const grey = std(0x8c8d90, { double: true });
      // the long robe from the waist to the ground, and the grey cloak behind
      cloth(P, lathe([[0.19, 1.1], [0.2, 0.98], [0.22, 0.8], [0.25, 0.55], [0.29, 0.3], [0.32, 0.1], [0.33, 0.04]], { sz: 0.86, folds: 10, amp: 0.06, back: 0.14 }), grey, { leg: 0.9, legTo: 0.35, calf: 0.55 });
      cloth(P, lathe([[0.1, 1.56], [0.2, 1.52], [0.27, 1.45], [0.28, 1.3], [0.3, 1.0], [0.34, 0.6], [0.37, 0.3], [0.38, 0.16]], { sz: 0.92, gap: 2.2, folds: 10, amp: 0.07, z: -0.025, back: 0.16 }), std(0x7d7e82, { double: true }), { leg: 0.85, legTo: 0.3, calf: 0.45 });
      // the long white beard, down below the waist (The Hobbit, ch. 1), lying on the chest
      const b = beard([0, 1.645, 0.085], 0.6, 0.08, 0xcfccc4, { sz: 0.42, fwd: 0.115, folds: 19 });
      fix(P, "Head", b);
      // a silver scarf
      const silver = std(0xa9aeb6, { metal: 0.5, rough: 0.5 });
      const scarf = new THREE.Group();
      scarf.add(mesh(new THREE.TorusGeometry(0.085, 0.028, 10, 28), silver, { pos: [0, 1.535, 0.0], rot: [Math.PI / 2 + 0.25, 0, 0], scale: [1.15, 1, 1] }));
      scarf.add(rod([0.06, 1.52, 0.1], [0.075, 1.32, 0.17], 0.022, silver, 0.026));
      fix(P, "spine_03", scarf);
      // the tall pointed blue hat, its brim drooping, its tip bent back
      const hatG = lathe([[0.0, 1.765], [0.23, 1.758], [0.235, 1.765], [0.105, 1.79], [0.1, 1.81], [0.08, 1.92], [0.055, 2.03], [0.03, 2.13], [0.01, 2.2], [0, 2.215]], { sz: 1, bend: (x, y, z) => {
        const rr = Math.hypot(x, z); if (y < 1.775 && rr > 0.11) y -= 0.02 * ((rr - 0.11) / 0.125) ** 2 * (0.4 + 0.6 * Math.abs(z / rr));
        if (y > 1.85) { z -= 2.4 * (y - 1.85) ** 2; x += 0.5 * (y - 1.85) ** 2; } return [x, y, z]; } });
      const hat = mesh(hatG, std(0x4d5b78)); hat.position.set(0, 0, 0.012);
      const band = mesh(new THREE.TorusGeometry(0.103, 0.01, 8, 28), std(0x34405a), { pos: [0, 1.795, 0.012], rot: [Math.PI / 2, 0, 0] });
      fix(P, "Head", hat); fix(P, "Head", band);
      // a gnarled staff in the right hand, kept upright
      const staff = new THREE.Group(), wood = std(0x6b4a2e, { rough: 0.9 });
      const pts = [[0, -0.8, 0], [0.008, -0.4, 0.004], [-0.006, 0.1, -0.004], [0.01, 0.6, 0.006], [0, 1.0, 0]].map(V);
      staff.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.016, 8), wood));
      for (const [dx, dy, dz] of [[0, 1.02, 0], [0.018, 1.05, -0.01], [-0.016, 1.04, 0.012]]) staff.add(mesh(new THREE.SphereGeometry(0.026, 10, 8), wood, { pos: [dx, dy, dz] }));
      carry(P, "middle_01_r", staff, [0, 0, 0]);
    });
  },

  async gimli() {
    const r = { rule: RULES.gimli, ruleName: "gimli" };
    return build({ outfit: URL.ranger, ...r, skin: [1.24, 0.9, -3], hide: ["Pauldron", "Head_Hood"], scale: [0.98, 0.74, 0.98], counter: { Head: [1, 1.3, 1] },
      extra: [HEAD, hair("Hair_Beard", 0x3f2a1c), hair("Eyebrows_Regular", 0x3f2a1c)] }, async (P) => {
      // a mail hauberk to the knee
      const mail = mailTexture();
      cloth(P, lathe([[0.07, 1.565], [0.16, 1.54], [0.245, 1.47], [0.25, 1.32], [0.235, 1.12], [0.235, 1.0], [0.25, 0.85], [0.27, 0.62], [0.28, 0.5]], { sz: 0.85, folds: 22, amp: 0.012 }),
        std(0xa4a7ad, { metal: 0.5, rough: 0.6, map: mail }), { leg: 0.6, legTo: 0.5 });
      const belt = new THREE.Group();
      belt.add(mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 36), std(0x4a3020), { pos: [0, 1.0, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.87, 1] }));
      belt.add(mesh(new THREE.BoxGeometry(0.07, 0.06, 0.02), std(0xc9a43c, { metal: 0.7, rough: 0.3 }), { pos: [0, 1.0, 0.21] }));
      fix(P, "spine_01", belt);
      // the helm with its nasal, and the great beard over the hauberk to the belt
      const steel = std(0x9ea0a6, { metal: 0.65, rough: 0.35 }), helm = new THREE.Group();
      helm.add(mesh(new THREE.SphereGeometry(0.108, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel, { pos: [0, 1.735, -0.01], scale: [0.92, 0.95, 1.05] }));
      helm.add(mesh(new THREE.TorusGeometry(0.1, 0.01, 8, 32), steel, { pos: [0, 1.737, -0.01], rot: [Math.PI / 2, 0, 0], scale: [0.95, 1.08, 1] }));
      helm.add(mesh(new THREE.BoxGeometry(0.016, 0.07, 0.012), steel, { pos: [0, 1.71, 0.103] }));
      fix(P, "Head", helm);
      fix(P, "Head", beard([0, 1.64, 0.09], 0.62, 0.12, 0x3f2a1c, { sz: 0.38, fwd: 0.13, folds: 17 }));
      // the axe in the right hand, slanting up past the shoulder
      const axe = new THREE.Group(), wood = std(0x5e4129, { rough: 0.9 });
      axe.add(rod([0, -0.35, 0.05], [0, 0.62, -0.06], 0.018, wood));
      const blade = new THREE.Shape();
      blade.moveTo(0, -0.05); blade.lineTo(0.08, -0.06); blade.quadraticCurveTo(0.17, -0.15, 0.22, -0.18); blade.quadraticCurveTo(0.26, 0, 0.22, 0.17); blade.quadraticCurveTo(0.16, 0.12, 0.08, 0.06); blade.lineTo(0, 0.05); blade.lineTo(0, -0.05);
      axe.add(mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }), steel, { pos: [-0.012, 0.5, -0.06], rot: [0, -Math.PI / 2, 0] }));
      axe.add(mesh(new THREE.BoxGeometry(0.045, 0.07, 0.05), steel, { pos: [0, 0.5, -0.05] }));
      axe.rotation.set(-0.15, 0, -0.25);
      carry(P, "middle_01_r", axe, [0, 0, 0]);
    });
  },
};

// Sting at the left hip
function fixSting(P) {
  const sting = new THREE.Group();
  sting.add(rod([0.2, 0.92, 0.06], [0.25, 0.55, -0.12], 0.014, std(0x3a2c22)));
  sting.add(mesh(new THREE.BoxGeometry(0.07, 0.012, 0.016), std(0xb9bcc2, { metal: 0.7, rough: 0.35 }), { pos: [0.198, 0.93, 0.065], rot: [0.45, 0, 0] }));
  sting.add(rod([0.197, 0.935, 0.066], [0.19, 1.0, 0.1], 0.009, std(0x3a2c22)));
  fix(P, "pelvis", sting);
}

// who walks a journey: one of its travellers (and after a stop, another, for one who falls or parts there)
export const TRAVELLER = {
  "frodo-to-rivendell": [["frodo"]],
  "frodo-and-sam-to-mount-doom": [["frodo"]],
  "fellowship-to-parth-galen": [["gandalf"], ["strider", 4]],   // Gandalf falls in Moria; past the East-gate, Aragorn leads
  "three-hunters": [["gimli"]],
  "grey-company": [["strider"]],
  "merry-and-pippin": [["hobbit"]],
  "bilbo-there-and-back": [["bilbo"]],
};
const VARIANTS = {
  hobbit: () => CHARACTERS.frodo({ sting: false, hairColor: 0x6a4524, cloakColor: 0x66705e }),
  bilbo: () => CHARACTERS.frodo({ hood: true, pack: false, sting: false, cloakColor: 0x3a4a30 }),
};
// a new figure of one of them: a group standing on its feet at the origin, facing +z, with userData.person (its clips,
// its parts) and userData.update (to call after its mixer each frame)
export const makeTraveller = (who) => (VARIANTS[who] ?? CHARACTERS[who])();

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
