// Sort a line-drawn map into sea and land: blank gaps that are thin (between the sea's form lines) and long are
// sea; the lines between them are closed over; the rest is land. Usage: node mask.mjs <scan> <out.png> [maxThin] [minArea] [close]
// [open] ["x,y;x,y": seeds in the open sea]
import sharp from "sharp";   // comes with Astro

const [src, out, thinArg, areaArg, closeArg] = process.argv.slice(2);
const OPEN = Number(process.argv[7] ?? 0.2), MAX_THIN = Number(thinArg ?? 9), MIN_AREA = Number(areaArg ?? 2500), CLOSE = Number(closeArg ?? 7);
const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, N = W * H, C = info.channels;

const ink = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  const r = data[i * C], g = data[i * C + 1], b = data[i * C + 2];
  const lum = (r + g + b) / 3, red = r - (g + b) / 2;
  ink[i] = lum < 135 || red > 45 ? 1 : 0;
}

// chamfer distance (3-4) from each blank pixel to the nearest ink
const dt = new Float32Array(N);
for (let i = 0; i < N; i++) dt[i] = ink[i] ? 0 : 1e9;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x; if (!dt[i]) continue;
  let d = dt[i];
  if (x > 0) d = Math.min(d, dt[i - 1] + 3);
  if (y > 0) { d = Math.min(d, dt[i - W] + 3); if (x > 0) d = Math.min(d, dt[i - W - 1] + 4); if (x < W - 1) d = Math.min(d, dt[i - W + 1] + 4); }
  dt[i] = d;
}
for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
  const i = y * W + x; if (!dt[i]) continue;
  let d = dt[i];
  if (x < W - 1) d = Math.min(d, dt[i + 1] + 3);
  if (y < H - 1) { d = Math.min(d, dt[i + W] + 3); if (x < W - 1) d = Math.min(d, dt[i + W + 1] + 4); if (x > 0) d = Math.min(d, dt[i + W - 1] + 4); }
  dt[i] = d;
}

// blank components: area and widest point
const comp = new Int32Array(N).fill(-1), stats = [];
const queue = new Int32Array(N);
for (let s = 0; s < N; s++) {
  if (ink[s] || comp[s] >= 0) continue;
  const id = stats.length; let head = 0, tail = 0, area = 0, wide = 0, open = 0, sx = 0, sy = 0;
  queue[tail++] = s; comp[s] = id;
  while (head < tail) {
    const i = queue[head++], x = i % W; area++; sx += x; sy += (i - x) / W; if (dt[i] > wide) wide = dt[i]; if (dt[i] > MAX_THIN * 3) open++;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j < 0 || j >= N || ink[j] || comp[j] >= 0) continue;
      comp[j] = id; queue[tail++] = j;
    }
  }
  stats.push({ area, wide: wide / 3, open: open / area, cx: Math.round(sx / area), cy: Math.round(sy / area) });
}
// seeds: pixels "x,y;x,y" in the open sea whose whole blank area is sea, however wide
const seas = new Set((process.argv[8] ?? "").split(";").filter(Boolean).map((p) => { const [x, y] = p.split(",").map(Number); return comp[y * W + x]; }));
const sea = new Uint8Array(N);
for (let i = 0; i < N; i++) { const c = comp[i]; if (c >= 0 && (stats[c].open < OPEN && stats[c].area >= MIN_AREA) || seas.has(c)) sea[i] = 1; }

// close over the lines between strips: dilate, then erode, by CLOSE pixels (square-ish via two passes of a box)
function grow(m, r, value) {
  // value 1: dilate the 1s; value 0: dilate the 0s (erode)
  const tmp = new Uint8Array(N), res = new Uint8Array(N);
  for (let y = 0; y < H; y++) { let run = -1e9; for (let x = 0; x < W; x++) { if (m[y * W + x] === value) run = x; tmp[y * W + x] = x - run <= r ? value : 1 - value; } run = 1e9; for (let x = W - 1; x >= 0; x--) { if (m[y * W + x] === value) run = x; if (run - x <= r) tmp[y * W + x] = value; } }
  for (let x = 0; x < W; x++) { let run = -1e9; for (let y = 0; y < H; y++) { if (tmp[y * W + x] === value) run = y; res[y * W + x] = y - run <= r ? value : 1 - value; } run = 1e9; for (let y = H - 1; y >= 0; y--) { if (tmp[y * W + x] === value) run = y; if (run - y <= r) res[y * W + x] = value; } }
  return res;
}
const closed = grow(grow(sea, CLOSE, 1), CLOSE, 0);
const png = Buffer.alloc(N);
for (let i = 0; i < N; i++) png[i] = closed[i] ? 0 : 255;
await sharp(png, { raw: { width: W, height: H, channels: 1 } }).png().toFile(out);
console.log(W, H, "components", stats.length, "sea strips", stats.filter((s) => s.open < OPEN && s.area >= MIN_AREA).length);
console.log(stats.map((s, i) => ({ i, ...s })).sort((a, b) => b.area - a.area).slice(0, 25).map((s) => `${s.i}:${s.area}/${s.wide.toFixed(0)}/${s.open.toFixed(2)}@${s.cx},${s.cy}`).join(" "));
const hist = {}; for (const s of stats) if (s.area >= 2500) { const k = Math.round(s.wide); hist[k] = (hist[k] ?? 0) + 1; } console.log(JSON.stringify(hist));
