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
  // the Grey Havens: a white ship at the quay, beside the Gulf of Lune (RotK VI.9)
  "grey-havens": () => {
    const g = new THREE.Group(), stone = mat(0x9c9b96), white = mat(0xf2efe6), sail = mat(0xeae6da, { double: true });
    g.add(mesh(new THREE.BoxGeometry(80, 5, 14), stone, { pos: [0, 2.5, -14] }), mesh(new THREE.BoxGeometry(12, 5, 34), stone, { pos: [-34, 2.5, 2] }));
    // the ship: a long hull rising to a swan's prow, one mast and a sail
    const hull = new THREE.Shape([new THREE.Vector2(-30, 8), new THREE.Vector2(-24, 0), new THREE.Vector2(22, 0), new THREE.Vector2(30, 6), new THREE.Vector2(34, 18), new THREE.Vector2(29, 16), new THREE.Vector2(26, 8)]);
    g.add(mesh(new THREE.ExtrudeGeometry(hull, { depth: 10, bevelEnabled: true, bevelThickness: 1.5, bevelSize: 1.2, bevelSegments: 2 }), white, { pos: [6, 0, 0] }));
    g.add(rod([8, 6, 5], [8, 62, 5], 0.8, mat(0x8a6a48)));
    const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(28, 0), new THREE.Vector2(24, 40), new THREE.Vector2(2, 40)]);
    g.add(mesh(new THREE.ShapeGeometry(s), sail, { pos: [-6, 16, 5.6] }));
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
  // the Argonath: two kings of stone on great pedestals, crowned with crumbling helms, the left hand of each raised palm
  // outward in warning, an axe in the right (FotR II.9)
  argonath: () => {
    const g = new THREE.Group(), stone = mat(0x9a958a, { flat: true });
    for (const sx of [-1, 1]) {
      const k = new THREE.Group();
      k.add(mesh(new THREE.BoxGeometry(16, 24, 16), stone, { pos: [0, 12, 0] }));
      k.add(mesh(new THREE.CylinderGeometry(5.5, 7.5, 36, 10), stone, { pos: [0, 42, 0] }));
      k.add(mesh(new THREE.BoxGeometry(15, 5, 7), stone, { pos: [0, 59, 0] }));
      k.add(mesh(new THREE.SphereGeometry(4.2, 12, 10), stone, { pos: [0, 65.5, 0.5] }));
      k.add(mesh(new THREE.ConeGeometry(4.8, 7, 10), stone, { pos: [0, 71, 0.2] }));
      const left = sx > 0 ? 1 : -1;   // the left arm on the river's side away from the other king
      k.add(rod([left * 6.5, 58, 0], [left * 9, 70, 8], 2), mesh(new THREE.BoxGeometry(3.6, 5, 1.4), stone, { pos: [left * 9.4, 73, 8.6] }));
      k.add(rod([-left * 6.5, 58, 0], [-left * 8, 44, 4], 2), rod([-left * 8, 30, 5], [-left * 8, 60, 5], 0.9));
      k.add(mesh(new THREE.BoxGeometry(1.2, 8, 6), stone, { pos: [-left * 8, 58, 8] }));
      k.position.x = sx * 24; k.rotation.y = -sx * 0.12; g.add(k);
    }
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
};

// the places that have a model, by the name the map gives them: its model, the way its front faces (degrees clockwise
//    from north), from the books and the lie of our map's land about it, its size against others of its kind, and how far
//    forward it is set from the place's point (in the model's units)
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
  "Grey Havens": { model: "grey-havens", facing: 340, forward: 12 },
  Weathertop: { model: "weathertop", facing: 180 },
  "Caras Galadhon": { model: "caras-galadhon", facing: 180 },
  // the kings face north, up the river, their hands raised against those who come down it (FotR II.9)
  Argonath: { model: "argonath", facing: 0 },
  // the wall across the pass, facing out of it to the west-north-west on our map, a range at each side (TT IV.3)
  "The Black Gate": { model: "black-gate", facing: 300 },
  "Dol Guldur": { model: "dol-guldur", facing: 180 },
};
