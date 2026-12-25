// The earlier ages' lands as a base map (GeoJSON in miles): Beleriand (bel.json), Númenor from its scan, and Aman and
// Tol Eressëa placed by hand, with their relief and water (relief.mjs), their places (places.mjs) and
// names (names.mjs).
// Usage: node ages.mjs <bel.json> <num-mask.png> <belrivers.json> <out.json> <check.png>
import fs from "node:fs";
import { readMask, components, outlines, simplify, chaikin, round, sharp } from "./vec.mjs";
import { relief } from "./relief.mjs";
import { places } from "./places.mjs";
import { names } from "./names.mjs";
import { journeys } from "./journeys.mjs";

const [belFile, numMask, belRivers, out, check] = process.argv.slice(2);
const bel = JSON.parse(fs.readFileSync(belFile, "utf8")).rings;
const rel = relief(belRivers);

// ---- Númenor: the island around Meneltarma, at 0.515 miles a pixel by its scale bar, made 2.5% larger so that the
// Mittalmar is 250 miles across, as the text says; Meneltarma placed at (-978, -480).
const { m, W, H } = await readMask(numMask);
const land = components(m, W, H, 1), keep = land.lab[718 * W + 1018];
for (let i = 0; i < m.length; i++) m[i] = land.lab[i] === keep ? 1 : 0;
const NS = 0.515 * 1.025;
const numenor = outlines(m, W, H, 1000).slice(0, 1).map((r) => round(simplify(chaikin(r, 2), 1.2).map(([x, y]) => [-978 + (x - 1018) * NS, -480 - (y - 718) * NS])));

// ---- Aman: its east coast from the Ambarkanta's Map V, placed and turned to fit the texts; the Bay of Eldamar
// opens on the Calacirya; Araman wide in the north, Avathar narrow in the south. Beyond the frame on three sides.
const amanEast = [
  [-1240, 860], [-1290, 700], [-1330, 560], [-1365, 446], [-1400, 330], [-1435, 220], [-1460, 120], [-1490, 20],
  [-1515, -80], [-1540, -180], [-1560, -270], [-1585, -335], [-1625, -370], [-1675, -392], [-1720, -415],
  [-1752, -445], [-1762, -470], [-1748, -500], [-1715, -530], [-1670, -556], [-1625, -575], [-1596, -605],
  [-1582, -660], [-1580, -740], [-1588, -830], [-1600, -930], [-1612, -1030], [-1626, -1130], [-1642, -1226],
  [-1660, -1400], [-1680, -1640],
];
// (in the north carried on past the frame's edge, toward the Helcaraxë, so that it does not end in sight)
const aman = [...amanEast, [-2600, -1640], [-2600, 1200], [-1135, 1200]];
// Tol Eressëa in the bay, its eastern horn broken off (that horn became Balar).
const eressea = [
  [-1705, -472], [-1696, -450], [-1672, -439], [-1640, -436], [-1606, -440], [-1576, -444], [-1552, -449], [-1541, -458],
  [-1539, -470], [-1540, -483], [-1552, -493], [-1584, -501], [-1618, -506], [-1652, -502], [-1682, -492],
];

// a coast drawn by hand gets small bays and capes: points every 4 miles, moved along the normal by a few waves
function rough(ring, amp, closed, fixed = () => false) {
  const pts = [];
  const n = closed ? ring.length : ring.length - 1;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let t = 0; t < k; t++) pts.push([a[0] + ((b[0] - a[0]) * t) / k, a[1] + ((b[1] - a[1]) * t) / k]);
  }
  if (!closed) pts.push(ring[ring.length - 1]);
  let s = 0;
  return pts.map((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    if (i) s += Math.hypot(p[0] - o[0], p[1] - o[1]) / 2;
    if (fixed(p)) return p;
    const w = Math.sin(s / 23 + 1.3) * 0.5 + Math.sin(s / 9.7 + 4.1) * 0.3 + Math.sin(s / 4.3 + 0.7) * 0.2;
    return [p[0] - (dy / l) * w * amp, p[1] + (dx / l) * w * amp];
  });
}
const beyond = (p) => p[0] <= -2599 || p[1] >= 859 || p[1] <= -1639;
const amanRing = round(chaikin(rough(aman, 7, true, beyond), 2));
const eresseaRing = round(chaikin(rough(eressea, 3, true, (p) => p[0] > -1545), 2));

const feature = (ring, props) => ({ type: "Feature", properties: props, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } });
const fc = {
  type: "FeatureCollection",
  source:
    "Beleriand traced from Christopher Tolkien's map in The Silmarillion, Númenor from his map in Unfinished Tales, Aman placed after J.R.R. Tolkien's Map V of the Ambarkanta (The Shaping of Middle-earth), all changed following the texts; see data/basemap/README.md",
  features: [
    ...bel.map((r, i) => feature(r, { kind: "land", id: i ? "balar" : "beleriand", age: "first" })),
    feature(numenor[0], { kind: "land", id: "numenor", age: "second" }),
    feature(amanRing, { kind: "land", id: "aman" }),
    feature(eresseaRing, { kind: "land", id: "tol-eressea" }),
    ...rel,
    ...places(),
    ...names(rel),
    ...journeys(),
  ],
};
fs.writeFileSync(out, JSON.stringify(fc));
{ const c = {}; for (const f of fc.features) c[f.properties.kind] = (c[f.properties.kind] ?? 0) + 1; console.log(JSON.stringify(c)); }

// check: all lands and LotR Project's Middle-earth, 1 px = 4 miles
if (check) {
  const me = JSON.parse(fs.readFileSync(new URL("../../data/features/middle-earth.json", import.meta.url), "utf8")).versions[0].geometry.coordinates;
  const X0 = -2300, X1 = 1400, Y1 = 900, Y0 = -1300, K = 4, CW = (X1 - X0) / K, CH = (Y1 - Y0) / K;
  const poly = (rings, fill, stroke) => rings.map((r) => `<path d="M${r.map(([x, y]) => `${((x - X0) / K).toFixed(1)},${((Y1 - y) / K).toFixed(1)}`).join("L")}Z" fill="${fill}" stroke="${stroke}" stroke-width="0.7"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="${CH}"><rect width="100%" height="100%" fill="#bcd3e0"/>
  ${poly(me.map((p) => p[0]), "#e8dcc0", "#8a7a5a")}
  ${poly(bel, "rgba(120,160,90,.55)", "#3d6b2a")}${poly(numenor, "rgba(200,120,60,.6)", "#7a3b10")}${poly([amanRing, eresseaRing], "rgba(160,140,200,.6)", "#4b3a7a")}
  ${fc.features.filter((f) => f.geometry.type === "LineString").map((f) => `<polyline points="${f.geometry.coordinates.map(([x, y]) => `${((x - X0) / K).toFixed(1)},${((Y1 - y) / K).toFixed(1)}`).join(" ")}" fill="none" stroke="#1560d0" stroke-width="0.8"/>`).join("")}
  ${fc.features.filter((f) => f.properties.kind === "height" || f.properties.kind === "peak").map((f) => { const [x, y] = f.geometry.coordinates, r = (f.properties.w ?? f.properties.rx ?? f.properties.r) / K; return `<circle cx="${((x - X0) / K).toFixed(1)}" cy="${((Y1 - y) / K).toFixed(1)}" r="${r.toFixed(1)}" fill="rgba(90,60,30,.25)"/>`; }).join("")}
  <rect x="${(-2200 - X0) / K}" y="${(Y1 - 446.2) / K}" width="${(1354.4 + 2200) / K}" height="${(446.2 + 1226.2) / K}" fill="none" stroke="#c00" stroke-dasharray="4 3"/></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(check);
}
