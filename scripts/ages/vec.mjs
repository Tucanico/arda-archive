// Shared: read a mask, components, marching-squares outlines, simplification.
import sharp from "sharp";   // comes with Astro
export { sharp };

export async function readMask(file) {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  const m = new Uint8Array(info.width * info.height);
  for (let i = 0; i < m.length; i++) m[i] = data[i] > 127 ? 1 : 0; // 1 = land (white)
  return { m, W: info.width, H: info.height };
}

// label 4-connected regions of value v; returns { lab, sizes }
export function components(m, W, H, v) {
  const lab = new Int32Array(W * H).fill(-1), sizes = [], q = new Int32Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (m[s] !== v || lab[s] >= 0) continue;
    const id = sizes.length; let h = 0, t = 0; q[t++] = s; lab[s] = id;
    let edge = false;
    while (h < t) {
      const i = q[h++], x = i % W, y = (i - x) / W;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
      if (x > 0 && m[i - 1] === v && lab[i - 1] < 0) { lab[i - 1] = id; q[t++] = i - 1; }
      if (x < W - 1 && m[i + 1] === v && lab[i + 1] < 0) { lab[i + 1] = id; q[t++] = i + 1; }
      if (y > 0 && m[i - W] === v && lab[i - W] < 0) { lab[i - W] = id; q[t++] = i - W; }
      if (y < H - 1 && m[i + W] === v && lab[i + W] < 0) { lab[i + W] = id; q[t++] = i + W; }
    }
    sizes.push({ n: t, edge });
  }
  return { lab, sizes };
}

// Outer outlines of the 1-regions, as rings of pixel-corner points (x right, y down), via marching squares on the
// padded grid; holes are dropped. Rings with fewer than minArea pixels are dropped.
export function outlines(m, W, H, minArea = 0) {
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : m[y * W + x]);
  // edges between a 1-pixel and a 0-pixel, oriented with land on the left (clockwise in y-down = counterclockwise in y-up)
  const next = new Map();
  const key = (x, y) => y * (W + 3) + x;
  const add = (ax, ay, bx, by) => { const k = key(ax, ay); const l = next.get(k); if (l) l.push([bx, by]); else next.set(k, [[bx, by]]); };
  for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
    if (!at(x, y)) continue;
    if (!at(x, y - 1)) add(x, y, x + 1, y); // top edge, going right
    if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1); // right edge, going down
    if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1); // bottom edge, going left
    if (!at(x - 1, y)) add(x, y + 1, x, y); // left edge, going up
  }
  const rings = [];
  for (const [k0, list] of next) {
    while (list.length) {
      const start = [k0 % (W + 3), Math.floor(k0 / (W + 3))];
      const ring = [start];
      let cur = list.pop();
      while (!(cur[0] === start[0] && cur[1] === start[1])) {
        ring.push(cur);
        const l = next.get(key(cur[0], cur[1]));
        if (!l || !l.length) break;
        cur = l.pop();
      }
      if (ring.length > 3) rings.push(ring);
    }
  }
  // outer rings have positive area in y-down with this orientation (land on the right of travel when y is down)
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  return rings.map((r) => ({ r, a: area(r) })).filter((o) => o.a > minArea).sort((a, b) => b.a - a.a).map((o) => o.r);
}

// Chaikin smoothing, closed ring
export function chaikin(r, n = 1) {
  for (let k = 0; k < n; k++) {
    const o = [];
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      o.push([0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]);
    }
    r = o;
  }
  return r;
}

// Ramer-Douglas-Peucker on a closed ring
export function simplify(r, tol) {
  const d2 = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
    const x = a[0] + t * dx - p[0], y = a[1] + t * dy - p[1]; return x * x + y * y;
  };
  const rdp = (pts) => {
    if (pts.length < 3) return pts;
    let best = 0, bi = 0;
    for (let i = 1; i < pts.length - 1; i++) { const d = d2(pts[i], pts[0], pts[pts.length - 1]); if (d > best) { best = d; bi = i; } }
    if (best <= tol * tol) return [pts[0], pts[pts.length - 1]];
    const a = rdp(pts.slice(0, bi + 1)), b = rdp(pts.slice(bi));
    return [...a.slice(0, -1), ...b];
  };
  const half = Math.floor(r.length / 2);
  const a = rdp(r.slice(0, half + 1)), b = rdp([...r.slice(half), r[0]]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

export function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export const round = (r) => r.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
