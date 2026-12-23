// Beleriand's rivers: courses traced by hand on the 1000-pixel overview (source to mouth), each point then snapped
// to the nearest black line of the full scan within 10 pixels (about 3 miles), and smoothed.
// Usage: node belrivers.mjs <scan> <out.json> <check.png>
import fs from "node:fs";
import { sharp } from "./vec.mjs";
// points along a path every `step` pixels
function resample(p, step) {
  const out = [p[0]]; let acc = 0;
  for (let i = 1; i < p.length; i++) { acc += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (acc >= step) { out.push(p[i]); acc = 0; } }
  if (out[out.length - 1] !== p[p.length - 1]) out.push(p[p.length - 1]);
  return out;
}

const [scan, out, check] = process.argv.slice(2);
const S = 0.2847, HX = 2150, HY = 495, MX = -399.5, MY = 252.5, F = 2.836;
const toMiles = (px, py) => [Math.round((MX + (px - HX) * S) * 10) / 10, Math.round((MY - (py - HY) * S) * 10) / 10];
// id, width (miles), what it flows into, course on the full scan (pixels), read off the scan's thick lines (thick.mjs)
const R = [
  ["sirion", 2.6, "sea", [[1220, 213], [1228, 289], [1239, 333], [1222, 411], [1217, 472], [1250, 572], [1311, 639], [1356, 722], [1389, 794], [1403, 872], [1392, 961], [1350, 1022], [1306, 1056], [1267, 1117], [1238, 1181], [1225, 1238], [1256, 1319], [1281, 1388], [1288, 1475], [1278, 1563], [1272, 1652]]],
  ["teiglin", 1.3, "sirion", [[1035, 505], [1061, 550], [1078, 583], [1094, 644], [1122, 706], [1150, 761], [1217, 789], [1317, 803], [1394, 833]]],
  ["malduin", 0.8, "teiglin", [[1118, 470], [1118, 550], [1122, 620], [1122, 706]]],
  ["mindeb", 0.8, "sirion", [[1385, 545], [1395, 600], [1412, 650], [1420, 700], [1415, 760], [1404, 815]]],
  ["narog", 1.8, "sirion", [[913, 578], [918, 650], [925, 750], [935, 850], [950, 950], [1006, 1050], [1035, 1113], [1050, 1213], [1063, 1300], [1100, 1348], [1163, 1369], [1213, 1400], [1263, 1425], [1285, 1431]]],
  ["ginglith", 0.9, "narog", [[808, 638], [830, 700], [860, 780], [900, 840], [935, 860]]],
  ["esgalduin", 1.2, "sirion", [[1745, 555], [1700, 640], [1683, 700], [1670, 770], [1657, 797], [1617, 807], [1563, 810], [1510, 817], [1477, 813], [1443, 823], [1403, 843]]],
  ["aros", 1.4, "sirion", [[1850, 520], [1843, 570], [1846, 597], [1830, 650], [1857, 690], [1883, 730], [1870, 770], [1830, 837], [1817, 917], [1777, 977], [1683, 1010], [1550, 1033], [1417, 1033], [1340, 1030]]],
  ["celon", 1.0, "aros", [[2140, 490], [2105, 600], [2085, 680], [2000, 770], [1910, 810], [1903, 850], [1877, 903], [1823, 943], [1803, 957]]],
  ["gelion", 2.2, "sea", [[2568, 614], [2517, 610], [2470, 590], [2417, 594], [2377, 623], [2337, 677], [2317, 730], [2306, 790], [2306, 850], [2320, 910], [2350, 950], [2380, 980], [2400, 1020], [2400, 1090], [2394, 1140], [2400, 1190], [2386, 1250], [2383, 1283], [2370, 1310], [2350, 1370], [2310, 1410], [2280, 1420], [2250, 1450], [2226, 1490], [2206, 1530], [2190, 1590], [2180, 1650], [2174, 1730], [2174, 1830], [2180, 1930], [2170, 1983], [2150, 2023], [2117, 2050], [2083, 2070], [2050, 2087], [2017, 2103], [2000, 2117]]],
  ["little-gelion", 1.2, "gelion", [[2150, 490], [2200, 560], [2260, 650], [2300, 690], [2317, 730]]],
  ["ascar", 1.1, "gelion", [[2690, 1060], [2600, 1093], [2500, 1100], [2450, 1138], [2398, 1145]]],
  ["thalos", 1.0, "gelion", [[2650, 1222], [2617, 1229], [2592, 1233], [2558, 1246], [2517, 1250], [2475, 1254], [2433, 1263], [2400, 1275], [2383, 1283]]],
  ["legolin", 1.0, "gelion", [[2700, 1333], [2650, 1375], [2600, 1403], [2450, 1406], [2350, 1410], [2310, 1410]]],
  ["brilthor", 1.0, "gelion", [[2715, 1467], [2683, 1492], [2633, 1550], [2450, 1556], [2350, 1550], [2270, 1550], [2202, 1555]]],
  ["duilwen", 1.0, "gelion", [[2733, 1608], [2692, 1642], [2633, 1717], [2450, 1706], [2350, 1700], [2250, 1702], [2177, 1706]]],
  ["adurant", 1.1, "gelion", [[2733, 1750], [2692, 1800], [2640, 1850], [2600, 1880], [2450, 1894], [2350, 1900], [2250, 1906], [2178, 1912]]],
  ["nenning", 1.1, "sea", [[598, 720], [614, 814], [629, 900], [639, 957], [643, 1029], [636, 1071], [624, 1107], [614, 1135]]],
  ["brithon", 0.9, "sea", [[480, 860], [443, 921], [414, 957], [393, 1007], [379, 1057], [364, 1100], [357, 1143]]],
];
const { data, info } = await sharp(scan).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, C = info.channels, N = W * H;
// darkness of grey ink, 0 (paper or red lettering) to 1, then its 3x3 mean, so thick river lines are darker than thin ones
const dk = new Float32Array(N);
for (let i = 0; i < N; i++) { const r = data[i * C], g = data[i * C + 1], b = data[i * C + 2], m = (r + g + b) / 3; dk[i] = r - (g + b) / 2 > 35 ? 0 : Math.max(0, Math.min(1, (215 - m) / 150)); }
const D = new Float32Array(N);
for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += dk[(y + dy) * W + x + dx]; D[y * W + x] = s / 9; }
const E = new Float32Array(N);
for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let m = 1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m = Math.min(m, dk[(y + dy) * W + x + dx]); E[y * W + x] = m; }
const cost = (i) => 1 + 60 * (1 - Math.max(E[i], 0.45 * D[i])) ** 2;
const snap = ([x, y]) => { let best = [x, y], bv = -1; for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) { const X = x + dx, Y = y + dy; if (X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) continue; const v = Math.max(E[Y * W + X], 0.45 * D[Y * W + X]) - 0.004 * Math.hypot(dx, dy); if (v > bv) { bv = v; best = [X, Y]; } } return best; };
// cheapest 8-connected path from a to b within their box and a margin
function path(a, b) {
  const M = 40, x0 = Math.max(1, Math.min(a[0], b[0]) - M), x1 = Math.min(W - 2, Math.max(a[0], b[0]) + M), y0 = Math.max(1, Math.min(a[1], b[1]) - M), y1 = Math.min(H - 2, Math.max(a[1], b[1]) + M);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, dist = new Float64Array(w * h).fill(Infinity), prev = new Int32Array(w * h).fill(-1);
  const heap = [], push = (d, k) => { heap.push([d, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const L = 2 * i + 1, R = L + 1; let m = i; if (L < heap.length && heap[L][0] < heap[m][0]) m = L; if (R < heap.length && heap[R][0] < heap[m][0]) m = R; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  const s = (a[1] - y0) * w + a[0] - x0, t = (b[1] - y0) * w + b[0] - x0;
  dist[s] = 0; push(0, s);
  while (heap.length) {
    const [d, k] = pop(); if (d > dist[k]) continue; if (k === t) break;
    const kx = k % w, ky = (k / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const X = kx + dx, Y = ky + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const n = Y * w + X, nd = d + (dx && dy ? 1.414 : 1) * cost((Y + y0) * W + X + x0);
      if (nd < dist[n]) { dist[n] = nd; prev[n] = k; push(nd, n); }
    }
  }
  const out = []; for (let k = t; k !== -1; k = prev[k]) out.push([(k % w) + x0, ((k / w) | 0) + y0]);
  return out.reverse();
}
const mean = (p, r) => p.map((q, i) => { if (i === 0 || i === p.length - 1) return q; let sx = 0, sy = 0, c = 0; for (let k = Math.max(0, i - r); k <= Math.min(p.length - 1, i + r); k++) { sx += p[k][0]; sy += p[k][1]; c++; } return [sx / c, sy / c]; });
const rivers = R.map(([id, w, into, pts]) => {
  const way = pts.map(([x, y]) => [x, y]).map((p, i, a) => (i === 0 || i === a.length - 1 ? p : snap(p)));
  let line = [];
  for (let i = 0; i < way.length - 1; i++) { const seg = path(way[i], way[i + 1]); line.push(...(i ? seg.slice(1) : seg)); }
  const px = resample(mean(line, 6), 12);
  const pts2 = px.map(([x, y]) => toMiles(x, y));
  if (id === "gelion") pts2.push([-452, -240], [-458, -290], [-455, -350], [-447, -410], [-439, -462], [-431, -512]);
  return { id, w, into, px, pts: pts2 };
});
fs.writeFileSync(out, JSON.stringify(rivers.map(({ px, ...r }) => r)));
console.log(rivers.map((r) => `${r.id}:${r.pts.length}`).join(" "));
if (check) {
  const f = 1, svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${rivers.map((r) => `<polyline points="${r.px.map(([x, y]) => `${(x * f).toFixed(1)},${(y * f).toFixed(1)}`).join(" ")}" fill="none" stroke="#06f" stroke-width="3" opacity="0.6"/>`).join("")}</svg>`);
  await sharp(scan).modulate({ brightness: 1.1, saturation: 0.3 }).composite([{ input: svg }]).png().toFile(check);
}
