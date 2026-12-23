// ours: small 3D models of the great places, drawn on the map in place of their markers. Each is built from the books'
// descriptions (cited by each), painted, with ink edges. Units: about 100 to the top, on the ground at y = 0, the
// front toward +z. The map draws without colour management, so colours are taken as they are.
import * as THREE from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";

const INK = 0x3a2a1c, GOLD = 0xb8913a;
const lineMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.55 });
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({
  color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, flatShading: o.flat ?? false, side: o.double ? THREE.DoubleSide : THREE.FrontSide,
  ...(o.map ? { map: o.map } : {}), ...(o.emap ? { emissiveMap: o.emap, emissive: 0xffffff, emissiveIntensity: 0.7 } : {}),
  ...(o.glow ? { emissive: o.glow, emissiveIntensity: 1 } : {}),
});
function mesh(geo, material, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], edges = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scale);
  if (edges) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), lineMat));
  return m;
}
const V = (a) => new THREE.Vector3(...a);
// a beam, rod or wall from a to b
function beam(a, b, w, h, material, o = {}) {
  const A = V(a), B = V(b), m = mesh(new THREE.BoxGeometry(w, h, A.distanceTo(B)), material, o);
  m.position.copy(A).add(B).multiplyScalar(0.5); m.lookAt(B.clone().add(m.position).sub(A)); return m;
}
function rod(a, b, r, material, rb = r) {
  const A = V(a), B = V(b), m = mesh(new THREE.CylinderGeometry(rb, r, A.distanceTo(B), 8), material, { edges: false });
  m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return m;
}
// a rough rock lump: an icosahedron pushed about by a hash of its corners (so faces stay joined), cut flat at the ground
function rocky(sx, sy, sz, seed) {
  const geo = new THREE.IcosahedronGeometry(1, 2), pos = geo.attributes.position;
  const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed) * 43758.5453; return h - Math.floor(h); };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = 0.82 + 0.36 * hash(+x.toFixed(3), +y.toFixed(3), +z.toFixed(3));
    pos.setXYZ(i, x * sx * 0.5 * k, Math.max(0, (y * 0.5 + 0.5) * sy * k), z * sz * 0.5 * k);
  }
  geo.computeVertexNormals();
  return geo;
}
const lump = (sx, sy, sz, seed, material, pos) => mesh(rocky(sx, sy, sz, seed), material, { pos, edges: false });
// a house: walls and a gabled roof along x
function house(w, d, h, roof, wall, roofMat, { pos = [0, 0, 0], turn = 0 } = {}) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, d), wall, { pos: [0, h / 2, 0] }));
  const tri = new THREE.Shape([new THREE.Vector2(-d / 2 - 1, 0), new THREE.Vector2(d / 2 + 1, 0), new THREE.Vector2(0, roof)]);
  const r = mesh(new THREE.ExtrudeGeometry(tri, { depth: w + 2, bevelEnabled: false }), roofMat, { pos: [-(w + 2) / 2, h, 0], rot: [0, Math.PI / 2, 0] });
  g.add(r); g.position.set(...pos); g.rotation.y = turn; return g;
}
// a round tower with battlements, and a cone or none on top
function tower(r, h, material, { pos = [0, 0, 0], cone = 0, coneMat = material, sides = 16, merlons = 8 } = {}) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(r, r * 1.08, h, sides), material, { pos: [0, h / 2, 0] }));
  if (cone) g.add(mesh(new THREE.ConeGeometry(r * 1.15, cone, sides), coneMat, { pos: [0, h + cone / 2, 0] }));
  else for (let i = 0; i < merlons; i++) { const a = (i / merlons) * Math.PI * 2; g.add(mesh(new THREE.BoxGeometry(r * 0.45, r * 0.45, r * 0.3), material, { pos: [Math.sin(a) * r * 0.92, h + r * 0.2, Math.cos(a) * r * 0.92], rot: [0, a, 0], edges: false })); }
  g.position.set(...pos); return g;
}
// a tree: a trunk and a crown of a few lumps (or a cone, for a fir)
function tree(h, trunk, leaf, { pos = [0, 0, 0], fir = false, crown = 0.42 } = {}) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(h * 0.025, h * 0.04, h * (fir ? 0.4 : 0.7), 7), trunk, { pos: [0, h * (fir ? 0.2 : 0.35), 0], edges: false }));
  if (fir) g.add(mesh(new THREE.ConeGeometry(h * 0.2, h * 0.8, 8), leaf, { pos: [0, h * 0.58, 0] }));
  else for (const [x, y, z, r] of [[0, 0.78, 0, 1], [0.16, 0.66, 0.08, 0.75], [-0.15, 0.68, -0.06, 0.8], [0.02, 0.92, -0.05, 0.6]]) g.add(mesh(new THREE.SphereGeometry(h * crown * 0.5 * r, 10, 8), leaf, { pos: [x * h, y * h, z * h], scale: [1, 0.75, 1], edges: false }));
  g.position.set(...pos); return g;
}
// svg path strings to shapes, y turned up
function shapes(list, map = (x, y) => [x, -y]) {
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg">${list.map((d) => `<path d="${d}"/>`).join("")}</svg>`);
  const v = (p) => new THREE.Vector2(...map(p.x, p.y));
  return data.paths.flatMap((p) => SVGLoader.createShapes(p)).map((s) => {
    const out = new THREE.Shape(s.getPoints(24).map(v));
    out.holes = s.holes.map((h) => new THREE.Path(h.getPoints(24).map(v)));
    return out;
  });
}
async function texture(svgText, size = 512) {
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText.replace(/viewBox="[^"]*"/, `viewBox="0 0 100 100" width="${size}" height="${size}"`).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '));
  await img.decode();
  const c = document.createElement("canvas"); c.width = c.height = size;
  c.getContext("2d").drawImage(img, 0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  // caps' UVs are the drawing's x and -y: map 0..100 onto the image
  t.repeat.set(0.01, 0.01); t.offset.set(0, 1);
  return t;
}
// the Doors of Durin's drawing: the arch, the two trees with their moons, the star, the crown and the seven stars
const DURIN = {
  mass: ["M0,96 L0,20 L12,14 L22,18 L34,8 L46,12 L58,6 L70,12 L82,8 L92,16 L100,12 L100,96 Z"],
  line: ["M28,92 L28,48 Q28,24 50,22 Q72,24 72,48 L72,92", "M34,92 L34,52 M34,64 L30,58 M34,62 L38,56 M34,74 L30,69 M34,72 L38,67", "M66,92 L66,52 M66,64 L62,58 M66,62 L70,56 M66,74 L62,69 M66,72 L70,67",
    "M31,48 a3.5,3.5 0 1 0 6,0 a2.6,2.6 0 1 1 -6,0", "M63,48 a3.5,3.5 0 1 0 6,0 a2.6,2.6 0 1 1 -6,0",
    "M50,52 L50,76 M38,64 L62,64 M41.5,55.5 L58.5,72.5 M41.5,72.5 L58.5,55.5 M45,53 L55,75 M45,75 L55,53 M39,59.5 L61,68.5 M39,68.5 L61,59.5",
    "M44,40 L56,40 L55,36 L52,38 L50,34 L48,38 L45,36 Z"],
  dot: [[38, 34, 1.2], [42, 30, 1.2], [46, 28, 1.2], [50, 27.3, 1.2], [54, 28, 1.2], [58, 30, 1.2], [62, 34, 1.2], [50, 64, 2.2]],
};

// a sheer cliff: an outline on the ground ([x, z] points) made rougher and raised as a wall, its faces pushed about and
//    its top broken by a hash of their corners (so faces stay joined)
function cliff(outline, h, seed, material, pos) {
  const hash = (x, y, z) => { const v = Math.sin(x * 12.9898 + y * 39.346 + z * 78.233 + seed) * 43758.5453; return v - Math.floor(v); };
  const rough = outline.flatMap(([x, z], i) => {
    const [x2, z2] = outline[(i + 1) % outline.length], k = 0.3 * (hash(i, 1, 2) - 0.5);
    return [[x, z], [(x + x2) / 2 + (z2 - z) * k, (z + z2) / 2 - (x2 - x) * k]];
  });
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(rough.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: false, steps: 4 });
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = +p.getX(i).toFixed(2), y = +p.getY(i).toFixed(2), z = +p.getZ(i).toFixed(2), top = y > h - 0.01;
    p.setXYZ(i, x + (hash(x, y, z) - 0.5) * 5, top ? h * (0.7 + 0.3 * hash(x, 0, z)) : y, z + (hash(z, y, x) - 0.5) * 5);
  }
  geo.computeVertexNormals();
  return mesh(geo, material, { pos, edges: false });
}
// a ship's hull along x, the bow at +x: a spindle turned about x, its top pressed flat into the deck, the deck rising
//    toward both ends (the sheer); the keel at y = 0
function hull(L, W, H, material) {
  const prof = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20, x = -L / 2 + t * L; prof.push(new THREE.Vector2(0.02 + Math.pow(Math.sin(Math.PI * t), 0.62) * (0.84 + 0.16 * t), x)); }
  const geo = new THREE.LatheGeometry(prof, 28), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)) || 1e-6, a = Math.atan2(p.getZ(i), p.getX(i)), x = p.getY(i), t = x / L + 0.5;
    const deck = H * (0.55 + 0.9 * Math.pow(2 * t - 1, 4));
    let y = Math.sin(a) * r * H * 1.15, z = Math.cos(a) * r * (W / 2);
    y = Math.min(y + H * 0.55, deck);
    p.setXYZ(i, x, Math.max(0, y), z);
  }
  geo.computeVertexNormals();
  return mesh(geo, material, { edges: false });
}
// a tube along points, narrowing from r0 to r1
function tube(points, r0, r1, material) {
  const curve = new THREE.CatmullRomCurve3(points.map(V)), geo = new THREE.TubeGeometry(curve, 24, 1, 8), p = geo.attributes.position;
  const pts = curve.getSpacedPoints(24);
  for (let i = 0; i < p.count; i++) {
    const k = Math.floor(i / 9), c = pts[Math.min(24, k)], r = r0 + (r1 - r0) * (k / 24);
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r);
  }
  geo.computeVertexNormals();
  return mesh(geo, material, { edges: false });
}

export const MODELS = {
  // seven walled circles, one above another, the rock's prow between them, the Tower of Ecthelion at the top, against
  // Mindolluin (RotK V.1)
  "minas-tirith": () => {
    const g = new THREE.Group(), stone = mat(0xe9e5da), rock = mat(0x8e8a80, { flat: true }), pale = mat(0xb9b4a6, { flat: true });
    for (const [x, y, z, sx, sy, sz] of [[24, 30, -44, 46, 92, 30], [-14, 18, -46, 34, 58, 26], [52, 14, -36, 26, 40, 24]]) g.add(lump(sx, sy, sz, x + z, rock, [x, 0, z]));
    for (let i = 0; i < 7; i++) g.add(mesh(new THREE.CylinderGeometry(40 - i * 5, 40.8 - i * 5, 7, 32), stone, { pos: [0, i * 7 + 3.5, -6] }));
    const prow = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 49), new THREE.Vector2(46, 6), new THREE.Vector2(46, 0)]);
    g.add(mesh(new THREE.ExtrudeGeometry(prow, { depth: 5, bevelEnabled: false }), pale, { pos: [2.5, 0, -6], rot: [0, -Math.PI / 2, 0] }));
    g.add(mesh(new THREE.CylinderGeometry(2.6, 3.2, 34, 12), stone, { pos: [0, 66, -12] }), mesh(new THREE.ConeGeometry(2.7, 8, 12), stone, { pos: [0, 87, -12] }));
    g.add(mesh(new THREE.BoxGeometry(6, 6, 1.2), mat(0x2a2420), { pos: [-12, 3, 31.5], rot: [0, -0.35, 0] }));
    return g;
  },
  // Orthanc: four piers of black stone joined in one, parting at the top into horns, in the ring of Isengard (TT III.8)
  orthanc: () => {
    const g = new THREE.Group(), black = mat(0x26262b, { rough: 0.45, metal: 0.25, flat: true }), wall = mat(0x5d5b57, { flat: true });
    g.add(mesh(new THREE.LatheGeometry([new THREE.Vector2(42, 0), new THREE.Vector2(46, 0), new THREE.Vector2(46, 6), new THREE.Vector2(42, 6)], 48), wall));
    g.add(mesh(new THREE.CylinderGeometry(42, 42, 0.6, 48), mat(0x77756a), { pos: [0, 0.3, 0], edges: false }));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      g.add(mesh(new THREE.CylinderGeometry(6.5, 7.5, 66, 6), black, { pos: [sx * 5.2, 33, sz * 5.2], rot: [0, Math.PI / 6, 0] }));
      g.add(mesh(new THREE.ConeGeometry(6.4, 17, 6), black, { pos: [sx * 6.6, 74, sz * 6.6], rot: [sz * 0.22, Math.PI / 6, -sx * 0.22] }));
    }
    g.add(mesh(new THREE.BoxGeometry(10, 4, 9), mat(0x3a3a40, { flat: true }), { pos: [0, 2, 15] }), mesh(new THREE.BoxGeometry(4.2, 7, 0.6), mat(0x0d0d10), { pos: [0, 7.5, 12.6], edges: false }));
    return g;
  },
  // Bag End: a hole in the hill, with a round green door and a yellow knob in the middle, and round windows (The Hobbit,
  // ch. 1)
  "bag-end": () => {
    const g = new THREE.Group();
    g.add(mesh(new THREE.SphereGeometry(42, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x8fa45f), { scale: [1, 0.55, 0.8], edges: false }));
    g.add(mesh(new THREE.TorusGeometry(9.8, 1.3, 10, 40), mat(0xcdbd94), { pos: [0, 10, 30.6] }));
    g.add(mesh(new THREE.CylinderGeometry(9, 9, 1.2, 40), mat(0x2e5b37), { pos: [0, 10, 30.6], rot: [Math.PI / 2, 0, 0] }));
    g.add(mesh(new THREE.SphereGeometry(1.1, 12, 8), mat(GOLD, { metal: 0.7, rough: 0.3 }), { pos: [0, 10, 31.5], edges: false }));
    for (const sx of [-1, 1]) {
      g.add(mesh(new THREE.CylinderGeometry(3.6, 3.6, 1, 28), mat(0xefe6cf), { pos: [sx * 18, 9, 27.6], rot: [Math.PI / 2, 0, 0] }));
      g.add(mesh(new THREE.TorusGeometry(3.9, 0.7, 8, 28), mat(0x6b4c2e), { pos: [sx * 18, 9, 28], rot: [0, sx * 0.4, 0], edges: false }));
    }
    g.add(mesh(new THREE.CylinderGeometry(1.7, 1.7, 8, 10), mat(0x8a5a3c, { flat: true }), { pos: [15, 22, 2] }));
    g.add(mesh(new THREE.BoxGeometry(8, 0.6, 16), mat(0xc8b48a), { pos: [0, 0.3, 40], edges: false }));
    return g;
  },
  // the West-gate of Moria: the doors' lines of ithildin in the cliff, shining under the moon (FotR II.4)
  durin: async () => {
    const g = new THREE.Group();
    const lines = (bg, col) => `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${DURIN.line.map((d) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/>`).join("")}${DURIN.dot.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`).join("")}</svg>`;
    const map = await texture(lines("#55575f", "#cfd8e0")), emap = await texture(lines("#000", "#bcd2e6"));
    const front = mat(0xffffff, { map, emap, rough: 0.8 }), side = mat(0x4d4f57, { flat: true });
    for (const sh of shapes(DURIN.mass)) g.add(mesh(new THREE.ExtrudeGeometry(sh, { depth: 26, bevelEnabled: true, bevelThickness: 1, bevelSize: 0.8, bevelSegments: 1 }), [front, side], { pos: [-50, 96, -26] }));
    g.add(mesh(new THREE.BoxGeometry(52, 3, 8), mat(0x6a6b72, { flat: true }), { pos: [0, 1.5, 4] }));
    return g;
  },
  // Barad-dûr: tower upon tower, battlement upon battlement, black (FotR II.10), its topmost tower with cruel pinnacles
  // and an iron crown (RotK VI.3)
  "barad-dur": () => {
    const g = new THREE.Group(), black = mat(0x2b2a2f, { flat: true, rough: 0.6 }), iron = mat(0x3d3c44, { metal: 0.55, rough: 0.4, flat: true });
    g.add(lump(100, 14, 84, 3, mat(0x403b37, { flat: true }), [0, 0, 0]));
    for (const [w, h, d, y] of [[74, 14, 58, 12], [54, 16, 42, 27], [36, 16, 28, 43]]) g.add(mesh(new THREE.BoxGeometry(w, h, d), black, { pos: [0, y, 0] }));
    for (const [x, z, r, h, y] of [[-32, -20, 5, 34, 6], [32, -18, 5, 38, 6], [-30, 22, 4.5, 28, 6], [30, 22, 4.5, 30, 6], [-20, 0, 4.5, 50, 20], [20, 2, 4.5, 52, 20], [0, -18, 4.5, 56, 20], [-10, 12, 4, 60, 35], [12, -10, 4, 62, 35]]) {
      g.add(mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 6), black, { pos: [x, y + h / 2, z] }));
      g.add(mesh(new THREE.ConeGeometry(r * 0.9, r * 2.6, 6), iron, { pos: [x, y + h + r * 1.3, z] }));
    }
    g.add(mesh(new THREE.CylinderGeometry(7, 9.5, 52, 6), black, { pos: [0, 51 + 26, 0] }));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      g.add(mesh(new THREE.ConeGeometry(1.4, 9, 4), iron, { pos: [Math.sin(a) * 6.4, 107, Math.cos(a) * 6.4], rot: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3] }));
    }
    return g;
  },
  // Minas Morgul: walls and tower pale, giving out a light like the moon's, the top of the tower turning slowly, first
  // one way and then another (TT IV.8)
  "minas-morgul": () => {
    const g = new THREE.Group(), pale = mat(0xc9d6c6, { glow: 0x2f4a3a }), rock = mat(0x5d5a54, { flat: true });
    g.add(lump(84, 18, 70, 7, rock, [0, 0, 0]));
    g.add(mesh(new THREE.LatheGeometry([new THREE.Vector2(30, 14), new THREE.Vector2(33, 14), new THREE.Vector2(33, 26), new THREE.Vector2(30, 26)], 40), pale));
    g.add(mesh(new THREE.CylinderGeometry(22, 26, 10, 24), pale, { pos: [0, 19, 0] }));
    g.add(mesh(new THREE.CylinderGeometry(6, 8, 52, 10), pale, { pos: [0, 24 + 26, 0] }));
    for (const y of [40, 56]) g.add(mesh(new THREE.CylinderGeometry(7.6, 7.6, 2.4, 10), pale, { pos: [0, y, 0] }));
    const top = new THREE.Group();
    top.add(mesh(new THREE.CylinderGeometry(8, 6, 10, 8), pale, { pos: [0, 5, 0] }));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; top.add(mesh(new THREE.ConeGeometry(1.6, 9, 4), pale, { pos: [Math.sin(a) * 7, 14, Math.cos(a) * 7] })); }
    top.add(mesh(new THREE.BoxGeometry(5, 3, 1), mat(0x17221c, { glow: 0x3c6650 }), { pos: [0, 6, 7.4], edges: false }));
    top.position.y = 76; g.add(top); g.userData.turning = top;
    return g;
  },
  // Rivendell: the Last Homely House, in a deep valley with the river below it (FotR II.1); the trees about it are ours
  rivendell: () => {
    const g = new THREE.Group(), stone = mat(0xe3dccb), roof = mat(0x6a6e74, { flat: true }), rock = mat(0x8a8479, { flat: true }), pine = mat(0x3f5a3a, { flat: true }), bark = mat(0x5a4632);
    g.add(lump(40, 40, 34, 11, rock, [-36, 0, -26]), lump(38, 34, 34, 13, rock, [38, 0, -24]));
    g.add(house(34, 16, 14, 10, stone, roof, { pos: [0, 0, 0] }), house(16, 12, 12, 8, stone, roof, { pos: [-20, 0, 8], turn: Math.PI / 2 }));
    g.add(mesh(new THREE.CylinderGeometry(3.4, 3.6, 26, 10), stone, { pos: [14, 13, -4] }), mesh(new THREE.ConeGeometry(4.2, 8, 10), roof, { pos: [14, 30, -4] }));
    g.add(mesh(new THREE.BoxGeometry(14, 1, 8), stone, { pos: [4, 0.5, 13], edges: false }));
    g.add(beam([-50, 0.4, 26], [50, 0.4, 30], 7, 0.6, mat(0x7c97a8), { edges: false }));
    for (const [x, z, h] of [[-30, 10, 30], [-40, -2, 36], [30, 10, 32], [42, 0, 38], [24, 22, 24]]) g.add(tree(h, bark, pine, { pos: [x, 0, z], fir: true }));
    return g;
  },
  // Edoras: a green hill with a dike, a mighty wall and a thorny fence, houses within, and on its top the great hall
  // Meduseld, its thatch shining like gold (TT III.6)
  edoras: () => {
    const g = new THREE.Group(), grass = mat(0x7f9a52), wood = mat(0x7a5236), thatch = mat(0x9a7a46), gold = mat(0xd2aa48, { metal: 0.35, rough: 0.45 });
    g.add(mesh(new THREE.SphereGeometry(44, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), grass, { scale: [1, 0.48, 0.9], edges: false }));
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.add(mesh(new THREE.CylinderGeometry(0.9, 1.1, 7, 5), wood, { pos: [Math.sin(a) * 43, 2.5, Math.cos(a) * 38.5], edges: false })); }
    for (const [x, z, t] of [[-20, 18, 0.3], [18, 20, -0.2], [-28, -4, 1.4], [26, -6, 1.6], [-8, 26, 0.1], [6, -24, 0]]) {
      const y = 21 * Math.sqrt(Math.max(0, 1 - (x / 44) ** 2 - (z / 40) ** 2)) - 1;
      g.add(house(8, 6, 4, 4, wood, thatch, { pos: [x, y, z], turn: t }));
    }
    g.add(house(26, 10, 7, 7, wood, gold, { pos: [0, 19.5, -2] }));
    g.add(mesh(new THREE.BoxGeometry(3, 4, 2.4), wood, { pos: [14.2, 21.5, -2] }));
    return g;
  },
  // Helm's Deep: the Hornburg, a tower on a spur of rock by the northern cliff with its wall about it, and the Deeping
  // Wall across the mouth of the coomb to its southern cliff (TT III.7); the Hornburg on the right, seen from the front
  "helms-deep": () => {
    const g = new THREE.Group(), stone = mat(0xb5ae9e), rock = mat(0x8b8579, { flat: true });
    g.add(lump(40, 50, 38, 21, rock, [-38, 0, -28]), lump(42, 46, 40, 23, rock, [38, 0, -30]));
    g.add(lump(30, 24, 30, 25, rock, [20, 0, 6]));
    g.add(mesh(new THREE.LatheGeometry([new THREE.Vector2(13, 18), new THREE.Vector2(15, 18), new THREE.Vector2(15, 30), new THREE.Vector2(13, 30)], 28), stone));
    g.children[g.children.length - 1].position.set(20, 0, 6);
    g.add(tower(6.5, 34, stone, { pos: [20, 20, 4] }));
    g.add(beam([6, 6, 10], [-36, 6, -6], 5, 14, stone));
    for (let i = 0; i < 9; i++) { const t = i / 8, x = 6 - t * 42, z = 10 - t * 16; g.add(mesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), stone, { pos: [x, 14.2, z], edges: false })); }
    return g;
  },
  // Bree: some hundred houses of stone, most on the hill's side, with a dike and a hedge about them, and the Prancing
  // Pony, a big inn (FotR I.9)
  bree: () => {
    const g = new THREE.Group(), stone = mat(0xb9b2a2), thatch = mat(0x96763f), hill = mat(0x7d8a52, { flat: true }), hedge = mat(0x3f5a32);
    g.add(lump(90, 46, 50, 31, hill, [0, 0, -30]));
    for (const [x, z, t, s] of [[-26, 4, 0.3, 1], [-12, -8, 0, 0.9], [20, -4, -0.3, 1], [30, 10, 0.5, 0.9], [-30, 18, 0.1, 0.8], [12, 22, 0.2, 0.8], [-4, 26, -0.2, 0.8]])
      g.add(house(11 * s, 8 * s, 6 * s, 5 * s, stone, thatch, { pos: [x, 0, z], turn: t }));
    const inn = house(20, 12, 14, 8, mat(0xd8cdb4), thatch, { pos: [4, 0, 8] }); g.add(inn);
    g.add(rod([-6, 0, 16], [-6, 12, 16], 0.6, mat(0x5a4030)), mesh(new THREE.BoxGeometry(5, 3.4, 0.5), mat(0xc9a446), { pos: [-6, 10, 16.4] }));
    g.add(mesh(new THREE.TorusGeometry(46, 2.4, 6, 48, Math.PI * 1.25), hedge, { pos: [0, 1.2, 0], rot: [Math.PI / 2, 0, Math.PI * 0.12], scale: [1, 0.85, 1], edges: false }));
    return g;
  },
  // the Grey Havens: in the long firth of Lune, the gates where Círdan came out to meet them, and the white ship lying at the
  // quay (RotK VI.9). The halls and the ship's swan neck are ours. The water is at +z, the sea at +x, the land and the
  // gates at -z.
  "grey-havens": () => {
    const g = new THREE.Group(), stone = mat(0xa3a29c, { flat: true }), dark = mat(0x8a8984, { flat: true }), roof = mat(0x6d7178, { flat: true });
    const white = mat(0xf4f1e8, { rough: 0.6 }), sail = mat(0xf1ede2, { double: true, rough: 0.9 }), gold = mat(GOLD, { metal: 0.6, rough: 0.35 }), wood = mat(0x8a6a48);
    // the quay along the shore, steps down to the water at each end, and posts to moor to
    g.add(mesh(new THREE.BoxGeometry(92, 5, 16), stone, { pos: [0, 2.5, -8] }));
    for (const x of [-40, 40]) for (let k = 0; k < 3; k++) g.add(mesh(new THREE.BoxGeometry(8, 4 - k * 1.3, 2.2), dark, { pos: [x, (4 - k * 1.3) / 2, 1.1 + k * 2.2], edges: false }));
    for (const x of [-20, -2, 16]) g.add(mesh(new THREE.CylinderGeometry(0.9, 1.1, 2.6, 8), dark, { pos: [x, 6.3, -1.6], edges: false }));
    // halls of grey stone behind the quay, and the wall on the land side with its gates
    g.add(house(26, 12, 12, 9, stone, roof, { pos: [-24, 0, -24] }), house(20, 11, 10, 8, stone, roof, { pos: [20, 0, -23], turn: 0.08 }), house(14, 10, 15, 8, stone, roof, { pos: [-2, 0, -27] }));
    g.add(mesh(new THREE.BoxGeometry(80, 11, 5), stone, { pos: [-2, 5.5, -38] }));
    for (let i = 0; i < 14; i++) if (i < 5 || i > 8) g.add(mesh(new THREE.BoxGeometry(3, 2.4, 5.4), stone, { pos: [-41 + i * 6, 12.2, -38], edges: false }));
    const arch = new THREE.Shape(); arch.moveTo(-4.5, 0); arch.lineTo(-4.5, 6.5); arch.absarc(0, 6.5, 4.5, Math.PI, 0, true); arch.lineTo(4.5, 0); arch.lineTo(-4.5, 0);
    g.add(mesh(new THREE.ExtrudeGeometry(arch, { depth: 0.8, bevelEnabled: false }), mat(0x3b3a38), { pos: [-2, 0, -41.3], edges: false }));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(5, 18, 7), stone, { pos: [-2 + sx * 8, 9, -38] }), mesh(new THREE.ConeGeometry(4.6, 6, 4), roof, { pos: [-2 + sx * 8, 21, -38], rot: [0, Math.PI / 4, 0] }));
    // the white ship, bow to the sea: a long hull, a swan's neck at the prow with a golden beak, the stern curled up
    const ship = new THREE.Group();
    ship.add(hull(58, 13, 9, white));
    ship.add(tube([[27, 6, 0], [31.5, 10, 0], [32.5, 17, 0], [30, 22.5, 0], [27.4, 23.5, 0]], 2.6, 1.2, white));
    ship.add(mesh(new THREE.SphereGeometry(1.9, 12, 10), white, { pos: [27.6, 24.2, 0], scale: [1.3, 1, 1], edges: false }));
    ship.add(mesh(new THREE.ConeGeometry(0.9, 4.4, 10), gold, { pos: [25, 23.6, 0], rot: [0, 0, Math.PI / 2 + 0.25], edges: false }));
    ship.add(tube([[-28, 6, 0], [-31, 10, 0], [-30.6, 14.5, 0], [-27.6, 15.4, 0]], 2.2, 1, white));
    // the yard and sail braced round, as when sailing close to the wind
    ship.add(rod([2, 5, 0], [2, 60, 0], 0.75, wood), rod([2 - 14 * Math.sin(0.6), 56, -14 * Math.cos(0.6)], [2 + 14 * Math.sin(0.6), 56, 14 * Math.cos(0.6)], 0.45, wood));
    const sg = new THREE.PlaneGeometry(28, 36, 10, 10), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) { const u = sp.getX(i) / 28 + 0.5, v = sp.getY(i) / 36 + 0.5; sp.setZ(i, 4.5 * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.85 * v))); }
    sg.computeVertexNormals();
    ship.add(mesh(sg, sail, { pos: [2 + 1.2 * Math.cos(0.6), 37, -1.2 * Math.sin(0.6)], rot: [0, Math.PI / 2 - 0.6, 0] }));
    ship.position.set(4, -1.5, 9.5); g.add(ship);
    return g;
  },
  // Weathertop: the bare hill, and on its flat top a broken ring of ancient stonework (FotR I.11)
  weathertop: () => {
    const g = new THREE.Group(), hill = mat(0x8a8660, { flat: true }), stone = mat(0xa8a292, { flat: true });
    const geo = new THREE.CylinderGeometry(20, 46, 44, 18, 3); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.07 * Math.sin(p.getX(i) * 0.3 + p.getZ(i) * 0.2); p.setXYZ(i, p.getX(i) * k, y + 22, p.getZ(i) * k); }
    geo.computeVertexNormals(); g.add(mesh(geo, hill, { edges: false }));
    for (let i = 0; i < 18; i++) {
      if (i % 6 === 4) continue;
      const a = (i / 18) * Math.PI * 2, fallen = i % 5 === 2;
      g.add(mesh(new THREE.BoxGeometry(4.5, fallen ? 3 : 7 + (i % 3) * 1.5, 3.4), stone, { pos: [Math.sin(a) * 15, 44 + (fallen ? 1.5 : 3.5), Math.cos(a) * 15], rot: [fallen ? 1.4 : 0, a, fallen ? 0.3 : 0] }));
    }
    return g;
  },
  // Caras Galadhon: a green wall about a hill of mallorn-trees, the mightiest in the midst; their bark silver-grey and
  // their leaves gold in winter (FotR II.6, II.7)
  "caras-galadhon": () => {
    const g = new THREE.Group(), bank = mat(0x6f8a4a), bark = mat(0xc8c6bc), gold = mat(0xcda544, { flat: true });
    g.add(mesh(new THREE.TorusGeometry(42, 4, 8, 48, Math.PI * 1.86), bank, { pos: [0, 0, 0], rot: [Math.PI / 2, 0, Math.PI / 2 + 0.22], scale: [1, 1, 1.2], edges: false }));
    g.add(mesh(new THREE.SphereGeometry(38, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x7f9a52), { scale: [1, 0.22, 1], edges: false }));
    for (const [x, z, h] of [[0, 0, 98], [-22, 12, 66], [20, 14, 70], [-18, -18, 62], [22, -16, 64], [0, 26, 58], [-30, -2, 56], [30, 0, 58]])
      g.add(tree(h, bark, gold, { pos: [x, 6, z], crown: 0.36 }));
    return g;
  },
  // the Argonath: on great pedestals founded in the deep waters, two kings of stone, with blurred eyes and crannied brows
  // frowning upon the North; the left hand of each raised palm outward in warning, an axe in each right hand, on each
  // head a crumbling helm and crown; beyond them the chasm, sheer cliffs on either side (FotR II.9). The front (+z) is
  // north, so each king's left is at +x.
  argonath: () => {
    const g = new THREE.Group(), stone = mat(0x9d978b, { flat: true }), worn = mat(0x8c8679, { flat: true }), rock = mat(0x928c80, { flat: true });
    const body = (y) => [[7.4, 0], [7.8, 2], [6.6, 12], [5.5, 24], [6.6, 33], [7.6, 39], [6.2, 43], [2.4, 45]].map(([r, h]) => new THREE.Vector2(r, h + y));
    for (const sx of [-1, 1]) {
      const k = new THREE.Group();
      // the pedestal, rising out of the water, and a plinth
      const ped = new THREE.CylinderGeometry(9.5, 11.5, 26, 6); ped.rotateY(Math.PI / 6);
      k.add(mesh(ped, worn, { pos: [0, 9, 0] }), mesh(new THREE.BoxGeometry(17, 3, 14), stone, { pos: [0, 23.5, 0] }));
      // the king: a long robe to the feet, the shoulders, a frowning head under its helm and crown
      const lathe = new THREE.LatheGeometry(body(25), 10); k.add(mesh(lathe, stone, { scale: [1, 1, 0.72] }));
      for (const s2 of [-1, 1]) k.add(mesh(new THREE.SphereGeometry(3.3, 8, 6), stone, { pos: [s2 * 7.2, 64.5, 0], edges: false }));
      k.add(mesh(new THREE.CylinderGeometry(5.9, 5.9, 1.8, 10), worn, { pos: [0, 49.5, 0], scale: [1, 1, 0.74], edges: false }));
      k.add(mesh(new THREE.SphereGeometry(3.6, 10, 8), stone, { pos: [0, 74, 0.3], scale: [0.92, 1.12, 1], edges: false }));
      k.add(mesh(new THREE.BoxGeometry(6.4, 1.1, 1.6), worn, { pos: [0, 74.6, 3.7], rot: [0.25, 0, 0], edges: false }));
      k.add(mesh(new THREE.CylinderGeometry(4.1, 4.3, 4.2, 10), worn, { pos: [0, 77.4, 0] }));
      const cap = new THREE.CylinderGeometry(1.4, 4.1, 4.6, 10); k.add(mesh(cap, worn, { pos: [0.4, 81.6, 0], rot: [0.08, 0, -0.12] }));
      for (let i = 0; i < 7; i++) { if (i === 4) continue; const a = (i / 7) * Math.PI * 2; k.add(mesh(new THREE.ConeGeometry(0.9, 3.4 - (i % 2) * 1.2, 4), worn, { pos: [Math.sin(a) * 4.2, 80.6, Math.cos(a) * 4.2], edges: false })); }
      // the left arm raised, the hand open and its palm to the north
      k.add(rod([7.4, 64, 0], [12, 58.5, 1.6], 2.3, stone, 1.9), rod([12, 58.5, 1.6], [12.6, 71, 2.8], 1.8, stone, 1.5));
      k.add(mesh(new THREE.BoxGeometry(4, 4.8, 1.3), stone, { pos: [12.7, 74, 3], edges: false }));
      for (let f = 0; f < 4; f++) k.add(mesh(new THREE.BoxGeometry(0.85, 3.2 - Math.abs(f - 1.5) * 0.5, 1), stone, { pos: [11.3 + f * 0.95, 77.8, 3], edges: false }));
      k.add(mesh(new THREE.BoxGeometry(0.9, 2.6, 1), stone, { pos: [10.2, 74.4, 3], rot: [0, 0, 0.7], edges: false }));
      // the right arm down, its hand about the haft of an axe, the blade turned out
      k.add(rod([-7.4, 64, 0], [-9.6, 54, 2], 2.3, stone, 1.9), rod([-9.6, 54, 2], [-9.8, 48.5, 6.6], 1.8, stone, 1.5));
      k.add(mesh(new THREE.SphereGeometry(1.9, 8, 6), stone, { pos: [-9.8, 47.8, 7.4], edges: false }));
      k.add(rod([-9.8, 27, 7.4], [-9.8, 76, 7.4], 0.8, worn));
      const blade = new THREE.Shape(); blade.moveTo(0, -2.2); blade.quadraticCurveTo(4, -5, 6.5, -6.5); blade.quadraticCurveTo(5, 0, 6.5, 6.5); blade.quadraticCurveTo(4, 5, 0, 2.2); blade.lineTo(0, -2.2);
      k.add(mesh(new THREE.ExtrudeGeometry(blade, { depth: 1, bevelEnabled: false }), worn, { pos: [-10.2, 71.5, 7.9], rot: [0, Math.PI, 0] }));
      k.position.x = sx * 17; k.rotation.y = -sx * 0.1; g.add(k);
    }
    // the cliffs of the chasm beyond them
    for (const sx of [-1, 1]) g.add(cliff([[31, 6], [42, 9], [53, 3], [57, -18], [52, -46], [36, -54], [27, -34], [29, -12]].map(([x, z]) => [sx * x, z]), sx > 0 ? 62 : 57, 7 + sx, rock));
    return g;
  },
  // the Black Gate: the Morannon, a wall across the pass with its gate of iron, between the Towers of the Teeth, under
  // the dark cliffs (TT IV.3)
  "black-gate": () => {
    const g = new THREE.Group(), dark = mat(0x3a3836, { flat: true }), iron = mat(0x27262c, { metal: 0.5, rough: 0.45 }), rock = mat(0x4b4641, { flat: true });
    g.add(lump(40, 70, 46, 41, rock, [-46, 0, -6]), lump(40, 64, 46, 43, rock, [46, 0, -6]));
    g.add(mesh(new THREE.BoxGeometry(66, 24, 9), dark, { pos: [0, 12, 0] }));
    for (let i = 0; i < 11; i++) g.add(mesh(new THREE.BoxGeometry(3, 3, 9.4), dark, { pos: [-30 + i * 6, 25.5, 0], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(14, 17, 1.4), iron, { pos: [0, 8.5, 4.8] }));
    for (const sx of [-1, 1]) {
      g.add(mesh(new THREE.CylinderGeometry(6, 7, 58, 6), dark, { pos: [sx * 26, 29, 4] }));
      g.add(mesh(new THREE.ConeGeometry(6.4, 12, 6), iron, { pos: [sx * 26, 64, 4] }));
    }
    return g;
  },
  // Dol Guldur: on a stony height in a forest of dark fir, in the south of Mirkwood (FotR II.6)
  "dol-guldur": () => {
    const g = new THREE.Group(), hill = mat(0x5c554c, { flat: true }), dark = mat(0x2f2d32, { flat: true }), wood = mat(0x2f3d2a, { flat: true }), bark = mat(0x3a2e24);
    g.add(lump(88, 40, 74, 51, hill, [0, 0, 0]));
    g.add(mesh(new THREE.CylinderGeometry(20, 22, 10, 7), dark, { pos: [0, 40, 0] }));
    g.add(tower(7, 34, dark, { pos: [0, 44, -2], sides: 7, merlons: 7 }));
    for (const [x, z] of [[-16, 8], [16, 6], [0, 18]]) g.add(tower(3.6, 16, dark, { pos: [x, 42, z], sides: 6, cone: 6, coneMat: dark }));
    for (const [x, z, h] of [[-40, 18, 22], [-34, 30, 20], [38, 22, 22], [28, 34, 18], [-44, -8, 24], [44, -6, 22]]) g.add(tree(h, bark, wood, { pos: [x, 0, z], fir: true }));
    return g;
  },
  // Erebor's Front Gate: the great dark gate in the Lonely Mountain's southern face, the River Running coming out of it
  // and a path beside the water (The Hobbit, ch. 11). The two kings of stone beside it are ours, after the films.
  "front-gate": () => {
    const g = new THREE.Group(), rock = mat(0x8f897e, { flat: true }), stone = mat(0xa9a396, { flat: true }), carved = mat(0xbab4a6, { flat: true });
    const dark = mat(0x1a1714), water = mat(0x86a3ab, { rough: 0.4 }), path = mat(0xa39880);
    // the mountain behind, and the face carved flat about the gate
    g.add(cliff([[-62, -12], [-30, -14], [0, -15], [30, -14], [62, -12], [66, -40], [34, -66], [-34, -66], [-66, -40]], 96, 3, rock));
    g.add(lump(44, 58, 46, 5, rock, [-64, 0, -14]), lump(44, 52, 46, 9, rock, [64, 0, -14]));
    g.add(mesh(new THREE.BoxGeometry(70, 72, 14), stone, { pos: [0, 36, -7] }));
    // the gate: tall and dark, in a frame of pillars under a stepped lintel, as Dwarves carve
    g.add(mesh(new THREE.BoxGeometry(20, 32, 1), dark, { pos: [0, 16, 0.6], edges: false }));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(4, 36, 3), carved, { pos: [sx * 12, 18, 1.5] }));
    for (const [w, y] of [[32, 37.5], [24, 41], [16, 44.5]]) g.add(mesh(new THREE.BoxGeometry(w, 3.5, 3), carved, { pos: [0, y, 1.5] }));
    // a king of stone each side, hooded, long-bearded, his hands on the haft of a great axe set down before him
    for (const sx of [-1, 1]) {
      const k = new THREE.Group();
      k.add(mesh(new THREE.BoxGeometry(15, 6, 13), stone, { pos: [0, 3, 0] }));
      const robe = [[7.4, 0], [8, 3], [7, 16], [7.6, 30], [8.6, 36], [6.4, 40], [2.6, 41.5]].map(([r, h]) => new THREE.Vector2(r, h + 6));
      k.add(mesh(new THREE.LatheGeometry(robe, 10), carved, { scale: [1, 1, 0.8] }));
      k.add(mesh(new THREE.SphereGeometry(4.2, 10, 8), carved, { pos: [0, 50.5, 0.6], edges: false }));
      k.add(mesh(new THREE.ConeGeometry(5.2, 7, 10), stone, { pos: [0, 55.5, 0] }), mesh(new THREE.CylinderGeometry(5.4, 5.4, 1.6, 10), stone, { pos: [0, 52.2, 0], edges: false }));
      const beard = new THREE.Shape([new THREE.Vector2(-3.6, 0), new THREE.Vector2(3.6, 0), new THREE.Vector2(2.4, -16), new THREE.Vector2(0, -19), new THREE.Vector2(-2.4, -16)]);
      k.add(mesh(new THREE.ExtrudeGeometry(beard, { depth: 2.2, bevelEnabled: false }), carved, { pos: [0, 48.5, 3.6], rot: [0.12, 0, 0] }));
      for (const s2 of [-1, 1]) k.add(rod([s2 * 7.4, 42, 0], [s2 * 2.6, 30, 6.4], 2.2, carved, 1.8));
      k.add(rod([0, 6, 7.6], [0, 38, 7.6], 0.9, stone), mesh(new THREE.BoxGeometry(9, 6, 2), stone, { pos: [0, 9.5, 7.6] }));
      k.position.set(sx * 25, 0, 7); k.rotation.y = -sx * 0.18; g.add(k);
    }
    // the river out of the gate, and the path along it
    g.add(mesh(new THREE.BoxGeometry(12, 0.6, 76), water, { pos: [0, 0.3, 38], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(6, 1, 70), path, { pos: [-11.5, 0.5, 38], edges: false }));
    return g;
  },
  // Dale: the town of Men in the valley before the Mountain's gate, famed for its bells and its toys, burned by the dragon
  // and rebuilt by Bard (The Hobbit, ch. 1, 11, 19). Its look, tall houses and a bell tower within a wall, is ours.
  dale: () => {
    const g = new THREE.Group(), stone = mat(0xb6ad9b, { flat: true }), wall = mat(0xa39a88, { flat: true }), roof = mat(0x8a4f3a, { flat: true });
    const dark = mat(0x2b2622), bronze = mat(0xb08a3e, { metal: 0.6, rough: 0.35 });
    // a terrace of stone on the slope, and its wall with towers and a gate
    g.add(mesh(new THREE.CylinderGeometry(46, 48, 6, 24), wall, { pos: [0, 3, 0] }));
    g.add(mesh(new THREE.LatheGeometry([new THREE.Vector2(43, 6), new THREE.Vector2(46, 6), new THREE.Vector2(46, 16), new THREE.Vector2(43, 16)], 40), stone));
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
      g.add(tower(5, 18, stone, { pos: [Math.sin(a) * 45, 6, Math.cos(a) * 45], cone: 9, coneMat: roof }));
    }
    g.add(mesh(new THREE.BoxGeometry(14, 16, 8), stone, { pos: [0, 14, 45] }), mesh(new THREE.BoxGeometry(6, 9, 1), dark, { pos: [0, 10.5, 49.1], edges: false }));
    g.add(mesh(new THREE.ConeGeometry(9, 8, 4), roof, { pos: [0, 26, 45], rot: [0, Math.PI / 4, 0] }));
    // tall houses of stone with steep roofs
    for (const [x, z, t, s] of [[-24, 18, 0.2, 1], [-8, 26, -0.1, 0.9], [14, 24, 0.3, 1], [28, 8, 1.4, 0.9], [-30, -4, 1.5, 1], [-20, -24, 0.4, 0.9], [4, -28, 0, 1.1], [24, -18, -0.4, 0.9], [-12, 6, 0.1, 0.8], [12, 4, -0.2, 0.8]])
      g.add(house(12 * s, 9 * s, 12 * s, 8 * s, stone, roof, { pos: [x, 6, z], turn: t }));
    // the bell tower, its bell in an open belfry under a steep roof
    g.add(mesh(new THREE.BoxGeometry(9, 40, 9), stone, { pos: [0, 26, -8] }));
    for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) g.add(mesh(new THREE.BoxGeometry(1.6, 9, 1.6), stone, { pos: [x, 50.5, -8 + z] }));
    g.add(mesh(new THREE.LatheGeometry([new THREE.Vector2(3, 0), new THREE.Vector2(2.6, 1.2), new THREE.Vector2(1.8, 4.5), new THREE.Vector2(0.6, 5.4), new THREE.Vector2(0, 5.6)], 14), bronze, { pos: [0, 47, -8], edges: false }));
    g.add(mesh(new THREE.ConeGeometry(7.4, 14, 4), roof, { pos: [0, 62, -8], rot: [0, Math.PI / 4, 0] }));
    return g;
  },
  // Lake-town: Esgaroth, a town of wood built out on the Long Lake on huge piles of forest trees, a great wooden bridge
  // to the shore, the market-pool in its midst with quays about it, and the Master's great house (The Hobbit, ch. 10).
  // The bridge is at +z, toward the shore.
  "lake-town": () => {
    const g = new THREE.Group(), deck = mat(0x6e5236, { flat: true }), pile = mat(0x4d3a28), wall = mat(0x8a6a48, { flat: true }), roof = mat(0x55504a, { flat: true });
    // the piles, and the decks about the market-pool
    for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) {
      const x = -40 + i * 10, z = -35 + j * 10;
      if (Math.abs(x) < 12 && Math.abs(z) < 10) continue;
      g.add(mesh(new THREE.CylinderGeometry(1, 1.1, 6, 6), pile, { pos: [x, 2, z], edges: false }));
    }
    for (const [w, d, x, z] of [[86, 30, 0, -25], [86, 30, 0, 25], [31, 20, -27.5, 0], [31, 20, 27.5, 0]]) g.add(mesh(new THREE.BoxGeometry(w, 1.4, d), deck, { pos: [x, 5.7, z] }));
    // houses close along the decks, steep-roofed, and the Master's house at the head of the pool
    for (const [x, z, t, s] of [[-34, -30, 0, 1], [-20, -32, 0.1, 0.9], [20, -32, -0.1, 0.9], [34, -28, 0, 1], [-36, 4, 1.57, 0.9], [36, 2, 1.57, 1], [-34, 28, 0, 1], [-20, 30, 0.05, 0.8], [20, 30, 0, 0.9], [34, 26, 0, 0.9], [-24, -14, 1.57, 0.8], [24, 14, 1.57, 0.8], [24, -14, 1.57, 0.8], [-24, 14, 1.57, 0.8]])
      g.add(house(11 * s, 8 * s, 9 * s, 7 * s, wall, roof, { pos: [x, 6.4, z], turn: t }));
    g.add(house(24, 12, 12, 9, mat(0x9a7a56, { flat: true }), roof, { pos: [0, 6.4, -20] }));
    // the great bridge to the shore, on piles
    g.add(mesh(new THREE.BoxGeometry(7, 1.2, 40), deck, { pos: [0, 5.4, 57] }));
    for (let z = 44; z <= 76; z += 8) for (const sx of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.8, 0.9, 6, 6), pile, { pos: [sx * 3, 2, z], edges: false }));
    return g;
  },
  // the Elvenking's Halls: a great cave in a wooded hill on the forest's eastern edge, its huge doors of stone, and before
  // them a river with a bridge across it (The Hobbit, ch. 8, 9). The carved arch about the doors is ours, after the films;
  // the beeches after the woods the book has about the halls.
  elvenking: () => {
    const g = new THREE.Group(), hill = mat(0x667a40, { flat: true }), stone = mat(0x9e9a8c, { flat: true }), carved = mat(0xcbc5b2, { flat: true });
    const door = mat(0x6a6c66, { flat: true }), bark = mat(0x8a8478), beech = mat(0x8c9a48, { flat: true }), oak = mat(0x5f7a3e, { flat: true });
    g.add(lump(116, 46, 86, 23, hill, [0, 0, -28]));
    g.add(mesh(new THREE.BoxGeometry(36, 30, 16), stone, { pos: [0, 15, 6] }));
    // the doors, shut, under an arch carved like branches
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(7.6, 18, 1.2), door, { pos: [sx * 3.9, 9, 14.6] }));
    g.add(mesh(new THREE.TorusGeometry(10.5, 1.5, 6, 20, Math.PI), carved, { pos: [0, 15, 15], edges: false }));
    for (const sx of [-1, 1]) g.add(tube([[sx * 10.5, 0, 15], [sx * 10.8, 8, 15.2], [sx * 10.5, 15, 15.2]], 1.9, 1.5, carved), tube([[sx * 10.5, 15, 15], [sx * 15, 22, 14], [sx * 19, 26, 12]], 1.3, 0.5, carved));
    // the bridge over the river, and the path from it to the doors
    g.add(mesh(new THREE.BoxGeometry(8, 1.6, 30), stone, { pos: [0, 5.6, 40] }));
    g.add(mesh(new THREE.TorusGeometry(11, 2, 6, 16, Math.PI), stone, { pos: [0, -5.6, 40], rot: [0, Math.PI / 2, 0], edges: false }));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.8, 2.4, 30), stone, { pos: [sx * 3.8, 7.6, 40], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(8, 0.8, 12), mat(0xa39880), { pos: [0, 0.4, 20], edges: false }));
    // the woods: beeches before the hill, oaks on it
    for (const [x, z, h, b] of [[-30, 14, 34, 1], [-44, 2, 40, 1], [30, 14, 36, 1], [46, 0, 38, 1], [-22, 28, 26, 1], [24, 30, 24, 1], [-16, -30, 34, 0], [18, -34, 36, 0], [0, -46, 32, 0], [-40, -30, 30, 0], [40, -32, 30, 0]])
      g.add(tree(h, bark, b ? beech : oak, { pos: [x, b ? 0 : 26, z], crown: 0.5 }));
    return g;
  },
  // Beorn's Hall: within a belt of old oaks a high thorn hedge with a wide wooden gate; inside, a garden, barns, stables
  // and sheds of unshaped logs, some thatched, a long low wooden house, and rows of bee-hives with bell-shaped tops of
  // straw (The Hobbit, ch. 7). The gate is at +z; the hives on the south side, at +x.
  beorn: () => {
    const g = new THREE.Group(), log = mat(0x7a5a3c, { flat: true }), thatch = mat(0xa38550, { flat: true }), hedge = mat(0x4a5a30, { flat: true });
    const straw = mat(0xc9a85a, { flat: true }), bark = mat(0x5a4632), oak = mat(0x5a7238, { flat: true }), garden = mat(0x7d9a4e);
    const gap = 0.5;
    g.add(mesh(new THREE.TorusGeometry(44, 3.6, 6, 48, Math.PI * 2 - gap), hedge, { pos: [0, 3.6, 0], rot: [Math.PI / 2, 0, Math.PI / 2 + gap / 2], scale: [1, 1, 2.4], edges: false }));
    g.add(mesh(new THREE.CylinderGeometry(42, 42, 0.4, 40), garden, { pos: [0, 0.2, 0], edges: false }));
    // the wide high gate of wood, open
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(2.6, 18, 2.6), log, { pos: [sx * 10.5, 9, 43.8] }), mesh(new THREE.BoxGeometry(9, 14, 1), log, { pos: [sx * 13.5, 7, 48], rot: [0, -sx * 1.25, 0] }));
    g.add(mesh(new THREE.BoxGeometry(25, 2.6, 2.6), log, { pos: [0, 18.2, 43.8] }));
    // the long low house with its porch of tree-trunk pillars, and the barns, stables and sheds
    g.add(house(52, 16, 10, 9, log, thatch, { pos: [0, 0, -14] }));
    for (let i = 0; i < 6; i++) g.add(mesh(new THREE.CylinderGeometry(1.1, 1.3, 10, 7), log, { pos: [-20 + i * 8, 5, -3.6], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(46, 1.2, 6), thatch, { pos: [0, 10.4, -3.6], edges: false }));
    g.add(house(20, 12, 8, 7, log, thatch, { pos: [-24, 0, 16], turn: 1.3 }), house(16, 10, 7, 6, log, log, { pos: [-10, 0, 28], turn: 0.2 }), house(14, 9, 6, 5, log, thatch, { pos: [-30, 0, -34], turn: 0.3 }));
    // the hives, in rows
    const skep = [[4.2, 0], [4.2, 1], [3.9, 4], [2.8, 6.5], [1.2, 7.8], [0.01, 8.2]].map(([r, y]) => new THREE.Vector2(r, y));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.add(mesh(new THREE.LatheGeometry(skep, 12), straw, { pos: [16 + i * 6.5, 0, 6 + j * 7], edges: false }));
    // the old oaks about it, the gate's side left open
    for (let i = 0; i < 14; i++) {
      const a = Math.PI / 2 + 0.55 + (i / 13) * (Math.PI * 2 - 1.1);
      g.add(tree(30 + (i % 3) * 5, bark, oak, { pos: [Math.cos(a) * 56, 0, Math.sin(a) * 56], crown: 0.55 }));
    }
    return g;
  },
  // the Carrock: a great rock, almost a hill of stone, standing in the river, with a flat top and a hearth on it, steps
  // cut in its side down to the water, and a ford of great flat stones across to the bank (The Hobbit, ch. 7). The ford
  // goes out to +z.
  carrock: () => {
    const g = new THREE.Group(), rock = mat(0x8f887a, { flat: true }), dark = mat(0x3a332c), flag = mat(0xa29b8c, { flat: true });
    const geo = rocky(50, 66, 42, 37), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 56) p.setY(i, 56);   // its flat top
    geo.computeVertexNormals(); g.add(mesh(geo, rock, { edges: false }));
    // the hearth on top
    g.add(mesh(new THREE.CylinderGeometry(4, 4, 0.4, 12), dark, { pos: [0, 56.3, -2], edges: false }));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(mesh(new THREE.BoxGeometry(1.6, 1.4, 1.6), flag, { pos: [Math.sin(a) * 4.8, 56.9, -2 + Math.cos(a) * 4.8], edges: false })); }
    // the steps cut in its side, from the water up to the top
    for (let i = 0; i < 16; i++) { const t = i / 15; g.add(mesh(new THREE.BoxGeometry(5, 3.6, 3.4), flag, { pos: [-16 + t * 26, 2 + t * 52, 21 - t * 6], rot: [0, -0.35, 0], edges: false })); }
    // the ford of great flat stones
    for (let i = 0; i < 9; i++) g.add(mesh(new THREE.CylinderGeometry(3.2 + (i % 3) * 0.5, 3.6 + (i % 3) * 0.5, 1.2, 6), flag, { pos: [-10 + ((i * 7) % 5) - 2, 0.6, 26 + i * 7.5], rot: [0, i, 0], edges: false }));
    return g;
  },
  // Osgiliath: the ruins of the old chief city of Gondor on both banks of the Anduin, its bridge of stone broken in the
  // middle, and the fallen Dome of Stars (FotR II.2; RotK V.4; Appendix A). The river runs along x, the west bank at +z.
  osgiliath: () => {
    const g = new THREE.Group(), pale = mat(0xcfc8b8, { flat: true }), worn = mat(0xaca595, { flat: true }), dome = mat(0xc4bdac, { flat: true, double: true });
    // the bridge: its piers in the river, the spans to each bank, the middle fallen
    for (const z of [-11, -4, 4, 11]) g.add(mesh(new THREE.BoxGeometry(9, 6, 3.4), worn, { pos: [0, 3, z] }));
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(9, 2, 15), pale, { pos: [0, 7, sz * 12.5] }));
      for (let i = 0; i < 3; i++) g.add(mesh(new THREE.BoxGeometry(2.4, 1.4 + i, 2), pale, { pos: [-2.6 + i * 2.6, 8.6, sz * 5.4], edges: false }));
    }
    // the ruins on each bank: broken walls, the shells of houses, columns standing and fallen, a broken tower
    const ruins = [[-30, 30, 1, 0.2], [-12, 34, 0, -0.1], [10, 30, 1, 0.1], [28, 34, 2, 0.3], [-26, 48, 2, 0], [0, 50, 0, 0.4], [24, 50, 1, -0.2], [-34, -30, 0, 0.2], [-8, -46, 1, 0], [26, -30, 1, -0.3], [32, -48, 2, 0.1], [8, -28, 0, 0.5]];
    for (const [x, z, kind, t] of ruins) {
      const r = new THREE.Group();
      if (kind === 0) for (const [w, d, ox, oz, h] of [[12, 1.6, 0, -5, 9], [1.6, 10, -6, 0, 7], [1.6, 10, 6, 0, 11], [6, 1.6, -3, 5, 5]]) r.add(mesh(new THREE.BoxGeometry(w, h, d), pale, { pos: [ox, h / 2, oz] }));
      else if (kind === 1) for (let i = 0; i < 5; i++) r.add(mesh(new THREE.CylinderGeometry(1.2, 1.4, i === 3 ? 4 : 10 + (i % 2) * 4, 8), pale, { pos: [-10 + i * 5, (i === 3 ? 4 : 10 + (i % 2) * 4) / 2, 0], edges: false }));
      else r.add(tower(5, 18, worn, { merlons: 5 }), mesh(new THREE.CylinderGeometry(1.2, 1.2, 10, 8), pale, { pos: [9, 1.2, 2], rot: [0, 0, Math.PI / 2 - 0.2], edges: false }));
      r.position.set(x, 0, z); r.rotation.y = t; g.add(r);
    }
    for (const sz of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(80, 3, 2), worn, { pos: [0, 1.5, sz * 19] }));
    // the Dome of Stars, fallen in on one side, on its drum by the bridge on the east bank
    g.add(mesh(new THREE.CylinderGeometry(11, 11.5, 10, 20), pale, { pos: [-20, 5, -40] }));
    g.add(mesh(new THREE.SphereGeometry(11, 20, 10, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, Math.PI / 2), dome, { pos: [-20, 10, -40] }));
    return g;
  },
  // the Tower of Cirith Ungol: black, built against the cliff on the eastern side of the pass, in three tiers each smaller
  // than the one below and drawn back toward the cliff, the topmost a horn of stone; a wall about its court, and in its
  // gate the Two Watchers, each with three joined bodies and three heads (RotK VI.1). The spikes are ours, after the
  // films. The front (+z) looks east.
  "cirith-ungol": () => {
    const g = new THREE.Group(), black = mat(0x3a393c, { flat: true, rough: 0.7 }), rock = mat(0x6b665d, { flat: true }), dark = mat(0x121113);
    const ember = mat(0x2a0a04, { glow: 0xb4321a });
    g.add(cliff([[-62, -18], [-20, -20], [20, -20], [62, -18], [64, -60], [-64, -60]], 96, 13, rock));
    // the three tiers and the horn
    for (const [w, h, d, y, z] of [[46, 26, 40, 0, 4], [34, 22, 30, 26, -3], [22, 20, 20, 48, -10]]) {
      g.add(mesh(new THREE.BoxGeometry(w, h, d), black, { pos: [0, y + h / 2, z] }));
      for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -0.2], [1, -0.2]]) g.add(mesh(new THREE.ConeGeometry(1.5, 8, 5), black, { pos: [sx * (w / 2 - 1), y + h + 3, z + sz * (d / 2 - 1)], rot: [sz * 0.25, 0, -sx * 0.25], edges: false }));
    }
    g.add(tube([[0, 66, -12], [0, 82, -12], [2, 96, -9], [4.5, 104, -6]], 6.5, 0.8, black));
    g.add(mesh(new THREE.BoxGeometry(3, 4.5, 1), ember, { pos: [0, 60, 0.6], edges: false }), mesh(new THREE.BoxGeometry(2.4, 3.6, 1), ember, { pos: [-8, 36, 12.6], edges: false }));
    // the wall about the court, and its gate with the Watchers
    for (const [a, b] of [[[-30, 24], [-30, 50]], [[-30, 50], [-7, 50]], [[7, 50], [30, 50]], [[30, 50], [30, 24]]]) g.add(beam([a[0], 7, a[1]], [b[0], 7, b[1]], 3, 14, black));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(5, 20, 6), black, { pos: [sx * 9.5, 10, 50] }));
    g.add(mesh(new THREE.BoxGeometry(14, 4, 6), black, { pos: [0, 18, 50] }), mesh(new THREE.BoxGeometry(14, 16, 1), dark, { pos: [0, 8, 46.4], edges: false }));
    for (const sx of [-1, 1]) {
      const w = new THREE.Group();
      w.add(mesh(new THREE.BoxGeometry(5, 4, 4), black, { pos: [0, 2, 0] }));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        w.add(mesh(new THREE.CylinderGeometry(0.9, 1.2, 5, 6), black, { pos: [Math.sin(a) * 1.1, 6.5, Math.cos(a) * 1.1], edges: false }));
        w.add(mesh(new THREE.SphereGeometry(1, 8, 6), black, { pos: [Math.sin(a) * 1.5, 9.8, Math.cos(a) * 1.5], edges: false }));
      }
      w.position.set(sx * 4.8, 0, 47); g.add(w);
    }
    return g;
  },
  // Dunharrow: the road climbing the cliff from the dale in zigzags, at each turn a Púkel-man, a squatting man of stone;
  // above, the Firienfeld, a high green field where the Rohirrim camp, a double line of standing stones running over it
  // to the dark wood of the Dimholt (RotK V.3). The cliff (+z) faces down the dale.
  dunharrow: () => {
    const g = new THREE.Group(), rock = mat(0x8d877b, { flat: true }), grass = mat(0x7f9a52, { flat: true }), stone = mat(0x9b958a, { flat: true });
    const road = mat(0xb0a58c, { flat: true }), tent = mat(0xe4ddc8, { flat: true }), fir = mat(0x2f4a2e, { flat: true }), bark = mat(0x4a3a2a);
    // the cliff, rising steeply from the dale to the field, and the upland behind
    const side = new THREE.Shape([new THREE.Vector2(44, 0), new THREE.Vector2(20, 40), new THREE.Vector2(-60, 40), new THREE.Vector2(-60, 0)]);
    const geo = new THREE.ExtrudeGeometry(side, { depth: 100, bevelEnabled: false }); geo.rotateY(-Math.PI / 2); geo.translate(50, 0, 0);
    g.add(mesh(geo, rock));
    g.add(mesh(new THREE.BoxGeometry(100, 1, 80), grass, { pos: [0, 40.5, -20], edges: false }));
    // crags breaking its sides and back
    for (const [x, z, sx, sy, seed] of [[-52, -48, 26, 50, 3], [52, -50, 28, 54, 5], [-56, -14, 18, 38, 7], [56, -10, 18, 36, 9], [0, -62, 40, 46, 11], [-28, -62, 26, 40, 13], [28, -62, 26, 42, 15]])
      g.add(lump(sx, sy, sx, seed, rock, [x, 0, z]));
    // the road up in zigzags, cut into the cliff, and a Púkel-man at each turn
    const on = (x, y) => [x, y, 44 - 0.6 * y + 1];
    const turns = [[-36, 0], [30, 9], [-30, 18], [30, 27], [-30, 36], [0, 40]];
    for (let i = 0; i < turns.length - 1; i++) {
      const a = on(...turns[i]), b = on(...turns[i + 1]);
      g.add(beam([a[0], a[1] - 3, a[2]], [b[0], b[1] - 3, b[2]], 5, 8, road, { edges: false }));
    }
    for (const [x, y] of turns.slice(1, 5)) {
      const p = new THREE.Group(), [px, py, pz] = on(x + Math.sign(x) * 4, y);
      p.add(mesh(new THREE.BoxGeometry(5, 1.6, 3.4), stone, { pos: [0, 0.8, 0], edges: false }), mesh(new THREE.SphereGeometry(1.9, 7, 6), stone, { pos: [0, 3.4, 0], scale: [1.2, 1.1, 1], edges: false }));
      p.add(mesh(new THREE.SphereGeometry(1.6, 7, 6), stone, { pos: [0, 6.3, 0.3], edges: false }));
      p.position.set(px, py + 1, pz + 1.5); g.add(p);
    }
    // the standing stones over the field, the tents, and the Dimholt behind
    for (let z = 14; z >= -48; z -= 6) for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(1.6, 5, 1.2), stone, { pos: [sx * 5, 43.5, z], edges: false }));
    for (const [x, z] of [[-26, -6], [-18, -14], [-32, -22], [-20, -30], [-28, -38], [22, -8], [32, -18], [18, -26], [28, -34]]) g.add(mesh(new THREE.ConeGeometry(4, 6, 4), tent, { pos: [x, 44, z], rot: [0, 0.8, 0] }));
    for (let x = -44; x <= 44; x += 8) if (Math.abs(x) > 6) g.add(tree(16 + (Math.abs(x) % 3) * 3, bark, fir, { pos: [x, 40.5, -54 + (x % 3)], fir: true }));
    return g;
  },
  // Henneth Annûn: a cave behind a waterfall in the rocks of Ithilien, the Window of the Sunset, looking west through the
  // veil of falling water; the stream falls into a pool and runs on (TT IV.5). The falls (+z) face west.
  "henneth-annun": () => {
    const g = new THREE.Group(), rock = mat(0x8a8272, { flat: true }), dark = mat(0x1d1a17), water = mat(0x86a3ab, { rough: 0.4 });
    const bark = mat(0x5a4632), leaf = mat(0x6c8442, { flat: true });
    const veil = new THREE.MeshStandardMaterial({ color: 0xe4f0f2, transparent: true, opacity: 0.78, side: THREE.DoubleSide, roughness: 0.3, emissive: 0x6f8a92, emissiveIntensity: 0.3 });
    g.add(cliff([[-46, 0], [-24, 1], [0, 1.5], [24, 1], [46, 0], [52, -22], [44, -48], [-44, -48], [-52, -22]], 60, 5, rock));
    // the mouth of the cave on its ledge, behind the falls
    const arch = new THREE.Shape(); arch.moveTo(-9, 0); arch.lineTo(-9, 8); arch.absarc(0, 8, 9, Math.PI, 0, true); arch.lineTo(9, 0); arch.lineTo(-9, 0);
    g.add(mesh(new THREE.ExtrudeGeometry(arch, { depth: 1, bevelEnabled: false }), dark, { pos: [0, 14, 4.4], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(26, 2, 6), rock, { pos: [0, 13, 5.5], edges: false }));
    // the veil of the falls, from the rock's brow into the pool
    const fg = new THREE.PlaneGeometry(22, 44, 4, 12), fp = fg.attributes.position;
    for (let i = 0; i < fp.count; i++) { const v = fp.getY(i) / 44 + 0.5; fp.setZ(i, 2.2 * Math.sin(Math.PI * v) + 3 * (1 - v)); }
    fg.computeVertexNormals();
    g.add(mesh(fg, veil, { pos: [0, 22, 7.5], edges: false }));
    g.add(mesh(new THREE.CircleGeometry(14, 20), water, { pos: [0, 0.35, 18], rot: [-Math.PI / 2, 0, 0], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(8, 0.6, 46), water, { pos: [2, 0.3, 52], rot: [0, 0.12, 0], edges: false }));
    for (const [x, z, h] of [[-40, 12, 30], [-30, 26, 24], [36, 14, 28], [28, 30, 22], [-50, -6, 32], [52, -4, 30]]) g.add(tree(h, bark, leaf, { pos: [x, 0, z], crown: 0.5 }));
    return g;
  },
  // Mount Doom: the Cone rising from its great base of ash, fire in its crater and running down its sides, and a road
  // climbing round it to the dark door of the Sammath Naur in its eastern face, which looks toward Barad-dûr (RotK VI.3).
  // Set on the summit of our map's mountain, its foot sunk into the land. The front (+z) faces the Dark Tower.
  "mount-doom": () => {
    const g = new THREE.Group(), ash = mat(0x4b413b, { flat: true }), cinder = mat(0x3a322e, { flat: true }), road = mat(0x6a5f56, { flat: true });
    const fire = mat(0x3a1004, { glow: 0xff5a1a }), dark = mat(0x0c0a09);
    const prof = [[80, -120], [60, 0], [40, 30], [18, 76], [15, 82], [11, 80], [8, 73], [0.01, 73]];
    const rAt = (y) => { for (let i = 0; i < 3; i++) { const [r0, y0] = prof[i], [r1, y1] = prof[i + 1]; if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); } return 18; };
    g.add(mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28), ash, { edges: false }));
    g.add(mesh(new THREE.CircleGeometry(8.5, 16), fire, { pos: [0, 73.5, 0], rot: [-Math.PI / 2, 0, 0], edges: false }));
    // fire running down its sides, away from the door
    for (const a0 of [2.3, 3.3, 4.2]) g.add(tube([79, 62, 44, 26, 8].map((y, i) => { const a = a0 + Math.sin(i * 1.7 + a0) * 0.08, r = rAt(y) + 0.6; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), 1.8, 0.9, fire));
    // the door of the Sammath Naur on its ledge
    g.add(mesh(new THREE.BoxGeometry(12, 12, 8), cinder, { pos: [0, 40, 37.2] }), mesh(new THREE.BoxGeometry(16, 1.6, 8), cinder, { pos: [0, 33.8, 40] }));
    g.add(mesh(new THREE.BoxGeometry(5, 8, 1), dark, { pos: [0, 39, 41.4], edges: false }), mesh(new THREE.BoxGeometry(5, 1, 1.2), fire, { pos: [0, 35.4, 41.6], edges: false }));
    // the road, coming up from the west round the southern side to the door
    let prev;
    for (let i = 0; i <= 28; i++) {
      const t = i / 28, a = Math.PI + Math.PI * t, y = -12 + 46 * t, r = rAt(y) + 1.6, pt = [Math.sin(a) * r, y, Math.cos(a) * r];
      if (prev) g.add(beam([prev[0], prev[1] - 2, prev[2]], [pt[0], pt[1] - 2, pt[2]], 5, 5, road, { edges: false }));
      prev = pt;
    }
    return g;
  },
  // the Great Gates of Moria: a vast arch in the mountains' eastern side, from which the Dimrill Stair goes down into the
  // Dimrill Dale (FotR II.5, II.6). The carved pillars and cornice are ours, after the films. The front (+z) faces east,
  // down the dale.
  "great-gates": () => {
    const g = new THREE.Group(), rock = mat(0x7d7b76, { flat: true }), stone = mat(0x9c9990, { flat: true }), carved = mat(0xb1ada2, { flat: true }), dark = mat(0x131211);
    g.add(cliff([[-60, -12], [-30, -14], [0, -15], [30, -14], [60, -12], [64, -40], [30, -64], [-30, -64], [-64, -40]], 92, 21, rock));
    g.add(lump(40, 52, 44, 27, rock, [-62, 0, -12]), lump(40, 48, 44, 29, rock, [62, 0, -12]));
    // the ledge before the gates, and the face carved about them
    g.add(mesh(new THREE.BoxGeometry(50, 16, 24), stone, { pos: [0, 8, 4] }), mesh(new THREE.BoxGeometry(56, 54, 12), stone, { pos: [0, 43, -8] }));
    const arch = new THREE.Shape(); arch.moveTo(-11, 0); arch.lineTo(-11, 18); arch.absarc(0, 18, 11, Math.PI, 0, true); arch.lineTo(11, 0); arch.lineTo(-11, 0);
    g.add(mesh(new THREE.ExtrudeGeometry(arch, { depth: 1, bevelEnabled: false }), dark, { pos: [0, 16, -1.6], edges: false }));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(4.5, 18, 3), carved, { pos: [sx * 13.5, 25, -0.6] }));
    g.add(mesh(new THREE.TorusGeometry(13.5, 2.2, 6, 20, Math.PI), carved, { pos: [0, 34, -0.6], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(40, 4, 4), carved, { pos: [0, 52, -0.4] }), mesh(new THREE.BoxGeometry(32, 3, 3.6), carved, { pos: [0, 55.5, -0.6] }));
    // the Dimrill Stair, going down from the ledge
    for (let i = 0; i < 14; i++) { const top = 16 - (i * 16) / 14; g.add(mesh(new THREE.BoxGeometry(12, top, 3.1), stone, { pos: [0, top / 2, 17.5 + i * 3.07], edges: false })); }
    return g;
  },
  // the Stone Trolls: three great trolls turned to stone by the dawn and left in a clearing in the Trollshaws, one
  // stooping, the other two standing staring at him, an old bird's nest behind one's ear (The Hobbit, ch. 2; FotR I.12)
  "stone-trolls": () => {
    const g = new THREE.Group(), stone = mat(0x8e897e, { flat: true }), dark = mat(0x3a332c), flag = mat(0x9b958a, { flat: true });
    const bark = mat(0x5a4632), leaf = mat(0x5f7a3e, { flat: true }), fir = mat(0x3f5a3a, { flat: true }), twigs = mat(0x6b5136);
    const troll = (x, z, turn, stoop, seed) => {
      const t = new THREE.Group(), up = new THREE.Group();
      for (const sx of [-1, 1]) t.add(rod([sx * 4.5, 0, 0], [sx * 4, 15, 0], 3.6, stone, 3));
      up.add(mesh(rocky(22, 24, 17, seed), stone, { pos: [0, -2, 0], edges: false }), mesh(rocky(11, 11, 11, seed + 1), stone, { pos: [0, 20, 4], edges: false }));
      up.add(mesh(new THREE.ConeGeometry(1.8, 7, 6), stone, { pos: [0, 25, 11], rot: [Math.PI / 2 + 0.3, 0, 0], edges: false }));
      for (const sx of [-1, 1]) up.add(rod([sx * 10, 18, 1], [sx * 13, 4, 6], 3, stone, 2.4), mesh(rocky(5, 4, 6, seed + sx * 3), stone, { pos: [sx * 13, 1.5, 6.5], edges: false }));
      up.position.y = 14; up.rotation.x = stoop; t.add(up);
      t.position.set(x, 0, z); t.rotation.y = turn; t.userData.up = up; return t;
    };
    g.add(troll(0, -8, 0, 0.6, 3));
    const t2 = troll(-20, 14, 2.4, 0.08, 7); t2.userData.up.add(mesh(new THREE.TorusGeometry(2, 0.9, 6, 10), twigs, { pos: [5.5, 27, -1.5], rot: [Math.PI / 2, 0, 0], edges: false })); g.add(t2);
    g.add(troll(20, 12, -2.36, 0.1, 11));
    // their fire-place, and the wood about the clearing
    g.add(mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.4, 14), dark, { pos: [0, 0.2, 12], edges: false }));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.add(mesh(new THREE.BoxGeometry(2, 1.6, 2), flag, { pos: [Math.sin(a) * 5.4, 0.8, 12 + Math.cos(a) * 5.4], rot: [0, a, 0], edges: false })); }
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + 0.2 + (i / 8) * (Math.PI - 0.4), r = 40 + (i % 3) * 5;
      g.add(tree(30 + (i % 4) * 4, bark, i % 3 ? leaf : fir, { pos: [Math.cos(a) * r, 0, Math.sin(a) * r], fir: !(i % 3), crown: 0.5 }));
    }
    return g;
  },
  // Amon Hen: the Hill of Sight above Parth Galen; on its summit a flat circle paved with flags within a crumbling
  // battlement, and in its midst the Seat of Seeing, a high seat upon four carven pillars, reached by a stair of many
  // steps (FotR II.10). The fallen king's head is ours, after the films. The stair up the hill (+z) faces Parth Galen.
  "amon-hen": () => {
    const g = new THREE.Group(), grass = mat(0x6f8a4a, { flat: true }), flag = mat(0xb3ad9f, { flat: true }), worn = mat(0x9b958a, { flat: true });
    const bark = mat(0x5a4632), fir = mat(0x3f5a3a, { flat: true }), leaf = mat(0x6c8442, { flat: true });
    const geo = new THREE.CylinderGeometry(30, 54, 40, 18, 3), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.05 * Math.sin(p.getX(i) * 0.35 + p.getZ(i) * 0.25); p.setXYZ(i, p.getX(i) * k, p.getY(i) + 20, p.getZ(i) * k); }
    geo.computeVertexNormals(); g.add(mesh(geo, grass, { edges: false }));
    // the paved circle and its crumbling battlement, open where the stair comes up
    g.add(mesh(new THREE.CylinderGeometry(25, 25, 1, 28), flag, { pos: [0, 40.5, 0] }));
    for (let i = 1; i < 28; i++) { if (i % 7 === 3 || i % 9 === 5 || i === 27) continue; const a = (i / 28) * Math.PI * 2, h = 3 + ((i * 5) % 4); g.add(mesh(new THREE.BoxGeometry(5, h, 2), worn, { pos: [Math.sin(a) * 24, 41 + h / 2, Math.cos(a) * 24], rot: [0, a, 0], edges: false })); }
    // the Seat of Seeing on its four pillars, and its stair
    for (const [x, z] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]]) g.add(mesh(new THREE.CylinderGeometry(1.2, 1.4, 11, 8), worn, { pos: [x, 46.5, z - 2], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(10, 1.4, 10), flag, { pos: [0, 52.7, -2] }), mesh(new THREE.BoxGeometry(5, 2, 4), flag, { pos: [0, 54.4, -3] }));
    g.add(mesh(new THREE.BoxGeometry(5.4, 7, 1.2), flag, { pos: [0, 57.4, -5.2] }));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.9, 2.4, 4), flag, { pos: [sx * 2.7, 56, -3], edges: false }));
    for (let i = 0; i < 8; i++) { const h = ((i + 1) * 11.5) / 8; g.add(mesh(new THREE.BoxGeometry(4, h, 1.2), flag, { pos: [0, 41 + h / 2, 12.4 - i * 1.15], edges: false })); }
    // the stair up the hill
    for (let i = 0; i < 16; i++) { const h = ((i + 1) * 40) / 16; g.add(mesh(new THREE.BoxGeometry(6, h, 1.6), flag, { pos: [0, h / 2, 54 - (i + 0.5) * 1.5], edges: false })); }
    // a great head of stone, fallen
    g.add(mesh(new THREE.SphereGeometry(4.6, 10, 8), worn, { pos: [-15, 44.6, -10], edges: false }), mesh(new THREE.CylinderGeometry(4.6, 4.9, 2.6, 10), worn, { pos: [-15.6, 46.4, -12.4], rot: [-1.1, 0, 0.3] }));
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + 0.6 + (i / 9) * (Math.PI * 2 - 1.2), r = 46;
      g.add(tree(26 + (i % 3) * 4, bark, i % 2 ? fir : leaf, { pos: [Math.cos(a) * r, 13, Math.sin(a) * r], fir: !!(i % 2), crown: 0.5 }));
    }
    return g;
  },
  // Brandy Hall: the great smial of the Brandybucks dug into Buck Hill, with three large front-doors, many side-doors and
  // about a hundred windows, looking west over the Brandywine (FotR I.5). The path down to the river is ours.
  "brandy-hall": () => {
    const g = new THREE.Group(), grass = mat(0x8fa45f), rim = mat(0x6b4c2e), glass = mat(0xefe6cf), brick = mat(0x9a5a3c, { flat: true }), path = mat(0xc8b48a);
    const A = 58, B = 32, C = 36, Z0 = -12, up = new THREE.Vector3(0, 1, 0), bark = mat(0x5a4632), leaf = mat(0x6c8442, { flat: true });
    g.add(mesh(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), grass, { pos: [0, 0, Z0], scale: [A, B, C], edges: false }));
    // set on the hill's face, turned the way it looks
    const onHill = (geo, material, x, y, out) => {
      const z = Z0 + C * Math.sqrt(Math.max(0, 1 - (x / A) ** 2 - (y / B) ** 2)), n = new THREE.Vector3(x / A ** 2, y / B ** 2, (z - Z0) / C ** 2).normalize();
      const m = mesh(geo, material, { edges: false }); m.position.set(x, y, z).addScaledVector(n, out); m.quaternion.setFromUnitVectors(up, n); return m;
    };
    for (const [x, color] of [[-24, 0x2e5b37], [0, 0x7a2e24], [24, 0x2d4a6a]]) {
      g.add(onHill(new THREE.CylinderGeometry(6, 6, 1, 28), mat(0xcdbd94), x, 6, 0.2), onHill(new THREE.CylinderGeometry(5, 5, 1.2, 28), mat(color), x, 6, 0.6));
      g.add(onHill(new THREE.SphereGeometry(0.8, 8, 6), mat(GOLD, { metal: 0.7, rough: 0.3 }), x, 6, 1.4));
    }
    for (const y of [6.5, 14]) for (let x = -49; x <= 49; x += 7) {
      if (y < 10 && [-24, 0, 24].some((d) => Math.abs(x - d) < 8)) continue;
      g.add(onHill(new THREE.CylinderGeometry(2.6, 2.6, 0.8, 16), rim, x, y, 0.2), onHill(new THREE.CylinderGeometry(2.1, 2.1, 1, 16), glass, x, y, 0.5));
    }
    // its chimneys, and trees on the hill's top
    for (const x of [-30, -8, 16, 36]) g.add(mesh(new THREE.CylinderGeometry(1.5, 1.7, 6, 8), brick, { pos: [x, B * Math.sqrt(1 - (x / A) ** 2 - (6 / C) ** 2) + 1, Z0 + 6] }));
    for (const [x, dz, h] of [[-40, -14, 22], [-20, -20, 26], [4, -22, 24], [26, -16, 26], [42, -8, 20]]) g.add(tree(h, bark, leaf, { pos: [x, B * Math.sqrt(Math.max(0, 1 - (x / A) ** 2 - (dz / C) ** 2)) - 2, Z0 + dz], crown: 0.55 }));
    g.add(mesh(new THREE.BoxGeometry(5, 0.4, 40), path, { pos: [0, 0.2, Z0 + C + 20], edges: false }));
    return g;
  },
  // Pelargir upon Anduin, the chief haven of Gondor, where the black ships of the Corsairs of Umbar lay at the quays
  // till Aragorn took them with the Dead (RotK V.9; Appendix A). Its walls, towers and houses are ours. The quays (+z)
  // face the river.
  pelargir: () => {
    const g = new THREE.Group(), stone = mat(0xbdb5a5, { flat: true }), roof = mat(0x6d7178, { flat: true }), quay = mat(0x9c9a92, { flat: true });
    const pitch = mat(0x2a2726, { rough: 0.7 }), sail = mat(0x1e1c1b, { double: true }), wood = mat(0x4a3a2c);
    // the quays, the river wall with its towers, and the walls about the city
    g.add(mesh(new THREE.BoxGeometry(118, 4, 16), quay, { pos: [0, 2, 22] }));
    g.add(mesh(new THREE.BoxGeometry(108, 14, 4), stone, { pos: [0, 7, 12] }));
    for (let i = 0; i < 18; i++) g.add(mesh(new THREE.BoxGeometry(3, 2.4, 4.4), stone, { pos: [-51 + i * 6, 15.2, 12], edges: false }));
    for (const [a, b] of [[[-54, 12], [-54, -52]], [[-54, -52], [54, -52]], [[54, -52], [54, 12]]]) g.add(beam([a[0], 5, a[1]], [b[0], 5, b[1]], 3, 10, stone));
    for (const [x, z] of [[-54, 12], [-18, 12], [18, 12], [54, 12], [-54, -52], [54, -52]]) g.add(tower(5.5, 20, stone, { pos: [x, 0, z], cone: 8, coneMat: roof }));
    // the houses, and the citadel's tower and hall
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      const x = -40 + i * 16 + ((j * 5) % 7) - 3, z = 0 - j * 14;
      if (Math.abs(x) < 12 && j > 0) continue;
      g.add(house(11, 8, 9 + ((i + j) % 3) * 2, 6, stone, roof, { pos: [x, 0, z], turn: ((i + j) % 2) * 0.1 }));
    }
    g.add(tower(7, 40, stone, { pos: [0, 0, -30], cone: 12, coneMat: roof }), house(26, 14, 14, 9, stone, roof, { pos: [0, 0, -44] }));
    // the black ships at the quay
    for (const [x, t] of [[-38, 0], [6, 0.04], [46, -0.04]]) {
      const ship = new THREE.Group();
      ship.add(hull(40, 10, 8, pitch), rod([2, 5, 0], [2, 44, 0], 0.7, wood), rod([2 - 11 * Math.sin(0.5), 40, -11 * Math.cos(0.5)], [2 + 11 * Math.sin(0.5), 40, 11 * Math.cos(0.5)], 0.4, wood));
      const sg = new THREE.PlaneGeometry(22, 26, 8, 8), sp = sg.attributes.position;
      for (let i = 0; i < sp.count; i++) { const u = sp.getX(i) / 22 + 0.5, v = sp.getY(i) / 26 + 0.5; sp.setZ(i, 3.5 * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.85 * v))); }
      sg.computeVertexNormals();
      ship.add(mesh(sg, sail, { pos: [2 + Math.cos(0.5), 26, -Math.sin(0.5)], rot: [0, Math.PI / 2 - 0.5, 0] }));
      ship.position.set(x, -1.5, 37); ship.rotation.y = t; g.add(ship);
    }
    return g;
  },
};

// the places that have a model, by the name the map gives them: its model, the way its front faces (degrees clockwise
//    from north), from the books and the lie of our map's land about it, its size on the land against others of its kind
//    (from far, all of a kind keep the same fewest pixels), and how far forward it is set from the place's point (in miles)
export const PLACE_MODELS = {
  // the city looks east over the Pelennor, the rock and Mindolluin behind it, on our map to the west-north-west (RotK V.1)
  "Minas Tirith": { model: "minas-tirith", facing: 115 },
  // its stair to the south, where the ring of Isengard has its gate, the mountains behind it (TT III.8)
  Isengard: { model: "orthanc", facing: 170 },
  // looking south from the Hill: ours, as the books don't say; smaller, a hobbit-hole
  Hobbiton: { model: "bag-end", facing: 180, size: 0.7 },
  // the doors in the cliff face west, the mountains behind them, on our map to the east-south-east (FotR II.4)
  "West-gate": { model: "durin", facing: 292 },
  // away from the Ash Mountains behind it, to the north-east on our map
  "Barad-dûr": { model: "barad-dur", facing: 230 },
  // down its vale to the west, from where the road comes up to its bridge (TT IV.8)
  "Minas Morgul": { model: "minas-morgul", facing: 260 },
  // over the river below it (FotR II.1), on our map along its south side
  Rivendell: { model: "rivendell", facing: 180 },
  // out over the plain, the White Mountains behind it to the south, where Harrowdale comes down (TT III.6); smaller
  Edoras: { model: "edoras", facing: 20, size: 0.7 },
  // out of the coomb, which runs into the mountains to the south-west on our map (TT III.7)
  "Helm's Deep": { model: "helms-deep", facing: 50 },
  // its houses on the hillside with windows looking west (FotR I.9)
  Bree: { model: "bree", facing: 270 },
  // the quay along the gulf's south shore and the ship beside it, its prow to the sea, which is to the west-south-west on
  //    our map
  "Grey Havens": { model: "grey-havens", facing: 340, forward: 2 },
  Weathertop: { model: "weathertop", facing: 180 },
  "Caras Galadhon": { model: "caras-galadhon", facing: 180 },
  // the kings face north, up the river, their hands raised against those who come down it (FotR II.9)
  Argonath: { model: "argonath", facing: 0 },
  // the wall across the pass, facing out of it to the west-north-west on our map, a range at each side (TT IV.3)
  "The Black Gate": { model: "black-gate", facing: 300 },
  "Dol Guldur": { model: "dol-guldur", facing: 180 },
  // the gate in the Mountain's southern face, the river flowing out of it to the south-west (The Hobbit, ch. 11)
  "Front Gate": { model: "front-gate", facing: 210, size: 0.9 },
  // on the Mountain's lower slopes, looking down the valley, the Mountain behind it
  Dale: { model: "dale", facing: 200, size: 0.6 },
  // set out into the lake, its bridge west to the shore, the nearest
  "Lake-town": { model: "lake-town", facing: 270, size: 0.45, forward: -2.6 },
  // the doors looking south-west over the Forest River, the bridge set back onto it
  "Elvenking's Halls": { model: "elvenking", facing: 225, size: 0.6, forward: -1.3 },
  // the gate toward the Carrock and the river, to the west-north-west
  "Beorn's Hall": { model: "beorn", facing: 290, size: 0.7 },
  // in the Anduin, its ford going over to the east bank, toward Beorn's house (The Hobbit, ch. 7)
  "The Carrock": { model: "carrock", facing: 90, size: 0.5 },
  // its bridge along the road from the west bank to the east across the Anduin, which runs south-south-east here
  Osgiliath: { model: "osgiliath", facing: 270, size: 0.7, forward: 0.7 },
  // its back to the mountains on the west, looking east over Mordor (RotK VI.1)
  "Cirith Ungol": { model: "cirith-ungol", facing: 100, size: 0.9 },
  // the cliff facing down Harrowdale toward Edoras, the field running back south to the Dwimorberg (RotK V.3)
  Dunharrow: { model: "dunharrow", facing: 350, size: 0.8 },
  // the falls looking west-south-west, toward the Anduin and the sunset (TT IV.5)
  "Henneth Annûn": { model: "henneth-annun", facing: 250, size: 0.8 },
  // the door looking east-north-east, straight at Barad-dûr (RotK VI.3)
  "Mount Doom": { model: "mount-doom", facing: 75, size: 0.45 },
  // the gates looking down the Dimrill Dale, to the east-south-east (FotR II.6)
  "Great Gates": { model: "great-gates", facing: 120, size: 0.9 },
  "The Stone Trolls": { model: "stone-trolls", facing: 180, size: 0.55 },
  // the stair up from Parth Galen, at the hill's foot to the south-east (FotR II.10)
  "Amon Hen": { model: "amon-hen", facing: 144, size: 0.8 },
  // looking west-south-west over the Brandywine (FotR I.5)
  "Brandy Hall": { model: "brandy-hall", facing: 250, size: 0.4 },
  // the quays on the Anduin to the south-east, set onto its bank
  Pelargir: { model: "pelargir", facing: 143, size: 0.8, forward: -0.9 },
};
