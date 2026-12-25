// ours: small 3D models of the great places, drawn on the map in place of their markers. Each is built from the books'
// descriptions (cited by each), with ideas from the films and Tolkien's drawings where its comment says so (we copy
// nothing from them), painted, with ink edges. Units: about 100 to the top, on the ground at y = 0, the
// front toward +z. The map draws without colour management, so colours are taken as they are.
import * as THREE from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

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

// many small parts drawn as one mesh, so that detail costs one draw: [geometry, pos, rot, scale] each
const BOX = new THREE.BoxGeometry(1, 1, 1);
function many(parts, material, edges = false) {
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4();
  const geos = parts.map(([geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.clearGroups();
    return g.applyMatrix4(m4.compose(V(pos), q.setFromEuler(e.set(...rot)), V(scale)));
  });
  return mesh(mergeGeometries(geos), material, { edges });
}
// a wall along an arc about the origin (radius r; angles as a lathe's, 0 toward +z and π/2 toward +x), h high and t
//    thick, its foot at y0, with merlons every `step` (0: none)
function arcWall(r, a0, da, y0, h, t, material, step = 0) {
  const p = [[r - t / 2, y0], [r + t / 2, y0], [r + t / 2, y0 + h], [r - t / 2, y0 + h], [r - t / 2, y0]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.Group();
  g.add(mesh(new THREE.LatheGeometry(p, Math.max(6, Math.round((da * r) / 3)), a0, da), material));
  const parts = [];
  if (step) for (let s = step / 2; s < da * r; s += step) { const a = a0 + s / r; parts.push([BOX, [Math.sin(a) * (r + t * 0.3), y0 + h + 0.8, Math.cos(a) * (r + t * 0.3)], [0, a, 0], [1.6, 1.6, t * 0.4]]); }
  if (da < Math.PI * 2 - 0.01) for (const a of [a0, a0 + da]) parts.push([BOX, [Math.sin(a) * r, y0 + h / 2, Math.cos(a) * r], [0, a, 0], [0.6, h, t]]);
  if (parts.length) g.add(many(parts, material));
  return g;
}
// a gabled roof along x, w long and d wide, h high, its eaves at y = 0
function roofGeo(w, d, h) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]), { depth: w, bevelEnabled: false });
  g.rotateY(Math.PI / 2); g.translate(-w / 2, 0, 0); return g;
}
// houses in two meshes, walls and roofs: [x, y, z, w, d, h, roof, turn] each, w along x before turning
function town(list, wall, roof) {
  const walls = [], roofs = [];
  for (const [x, y, z, w, d, h, r, t = 0] of list) {
    walls.push([BOX, [x, y + h / 2, z], [0, t, 0], [w, h, d]]);
    roofs.push([roofGeo(w + 1, d + 1.4, r), [x, y + h, z], [0, t, 0]]);
  }
  const g = new THREE.Group(); g.add(many(walls, wall, true), many(roofs, roof, true)); return g;
}
// an elven roof along x (after the films): its slopes curved in, its eaves turned up
function elfRoof(w, d, h) {
  const a = d / 2 + 1.5, s = new THREE.Shape();
  s.moveTo(-a, 0.8); s.quadraticCurveTo(-a * 0.2, h * 0.1, 0, h); s.quadraticCurveTo(a * 0.2, h * 0.1, a, 0.8); s.lineTo(a - 1, 0); s.lineTo(1 - a, 0); s.lineTo(-a, 0.8);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 10 }); g.rotateY(Math.PI / 2); g.translate(-w / 2, 0, 0); return g;
}
// a round roof or spire with its sides curved in: r wide at its foot, h high
function spire(r, h, n = 16) {
  const pts = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(0.04 + r * (1 - t) ** 2, h * t)); }
  return new THREE.LatheGeometry(pts, n);
}
// a hill: a cone cut flat at the top, its sides made uneven
function hillGeo(rTop, rFoot, h, seed) {
  const geo = new THREE.CylinderGeometry(rTop, rFoot, h, 18, 4), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.08 * Math.sin(p.getX(i) * 0.3 + p.getZ(i) * 0.2 + seed); p.setXYZ(i, p.getX(i) * k, y + h / 2, p.getZ(i) * k); }
  geo.computeVertexNormals(); return geo;
}
// a bare dead tree: a trunk and three branches
const deadTree = (x, z, h, material, y = 0) => many([[new THREE.CylinderGeometry(0.4, 0.8, h, 6), [x, y + h / 2, z]],
  ...[[1, 0.6], [-1, 0.75], [0.3, 0.9]].map(([s, f]) => [new THREE.CylinderGeometry(0.15, 0.35, h * 0.45, 5), [x + s * h * 0.12, y + h * f, z + s * h * 0.04], [0.2 * s, 0, -0.7 * s]])], material);

// a door or gateway's shape: w either side of its middle, straight up to h, then round over the top
function archShape(w, h) {
  const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(-w, h); s.absarc(0, h, w, Math.PI, 0, true); s.lineTo(w, 0); s.lineTo(-w, 0); return s;
}
// a sailing ship, its bow to +x: a hull, a stem post or a swan's neck and head with a golden beak, a mast and a full sail
function ship(material, { sail, wood, at = [0, 0, 0], scale = 1, turn = 0, swan = false }) {
  const s = new THREE.Group();
  s.add(hull(58, 13, 9, material));
  if (swan) {
    s.add(tube([[27, 6, 0], [31.5, 10, 0], [32.5, 17, 0], [30, 22.5, 0], [27.4, 23.5, 0]], 2.6, 1.2, material));
    s.add(mesh(new THREE.SphereGeometry(1.9, 12, 10), material, { pos: [27.6, 24.2, 0], scale: [1.3, 1, 1], edges: false }));
    s.add(mesh(new THREE.ConeGeometry(0.9, 4.4, 10), mat(GOLD, { metal: 0.6, rough: 0.35 }), { pos: [25, 23.6, 0], rot: [0, 0, Math.PI / 2 + 0.25], edges: false }));
  } else s.add(tube([[27, 6, 0], [30, 9.5, 0], [30.6, 14, 0]], 1.8, 1, material));
  s.add(rod([2, 5, 0], [2, 52, 0], 0.75, wood), rod([2, 48, -13], [2, 48, 13], 0.45, wood));
  const sg = new THREE.PlaneGeometry(26, 32, 8, 8), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) { const u = sp.getX(i) / 26 + 0.5, v = sp.getY(i) / 32 + 0.5; sp.setZ(i, 4 * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.85 * v))); }
  sg.computeVertexNormals();
  s.add(mesh(sg, sail, { pos: [3.2, 31, 0], rot: [0, Math.PI / 2, 0] }));
  s.position.set(...at); s.scale.setScalar(scale); s.rotation.y = turn; return s;
}
// ours: the ship a traveller sails in at sea (models.js), in a figure's units (metres): its bow toward +z, its mast a
//    little ahead of the traveller, its keel at y = 0 and its deck BOAT_DECK above. The books give the ships of these
//    voyages no look: a dark hull and a pale sail, as ours.
export const BOAT_DECK = 0.44;
export function makeBoat() {
  const b = ship(mat(0x4a3a2c), { sail: mat(0xeee8d8, { double: true }), wood: mat(0x6b5034), scale: 0.09, turn: -Math.PI / 2 });
  b.position.z = 1.2;
  return b;
}

export const MODELS = {
  // Minas Tirith: seven walled circles cut into the Hill of Guard, one above another, and the great prow of rock between
  // them pointing east, its edge like a ship's keel, its top the Citadel's court with the White Tree withered in it and
  // the Tower of Ecthelion above (RotK V.1). The white stone and slate roofs, the circles set back into Mindolluin, the
  // court out on the prow and the tower's balcony are after the films.
  "minas-tirith": () => {
    const g = new THREE.Group(), stone = mat(0xeeeadf), wall = mat(0xe2ddd0), roof = mat(0x7c8694, { flat: true }), rock = mat(0x8f8b82, { flat: true });
    const dark = mat(0x2a2622), C = -14, A = 1.78;
    g.add(lump(130, 86, 46, 5, rock, [12, 0, -52]), lump(64, 58, 44, 9, rock, [-50, 0, -40]), lump(56, 50, 40, 13, rock, [56, 0, -34]));
    const houses = [], hsh = (i) => { const v = Math.sin(i * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); };
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const R = 48 - 5.6 * i, top = 9 + 8.2 * i;
      // the circle, and the wall about it
      g.add(mesh(new THREE.CylinderGeometry(R, R, top, 48, 1, false, -A, 2 * A), stone, { pos: [0, top / 2, C] }));
      const w = arcWall(R + 0.3, -A, 2 * A, top - 0.2, 2.4, 1.4, wall, 3.4); w.position.z = C; g.add(w);
      // houses on it, below the next wall
      if (i < 6) for (let a = -A + 0.08; a < A - 0.08; a += 5.2 / R) {
        if (Math.abs(a) < 0.16) continue;
        const k = hsh(n++), rr = R - 4 + 2.6 * hsh(n++);
        houses.push([Math.sin(a) * rr, top, C + Math.cos(a) * rr, 3 + 2 * k, 2.4, 2.6 + 2.4 * hsh(n++), 1.6, a]);
      }
    }
    g.add(town(houses, wall, roof));
    // the prow, from the first circle up to the seventh
    const pg = new THREE.ExtrudeGeometry(new THREE.Shape([[C - 4, 0], [C - 4, 61], [14, 61], [33, 15], [33, 0]].map(([z, y]) => new THREE.Vector2(z, y))), { depth: 6, bevelEnabled: false });
    pg.rotateY(-Math.PI / 2); pg.translate(3, 0, 0); g.add(mesh(pg, stone));
    // the Citadel: the court, the White Tree, the hall and the tower
    g.add(mesh(new THREE.BoxGeometry(16, 1.2, 30), wall, { pos: [0, 61.6, -2] }));
    const white = mat(0xf2efe8);
    g.add(rod([0, 62, 6], [0, 70, 6], 0.5, white), rod([0, 67, 6], [2.6, 71, 6.6], 0.3, white), rod([0, 68, 6], [-2.4, 72, 5.4], 0.3, white), rod([0, 69.6, 6], [0.6, 73, 4.6], 0.25, white));
    g.add(mesh(new THREE.BoxGeometry(12, 8, 10), stone, { pos: [0, 66, -11] }), mesh(roofGeo(13, 11.4, 4), roof, { pos: [0, 70, -11] }));
    g.add(mesh(new THREE.CylinderGeometry(3, 3.8, 30, 16), stone, { pos: [0, 77, -14] }), mesh(new THREE.CylinderGeometry(4.4, 4.4, 1, 16), wall, { pos: [0, 87, -14] }));
    g.add(mesh(new THREE.ConeGeometry(3.2, 9, 16), stone, { pos: [0, 96.5, -14] }));
    // the Great Gate in the first wall, under the prow's point, between two towers
    g.add(mesh(new THREE.BoxGeometry(6, 7.5, 1.2), dark, { pos: [0, 3.75, C + 48.9], edges: false }));
    for (const s of [-1, 1]) g.add(tower(3, 13, wall, { pos: [s * 5.6, 0, C + 47.6] }));
    return g;
  },
  // Orthanc: four mighty piers of many-sided black stone welded into one, opening near the summit into gaping horns
  // with a narrow floor between them, a stair up to its door, in the ring-wall of Isengard with its one gate in the south,
  // a road paved with stone from the gate, the plain within pitted with shafts (TT III.8). Its ridged faces are after
  // the films; the fires in the pits ours.
  orthanc: () => {
    const g = new THREE.Group(), black = mat(0x222227, { rough: 0.35, metal: 0.3, flat: true }), wall = mat(0x5a5850, { flat: true }), pit = mat(0x171412);
    const ember = mat(0x4a1e0a, { glow: 0xb0461a });
    g.add(arcWall(45, 0.16, Math.PI * 2 - 0.32, 0, 9, 4, wall, 3.6));
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(6, 13, 7), wall, { pos: [Math.sin(s * 0.2) * 45, 6.5, Math.cos(s * 0.2) * 45], rot: [0, s * 0.2, 0] }));
    g.add(mesh(new THREE.CylinderGeometry(43, 43, 0.6, 48), mat(0x6d6a60), { pos: [0, 0.3, 0], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(5, 0.4, 30), mat(0x8e8a7e), { pos: [0, 0.7, 28], edges: false }));
    const pits = [], embers = [];
    for (const [x, z, r, lit] of [[-24, 10, 4, 1], [22, 16, 3.4, 0], [-18, -22, 3.6, 1], [26, -14, 4.2, 1], [-32, -6, 3, 0], [8, -30, 3.2, 0], [30, 4, 2.8, 1], [-10, 28, 2.8, 0]]) {
      pits.push([new THREE.CylinderGeometry(r, r, 0.7, 12), [x, 0.4, z]]);
      if (lit) embers.push([new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.8, 10), [x, 0.45, z]]);
    }
    g.add(many(pits, pit), many(embers, ember));
    const piers = [], ridges = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      piers.push([new THREE.CylinderGeometry(6, 7.6, 72, 8), [sx * 4.4, 36, sz * 4.4], [0, Math.PI / 8, 0]]);
      ridges.push([BOX, [sx * 9.4, 35, sz * 9.4], [0, Math.PI / 4, 0], [1.4, 68, 1.4]]);
      g.add(tube([[sx * 4.6, 68, sz * 4.6], [sx * 7, 80, sz * 7], [sx * 8.4, 92, sz * 8.4], [sx * 7.6, 99, sz * 7.6]], 6.2, 0.25, black));
    }
    g.add(many(piers, black, true), many(ridges, black));
    g.add(mesh(new THREE.CylinderGeometry(6, 6, 1, 8), mat(0x3a3a42, { rough: 0.2, metal: 0.4 }), { pos: [0, 74, 0], edges: false }));
    const steps = []; for (let k = 0; k < 7; k++) steps.push([BOX, [0, 0.55 * (k + 1), 22 - k * 1.5], [0, 0, 0], [13 - k * 0.4, 1.1 * (k + 1), 1.5]]);
    g.add(many(steps, black, true), mesh(new THREE.BoxGeometry(4.6, 7.4, 0.6), pit, { pos: [0, 11.4, 12.4], edges: false }));
    g.add(many([30, 46, 58].flatMap((y) => [-1, 1].map((s) => [BOX, [s * 4.4, y, 11.6], [0, 0, 0], [1.1, 3.4, 0.5]])), pit));
    return g;
  },
  // Bag End: a hole in the Hill with a perfectly round door like a porthole, painted green, a shiny yellow brass knob in
  // the exact middle, and deep-set round windows on the left-hand side going in, looking over the garden (The Hobbit,
  // ch. 1); the notice on the gate (FotR I.1). The tree on the Hill is after Tolkien's drawing The Hill; the door's
  // stone frame, the fence and the flowers after the films.
  "bag-end": () => {
    const g = new THREE.Group(), grass = mat(0x86a058), stone = mat(0xc4b99c, { flat: true }), wood = mat(0x7a5432), cream = mat(0xefe6cf);
    g.add(mesh(new THREE.SphereGeometry(44, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), grass, { pos: [0, 0, -8], scale: [1, 0.64, 0.78], edges: false }));
    // the Hill's front dug back where the door is
    const face = new THREE.Shape(); face.moveTo(-34, 0); face.absellipse(0, 0, 34, 21, 0, Math.PI, false); face.lineTo(-34, 0);
    g.add(mesh(new THREE.ExtrudeGeometry(face, { depth: 16, bevelEnabled: false, curveSegments: 20 }), grass, { pos: [0, 0, 12], edges: false }));
    g.add(mesh(new THREE.TorusGeometry(9.6, 1.4, 10, 40), stone, { pos: [0, 10, 28.4] }));
    g.add(mesh(new THREE.CylinderGeometry(8.6, 8.6, 1, 40), mat(0x2f6a3a), { pos: [0, 10, 28.3], rot: [Math.PI / 2, 0, 0] }));
    g.add(mesh(new THREE.SphereGeometry(1.1, 12, 8), mat(GOLD, { metal: 0.7, rough: 0.3 }), { pos: [0, 10, 29], edges: false }));
    g.add(many([[BOX, [0, 0.6, 29.8], [0, 0, 0], [12, 1.2, 2.4]], [BOX, [0, 0.3, 31.8], [0, 0, 0], [14, 0.6, 2]]], stone, true));
    const glass = mat(0x9fb0b4, { rough: 0.3 });
    for (const [x, y] of [[-18, 9], [-28, 7.5]]) {
      g.add(mesh(new THREE.TorusGeometry(3.6, 0.8, 8, 28), cream, { pos: [x, y, 28.3], edges: false }));
      g.add(mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.6, 24), glass, { pos: [x, y, 28.1], rot: [Math.PI / 2, 0, 0], edges: false }));
      g.add(many([[BOX, [x, y, 28.5], [0, 0, 0], [0.5, 6.8, 0.4]], [BOX, [x, y, 28.5], [0, 0, 0], [6.8, 0.5, 0.4]]], cream));
    }
    g.add(mesh(new THREE.CylinderGeometry(1.8, 2, 6, 10), stone, { pos: [14, 29, -8] }), mesh(new THREE.BoxGeometry(4.4, 0.8, 4.4), stone, { pos: [14, 32.4, -8] }));
    g.add(tree(30, mat(0x5e4630), mat(0x5f7d3c, { flat: true }), { pos: [-10, 25.5, -16], crown: 0.5 }));
    // the fence and its gate, the notice on its post, the path and the lane
    const fence = [];
    for (let x = -32; x <= 32; x += 4) if (Math.abs(x) > 3) fence.push([BOX, [x, 2, 42], [0, 0, 0], [0.8, 4, 0.8]]);
    for (const [a, b] of [[-32, -4], [4, 32]]) for (const y of [1.6, 3.2]) fence.push([BOX, [(a + b) / 2, y, 42], [0, 0, 0], [b - a, 0.5, 0.4]]);
    fence.push([BOX, [3.4, 2.1, 44.2], [0, 1.2, 0], [5, 3.4, 0.4]]);
    g.add(many(fence, wood, true), mesh(new THREE.BoxGeometry(2.6, 1.6, 0.3), cream, { pos: [-4, 3.8, 42.5] }));
    const path = mat(0xc8b48a);
    g.add(many([[BOX, [0, 0.15, 37], [0, 0, 0], [5, 0.3, 10]], [BOX, [0, 0.15, 47], [0, 0, 0], [12, 0.3, 6]]], path));
    const fl = [[], [], [], []], cols = [0xc9483a, 0xe2c04a, 0xf0ece0, 0x8a5ab0];
    let i = 0;
    for (let x = -30; x <= 30; x += 2.6) for (const z of [39.5, 30.8]) if (Math.abs(x) > 8) fl[i++ % 4].push([new THREE.SphereGeometry(0.9, 6, 4), [x + Math.sin(i) * 0.6, 0.8, z + Math.cos(i * 1.7) * 0.6]]);
    fl.forEach((list, k) => g.add(many(list, mat(cols[k]))));
    return g;
  },
  // the West-gate of Moria: the doors' lines of ithildin in a sheer cliff, shining under the moon, the drawing after
  // Tolkien's own; two holly-trees at the cliff's foot, a narrow strip of stony ground before it, and the dark lake beyond
  // with the Watcher's pale-green tentacles (FotR II.4). The cliffs towering about the doors are after the films.
  durin: async () => {
    const g = new THREE.Group();
    const lines = (bg, col) => `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${DURIN.line.map((d) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/>`).join("")}${DURIN.dot.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`).join("")}</svg>`;
    const map = await texture(lines("#55575f", "#cfd8e0")), emap = await texture(lines("#000", "#bcd2e6"));
    const front = mat(0xffffff, { map, emap, rough: 0.8 }), side = mat(0x4d4f57, { flat: true }), rock = mat(0x5a5c63, { flat: true });
    for (const sh of shapes(DURIN.mass)) g.add(mesh(new THREE.ExtrudeGeometry(sh, { depth: 26, bevelEnabled: true, bevelThickness: 1, bevelSize: 0.8, bevelSegments: 1 }), [front, side], { pos: [-31, 59.5, -24], scale: [0.62, 0.62, 1] }));
    for (const sx of [-1, 1]) g.add(cliff([[30, 6], [40, 12], [56, 8], [64, -12], [58, -36], [34, -34], [29, -14]].map(([x, z]) => [sx * x, z]), sx > 0 ? 80 : 74, 3 + sx, rock));
    g.add(cliff([[-34, -18], [34, -18], [40, -40], [-40, -42]], 86, 9, rock));
    g.add(mesh(new THREE.BoxGeometry(70, 1.4, 9), mat(0x6e6a62, { flat: true }), { pos: [0, 0.7, 7], edges: false }));
    g.add(mesh(new THREE.CylinderGeometry(46, 46, 0.6, 40), mat(0x34403f, { rough: 0.3 }), { pos: [0, 0.3, 34], scale: [1, 1, 0.52], edges: false }));
    for (const sx of [-1, 1]) g.add(tree(26, mat(0x4a3a2c), mat(0x29452c, { flat: true }), { pos: [sx * 26, 1.4, 7], crown: 0.5 }));
    const arm = mat(0x8fae86, { glow: 0x1c2e1c });
    for (const [x, z, s] of [[12, 30, 1], [-6, 36, -1], [20, 40, 1]]) g.add(tube([[x, 0, z], [x + s * 2, 6, z - 1], [x - s, 11, z - 3], [x - s * 4, 12.5, z - 5]], 1.5, 0.25, arm));
    return g;
  },
  // Barad-dûr: tower upon tower, battlement upon battlement, black, immeasurably strong (FotR II.10), its topmost tower
  // with cruel pinnacles and an iron crown, and in it the window where the Eye looked out (RotK VI.3). The great
  // buttresses at its foot and the two horns about the Eye are after the films.
  "barad-dur": () => {
    const g = new THREE.Group(), black = mat(0x27262b, { flat: true, rough: 0.55 }), iron = mat(0x3c3b43, { metal: 0.55, rough: 0.4, flat: true });
    g.add(lump(112, 12, 94, 3, mat(0x3f3a36, { flat: true }), [0, 0, 0]));
    const tiers = [], spikes = [], spike = new THREE.ConeGeometry(0.9, 4, 4);
    for (const [w, h, d, y] of [[78, 12, 64, 10], [60, 12, 50, 22], [44, 12, 36, 34]]) {
      tiers.push([BOX, [0, y, 0], [0, 0, 0], [w, h, d]]);
      for (let x = -w / 2; x <= w / 2; x += 5) for (const z of [-d / 2, d / 2]) spikes.push([spike, [x, y + h / 2 + 2, z]]);
      for (let z = -d / 2 + 5; z < d / 2; z += 5) for (const x of [-w / 2, w / 2]) spikes.push([spike, [x, y + h / 2 + 2, z]]);
    }
    g.add(many(tiers, black, true), many(spikes, iron));
    const fin = new THREE.Shape([[0, 0], [34, 0], [30, 7], [24, 9], [21, 20], [15, 23], [12, 40], [6, 44], [2, 64], [0, 64]].map(([x, y]) => new THREE.Vector2(x, y)));
    const fins = [];
    for (let i = 0; i < 6; i++) { const fg = new THREE.ExtrudeGeometry(fin, { depth: 3, bevelEnabled: false }); fg.translate(8, 0, -1.5); fins.push([fg, [0, 0, 0], [0, (i / 6) * Math.PI * 2 + Math.PI / 6, 0]]); }
    g.add(many(fins, black, true));
    g.add(mesh(new THREE.CylinderGeometry(6.4, 12, 78, 6), black, { pos: [0, 51, 0] }));
    const towers = [], caps = [];
    for (const [x, z, r, h, y] of [[-30, -22, 4.6, 30, 16], [30, -20, 4.6, 34, 16], [-28, 24, 4.2, 26, 16], [28, 24, 4.2, 28, 16], [-18, 0, 4.2, 40, 28], [18, 2, 4.2, 44, 28], [0, -16, 4.4, 46, 28], [-9, 12, 3.8, 50, 40], [11, -9, 3.8, 50, 40]]) {
      towers.push([new THREE.CylinderGeometry(r, r * 1.1, h, 6), [x, y + h / 2, z]]);
      caps.push([new THREE.ConeGeometry(r * 0.9, r * 2.8, 6), [x, y + h + r * 1.4, z]]);
    }
    g.add(many(towers, black, true), many(caps, iron, true));
    const crown = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; crown.push([new THREE.ConeGeometry(1.3, 8, 4), [Math.sin(a) * 6, 92, Math.cos(a) * 6], [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35]]); }
    g.add(many(crown, iron));
    for (const s of [-1, 1]) g.add(tube([[s * 4.6, 88, 0], [s * 8.6, 98, -0.6], [s * 9, 106, -1], [s * 6, 113, 0]], 3.4, 0.25, iron));
    g.add(mesh(new THREE.SphereGeometry(2.6, 14, 10), mat(0x6a2408, { glow: 0xff7a22 }), { pos: [0, 101, 0.4], scale: [1.5, 1, 0.7], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(0.7, 4.4, 0.5), mat(0x0a0606), { pos: [0, 101, 2.2], edges: false }));
    return g;
  },
  // Minas Morgul: walls and tower pale, giving out a light like the moon's, the topmost course of the tower turning slowly,
  // first one way and then another; the white bridge before its gate over the stream, carved with figures of men and
  // beasts, all corrupt (TT IV.8). The tower's crown of bent spikes and the windows' green light are after the films.
  "minas-morgul": () => {
    const g = new THREE.Group(), pale = mat(0xc6d4c2, { glow: 0x2c4a38 }), pale2 = mat(0xa9baa6, { glow: 0x203a2c, flat: true }), rock = mat(0x57544e, { flat: true });
    const win = mat(0x9fe8b4, { glow: 0x86f0a8 });
    g.add(lump(88, 18, 74, 7, rock, [0, 0, -6]), mesh(new THREE.CylinderGeometry(29, 30, 6, 32), pale2, { pos: [0, 15, 0] }));
    g.add(arcWall(30, 0.14, Math.PI * 2 - 0.28, 15, 12, 2.4, pale, 3.2));
    for (let i = 0; i < 6; i++) { const a = 0.55 + (i / 6) * Math.PI * 2; g.add(tower(3.4, 18, pale2, { pos: [Math.sin(a) * 30, 15, Math.cos(a) * 30], sides: 8, merlons: 6 })); }
    for (const s of [-1, 1]) g.add(tower(3.6, 22, pale2, { pos: [Math.sin(s * 0.26) * 30, 15, Math.cos(s * 0.26) * 30], sides: 8, merlons: 6 }));
    g.add(town([[-14, 18, 10, 8, 6, 5, 3.6, 0.4], [14, 18, 12, 8, 6, 6, 3.6, -0.5], [-18, 18, -10, 9, 6, 5, 3.6, 1.2], [18, 18, -12, 8, 6, 5, 3.6, -1.1], [0, 18, 18, 7, 5, 4, 3, 0]], pale2, mat(0x3a4842, { flat: true })));
    g.add(mesh(new THREE.CylinderGeometry(6.6, 9, 44, 8), pale, { pos: [0, 40, -2] }), mesh(new THREE.CylinderGeometry(9.4, 6.6, 8, 8), pale2, { pos: [0, 66, -2] }));
    for (const y of [36, 50]) g.add(mesh(new THREE.CylinderGeometry(7.8, 7.8, 2, 8), pale2, { pos: [0, y, -2], edges: false }));
    const wins = [];
    for (const y of [28, 44, 56]) for (let k = -2; k < 2; k++) { const a = Math.PI / 8 + (k * Math.PI) / 4, r = (9 - (2.4 * (y - 18)) / 44) * Math.cos(Math.PI / 8) + 0.2; wins.push([BOX, [Math.sin(a) * r, y, -2 + Math.cos(a) * r], [0, a, 0], [1.4, 2.6, 0.4]]); }
    for (let a = -2.6; a <= 2.6; a += 0.52) wins.push([BOX, [Math.sin(a) * 31.3, 21, Math.cos(a) * 31.3], [0, a, 0], [1.2, 1.8, 0.4]]);
    g.add(many(wins, win));
    const top = new THREE.Group();
    top.add(mesh(new THREE.CylinderGeometry(9, 8, 9, 8), pale, { pos: [0, 4.5, 0] }));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); top.add(tube([[s * 7.6, 8, c * 7.6], [s * 10.4, 15, c * 10.4], [s * 8.4, 22, c * 8.4], [s * 4.6, 26, c * 4.6]], 1.8, 0.2, pale)); }
    top.add(mesh(new THREE.BoxGeometry(4, 3, 1), win, { pos: [0, 5, 8.6], edges: false }));
    top.position.set(0, 70, -2); g.add(top); g.userData.turning = top;
    // the stream before it, the bridge to its gate with its carved figures, and the road
    g.add(mesh(new THREE.BoxGeometry(110, 0.6, 7), mat(0x4c6662, { rough: 0.4 }), { pos: [0, 0.3, 48], edges: false }));
    g.add(beam([0, 15, 30], [0, 2.4, 60], 7, 1.6, pale), mesh(new THREE.BoxGeometry(6, 0.3, 14), mat(0x7a766c), { pos: [0, 0.15, 67], edges: false }));
    const figs = [];
    for (const t of [0.2, 0.4, 0.6, 0.8]) for (const s of [-1, 1]) { const y = 15 - 12.6 * t, z = 30 + 30 * t; figs.push([new THREE.ConeGeometry(1, 3.4, 6), [s * 3.6, y + 2.5, z]], [new THREE.SphereGeometry(0.8, 6, 5), [s * 3.6, y + 4.7, z]]); }
    g.add(many(figs, pale2));
    return g;
  },
  // Rivendell: the Last Homely House in a deep valley, the river below crossed by a narrow bridge of stone without a
  // parapet, pine-trees on the slopes and the sound of falling water (FotR II.1; The Hobbit, ch. 3). The curved roofs,
  // the round pavilion, the slender tower, the arcade, the falls and the autumn trees are after the films.
  rivendell: () => {
    const g = new THREE.Group(), stone = mat(0xe8e0cc), roof = mat(0x7b6450, { flat: true }), rock = mat(0x8a8479, { flat: true }), water = mat(0x86a6b4, { rough: 0.35 });
    const fall = mat(0xeef4f6, { glow: 0x202628 }), bark = mat(0x5a4632);
    g.add(cliff([[-64, 24], [-48, 18], [-40, -6], [-44, -40], [-66, -46]], 60, 3, rock), cliff([[64, 20], [48, 14], [42, -8], [46, -40], [66, -44]], 66, 5, rock));
    g.add(cliff([[-46, -36], [46, -36], [48, -56], [-48, -56]], 72, 7, rock));
    g.add(many([[BOX, [-30, 32, -33], [0, 0, 0], [4, 60, 1]], [BOX, [-38.5, 26, -16], [0, 1.35, 0], [3.6, 50, 1]], [BOX, [40, 28, -20], [0, -1.4, 0], [3.6, 54, 1]]], fall));
    g.add(beam([-30, 0.3, -32], [-34, 0.3, 26], 3, 0.6, water), beam([-38.5, 0.3, -16], [-34, 0.3, 0], 2.4, 0.6, water), beam([40, 0.3, -20], [36, 0.3, 26], 3, 0.6, water));
    g.add(beam([-66, 0.3, 30], [66, 0.3, 26], 9, 0.6, water));
    // the terrace and the house upon it
    g.add(mesh(new THREE.BoxGeometry(52, 7, 34), stone, { pos: [2, 3.5, -6] }));
    g.add(mesh(new THREE.BoxGeometry(28, 11, 13), stone, { pos: [2, 12.5, -12] }), mesh(elfRoof(30, 13, 9), roof, { pos: [2, 18, -12] }));
    g.add(mesh(new THREE.BoxGeometry(12, 9, 13), stone, { pos: [-16, 11.5, 0], rot: [0, Math.PI / 2, 0] }), mesh(elfRoof(14, 12, 7), roof, { pos: [-16, 16, 0], rot: [0, Math.PI / 2, 0] }));
    const cols = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; cols.push([new THREE.CylinderGeometry(0.55, 0.65, 9, 8), [17 + Math.sin(a) * 5.5, 11.5, 3 + Math.cos(a) * 5.5]]); }
    for (let x = -6; x <= 10; x += 4) cols.push([new THREE.CylinderGeometry(0.5, 0.5, 7, 8), [x, 10.5, 9]]);
    cols.push([BOX, [2, 14.4, 9], [0, 0, 0], [18, 1, 1.4]]);
    g.add(many(cols, stone, true), mesh(new THREE.CylinderGeometry(6.6, 6.6, 1.2, 16), stone, { pos: [17, 16.4, 3], edges: false }), mesh(spire(7.6, 8), roof, { pos: [17, 17, 3] }));
    g.add(mesh(new THREE.CylinderGeometry(3, 3.6, 34, 12), stone, { pos: [20, 24, -16] }), mesh(new THREE.CylinderGeometry(4.2, 4.2, 1, 12), stone, { pos: [20, 36, -16], edges: false }), mesh(spire(4.4, 12, 12), roof, { pos: [20, 41, -16] }));
    // the steps down to the bridge, and the bridge over the river
    const steps = []; for (let k = 0; k < 6; k++) steps.push([BOX, [-6, (7 - k * 1.2) / 2, 12 + k * 1.6], [0, 0, 0], [6, 7 - k * 1.2, 1.6]]);
    g.add(many(steps, stone, true), beam([-6, 1, 20], [-6, 3, 28], 3, 1, stone), beam([-6, 3, 28], [-6, 1, 37], 3, 1, stone));
    const pine = mat(0x3f5a3a, { flat: true }), gold = mat(0xd2a040, { flat: true }), rust = mat(0xc06a34, { flat: true });
    for (const [x, z, h] of [[-33, 18, 22], [-36, -28, 26], [36, -32, 26], [35, 16, 20]]) g.add(tree(h, bark, pine, { pos: [x, 0, z], fir: true }));
    for (const [x, z, h, leaf] of [[-28, 20, 14, gold], [31, 4, 16, rust], [-30, -12, 15, gold], [30, 20, 13, gold]]) g.add(tree(h, bark, leaf, { pos: [x, 0, z] }));
    return g;
  },
  // Edoras: a green hill with a dike, a mighty wall and a thorny fence about it, the road up to its gate, houses within,
  // and on its top on a green terrace the great hall Meduseld, its thatch shining like gold, a broad stair of stone up to
  // it (TT III.6). The stakes of the wall, the carved horses' heads crossed on the gables and the banners are after the
  // films.
  edoras: () => {
    const g = new THREE.Group(), grass = mat(0x7f9a52), dark = mat(0x5a3e28, { flat: true }), wood = mat(0x7a5236), thatch = mat(0xa07c45, { flat: true });
    const gold = mat(0xd8b04c, { metal: 0.35, rough: 0.45, flat: true }), stone = mat(0xb9b09c, { flat: true }), path = mat(0xbfae86);
    const R = 42, H = 26, hy = (x, z) => H * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / (R * R)));
    g.add(mesh(new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), grass, { scale: [1, H / R, 1], edges: false }));
    g.add(mesh(new THREE.TorusGeometry(R + 3, 1.4, 4, 48), mat(0x6a5a3c), { pos: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.4], edges: false }));
    const stakes = [], tips = [];
    for (let a = 0.16; a < Math.PI * 2 - 0.16; a += 2.2 / R) { const x = Math.sin(a) * (R - 1), z = Math.cos(a) * (R - 1), y = hy(x, z); stakes.push([new THREE.CylinderGeometry(0.9, 0.9, 7, 5), [x, y + 2.5, z]]); tips.push([new THREE.ConeGeometry(0.95, 2.2, 5), [x, y + 7.1, z]]); }
    g.add(many(stakes, wood), many(tips, wood));
    g.add(many([[BOX, [-4.6, 6, 42], [0, 0, 0], [2, 12, 2]], [BOX, [4.6, 6, 42], [0, 0, 0], [2, 12, 2]], [BOX, [0, 12.6, 42], [0, 0, 0], [12, 1.6, 2.4]]], dark, true), mesh(roofGeo(13, 4, 2.4), thatch, { pos: [0, 13.4, 42] }));
    const way = [[0, 46], [0, 34], [14, 26], [6, 16], [0, 22]];
    for (let i = 0; i < way.length - 1; i++) { const [x0, z0] = way[i], [x1, z1] = way[i + 1]; g.add(beam([x0, hy(x0, z0) + 0.3, z0], [x1, hy(x1, z1) + 0.3, z1], 3.4, 0.8, path, { edges: false })); }
    const hs = [];
    for (const [a, r] of [[-0.6, 30], [0.5, 31], [1.2, 28], [-1.3, 29], [2, 30], [-2.1, 31], [2.7, 28], [-2.8, 27], [0.9, 20], [-0.9, 21], [1.9, 21], [-1.8, 20], [3.1, 19], [0.28, 24]]) { const x = Math.sin(a) * r, z = Math.cos(a) * r; hs.push([x, hy(x, z) - 1, z, 8, 6, 4, 4.6, a]); }
    g.add(town(hs, wood, thatch));
    // Meduseld on its terrace, its gable and doors to the stair
    g.add(mesh(new THREE.BoxGeometry(22, 7, 36), stone, { pos: [0, 23.5, -4] }));
    const hall = new THREE.Group();
    hall.add(mesh(new THREE.BoxGeometry(14, 8, 26), wood, { pos: [0, 4, 0] }), mesh(roofGeo(28, 17, 11), gold, { pos: [0, 8, 0], rot: [0, Math.PI / 2, 0] }));
    for (const z of [-14, 14]) hall.add(rod([-3.6, 15.4, z], [2.4, 21.8, z], 0.45, dark), rod([3.6, 15.4, z], [-2.4, 21.8, z], 0.45, dark), many([[BOX, [-2.8, 22.2, z], [0, 0, 0.6], [1.8, 1.1, 0.8]], [BOX, [2.8, 22.2, z], [0, 0, -0.6], [1.8, 1.1, 0.8]]], dark));
    hall.add(mesh(new THREE.BoxGeometry(4, 6.4, 0.4), mat(0x2a1e14), { pos: [0, 3.2, 13.1], edges: false }), rod([-3.4, 0, 13.6], [-3.4, 7.6, 13.6], 0.5, gold), rod([3.4, 0, 13.6], [3.4, 7.6, 13.6], 0.5, gold));
    hall.position.set(0, 27, -8); g.add(hall);
    const stair = []; for (let k = 0; k < 7; k++) { const t = 27 - (k + 1) * 0.8; stair.push([BOX, [0, t - 2, 14.7 + k * 1.4], [0, 0, 0], [10, 4, 1.4]]); }
    g.add(many(stair, stone, true));
    const banner = mat(0x3d6b3a, { double: true }), white = mat(0xefebe0);
    for (const s of [-1, 1]) { const y = hy(s * 7, 25); g.add(rod([s * 7, y, 25], [s * 7, y + 13, 25], 0.35, dark), mesh(new THREE.PlaneGeometry(4.6, 3.2), banner, { pos: [s * 7 + 2.5, y + 11, 25], edges: false }), mesh(new THREE.BoxGeometry(1.6, 1.2, 0.2), white, { pos: [s * 7 + 2.5, y + 11, 25.1], edges: false })); }
    return g;
  },
  // Helm's Deep: the Hornburg on its spur of rock out from the northern cliff, a high tower within its wall, a causeway up
  // to its gate; the Deeping Wall across the coomb to its southern cliff, broad enough for four to walk abreast behind
  // its parapet, the Deeping-stream coming out through a culvert under it; the Deep beyond, and in its back the
  // Glittering Caves (TT III.7, III.8). The keep's shape and the long ramp are after the films. Seen from the front, the
  // Hornburg is on the right.
  "helms-deep": () => {
    const g = new THREE.Group(), stone = mat(0xb7b09f, { flat: true }), wall = mat(0xaaa392, { flat: true }), rock = mat(0x8b8579, { flat: true });
    const dark = mat(0x262320), roof = mat(0x6c6f74, { flat: true });
    g.add(cliff([[-72, 18], [-54, 12], [-44, -6], [-40, -40], [-60, -62], [-80, -40]], 66, 21, rock), cliff([[72, 12], [58, 10], [46, -4], [42, -40], [60, -62], [80, -38]], 74, 23, rock));
    g.add(cliff([[-42, -42], [42, -42], [46, -64], [-46, -64]], 80, 27, rock));
    const cave = new THREE.Shape(); cave.moveTo(-4.5, 0); cave.lineTo(-4.5, 6.5); cave.absarc(0, 6.5, 4.5, Math.PI, 0, true); cave.lineTo(4.5, 0); cave.lineTo(-4.5, 0);
    g.add(mesh(new THREE.ExtrudeGeometry(cave, { depth: 0.8, bevelEnabled: false }), dark, { pos: [0, 0, -38.5], edges: false }));
    g.add(cliff([[14, 12], [26, 18], [42, 10], [46, -10], [40, -26], [20, -24], [12, -8]], 26, 25, rock));
    const hb = new THREE.Group();
    hb.add(arcWall(15, 0, Math.PI * 2, 0, 9, 2.2, wall, 3));
    hb.add(mesh(new THREE.BoxGeometry(16, 13, 12), stone, { pos: [-1, 6.5, 0] }), mesh(roofGeo(17, 13, 4), roof, { pos: [-1, 13, 0] }));
    hb.add(tower(5.6, 40, stone, { pos: [5, 0, -5] }));
    hb.add(mesh(new THREE.BoxGeometry(4, 6, 1), dark, { pos: [Math.sin(-0.6) * 15.6, 3, Math.cos(-0.6) * 15.6], rot: [0, -0.6, 0], edges: false }));
    hb.position.set(28, 20, -4); g.add(hb);
    g.add(beam([6, 1, 42], [17, 20, 11], 6, 3, stone));
    // the Deeping Wall and its culvert, the stream coming out under it
    const A = [13, 2], B = [-46, -8], d = [B[0] - A[0], B[1] - A[1]], L = Math.hypot(...d), u = [d[0] / L, d[1] / L], nrm = [-u[1], u[0]], ang = Math.atan2(-u[1], u[0]);
    g.add(beam([A[0], 8, A[1]], [B[0], 8, B[1]], 7, 16, wall));
    const mer = []; for (let s = 2; s < L - 1; s += 3.2) mer.push([BOX, [A[0] + u[0] * s + nrm[0] * 2.8, 16.9, A[1] + u[1] * s + nrm[1] * 2.8], [0, ang, 0], [1.8, 1.8, 1.4]]);
    g.add(many(mer, wall));
    const cx = A[0] + u[0] * L * 0.45, cz = A[1] + u[1] * L * 0.45;
    g.add(mesh(new THREE.BoxGeometry(5, 6, 7.6), dark, { pos: [cx, 3, cz], rot: [0, ang, 0], edges: false }), beam([cx, 0.3, cz], [cx - 6, 0.3, 50], 4, 0.6, mat(0x7d98a6, { rough: 0.4 }), { edges: false }));
    return g;
  },
  // Bree: some hundred houses of stone on the hill's side with windows looking west (+z), a deep dike and a thick hedge in
  // more than half a circle from the hill and back to it, the Road crossing it to a great gate, and another gate in the
  // south (+x) where it runs out; the Prancing Pony on the Road, two wings running back into the hill about a courtyard
  // under a wide arch, its sign a fat white pony reared up (FotR I.9). The gatehouse and the timbers are after the films.
  bree: () => {
    const g = new THREE.Group(), stone = mat(0xb6ad9b, { flat: true }), cream = mat(0xdcd1b6), thatch = mat(0x8f6f3e, { flat: true }), slate = mat(0x66676c, { flat: true });
    const wood = mat(0x6a4a30), dark = mat(0x2b2420), road = mat(0xa8977a);
    const hy = (x, z) => 36 * Math.sqrt(Math.max(0, 1 - (x / 54) ** 2 - ((z + 36) / 32) ** 2));
    g.add(mesh(new THREE.SphereGeometry(54, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x7d8a52), { pos: [0, 0, -36], scale: [1, 36 / 54, 32 / 54], edges: false }));
    const hs = [];
    for (const [x, z] of [[-30, -10], [-16, -14], [-2, -12], [14, -14], [28, -10], [-24, -22], [-8, -24], [8, -23], [22, -21], [-14, -32], [2, -33], [16, -31]]) hs.push([x, hy(x, z) - 0.8, z, 9, 7, 5.5, 4.4, 0]);
    for (const [x, z, t] of [[-24, 4, 0.2], [26, 2, -0.3], [-34, 14, 0.5], [34, 14, -0.6], [20, 24, -0.2], [-18, 26, 0.3]]) hs.push([x, 0, z, 9, 7, 6, 4.4, t]);
    g.add(town(hs, stone, thatch));
    const inn = new THREE.Group();
    inn.add(mesh(new THREE.BoxGeometry(28, 13, 9), cream, { pos: [0, 6.5, 0] }), mesh(roofGeo(29, 10.4, 6), slate, { pos: [0, 13, 0] }));
    for (const x of [-10, 10]) inn.add(mesh(new THREE.BoxGeometry(8, 13, 16), cream, { pos: [x, 6.5, -12] }), mesh(roofGeo(17, 9.4, 5), slate, { pos: [x, 13, -12], rot: [0, Math.PI / 2, 0] }));
    const timbers = [[BOX, [0, 3.5, 4.6], [0, 0, 0], [6, 7, 0.4]]];
    for (const y of [4.6, 9]) timbers.push([BOX, [0, y, 4.6], [0, 0, 0], [28.2, 0.6, 0.3]]);
    for (const x of [-13.6, -8, -3.4, 3.4, 8, 13.6]) timbers.push([BOX, [x, 6.5, 4.6], [0, 0, 0], [0.6, 13, 0.3]]);
    inn.add(many(timbers, dark));
    inn.add(rod([-9, 4, 6.4], [-9, 12, 6.4], 0.4, wood), mesh(new THREE.BoxGeometry(4.6, 3.2, 0.4), mat(0x3c4a3a), { pos: [-9, 13, 6.4] }), mesh(new THREE.BoxGeometry(2, 1.8, 0.3), mat(0xf2efe6), { pos: [-9, 13, 6.7], rot: [0, 0, 0.5], edges: false }));
    inn.position.set(2, 0, 12); g.add(inn);
    const way = [[-12, 64], [-7, 40], [-4, 22], [16, 19], [46, 10], [70, 6]];
    for (let i = 0; i < way.length - 1; i++) g.add(beam([way[i][0], 0.2, way[i][1]], [way[i + 1][0], 0.2, way[i + 1][1]], 6, 0.4, road, { edges: false }));
    const hedges = [], dikes = [];
    for (const [a, b] of [[-0.47, 0.25], [0.41, 1.64], [1.8, 3.61]]) {
      hedges.push([new THREE.TorusGeometry(46, 2.6, 6, Math.round((b - a) * 16), b - a), [0, 1.6, -6], [Math.PI / 2, 0, a]]);
      dikes.push([new THREE.TorusGeometry(50, 1.8, 4, Math.round((b - a) * 16), b - a), [0, 0.1, -6], [Math.PI / 2, 0, a], [1, 1, 0.25]]);
    }
    g.add(many(hedges, mat(0x3f5a32, { flat: true })), many(dikes, mat(0x5e5038)));
    const gate = (t, big) => {
      const q = new THREE.Group(), hp = big ? 12 : 7, parts = [[BOX, [-4.4, hp / 2, 0], [0, 0, 0], [1.8, hp, 1.8]], [BOX, [4.4, hp / 2, 0], [0, 0, 0], [1.8, hp, 1.8]]];
      if (big) parts.push([BOX, [0, 12.4, 0], [0, 0, 0], [11, 1.4, 2.2]], [BOX, [0, 4.6, 0], [0, 0, 0], [7, 8.6, 0.8]]); else parts.push([BOX, [0, 3, 0], [0, 0, 0], [7, 0.8, 0.6]]);
      q.add(many(parts, wood, true)); if (big) q.add(mesh(roofGeo(12.4, 4.4, 2.6), thatch, { pos: [0, 13.1, 0] }));
      q.position.set(Math.cos(t) * 46, 0, -6 + Math.sin(t) * 46); q.rotation.y = -t - Math.PI / 2; return q;
    };
    g.add(gate(1.72, true), gate(0.33, false));
    return g;
  },
  // the Grey Havens: in the long firth of Lune, the gates where Círdan came out to meet them, and the white ship lying at
  // the quay (RotK VI.9). The arcade along the quay, the halls with curved roofs, the slender tower and the ship's swan
  // neck are after the films. The water is at +z, the sea at +x, the land and the gates at -z.
  "grey-havens": () => {
    const g = new THREE.Group(), stone = mat(0xa3a29c, { flat: true }), dark = mat(0x8a8984, { flat: true }), roof = mat(0x6d7178, { flat: true });
    const white = mat(0xf4f1e8, { rough: 0.6 }), sail = mat(0xf1ede2, { double: true, rough: 0.9 }), gold = mat(GOLD, { metal: 0.6, rough: 0.35 }), wood = mat(0x8a6a48);
    // the quay along the shore, steps down to the water at each end, and posts to moor to
    g.add(mesh(new THREE.BoxGeometry(92, 5, 16), stone, { pos: [0, 2.5, -8] }));
    const steps = [];
    for (const x of [-40, 40]) for (let k = 0; k < 3; k++) steps.push([BOX, [x, (4 - k * 1.3) / 2, 1.1 + k * 2.2], [0, 0, 0], [8, 4 - k * 1.3, 2.2]]);
    for (const x of [-20, -2, 16]) steps.push([new THREE.CylinderGeometry(0.9, 1.1, 2.6, 8), [x, 6.3, -1.6]]);
    g.add(many(steps, dark));
    // the arcade along the quay, the halls behind it, the tower, and the wall on the land side with its gates
    const arc = [];
    for (let x = -36; x <= 36; x += 6) arc.push([new THREE.CylinderGeometry(0.9, 1, 11, 8), [x, 10.5, -14]]);
    for (let x = -33; x <= 33; x += 6) arc.push([new THREE.TorusGeometry(3, 0.7, 4, 10, Math.PI), [x, 13, -14]]);
    arc.push([BOX, [0, 16.8, -14], [0, 0, 0], [76, 1.6, 2]]);
    g.add(many(arc, stone, true));
    g.add(mesh(new THREE.BoxGeometry(60, 14, 10), stone, { pos: [-2, 7, -22] }), mesh(elfRoof(62, 10, 8), roof, { pos: [-2, 14, -22] }));
    g.add(mesh(new THREE.CylinderGeometry(3.4, 4, 36, 12), stone, { pos: [-30, 23, -30] }), mesh(spire(4.6, 14, 12), roof, { pos: [-30, 41, -30] }));
    g.add(mesh(new THREE.BoxGeometry(80, 11, 5), stone, { pos: [-2, 5.5, -38] }));
    const mer = []; for (let i = 0; i < 14; i++) if (i < 5 || i > 8) mer.push([BOX, [-41 + i * 6, 12.2, -38], [0, 0, 0], [3, 2.4, 5.4]]);
    g.add(many(mer, stone));
    const gateArch = new THREE.Shape(); gateArch.moveTo(-4.5, 0); gateArch.lineTo(-4.5, 6.5); gateArch.absarc(0, 6.5, 4.5, Math.PI, 0, true); gateArch.lineTo(4.5, 0); gateArch.lineTo(-4.5, 0);
    g.add(mesh(new THREE.ExtrudeGeometry(gateArch, { depth: 0.8, bevelEnabled: false }), mat(0x3b3a38), { pos: [-2, 0, -41.3], edges: false }));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(5, 18, 7), stone, { pos: [-2 + sx * 8, 9, -38] }), mesh(spire(4.4, 10, 4), roof, { pos: [-2 + sx * 8, 18, -38], rot: [0, Math.PI / 4, 0] }));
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
  // Weathertop: a bare hill, a path winding up to its flat top, and there a wide ring of ancient stonework, crumbling or
  // covered with grass, with a cairn in the midst and a flat stone on it (FotR I.11). The broken arches and pillars of
  // Amon Sûl's tower are after the films.
  weathertop: () => {
    const g = new THREE.Group(), stone = mat(0xaaa494, { flat: true });
    g.add(mesh(hillGeo(16, 46, 50, 0), mat(0x8a8660, { flat: true }), { edges: false }));
    for (const [x, z, s] of [[-30, 22, 14], [34, -10, 12], [-12, -34, 12]]) g.add(lump(s, s * 0.8, s, x, mat(0x8b867a, { flat: true }), [x, 0, z]));
    const path = [];
    for (let i = 0; i < 16; i++) {
      const p = (k) => { const t = k / 16, r = 46 - 30 * t + 0.6, a = 0.4 + 1.6 * Math.PI * t; return [Math.sin(a) * r, 50 * t + 0.3, Math.cos(a) * r]; };
      g.add(beam(p(i), p(i + 1), 2.4, 0.6, mat(0xa39a7c), { edges: false }));
    }
    const ring = [];
    for (let i = 0; i < 22; i++) { if (i % 7 === 3) continue; const a = (i / 22) * Math.PI * 2, h = 2 + ((i * 37) % 9); ring.push([BOX, [Math.sin(a) * 13, 50 + h / 2, Math.cos(a) * 13], [0, a, 0], [4.2, h, 2.4]]); }
    for (const a of [2.2, 4.4]) {
      for (const s of [-1, 1]) ring.push([BOX, [Math.sin(a + s * 0.2) * 13.4, 56, Math.cos(a + s * 0.2) * 13.4], [0, a, 0], [2, 12, 2]]);
      ring.push([BOX, [Math.sin(a) * 13.4, 62.6, Math.cos(a) * 13.4], [0, a, 0], [7.6, 1.6, 2]]);
    }
    for (const [a, h] of [[0.6, 7], [1.5, 4], [3.3, 9], [5.4, 5]]) ring.push([new THREE.CylinderGeometry(1.1, 1.2, h, 8), [Math.sin(a) * 7, 50 + h / 2, Math.cos(a) * 7]]);
    g.add(many(ring, stone, true), lump(7, 4, 7, 9, stone, [0, 50, 0]), mesh(new THREE.BoxGeometry(3.4, 0.6, 2.4), stone, { pos: [0, 54, 0] }));
    return g;
  },
  // Caras Galadhon: a hill of mallorn-trees, the mightiest in the midst, within a green wall and a deep fosse, its gate on
  // the south-west reached by a white bridge; their bark silver-grey, their leaves gold, and on their high flets many
  // lamps, the topmost the house of Celeborn and Galadriel, up which white stairs climb (FotR II.6, II.7). The flets
  // about the trunks and the stairs winding round them are after the films.
  "caras-galadhon": () => {
    const g = new THREE.Group(), white = mat(0xf2efe6), G = -Math.PI / 4;
    g.add(arcWall(47, G + 0.12, Math.PI * 2 - 0.24, -0.6, 1.2, 7, mat(0x3a4734)), arcWall(42, G + 0.12, Math.PI * 2 - 0.24, 0, 7, 4, mat(0x6f8a4a)));
    g.add(beam([Math.sin(G) * 54, 1, Math.cos(G) * 54], [Math.sin(G) * 39, 1.6, Math.cos(G) * 39], 4, 1, white));
    g.add(mesh(new THREE.SphereGeometry(40, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x7f9a52), { scale: [1, 0.25, 1], edges: false }));
    const trunks = [], flets = [], crowns = [], crowns2 = [], lamps = [], stairs = [];
    const mallorn = (x, z, h, r, fl) => {
      const y0 = 10 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 1600)) - 1;
      trunks.push([new THREE.CylinderGeometry(r * 0.6, r, h * 0.78, 10), [x, y0 + h * 0.39, z]]);
      for (const f of fl) {
        flets.push([new THREE.CylinderGeometry(r * 2.6, r * 2.6, 0.7, 14), [x, y0 + h * f, z]]);
        for (let k = 0; k < 4; k++) { const a = k * 1.57 + f * 5; lamps.push([new THREE.SphereGeometry(0.7, 6, 4), [x + Math.sin(a) * r * 2.4, y0 + h * f + 1, z + Math.cos(a) * r * 2.4]]); }
      }
      for (let k = 0; k < 18; k++) { const a = k * 0.6, y = y0 + 1 + (k * (h * fl[0] - 1)) / 18; stairs.push([BOX, [x + Math.sin(a) * (r * 1.2 + 1), y, z + Math.cos(a) * (r * 1.2 + 1)], [0, a, 0], [2.2, 0.4, 1]]); }
      for (const [dx, dy, dz, s, two] of [[0, 0.86, 0, 0.46, 0], [0.22, 0.78, 0.1, 0.32, 1], [-0.2, 0.8, -0.08, 0.34, 1], [0.06, 0.95, -0.16, 0.3, 0], [-0.1, 0.74, 0.2, 0.3, 0]])
        (two ? crowns2 : crowns).push([new THREE.SphereGeometry(h * s * 0.5, 10, 7), [x + dx * h, y0 + dy * h, z + dz * h], [0, 0, 0], [1, 0.62, 1]]);
    };
    mallorn(0, -2, 100, 5.4, [0.36, 0.52, 0.64]);
    for (const [x, z, h] of [[-24, 10, 62], [22, 14, 66], [-18, -22, 58], [24, -16, 60], [2, 28, 54], [-30, -4, 52], [30, 2, 54]]) mallorn(x, z, h, 3, [0.42, 0.62]);
    g.add(many(trunks, mat(0xd2d1c8), true), many(flets, white, true), many(stairs, white), many(crowns, mat(0xd4ab48, { flat: true })), many(crowns2, mat(0xc4962f, { flat: true })), many(lamps, mat(0xe8f0ff, { glow: 0xc8dcff })));
    g.add(mesh(new THREE.BoxGeometry(10, 5, 8), white, { pos: [0, 66, -2] }), mesh(elfRoof(11, 8, 3.4), mat(0xe6e0d0), { pos: [0, 68.5, -2] }));
    return g;
  },
  // the Argonath: on great pedestals founded in the deep waters, two kings of stone, with blurred eyes and crannied brows
  // frowning upon the North; the left hand of each raised palm outward in warning, an axe in each right hand, on each
  // head a crumbling helm and crown; beyond them the chasm, sheer cliffs on either side (FotR II.9). The cloaks, the robes'
  // folds and the pedestals' cornices are after the films. The front (+z) is north, so each king's left is at +x.
  argonath: () => {
    const g = new THREE.Group(), stone = mat(0x9d978b, { flat: true }), worn = mat(0x8c8679, { flat: true }), rock = mat(0x928c80, { flat: true }), cloak = mat(0x938d81, { flat: true, double: true });
    const body = (y) => [[7.4, 0], [7.8, 2], [6.6, 12], [5.5, 24], [6.6, 33], [7.6, 39], [6.2, 43], [2.4, 45]].map(([r, h]) => new THREE.Vector2(r, h + y));
    for (const sx of [-1, 1]) {
      const k = new THREE.Group();
      // the pedestal, rising out of the water, its cornice, and a plinth
      const ped = new THREE.CylinderGeometry(9.5, 11.5, 26, 6); ped.rotateY(Math.PI / 6);
      const cor = new THREE.CylinderGeometry(11.4, 10, 2, 6); cor.rotateY(Math.PI / 6);
      k.add(mesh(ped, worn, { pos: [0, 9, 0] }), mesh(cor, stone, { pos: [0, 21.5, 0] }), mesh(new THREE.BoxGeometry(17, 3, 14), stone, { pos: [0, 23.5, 0] }));
      // the king: a long robe to the feet with its folds, a cloak from the shoulders, a frowning head under its helm and crown
      k.add(mesh(new THREE.LatheGeometry(body(25), 10), stone, { scale: [1, 1, 0.72] }));
      k.add(mesh(new THREE.CylinderGeometry(8.6, 9.8, 39, 12, 1, true, Math.PI - 1.25, 2.5), cloak, { pos: [0, 45, -0.6], scale: [1, 1, 0.74] }));
      k.add(many([-3.4, -1.2, 1.2, 3.4].map((x) => [BOX, [x, 37, 4.3], [0, 0, 0], [0.6, 22, 0.6]]), worn));
      for (const s2 of [-1, 1]) k.add(mesh(new THREE.SphereGeometry(3.4, 8, 6), stone, { pos: [s2 * 7.2, 64.5, 0], edges: false }));
      k.add(mesh(new THREE.CylinderGeometry(5.9, 5.9, 1.8, 10), worn, { pos: [0, 49.5, 0], scale: [1, 1, 0.74], edges: false }));
      k.add(mesh(new THREE.SphereGeometry(3.6, 10, 8), stone, { pos: [0, 74, 0.3], scale: [0.92, 1.12, 1], edges: false }));
      k.add(mesh(new THREE.BoxGeometry(6.4, 1.1, 1.6), worn, { pos: [0, 74.6, 3.7], rot: [0.25, 0, 0], edges: false }));
      k.add(mesh(new THREE.CylinderGeometry(4.1, 4.3, 4.2, 10), worn, { pos: [0, 77.4, 0] }));
      for (const s2 of [-1, 1]) k.add(mesh(new THREE.BoxGeometry(1, 4.4, 3.4), worn, { pos: [s2 * 3.9, 74.4, 0.6], edges: false }));
      k.add(mesh(new THREE.CylinderGeometry(1.4, 4.1, 4.6, 10), worn, { pos: [0.4, 81.6, 0], rot: [0.08, 0, -0.12] }));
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
  // the Black Gate: the Morannon, a rampart of stone across the mouth of the pass from cliff to cliff, a single gate of
  // iron in it, sentinels on its battlement, and on the hills on either side the Towers of the Teeth, tall and strong,
  // the hills bored with caves (TT IV.3). The spikes, the buttresses and the gate's two great leaves are after the films.
  "black-gate": () => {
    const g = new THREE.Group(), dark = mat(0x3a3834, { flat: true }), iron = mat(0x25242a, { metal: 0.5, rough: 0.45, flat: true }), rock = mat(0x4b4641, { flat: true });
    const fire = mat(0x4a1606, { glow: 0xd8541a }), cave = mat(0x120f0d);
    for (const sx of [-1, 1]) {
      g.add(cliff([[34, 14], [48, 22], [66, 12], [72, -16], [56, -32], [38, -18]].map(([x, z]) => [sx * x, z]), sx > 0 ? 54 : 58, 41 + sx, rock));
      g.add(mesh(new THREE.CylinderGeometry(4.6, 7.4, 46, 6), dark, { pos: [sx * 46, 53, -4] }));
      const tops = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; tops.push([new THREE.ConeGeometry(1.2, 7, 4), [sx * 46 + Math.sin(a) * 4, 79, -4 + Math.cos(a) * 4], [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3]]); }
      g.add(many(tops, iron), many([[BOX, [sx * 46 - sx * 1.2, 64, 1.2], [0, -sx * 0.5, 0], [1.4, 2.6, 0.5]], [BOX, [sx * 46 - sx * 1.6, 70, 0.6], [0, -sx * 0.5, 0], [1.2, 2.2, 0.5]]], fire));
      g.add(many([[new THREE.SphereGeometry(2.6, 8, 6), [sx * 47, 10, 24], [0, 0, 0], [1.6, 1, 0.5]], [new THREE.SphereGeometry(2.2, 8, 6), [sx * 60, 18, 16], [0, -sx * 0.6, 0], [1.6, 1, 0.5]]], cave));
    }
    g.add(mesh(new THREE.BoxGeometry(70, 34, 12), dark, { pos: [0, 17, 0] }));
    const parts = [], spikes = [];
    for (const x of [-28, -19, 19, 28]) parts.push([BOX, [x, 16, 7.5], [0, 0, 0], [5, 32, 5]]);
    for (const s of [-1, 1]) parts.push([BOX, [s * 11, 19, 7.4], [0, 0, 0], [3, 38, 3]]);
    for (let x = -34; x <= 34; x += 3) spikes.push([new THREE.ConeGeometry(0.8, 4.4, 4), [x, 35.8, 5.2], [0.35, 0, 0]], [new THREE.ConeGeometry(0.8, 3.4, 4), [x + 1.5, 35.4, -5.2], [-0.3, 0, 0]]);
    g.add(many(parts, dark, true), many(spikes, iron));
    // the gate: two leaves of iron, studded, with spikes along their tops
    const leaves = [], studs = [];
    for (const s of [-1, 1]) {
      leaves.push([BOX, [s * 4.85, 13, 6.6], [0, 0, 0], [9.4, 26, 1.6]]);
      for (let y = 3; y < 25; y += 3.5) for (const dx of [1.6, 4.8, 8]) studs.push([new THREE.SphereGeometry(0.45, 6, 4), [s * dx, y, 7.5]]);
      for (let dx = 1; dx < 9.5; dx += 2) studs.push([new THREE.ConeGeometry(0.6, 4.2, 4), [s * dx, 28.1, 6.6]]);
    }
    g.add(many(leaves, iron, true), many(studs, iron));
    return g;
  },
  // Dol Guldur: a fortress on a bare stony height in a forest of dark fir in the south of Mirkwood (FotR II.6; The Hobbit,
  // ch. 7). Its ruinous walls and broken arches, the thorn-like spikes curving up from them and the tower's claw of a
  // crown are after the films; the dead trees ours.
  "dol-guldur": () => {
    const g = new THREE.Group(), dark = mat(0x2c2a2f, { flat: true }), iron = mat(0x3a3840, { metal: 0.4, rough: 0.5, flat: true });
    g.add(mesh(hillGeo(27, 46, 30, 2), mat(0x58524a, { flat: true }), { edges: false }));
    const walls = [];
    for (let i = 0; i < 20; i++) { if (i % 5 === 2) continue; const a = (i / 20) * Math.PI * 2, h = 4 + ((i * 53) % 9); walls.push([BOX, [Math.sin(a) * 22, 30 + h / 2, Math.cos(a) * 22], [0, a, 0], [6.4, h, 2.4]]); }
    for (const a of [0.3, 2.6, 4.2]) {
      for (const s of [-1, 1]) walls.push([BOX, [Math.sin(a + s * 0.16) * 22.4, 37, Math.cos(a + s * 0.16) * 22.4], [0, a, 0], [2, 14, 2]]);
      walls.push([new THREE.TorusGeometry(3.5, 0.9, 4, 8, Math.PI), [Math.sin(a) * 22.4, 44, Math.cos(a) * 22.4], [0, a, 0]]);
    }
    g.add(many(walls, dark, true));
    g.add(mesh(new THREE.CylinderGeometry(6.4, 9, 36, 7), dark, { pos: [0, 48, -2] }));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); g.add(tube([[s * 6, 64, -2 + c * 6], [s * 10, 74, -2 + c * 10], [s * 8, 82, -2 + c * 8], [s * 4.5, 86, -2 + c * 4.5]], 1.8, 0.2, iron)); }
    for (let i = 0; i < 10; i++) { const a = 0.3 + (i / 10) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); g.add(tube([[s * 22, 32, c * 22], [s * 24, 44, c * 24], [s * 20, 54, c * 20], [s * 15, 58, c * 15]], 1.5, 0.15, iron)); }
    for (const [x, z] of [[-14, 8], [14, 6], [0, 16]]) g.add(tower(3.2, 16, dark, { pos: [x, 30, z], sides: 6, cone: 7, coneMat: iron }));
    const fir = mat(0x26331f, { flat: true }), bark = mat(0x3a2e24), dead = mat(0x5e554c);
    for (const [x, z, h] of [[-44, 18, 22], [-36, 32, 20], [40, 24, 22], [30, 36, 18], [-46, -8, 24], [46, -6, 22], [-20, 42, 18], [14, 44, 20]]) g.add(tree(h, bark, fir, { pos: [x, 0, z], fir: true }));
    for (const [x, z, h] of [[-30, 38, 14], [36, 34, 12], [-48, 6, 13], [48, 10, 12]]) g.add(deadTree(x, z, h, dead));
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
  // ---- the earlier ages' places ----
  // Angband: Morgoth's fortress under the Iron Mountains, and over its gates the three peaks of Thangorodrim that he
  // piled up, wreathed in dark smoke (The Silmarillion, ch. 9 and ch. 18). The wall and towers about its gate are ours,
  // after the Black Gate of the films.
  angband: () => {
    const g = new THREE.Group(), rock = mat(0x34302d, { flat: true }), ash = mat(0x4a443e, { flat: true }), iron = mat(0x25242a, { metal: 0.5, rough: 0.45, flat: true });
    const smoke = mat(0x57524e, { flat: true }), fire = mat(0x5a1a06, { glow: 0xe0601c });
    g.add(lump(150, 34, 44, 4, ash, [0, 0, -44]));
    for (const [x, z, r, h, s] of [[0, -16, 30, 96, 1], [-31, -8, 22, 68, 2], [31, -10, 21, 62, 3]]) g.add(mesh(hillGeo(1.6, r, h, s), rock, { edges: false, pos: [x, 0, z] }));
    g.add(many([[0, 100, -16, 7], [5, 106, -18, 9], [-3, 112, -15, 10], [-31, 71, -8, 5], [-28, 77, -10, 6], [31, 65, -10, 5], [34, 70, -12, 6]].map(([x, y, z, r]) => [new THREE.SphereGeometry(r, 8, 6), [x, y, z]]), smoke));
    g.add(mesh(new THREE.BoxGeometry(52, 22, 10), iron, { pos: [0, 11, 12] }));
    g.add(mesh(new THREE.ExtrudeGeometry(archShape(6, 11), { depth: 0.6, bevelEnabled: false }), fire, { pos: [0, 0, 16.9], edges: false }));
    for (const s of [-1, 1]) g.add(tower(5, 36, iron, { pos: [s * 22, 0, 13], sides: 6, cone: 9 }));
    const spikes = []; for (let x = -24; x <= 24; x += 3) spikes.push([new THREE.ConeGeometry(0.8, 4, 4), [x, 24, 15], [0.3, 0, 0]]);
    g.add(many(spikes, iron));
    return g;
  },
  // Gondolin: the hidden city on Amon Gwareth, a hill of hard stone in the plain of Tumladen ringed by the Encircling
  // Mountains, its walls and houses white, the King's tower high above, and in his court the images of the Two Trees
  // (The Silmarillion, ch. 15 and ch. 23). The towers on its wall and the stair up to its gate are ours.
  gondolin: () => {
    const g = new THREE.Group(), white = mat(0xf1eee6), wall = mat(0xe4e0d4), roof = mat(0x9aa4ae, { flat: true }), rock = mat(0x8f8c86, { flat: true });
    g.add(cliff([[-62, 8], [-46, 4], [-40, -26], [-24, -40], [24, -40], [40, -26], [46, 4], [62, 8], [74, -50], [-74, -50]], 58, 31, rock));
    g.add(mesh(hillGeo(30, 40, 24, 5), rock, { edges: false }));
    g.add(arcWall(29, 0.12, Math.PI * 2 - 0.24, 24, 7, 2.2, wall, 3));
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; g.add(tower(2.4, 12, wall, { pos: [Math.sin(a) * 29, 24, Math.cos(a) * 29], sides: 10, merlons: 6 })); }
    const hs = []; let n = 0;
    for (const [r, k] of [[23, 20], [16, 14], [9, 8]]) for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2 + 0.2; if (a < 0.3 || a > Math.PI * 2 - 0.3) continue; hs.push([Math.sin(a) * r, 24, Math.cos(a) * r, 4.4, 3.6, 3.4 + (n++ % 3) * 1.4, 2.4, a]); }
    g.add(town(hs, white, roof));
    g.add(mesh(new THREE.CylinderGeometry(3.6, 4.4, 56, 12), white, { pos: [0, 52, -2] }), mesh(new THREE.CylinderGeometry(5, 5, 1.2, 12), wall, { pos: [0, 74, -2], edges: false }), mesh(spire(4.2, 18, 12), roof, { pos: [0, 80, -2] }));
    g.add(tree(9, mat(0xc9c4b8), mat(0xe8c050, { glow: 0x3a2a00 }), { pos: [-6, 24, 6] }), tree(9, mat(0xc9c4b8), mat(0xe4e8ee, { glow: 0x202428 }), { pos: [6, 24, 6] }));
    g.add(beam([0, 0.6, 48], [0, 24.4, 30], 5, 1.4, white));
    for (const s of [-1, 1]) g.add(tower(2.6, 15, wall, { pos: [s * 4.6, 24, 29.6], sides: 10, merlons: 6 }));
    return g;
  },
  // Nargothrond: Finrod's halls delved under the High Faroth, their doors on the Narog's bank, and before them the great
  // bridge that Túrin had built, which let in its ruin (The Silmarillion, ch. 13 and ch. 21). The carved front with its
  // pillars is ours, after the Elvenking's doors of the films. Its front (+z) is the river's side.
  nargothrond: () => {
    const g = new THREE.Group(), rock = mat(0x8a8477, { flat: true }), stone = mat(0xd6cfbd), dark = mat(0x26221e), water = mat(0x7d98a6, { rough: 0.4 });
    g.add(cliff([[-64, 4], [-30, 0], [30, 0], [64, 4], [70, -40], [-70, -40]], 54, 13, rock));
    g.add(mesh(new THREE.BoxGeometry(40, 30, 3), stone, { pos: [0, 15, 1.6] }));
    const ped = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-20, 0), new THREE.Vector2(20, 0), new THREE.Vector2(0, 7)]), { depth: 3.4, bevelEnabled: false });
    g.add(many([...[-15, -9, 9, 15].map((x) => [new THREE.CylinderGeometry(1.4, 1.6, 24, 10), [x, 14, 5]]), [BOX, [0, 27.5, 5], [0, 0, 0], [38, 3, 3.4]], [ped, [0, 29, 3.3]]], stone, true));
    g.add(mesh(new THREE.ExtrudeGeometry(archShape(4.5, 9), { depth: 0.6, bevelEnabled: false }), dark, { pos: [0, 2, 3.2], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(44, 2, 14), stone, { pos: [0, 1, 10] }));
    g.add(beam([-72, 0.3, 26], [72, 0.3, 24], 12, 0.6, water, { edges: false }), beam([0, 2.2, 16], [0, 2.2, 38], 6, 1.6, stone));
    const fir = mat(0x3f5a3a, { flat: true }), bark = mat(0x5a4632);
    for (const [x, z, h] of [[-40, -14, 18], [-20, -24, 22], [12, -20, 20], [36, -12, 18], [52, -26, 20]]) g.add(tree(h, bark, fir, { pos: [x, 50, z], fir: true }));
    return g;
  },
  // Menegroth: the Thousand Caves of Thingol and Melian, hewn in a hill on the Esgalduin in the forest of Neldoreth, its
  // gates reached only by a bridge of stone over the river, its pillars carved in the likeness of the beeches of Oromë
  // (The Silmarillion, ch. 10). The gate's front is ours.
  menegroth: () => {
    const g = new THREE.Group(), grass = mat(0x6f8a48), stone = mat(0xcfc8b4), dark = mat(0x26221e), water = mat(0x7d98a6, { rough: 0.4 });
    const bark = mat(0x8e8a80), leaf = mat(0x6f8f3e, { flat: true }), leaf2 = mat(0x88a048, { flat: true });
    g.add(mesh(new THREE.SphereGeometry(46, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2), grass, { pos: [0, 0, -14], scale: [1, 0.62, 0.8], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(34, 22, 6), stone, { pos: [0, 11, 18] }), mesh(new THREE.ExtrudeGeometry(archShape(5, 10), { depth: 0.6, bevelEnabled: false }), dark, { pos: [0, 0, 21], edges: false }));
    const cols = [];
    for (const x of [-14, -9, 9, 14]) cols.push([new THREE.CylinderGeometry(1.1, 1.6, 20, 9), [x, 10, 21.6]], [new THREE.SphereGeometry(2.6, 8, 6), [x, 21, 21.6], [0, 0, 0], [1, 0.55, 1]]);
    g.add(many(cols, bark, true), mesh(new THREE.BoxGeometry(36, 2, 3), stone, { pos: [0, 23, 20] }));
    g.add(beam([-72, 0.3, 36], [72, 0.3, 40], 12, 0.6, water, { edges: false }), beam([0, 2.4, 22], [0, 2.4, 52], 6, 1.6, stone));
    for (const [x, z, h, l] of [[-30, 6, 26, leaf], [30, 4, 28, leaf2], [-14, -16, 24, leaf2], [16, -20, 26, leaf], [-44, -12, 22, leaf], [44, -14, 24, leaf2], [0, -30, 22, leaf]]) g.add(tree(h, bark, l, { pos: [x, Math.max(0, 28.5 * Math.sqrt(Math.max(0, 1 - (x / 46) ** 2 - ((z + 14) / 36.8) ** 2))) - 1, z] }));
    return g;
  },
  // Tol Sirion: the isle in the river in the Pass of Sirion, and on it Finrod's watch-tower Minas Tirith, later Sauron's
  // Tol-in-Gaurhoth, the Isle of Werewolves (The Silmarillion, ch. 13 and ch. 19). The tower's form is ours. The river
  // runs along the model from front to back, its front (+z) north.
  "tol-sirion": () => {
    const g = new THREE.Group(), stone = mat(0xbfb8a6, { flat: true }), rock = mat(0x8a857a, { flat: true }), roof = mat(0x5e6670, { flat: true });
    g.add(beam([0, 0.3, -62], [0, 0.3, 62], 46, 0.6, mat(0x7d98a6, { rough: 0.4 }), { edges: false }));
    for (const s of [-1, 1]) g.add(lump(26, 16, 120, 5 + s, rock, [s * 38, 0, 0]));
    g.add(lump(30, 10, 62, 7, rock, [0, 0, 0]), mesh(hillGeo(10, 14, 9, 3), mat(0x7f9050, { flat: true }), { scale: [1, 1, 2.2], edges: false }));
    g.add(arcWall(11, 0, Math.PI * 2, 9, 5, 1.6, stone, 3));
    g.add(tower(5.6, 66, stone, { pos: [0, 9, -2], sides: 12, cone: 14, coneMat: roof }));
    g.add(mesh(new THREE.CylinderGeometry(7, 6, 3, 12), stone, { pos: [0, 70, -2], edges: false }));
    const fir = mat(0x3f5a3a, { flat: true }), bark = mat(0x5a4632);
    for (const [x, z] of [[-6, 22], [5, 26], [-4, -24], [6, -20]]) g.add(tree(12, bark, fir, { pos: [x, 7, z], fir: true }));
    return g;
  },
  // a fortress on a bare hill: a ring wall with towers about a tall keep, for Maedhros's Himring (The Silmarillion,
  // ch. 14), Fingolfin's Eithel Sirion (ch. 13), the tower of Barad Nimras (ch. 20) and Elendil's watch-tower on Amon Sûl
  // (The Lord of the Rings, Book I, ch. 11). Its form is ours.
  "hill-tower": () => {
    const g = new THREE.Group(), stone = mat(0xb4ad9c, { flat: true });
    g.add(mesh(hillGeo(24, 46, 34, 4), mat(0x8a8660, { flat: true }), { edges: false }));
    g.add(arcWall(22, 0.14, Math.PI * 2 - 0.28, 34, 8, 2.4, stone, 3));
    for (let i = 0; i < 6; i++) { const a = 0.52 + (i / 6) * Math.PI * 2; g.add(tower(3, 13, stone, { pos: [Math.sin(a) * 22, 34, Math.cos(a) * 22], sides: 10, merlons: 6 })); }
    for (const s of [-1, 1]) g.add(tower(3.2, 15, stone, { pos: [Math.sin(s * 0.16) * 22, 34, Math.cos(s * 0.16) * 22], sides: 10, merlons: 6 }));
    g.add(tower(7, 46, stone, { pos: [0, 34, -3], sides: 12 }));
    for (let i = 0; i < 12; i++) {
      const p = (k) => { const t = k / 12, r = 46 - 22 * t + 0.6, a = 0.2 + 1.6 * Math.PI * t; return [Math.sin(a) * r, 34 * t + 0.3, Math.cos(a) * r]; };
      g.add(beam(p(i), p(i + 1), 2.6, 0.6, mat(0xa39a7c), { edges: false }));
    }
    return g;
  },
  // Armenelos: the city of the Kings of Númenor in Arandor, the King's house and its tower in the midst, and in the King's
  // court Nimloth the White Tree; in the last years Sauron's round temple on a hill in the city, its silver dome
  // blackened by smoke (The Silmarillion, Akallabêth; Unfinished Tales, 'A Description of Númenor'). The walls and the
  // houses are ours.
  armenelos: () => {
    const g = new THREE.Group(), stone = mat(0xe6e1d4), wall = mat(0xd8d2c2), roof = mat(0x5d6f86, { flat: true });
    g.add(arcWall(44, 0.12, Math.PI * 2 - 0.24, 0, 8, 2.6, wall, 3.4));
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; g.add(tower(3, 12, wall, { pos: [Math.sin(a) * 44, 0, Math.cos(a) * 44], sides: 10, merlons: 6 })); }
    const hs = []; let n = 0;
    for (const [r, k] of [[37, 30], [29, 22]]) for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2 + 0.1; if (a < 0.25 || a > Math.PI * 2 - 0.25) continue; const x = Math.sin(a) * r, z = Math.cos(a) * r; if (x > 4 && z > -6 && z < 22) continue; hs.push([x, 0, z, 5, 4, 4 + (n++ % 3) * 1.6, 2.8, a]); }
    g.add(town(hs, stone, roof));
    g.add(mesh(new THREE.BoxGeometry(20, 12, 12), stone, { pos: [-10, 6, -10] }), mesh(roofGeo(21, 13.4, 6), roof, { pos: [-10, 12, -10] }));
    g.add(mesh(new THREE.CylinderGeometry(3.4, 4.2, 66, 12), stone, { pos: [-10, 33, -18] }), mesh(new THREE.CylinderGeometry(4.8, 4.8, 1.2, 12), wall, { pos: [-10, 60, -18], edges: false }), mesh(spire(4, 16, 12), roof, { pos: [-10, 66, -18] }));
    g.add(tree(16, mat(0xe6e3da), mat(0xf2f4f0, { glow: 0x1a1c1c }), { pos: [-10, 0, 6] }));
    g.add(lump(30, 6, 26, 8, mat(0x9e9888, { flat: true }), [15, 0, 8]));
    const metal = mat(0x6e7178, { metal: 0.6, rough: 0.4 });
    g.add(mesh(new THREE.CylinderGeometry(12, 12.6, 14, 24), mat(0x8a857c, { flat: true }), { pos: [15, 11, 8] }), mesh(new THREE.SphereGeometry(12.6, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal, { pos: [15, 18, 8] }));
    g.add(mesh(new THREE.CylinderGeometry(1.6, 1.6, 4, 10), mat(0x2a2624), { pos: [15, 31, 8] }), many([[15, 35, 8, 3], [16, 39, 7, 3.6], [14, 44, 8, 4.2]].map(([x, y, z, r]) => [new THREE.SphereGeometry(r, 8, 6), [x, y, z]]), mat(0x3b3836, { flat: true })));
    return g;
  },
  // Meneltarma, the Pillar of Heaven, in the midst of Númenor: grassy below, steep and bare above, a road winding up it
  // to the Hallow on its flat top, where no building stood, open to the sky (The Silmarillion, Akallabêth; Unfinished
  // Tales, 'A Description of Númenor'). Its look is ours.
  meneltarma: () => {
    const g = new THREE.Group(), path = mat(0xb8ad8c);
    g.add(mesh(hillGeo(18, 46, 40, 2), mat(0x7f9a52, { flat: true }), { edges: false }), mesh(hillGeo(7, 19, 52, 6), mat(0x8e897d, { flat: true }), { pos: [0, 40, 0], edges: false }));
    g.add(mesh(new THREE.CylinderGeometry(7.6, 7.6, 0.6, 16), mat(0x8aa25a), { pos: [0, 92.2, 0], edges: false }));
    const ring = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ring.push([BOX, [Math.sin(a) * 6.4, 93.2, Math.cos(a) * 6.4], [0, a, 0], [1.2, 1.6, 0.9]]); }
    g.add(many(ring, mat(0xc9c2ae)));
    const r = (y) => (y < 40 ? 46 - (28 * y) / 40 : 19 - (12 * (y - 40)) / 52) + 1.6;
    for (let i = 0; i < 30; i++) {
      const p = (k) => { const t = k / 30, y = 92 * t, a = 3.6 + 3 * Math.PI * 2 * t; return [Math.sin(a) * r(y), y + 0.4, Math.cos(a) * r(y)]; };
      g.add(beam(p(i), p(i + 1), 2.4, 0.6, path, { edges: false }));
    }
    return g;
  },
  // a Númenórean haven: a quay of stone and a mole with a light-tower at its end, the tall ships of the Men of the Sea, the
  // town on the slope above and a great hall, for Andúnië, Rómenna, Eldalondë, Lond Daer and Umbar (Unfinished Tales,
  // 'A Description of Númenor' and 'Aldarion and Erendis'; Appendix B). Its form is ours. The sea is at +z.
  "numenor-haven": () => {
    const g = new THREE.Group(), stone = mat(0xd8d2c2), roof = mat(0x5d6f86, { flat: true }), dark = mat(0x9a968a, { flat: true });
    const hy = (x, z) => 25 * Math.sqrt(Math.max(0, 1 - (x / 50) ** 2 - ((z + 34) / 30) ** 2));
    g.add(mesh(new THREE.SphereGeometry(50, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x7f9a52), { pos: [0, 0, -34], scale: [1, 0.5, 0.6], edges: false }));
    g.add(mesh(new THREE.BoxGeometry(84, 4, 12), dark, { pos: [0, 2, 4] }), beam([34, 2, 8], [46, 2, 42], 7, 4, dark));
    g.add(tower(3.4, 26, stone, { pos: [46, 0, 42], sides: 10, merlons: 6 }), mesh(new THREE.SphereGeometry(1.8, 10, 8), mat(0xfff0c8, { glow: 0xffd890 }), { pos: [46, 28, 42], edges: false }));
    const hs = [];
    for (const [x, z] of [[-30, -6], [-16, -8], [-2, -7], [12, -8], [26, -6], [-24, -18], [-8, -20], [8, -19], [22, -17], [-14, -30], [2, -31], [16, -29], [-36, -16], [34, -18]]) hs.push([x, hy(x, z) - 0.6, z, 7, 5, 5, 3.6, 0]);
    g.add(town(hs, stone, roof));
    g.add(mesh(new THREE.BoxGeometry(22, 12, 11), stone, { pos: [0, hy(0, -40) + 5, -40] }), mesh(roofGeo(23, 12.4, 6), roof, { pos: [0, hy(0, -40) + 11, -40] }));
    g.add(ship(mat(0xe6e0d0), { sail: mat(0xe9e4d6, { double: true, rough: 0.9 }), wood: mat(0x6a4a30), at: [-8, -1.5, 20] }));
    g.add(ship(mat(0x6a4a30), { sail: mat(0xd8d2c2, { double: true, rough: 0.9 }), wood: mat(0x5a3e28), at: [-40, -1.5, 22], scale: 0.7, turn: 0.4 }));
    return g;
  },
  // Tirion: the city of the Elves on the green hill of Túna in the Calacirya, its walls and terraces white, the tower of
  // Ingwë, Mindon Eldaliéva, rising highest with its silver lamp shining far out over the sea, and the stair up from the
  // shore (The Silmarillion, ch. 5). The terraces' form is ours. Its front (+z) looks east, down to the bay.
  tirion: () => {
    const g = new THREE.Group(), white = mat(0xf4f1ea), wall = mat(0xe6e2d6), roof = mat(0xc4c9d2, { flat: true });
    const R = 40, H = 24, hy = (r) => H * Math.sqrt(Math.max(0, 1 - (r / R) ** 2));
    g.add(mesh(new THREE.SphereGeometry(R, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x82a454), { scale: [1, H / R, 1], edges: false }));
    for (const r of [33, 23, 13]) g.add(arcWall(r, 0.16, Math.PI * 2 - 0.32, hy(r) - 3, 4, 1.4, wall, 3));
    const hs = []; let n = 0;
    for (const [r, k] of [[29, 22], [19, 14]]) for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2 + 0.15; if (a < 0.3 || a > Math.PI * 2 - 0.3) continue; hs.push([Math.sin(a) * r, hy(r + 2) - 0.6, Math.cos(a) * r, 4.4, 3.4, 3.6 + (n++ % 3), 2.4, a]); }
    g.add(town(hs, white, roof));
    g.add(mesh(new THREE.CylinderGeometry(2.4, 3.6, 66, 12), white, { pos: [0, H + 33 - 1, 0] }), mesh(new THREE.CylinderGeometry(3.6, 3.6, 1, 12), wall, { pos: [0, H + 64, 0], edges: false }));
    g.add(mesh(new THREE.SphereGeometry(2.2, 12, 10), mat(0xe8f2ff, { glow: 0xd8e8ff }), { pos: [0, H + 67, 0], edges: false }), mesh(spire(1.8, 8, 12), wall, { pos: [0, H + 69, 0] }));
    g.add(beam([0, 0.6, 50], [0, H + 0.4, 4], 6, 1.4, white));
    return g;
  },
  // Alqualondë, the Haven of the Swans: its gateway an arch of living rock carved by the sea, the Teleri's ships made like
  // swans with golden beaks, and their mansions of pearl on the shore (The Silmarillion, ch. 5). The mansions' domes and
  // towers are ours. The sea is at +z.
  alqualonde: () => {
    const g = new THREE.Group(), pearl = mat(0xf5f0e6, { rough: 0.25, metal: 0.1 }), rock = mat(0x9a948a, { flat: true }), roof = mat(0xdfe4ea, { rough: 0.3, metal: 0.2 });
    g.add(mesh(new THREE.SphereGeometry(50, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xd8cca8), { pos: [0, 0, -26], scale: [1, 0.3, 0.6], edges: false }));
    g.add(mesh(new THREE.TorusGeometry(20, 5, 8, 24, Math.PI), rock, { pos: [6, 0, 38], scale: [1, 1.3, 1], edges: false }));
    for (const s of [-1, 1]) g.add(lump(14, 10, 12, 4 + s, rock, [6 + s * 20, 0, 38]));
    g.add(mesh(new THREE.BoxGeometry(70, 3.4, 8), pearl, { pos: [0, 1.7, 4] }));
    for (const [x, z, r] of [[-22, -14, 7], [0, -20, 9], [22, -14, 7], [-34, -4, 5], [34, -4, 5]]) g.add(mesh(new THREE.CylinderGeometry(r, r, 8, 20), pearl, { pos: [x, 4 + 8 * 0.3, z] }), mesh(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), roof, { pos: [x, 10.4, z], edges: false }));
    for (const [x, z] of [[-11, -18], [11, -18]]) g.add(mesh(new THREE.CylinderGeometry(1.8, 2.2, 30, 10), pearl, { pos: [x, 15, z] }), mesh(spire(2.6, 10, 10), roof, { pos: [x, 30, z] }));
    const white = mat(0xf6f3ec, { rough: 0.5 }), sail = mat(0xf1ede2, { double: true, rough: 0.9 }), wood = mat(0x8a6a48);
    g.add(ship(white, { sail, wood, at: [-6, -1.5, 18], swan: true }), ship(white, { sail, wood, at: [-30, -1.5, 30], swan: true, scale: 0.7, turn: -0.5 }));
    return g;
  },
  // Valmar of many bells, the city of the Valar in the midst of Valinor, and before its western gate the green mound of
  // Ezellohar where the Two Trees stood, dead after Ungoliant's poison (The Silmarillion, ch. 1 and ch. 8). Its golden
  // domes and bell-towers are ours. Its front (+z) looks east toward the Calacirya, the mound behind it.
  valmar: () => {
    const g = new THREE.Group(), stone = mat(0xeae2c6), gold = mat(GOLD, { metal: 0.7, rough: 0.3 }), roof = mat(0xd9b65a, { metal: 0.5, rough: 0.35 });
    g.add(arcWall(38, 0.14, Math.PI * 2 - 0.28, 0, 9, 2.6, stone, 3.4));
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; g.add(tower(3.2, 14, stone, { pos: [Math.sin(a) * 38, 0, Math.cos(a) * 38], sides: 10, cone: 6, coneMat: roof })); }
    for (const [x, z, r, h] of [[0, -4, 13, 14], [-22, 10, 7, 9], [22, 10, 7, 9], [-20, -20, 7, 9], [20, -20, 7, 9]]) g.add(mesh(new THREE.CylinderGeometry(r, r, h, 24), stone, { pos: [x, h / 2, z] }), mesh(new THREE.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), roof, { pos: [x, h, z], edges: false }));
    g.add(mesh(spire(2, 10, 10), gold, { pos: [0, 27, -4] }));
    const bells = [], posts = [];
    for (const [x, z] of [[-10, 18], [10, 18], [-30, -2], [30, -2], [0, -28]]) {
      posts.push([new THREE.CylinderGeometry(1.6, 1.8, 26, 8), [x, 13, z]]);
      for (const s of [-1, 1]) posts.push([BOX, [x + s * 1.6, 30, z], [0, 0, 0], [0.6, 8, 3.4]]);
      posts.push([BOX, [x, 34.3, z], [0, 0, 0], [4.4, 0.8, 4.4]]); bells.push([new THREE.ConeGeometry(1.3, 2.6, 10), [x, 29.8, z]]);
    }
    g.add(many(posts, stone, true), many(bells, gold));
    g.add(mesh(new THREE.SphereGeometry(12, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x6f9048), { pos: [0, 0, -56], scale: [1, 0.55, 1], edges: false }));
    g.add(deadTree(-4, -56, 22, mat(0xc8ccd0), 5), deadTree(4, -56, 22, mat(0x9a7c3c), 5));
    return g;
  },
  // Ost-in-Edhil: the city of the Elven-smiths of Eregion, the Gwaith-i-Mírdain, near the west of Moria in Hollin, the land
  // of holly (The Silmarillion, 'Of the Rings of Power and the Third Age'; The Lord of the Rings, Book II, ch. 3). Its
  // walls, curved roofs, tower and forges are ours.
  "ost-in-edhil": () => {
    const g = new THREE.Group(), stone = mat(0xe2dccb), roof = mat(0x7b6450, { flat: true }), dark = mat(0x3a3430);
    g.add(arcWall(38, 0.14, Math.PI * 2 - 0.28, 0, 8, 2.4, stone, 3.2));
    for (const s of [-1, 1]) g.add(tower(3, 14, stone, { pos: [Math.sin(s * 0.14) * 38, 0, Math.cos(s * 0.14) * 38], sides: 10, cone: 6, coneMat: roof }));
    for (const [x, z, w, d, h, t] of [[-14, -8, 22, 10, 10, 0], [16, -4, 16, 9, 9, 0.5], [-18, 16, 14, 8, 8, -0.4], [14, 18, 14, 8, 7, 0.6], [0, -24, 18, 9, 9, 0]]) {
      const q = new THREE.Group(); q.add(mesh(new THREE.BoxGeometry(w, h, d), stone, { pos: [0, h / 2, 0] }), mesh(elfRoof(w + 2, d, 6), roof, { pos: [0, h, 0] }));
      q.position.set(x, 0, z); q.rotation.y = t; g.add(q);
    }
    g.add(mesh(new THREE.CylinderGeometry(3, 3.6, 46, 12), stone, { pos: [4, 23, 4] }), mesh(new THREE.CylinderGeometry(4.2, 4.2, 1, 12), stone, { pos: [4, 46, 4], edges: false }), mesh(spire(4.4, 14, 12), roof, { pos: [4, 46.5, 4] }));
    const fire = mat(0x5a1e08, { glow: 0xd06020 });
    for (const [x, z] of [[-24, -2], [26, 6], [-6, 28]]) g.add(mesh(new THREE.BoxGeometry(3, 16, 3), dark, { pos: [x, 8, z] }), mesh(new THREE.BoxGeometry(2, 0.6, 2), fire, { pos: [x, 16.2, z], edges: false }), many([[x, 19, z, 1.6], [x + 1, 22, z, 2]].map(([a, b, c, r]) => [new THREE.SphereGeometry(r, 8, 6), [a, b, c]]), mat(0x8a8580, { flat: true })));
    const holly = mat(0x2f4a2c, { flat: true }), bark = mat(0x5a4632);
    for (const [x, z, h] of [[-46, 14, 16], [46, 10, 15], [-42, -24, 14], [44, -22, 16], [-20, 46, 14], [22, 46, 15]]) g.add(tree(h, bark, holly, { pos: [x, 0, z], crown: 0.5 }));
    return g;
  },
  // a walled haven of the Elves: a harbour within a wall of stone, a tower at each side of its mouth, halls and a ship,
  // for Círdan's havens of Brithombar and Eglarest, the havens of Sirion and of Balar (The Silmarillion, ch. 10, 20 and
  // 24) and Avallónë on Tol Eressëa (Akallabêth). Its form is ours. The sea is at +z.
  falas: () => {
    const g = new THREE.Group(), stone = mat(0xd2ccbc), roof = mat(0x6d7178, { flat: true });
    g.add(arcWall(32, 0.42, Math.PI * 2 - 0.84, 0, 8, 3, stone, 3.4));
    for (const s of [-1, 1]) g.add(tower(3.6, 18, stone, { pos: [Math.sin(s * 0.42) * 32, 0, Math.cos(s * 0.42) * 32], sides: 10, cone: 8, coneMat: roof }));
    g.add(mesh(new THREE.CylinderGeometry(31, 31, 3, 32, 1, false, Math.PI / 2, Math.PI), stone, { pos: [0, 1.5, -4] }));
    for (const [x, z, w] of [[6, -20, 20], [20, -8, 10]]) g.add(mesh(new THREE.BoxGeometry(w, 9, 9), stone, { pos: [x, 7.5, z] }), mesh(elfRoof(w + 2, 9, 6), roof, { pos: [x, 12, z] }));
    g.add(mesh(new THREE.CylinderGeometry(3, 3.6, 40, 12), stone, { pos: [-18, 23, -18] }), mesh(spire(4, 12, 12), roof, { pos: [-18, 43, -18] }));
    g.add(ship(mat(0xf1ede2, { rough: 0.6 }), { sail: mat(0xf1ede2, { double: true, rough: 0.9 }), wood: mat(0x8a6a48), at: [2, -1.5, 8], scale: 0.6, swan: true }));
    return g;
  },
  // a tower-city of the Exiles: a white walled town about a tall tower, for Anárion's Minas Anor, Isildur's Minas Ithil
  // and Elendil's Annúminas (The Silmarillion, 'Of the Rings of Power and the Third Age'). Its form is ours.
  "tower-city": () => {
    const g = new THREE.Group(), white = mat(0xeeeadf), wall = mat(0xe0dbcd), roof = mat(0x6f7884, { flat: true });
    g.add(mesh(hillGeo(30, 38, 8, 1), mat(0x8f8b78, { flat: true }), { edges: false }));
    g.add(arcWall(30, 0.14, Math.PI * 2 - 0.28, 8, 8, 2.4, wall, 3.2));
    for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; g.add(tower(2.8, 13, wall, { pos: [Math.sin(a) * 30, 8, Math.cos(a) * 30], sides: 10, merlons: 6 })); }
    const hs = []; let n = 0;
    for (const [r, k] of [[24, 18], [15, 11]]) for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2 + 0.2; if (a < 0.3 || a > Math.PI * 2 - 0.3) continue; hs.push([Math.sin(a) * r, 8, Math.cos(a) * r, 4.6, 3.6, 3.6 + (n++ % 3) * 1.2, 2.4, a]); }
    g.add(town(hs, white, roof));
    g.add(mesh(new THREE.CylinderGeometry(4, 5, 62, 12), white, { pos: [0, 39, -2] }), mesh(new THREE.CylinderGeometry(6, 6, 1.4, 12), wall, { pos: [0, 70, -2], edges: false }), mesh(spire(4.6, 16, 12), roof, { pos: [0, 70.7, -2] }));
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
  // toward the Ford and the Road it is reached by, to the south-west and south: the river below it (FotR II.1) runs, on our
  //    map, behind it to the north, but facing the river the house would be hidden from the map's usual view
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

// The same for the earlier ages' maps (GEO.AGE), whose places are their own (data/basemap/ages.json): some share a model.
export const AGES_MODELS = {
  // its gates south, out over Anfauglith (The Silmarillion, ch. 18)
  Angband: { model: "angband", facing: 180 },
  // its stair and gate to the south-west: ours
  Gondolin: { model: "gondolin", facing: 200 },
  // its doors east onto the Narog, which flows past on that side on Christopher Tolkien's map
  Nargothrond: { model: "nargothrond", facing: 90 },
  // its gate and bridge to the north over the Esgalduin: ours
  Menegroth: { model: "menegroth", facing: 0, size: 0.9 },
  // the river running through the pass from north to south
  "Tol Sirion": { model: "tol-sirion", facing: 0, size: 0.8 },
  // looking north over Lothlann (ch. 14)
  Himring: { model: "hill-tower", facing: 0 },
  // looking east over Ard-galen (ch. 13)
  "Eithel Sirion": { model: "hill-tower", facing: 90, size: 0.8 },
  // over the sea to the west
  "Barad Nimras": { model: "hill-tower", facing: 270, size: 0.7 },
  "Amon Sûl": { model: "hill-tower", facing: 180, size: 0.8 },
  // the havens' mouths toward their seas
  Brithombar: { model: "falas", facing: 270, size: 0.8 },
  Eglarest: { model: "falas", facing: 225, size: 0.8 },
  "Havens of Sirion": { model: "falas", facing: 180, size: 0.8 },
  Balar: { model: "falas", facing: 0, size: 0.8 },
  Avallónë: { model: "falas", facing: 90, size: 0.8 },
  // the Dwarves' gates: Belegost's and Nogrod's west, the way their road went into Beleriand; Khazad-dûm's east, as
  //    on the main map
  Belegost: { model: "great-gates", facing: 270, size: 0.8 },
  Nogrod: { model: "great-gates", facing: 270, size: 0.8 },
  "Khazad-dûm": { model: "great-gates", facing: 120, size: 0.9 },
  // looking east down the Calacirya to the bay
  Tirion: { model: "tirion", facing: 90 },
  // its haven out to the bay, the shore running north-east to south-west there
  Alqualondë: { model: "alqualonde", facing: 148 },
  Valmar: { model: "valmar", facing: 90 },
  // looking west to Meneltarma
  Armenelos: { model: "armenelos", facing: 270 },
  Meneltarma: { model: "meneltarma", facing: 200, size: 0.5 },
  Andúnië: { model: "numenor-haven", facing: 270, size: 0.8 },
  Rómenna: { model: "numenor-haven", facing: 90, size: 0.8 },
  Eldalondë: { model: "numenor-haven", facing: 250, size: 0.7 },
  "Lond Daer": { model: "numenor-haven", facing: 225, size: 0.7 },
  // out over its firth, from the firth's head
  Umbar: { model: "numenor-haven", facing: 315 },
  // as the main map's
  Mithlond: { model: "grey-havens", facing: 340, forward: 2 },
  Imladris: { model: "rivendell", facing: 180 },
  "West-gate": { model: "durin", facing: 292 },
  "Barad-dûr": { model: "barad-dur", facing: 230 },
  Orodruin: { model: "mount-doom", facing: 75, size: 0.45 },
  Pelargir: { model: "pelargir", facing: 143, size: 0.8, forward: -0.9 },
  "Ost-in-Edhil": { model: "ost-in-edhil", facing: 90 },
  "Minas Anor": { model: "tower-city", facing: 115, size: 0.8 },
  "Minas Ithil": { model: "tower-city", facing: 260, size: 0.8 },
  Annúminas: { model: "tower-city", facing: 180, size: 0.9 },
};
