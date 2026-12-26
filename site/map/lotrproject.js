// LotR Project's 3D map of Middle-earth (lotrproject.com/map): their code, used with their permission, on condition
// that the map's final look is changed (data/basemap/README.md). Taken on 2026-12-21 from their map's script
// (app.js): the world generation, shaders, landmarks, camera controls, names and journeys whole, and from its
// assembly only what draws the 3D view, without their panels, search, timeline, drawn map and loading screen. Their
// comments are kept. What is ours: the data comes from data/ (src/world.ts, served as /world.json), the view fills
// the map's element instead of the window, the buttons, and a quicker measure of the coast near the shore, so its
// grid can be finer. So is the look, changed from theirs as their permission asks (comments marked "ours"): names in
// Alegreya with darker inks, ink markers for places instead of their small buildings, greener land under a lower,
// warmer sun, a deeper sea with one inked shoreline, journeys as dashed red lines with their stops, no clouds, no
// opening in which the land rises, rounded trees, slate-grey mountains with less snow, charcoal Mordor and hatched
// waste land, roads as double lines, borders dotted on a band, no contour lines, a parchment sky, other names
// for a place shown only on hover, and a place's name that has no room above its marker set beside or below it.
//
// It stays their plain JavaScript, so it isn't type-checked.
import * as THREE from "three";
import { createModels } from "./models.js";
import { createSearch } from "./search.js";   // ours
import { createDirections, routeWorld, overland } from "./directions.js";   // ours
import { createCard, MARK } from "./card.js";   // ours

// Their data, which their code reads as a global. startMap sets it before anything reads it.
let GEO;
const JOURNEY_COLOUR = '#a33a2a';

// ───────────────────────── World generation ─────────────────────────
// Turns the hand-placed geography into a heightfield, masks, river paths and tree positions.
// Pure arrays in, pure arrays out: no DOM and no three.js here.
const WorldGen = (() => {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const hyp = (a, b) => Math.sqrt(a * a + b * b);
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeNoise(seed) {
    const rnd = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) vals[i] = rnd();
    const GX = [1, -1, 1, -1, 1, -1, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1, -1];
    const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;

    function simplex(xin, yin) {
      let n0 = 0, n1 = 0, n2 = 0;
      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s), j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const x0 = xin - (i - t), y0 = yin - (j - t);
      const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 > 0) { const g = perm[ii + perm[jj]] & 7; t0 *= t0; n0 = t0 * t0 * (GX[g] * x0 + GY[g] * y0); }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 > 0) { const g = perm[ii + i1 + perm[jj + j1]] & 7; t1 *= t1; n1 = t1 * t1 * (GX[g] * x1 + GY[g] * y1); }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 > 0) { const g = perm[ii + 1 + perm[jj + 1]] & 7; t2 *= t2; n2 = t2 * t2 * (GX[g] * x2 + GY[g] * y2); }
      return 62 * (n0 + n1 + n2);
    }
    function fbm(x, y, oct) {
      let sum = 0, amp = 1, norm = 0;
      for (let o = 0; o < oct; o++) { sum += amp * simplex(x, y); norm += amp; x = x * 2.03 + 11.7; y = y * 2.03 - 5.3; amp *= 0.5; }
      return sum / norm;
    }
    function ridged(x, y, oct) {
      let sum = 0, amp = 0.5, prev = 1, norm = 0;
      for (let o = 0; o < oct; o++) {
        let n = 1 - Math.abs(simplex(x, y)); n *= n;
        sum += n * amp * prev; norm += amp; prev = n;
        x = x * 2.07 + 3.3; y = y * 2.07 + 8.1; amp *= 0.5;
      }
      return sum / norm;
    }
    // value noise with analytic derivatives, used for an eroded look
    const tmp = [0, 0, 0];
    function vnoiseD(x, y) {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      const dux = 30 * fx * fx * (fx * (fx - 2) + 1), duy = 30 * fy * fy * (fy * (fy - 2) + 1);
      const X = ix & 255, Y = iy & 255;
      const a = vals[perm[X + perm[Y]]], b = vals[perm[X + 1 + perm[Y]]];
      const c = vals[perm[X + perm[Y + 1]]], d = vals[perm[X + 1 + perm[Y + 1]]];
      const k = a - b - c + d;
      tmp[0] = a + (b - a) * ux + (c - a) * uy + k * ux * uy;
      tmp[1] = dux * (b - a + k * uy);
      tmp[2] = duy * (c - a + k * ux);
    }
    function eroded(x, y, oct) {
      let a = 0, b = 1, dx = 0, dy = 0, norm = 0;
      for (let o = 0; o < oct; o++) {
        vnoiseD(x, y);
        dx += tmp[1]; dy += tmp[2];
        a += (b * tmp[0]) / (1 + dx * dx + dy * dy); norm += b; b *= 0.5;
        const nx = 1.6 * x - 1.2 * y, ny = 1.2 * x + 1.6 * y; x = nx; y = ny;
      }
      return a / norm;
    }
    return { simplex, fbm, ridged, eroded, rnd };
  }

  // distance from point to segment; DT receives the parameter along the segment
  let DT = 0;
  function distSeg(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
    const l2 = vx * vx + vy * vy;
    let t = l2 > 0 ? (wx * vx + wy * vy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t; DT = t;
    const dx = wx - vx * t, dy = wy - vy * t;
    return Math.sqrt(dx * dx + dy * dy);
  }
  // signed distance to a closed polygon, positive inside
  function polySDF(px, py, poly) {
    let d = 1e18, inside = false;
    for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
      const ax = poly[j][0], ay = poly[j][1], bx = poly[i][0], by = poly[i][1];
      const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
      const l2 = vx * vx + vy * vy;
      let t = (wx * vx + wy * vy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = wx - vx * t, dy = wy - vy * t, dd = dx * dx + dy * dy;
      if (dd < d) d = dd;
      if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
    }
    d = Math.sqrt(d);
    return inside ? d : -d;
  }

  // ours: the coast's signed distance (the max over the coast and islands of polySDF) measured only against the shore
  // segments near a point, from a grid of buckets, with inside or outside from each row's crossings: the same arithmetic
  // as polySDF, so the same values, but quick on a fine grid. Points must come row by row, left to right; a point with no
  // shore within reach falls back to measuring every segment.
  function shoreField(polys, X0, Y1, S) {
    const P = polys.length, R = 64, R2 = R * R, bs = 16, nb = Math.ceil(S / bs) + 1;
    const bi = (x) => clamp(Math.floor((x - X0) / bs), 0, nb - 1), bj = (y) => clamp(Math.floor((Y1 - y) / bs), 0, nb - 1);
    const buckets = new Array(nb * nb);
    for (let p = 0; p < P; p++) {
      const poly = polys[p];
      for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
        const ax = poly[j][0], ay = poly[j][1], bx = poly[i][0], by = poly[i][1];
        const u0 = bi(Math.min(ax, bx)), u1 = bi(Math.max(ax, bx)), v0 = bj(Math.max(ay, by)), v1 = bj(Math.min(ay, by));
        for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) (buckets[v * nb + u] ||= []).push(p, ax, ay, bx, by);
      }
    }
    const best = new Float64Array(P).fill(Infinity), seen = [], xs = new Array(P), ptr = new Int32Array(P);
    let rowY = NaN;
    const row = (py) => {   // each polygon's crossings of this row, as polySDF finds them, in order
      rowY = py;
      for (let p = 0; p < P; p++) {
        const poly = polys[p], c = [];
        for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
          const ax = poly[j][0], ay = poly[j][1], bx = poly[i][0], by = poly[i][1];
          if ((ay > py) !== (by > py)) c.push(((bx - ax) * (py - ay)) / (by - ay) + ax);
        }
        xs[p] = Float64Array.from(c).sort(); ptr[p] = 0;
      }
    };
    const every = (px, py) => { let d = -Infinity; for (const poly of polys) d = Math.max(d, polySDF(px, py, poly)); return d; };
    return (px, py) => {
      if (py !== rowY) row(py);
      const u0 = bi(px - R), u1 = bi(px + R), v0 = bj(py + R), v1 = bj(py - R);
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        const b = buckets[v * nb + u]; if (!b) continue;
        for (let k = 0; k < b.length; k += 5) {
          const p = b[k], ax = b[k + 1], ay = b[k + 2], bx = b[k + 3], by = b[k + 4];
          const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
          const l2 = vx * vx + vy * vy;
          let t = (wx * vx + wy * vy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = wx - vx * t, dy = wy - vy * t, dd = dx * dx + dy * dy;
          if (dd < best[p]) { if (best[p] === Infinity) seen.push(p); best[p] = dd; }
        }
      }
      let out = -Infinity, inside = false, nearest = Infinity, ok = true;
      for (let p = 0; p < P; p++) {
        const a = xs[p]; let q = ptr[p];
        while (q < a.length && a[q] <= px) q++;
        ptr[p] = q;
        if ((a.length - q) % 2 === 1) {   // inside this polygon: its own distance, which must be within reach
          inside = true;
          if (!(best[p] <= R2)) { ok = false; break; }
          out = Math.max(out, Math.sqrt(best[p]));
        }
      }
      if (!inside && ok) for (const p of seen) if (best[p] < nearest) nearest = best[p];
      for (const p of seen) best[p] = Infinity;
      seen.length = 0;
      if (!ok) return every(px, py);
      if (inside) return out;
      return nearest <= R2 ? -Math.sqrt(nearest) : every(px, py);
    };
  }

  // Catmull-Rom through control points, resampled to an even spacing
  // a river's width at each drawn point when some carry a width set by hand (a third value, from the map editor), else
  // null: those hold; between two of them the width runs straight; above the first it widens from the source's width as
  // the taper does, and below the last it widens on to the river's width at its mouth (w) the same way
  function riverWidths(def) {
    const cp = def.pts, m = cp.length, set = [];
    for (let k = 0; k < m; k++) if (cp[k][2] != null) set.push(k);
    if (!set.length) return null;
    const acc = [0];
    for (let k = 1; k < m; k++) acc.push(acc[k - 1] + Math.hypot(cp[k][0] - cp[k - 1][0], cp[k][1] - cp[k - 1][1]));
    const len = acc[m - 1] || 1, s0 = def.from ? 0.55 * def.w : 0.5, first = set[0], last = set[set.length - 1];
    return cp.map((p, k) => {
      if (p[2] != null) return p[2];
      if (k < first) return s0 + (cp[first][2] - s0) * Math.pow(acc[k] / (acc[first] || 1), 0.6);
      if (k > last) return cp[last][2] + (def.w - cp[last][2]) * Math.pow((acc[k] - acc[last]) / (len - acc[last] || 1), 0.6);
      let b = k; while (cp[b][2] == null) b++;
      let a = k; while (cp[a][2] == null) a--;
      return cp[a][2] + (cp[b][2] - cp[a][2]) * ((acc[k] - acc[a]) / (acc[b] - acc[a] || 1));
    });
  }

  function spline(ctrl, spacing) {
    const dense = [];
    const n = ctrl.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(n - 1, i + 2)];
      const segLen = hyp(p2[0] - p1[0], p2[1] - p1[1]);
      const steps = Math.max(2, Math.ceil(segLen / (spacing * 0.5)));
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        const q = [0, 0];
        for (let k = 0; k < 2; k++) {
          q[k] = 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
        }
        dense.push(q);
      }
    }
    dense.push([ctrl[n - 1][0], ctrl[n - 1][1]]);
    return resample(dense, spacing);
  }
  function resample(pts, spacing) {
    const out = [[pts[0][0], pts[0][1]]];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      let ax = pts[i - 1][0], ay = pts[i - 1][1];
      const bx = pts[i][0], by = pts[i][1];
      let seg = hyp(bx - ax, by - ay);
      while (acc + seg >= spacing) {
        const t = (spacing - acc) / seg;
        ax = ax + (bx - ax) * t; ay = ay + (by - ay) * t;
        out.push([ax, ay]);
        seg = hyp(bx - ax, by - ay); acc = 0;
      }
      acc += seg;
    }
    const last = pts[pts.length - 1], ol = out[out.length - 1];
    if (hyp(last[0] - ol[0], last[1] - ol[1]) > spacing * 0.3) out.push([last[0], last[1]]);
    return out;
  }

  // tileable fractal noise, four decorrelated channels, for the GPU
  function noiseTexture(size) {
    const out = new Uint8Array(size * size * 4);
    for (let ch = 0; ch < 4; ch++) {
      const rnd = mulberry32(977 + ch * 131);
      const octs = 6, base = ch < 2 ? 4 : 8;
      const lat = [];
      for (let o = 0; o < octs; o++) { const per = base << o; const a = new Float32Array(per * per); for (let i = 0; i < a.length; i++) a[i] = rnd(); lat.push([per, a]); }
      const buf = new Float32Array(size * size);
      let mn = 1e9, mx = -1e9;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let sum = 0, amp = 1, norm = 0;
        for (let o = 0; o < octs; o++) {
          const per = lat[o][0], a = lat[o][1];
          const fx = (x / size) * per, fy = (y / size) * per;
          const ix = Math.floor(fx), iy = Math.floor(fy);
          let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
          const x0 = ix % per, x1 = (ix + 1) % per, y0 = iy % per, y1 = (iy + 1) % per;
          const v = lerp(lerp(a[y0 * per + x0], a[y0 * per + x1], tx), lerp(a[y1 * per + x0], a[y1 * per + x1], tx), ty);
          sum += v * amp; norm += amp; amp *= 0.55;
        }
        const v = sum / norm; buf[y * size + x] = v; if (v < mn) mn = v; if (v > mx) mx = v;
      }
      for (let i = 0; i < buf.length; i++) out[i * 4 + ch] = clamp(((buf[i] - mn) / (mx - mn)) * 255, 0, 255);
    }
    return out;
  }

  async function generate(opts, progress) {
    const tick = async (msg) => { if (progress) await progress(msg); };
    const N = opts.N || 1025;
    const S = GEO.SIZE, cell = S / (N - 1);
    const X0 = GEO.CENTER.x - S / 2, Y1 = GEO.CENTER.y + S / 2;
    const B = GEO.BOUNDS;
    // the climate (GEO.CLIMATE, miles north): a dry south, a band of northern taiga, the cold toward the pole
    const CL = GEO.CLIMATE || {};
    const band = (r, y) => (r ? sstep(r[0], r[1], y) : 0);
    // ours: GEO.CLIMATE.milder, the earlier ages' map: over a span of longitudes (miles east, rising then falling) the
    //    taiga and the cold are those of `by` miles further south (lat: the latitude they are read at)
    const ML = CL.milder;
    const lat = (x, y) => (ML ? y - ML.by * sstep(ML.x[0], ML.x[1], x) * (1 - sstep(ML.x[2], ML.x[3], x)) : y);
    // the land sinks into the parchment over this many miles at the sheet's edges (GEO.EDGE: from beyond the edge, to inside it)
    const EDGE = GEO.EDGE || [-20, 150];
    const NN = N * N;
    const nA = makeNoise(1401), nB = makeNoise(2203), nC = makeNoise(3307), nD = makeNoise(4409);
    const rnd = mulberry32(90210);

    const H = new Float32Array(NN);
    const SDF = new Float32Array(NN);
    const WX = new Float32Array(NN), WY = new Float32Array(NN);
    const ENV = new Float32Array(NN), CREST = new Float32Array(NN), ROUGH = new Float32Array(NN);
    const xOf = (i) => X0 + i * cell, yOf = (j) => Y1 - j * cell;
    const edgeDist = (x, y) => Math.min(x - B.x0, B.x1 - x, y - B.y0, B.y1 - y);

    // bilinear field sample at map coordinates
    function sample(F, x, y) {
      let fi = (x - X0) / cell, fj = (Y1 - y) / cell;
      fi = clamp(fi, 0, N - 1.001); fj = clamp(fj, 0, N - 1.001);
      const i = fi | 0, j = fj | 0, tx = fi - i, ty = fj - j, k = j * N + i;
      return lerp(lerp(F[k], F[k + 1], tx), lerp(F[k + N], F[k + N + 1], tx), ty);
    }

    // Evaluate a smooth function on a coarser grid and read it back bilinearly at full-res cells.
    function coarse(step, fn) {
      const M = (N - 1) / step + 1, cs2 = cell * step, A = new Float32Array(M * M);
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) A[j * M + i] = fn(X0 + i * cs2, Y1 - j * cs2);
      return (i, j) => {
        const fi = i / step, fj = j / step, a = fi | 0, b = fj | 0, tx = fi - a, ty = fj - b, k = b * M + a;
        const a1 = a + 1 < M ? 1 : 0, b1 = b + 1 < M ? M : 0;
        return lerp(lerp(A[k], A[k + a1], tx), lerp(A[k + b1], A[k + b1 + a1], tx), ty);
      };
    }

    // ── 1. coast ──
    await tick('Tracing the coasts');
    // ours: the grid can be finer than theirs (opts.coastN), so a narrow inlet holds its shape
    const Ns = opts.coastN || 385, cs = S / (Ns - 1);
    const raw = new Float32Array(Ns * Ns);
    {
      const landSDF = (x, y) => { let d = polySDF(x, y, GEO.COAST); for (const isl of GEO.ISLANDS) d = Math.max(d, polySDF(x, y, isl)); return d; };
      const near = shoreField([GEO.COAST, ...GEO.ISLANDS], X0, Y1, S);   // ours: the same values as landSDF, quicker
      const Nc = 97, st = (Ns - 1) / (Nc - 1), far = new Float32Array(Nc * Nc);
      for (let j = 0; j < Nc; j++) for (let i = 0; i < Nc; i++) far[j * Nc + i] = landSDF(X0 + i * st * cs, Y1 - j * st * cs);
      for (let j = 0; j < Ns; j++) for (let i = 0; i < Ns; i++) {
        const fi = Math.min(i / st, Nc - 1.001), fj = Math.min(j / st, Nc - 1.001), a = fi | 0, b = fj | 0, tx = fi - a, ty = fj - b, k = b * Nc + a;
        const approx = lerp(lerp(far[k], far[k + 1], tx), lerp(far[k + Nc], far[k + Nc + 1], tx), ty);
        raw[j * Ns + i] = Math.abs(approx) > 48 ? approx : near(X0 + i * cs, Y1 - j * cs);
      }
    }
    const sampleRaw = (x, y) => {
      let fi = clamp((x - X0) / cs, 0, Ns - 1.001), fj = clamp((Y1 - y) / cs, 0, Ns - 1.001);
      const i = fi | 0, j = fj | 0, tx = fi - i, ty = fj - j, k = j * Ns + i;
      return lerp(lerp(raw[k], raw[k + 1], tx), lerp(raw[k + Ns], raw[k + Ns + 1], tx), ty);
    };
    {
      // the coast wanders by up to ~10 miles from its outline; a coast traced from a drawing (GEO.WARP < 1) keeps closer to it
      const warpK = GEO.WARP == null ? 1 : GEO.WARP;
      const wxF = coarse(2, (x, y) => 9 * nA.fbm(x / 70, y / 70, 3) + 2.6 * nB.simplex(x / 15, y / 15));
      const wyF = coarse(2, (x, y) => 9 * nA.fbm(x / 70 + 40.3, y / 70 - 17.9, 3) + 2.6 * nB.simplex(x / 15 - 9.1, y / 15 + 23.4));
      for (let j = 0; j < N; j++) {
        const y = yOf(j);
        for (let i = 0; i < N; i++) {
          const k = j * N + i, wx = wxF(i, j), wy = wyF(i, j);
          WX[k] = wx; WY[k] = wy;
          SDF[k] = sampleRaw(xOf(i) + wx * warpK, y + wy * warpK);
        }
      }
    }

    // ── 2. mountains: stamp envelopes along each spine ──
    await tick('Raising the mountains');
    function stampRange(r) {
      const pts = r.pts;
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s], b = pts[s + 1];
        const pad = Math.max(a[2], b[2]) * 1.2 + 16;
        const i0 = clamp(Math.floor((Math.min(a[0], b[0]) - pad - X0) / cell), 0, N - 1), i1 = clamp(Math.ceil((Math.max(a[0], b[0]) + pad - X0) / cell), 0, N - 1);
        const j0 = clamp(Math.floor((Y1 - Math.max(a[1], b[1]) - pad) / cell), 0, N - 1), j1 = clamp(Math.ceil((Y1 - Math.min(a[1], b[1]) + pad) / cell), 0, N - 1);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const k = j * N + i;
          const px = xOf(i) + WX[k] * 1.3, py = yOf(j) + WY[k] * 1.3;
          const d = distSeg(px, py, a[0], a[1], b[0], b[1]);
          const w = lerp(a[2], b[2], DT) * 1.18, hgt = lerp(a[3], b[3], DT);
          const u = d / w;
          if (u < 1) {
            const e = hgt * (1 - u * u) * (1 - u * u);
            if (e > ENV[k]) { ENV[k] = e; ROUGH[k] = r.rough; }
            const uc = d / (w * 0.5);
            if (uc < 1) { const c = hgt * (1 - uc) * (1 - uc); if (c > CREST[k]) CREST[k] = c; }
          }
        }
      }
    }
    for (const id in GEO.RANGES) stampRange(GEO.RANGES[id]);

    // ── 3. heights ──
    await tick('Shaping hills and plains');
    const [ex, ey, eR, eH] = GEO.EREBOR || [1e9, 1e9, 1, 0], [dx0, dy0, dR, dH] = GEO.DOOM || [1e9, 1e9, 1, 0];
    // the box around the fenced land (GEO.MORDOR), so the test below runs only near it
    const MB = GEO.MORDOR && [Math.min(...GEO.MORDOR.map((p) => p[0])) - 15, Math.max(...GEO.MORDOR.map((p) => p[0])) + 15, Math.min(...GEO.MORDOR.map((p) => p[1])) - 15, Math.max(...GEO.MORDOR.map((p) => p[1])) + 15];
    // GEO.VALES (optional): valley floors kept clear of mountains, hills and peaks, each a line of [x, y, w] (miles).
    // Within 0.45 w of the line the ground stays at the plain's height; by w the heights around it are back in full.
    const VALES = (GEO.VALES || []).map((v) => {
      const xs = v.map((p) => p[0]), ys = v.map((p) => p[1]), m = Math.max(...v.map((p) => p[2]));
      return { pts: v, x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, y0: Math.min(...ys) - m, y1: Math.max(...ys) + m };
    });
    const valeF = (x, y) => {
      let f = 1;
      for (const V of VALES) {
        if (x < V.x0 || x > V.x1 || y < V.y0 || y > V.y1) continue;
        for (let s = 0; s < V.pts.length - 1; s++) {
          const a = V.pts[s], b = V.pts[s + 1], d = distSeg(x, y, a[0], a[1], b[0], b[1]), w = lerp(a[2], b[2], DT);
          if (d < w) f = Math.min(f, sstep(0.45 * w, w, d));
        }
      }
      return f;
    };
    const contF = coarse(4, (x, y) => nA.fbm(x / 430 + 5.5, y / 430 + 1.5, 3) * 0.5 + 0.5);
    const rollF = coarse(2, (x, y) => nB.fbm(x / 96 + 3.1, y / 96 - 7.7, 4));
    const alongF = coarse(4, (x, y) => 0.82 + 0.3 * nA.fbm(x / 60 - 3.3, y / 60 + 9.9, 2));
    for (let j = 0; j < N; j++) {
      const y = yOf(j);
      for (let i = 0; i < N; i++) {
        const x = xOf(i), k = j * N + i;
        const sdf = SDF[k];
        if (sdf <= 0) { H[k] = 0; continue; }
        const px = x + WX[k], py = y + WY[k];
        const inland = 1 - Math.exp(-sdf / 170);
        const cont = contF(i, j), roll = rollF(i, j);
        const fine = nC.fbm(x / 21, y / 21, 3);
        let h = 0.3 + 2.3 * inland + 1.5 * cont * inland + 0.95 * roll * (0.35 + 0.65 * inland) + 0.24 * fine;
        if (h < 0.14) h = 0.14;
        const plain = h;
        // mountains
        const m = ENV[k];
        if (m > 0.02) {
          const rg = ROUGH[k];
          const r = nC.ridged(px / 36, py / 36, 5);
          const er = nD.eroded(x / 27 + 13.7, y / 27 + 4.1, 6);
          const along = alongF(i, j) * 0.86;
          let shape = (0.26 + 0.74 * r) * (0.62 + 0.76 * er);
          const soft = 0.5 + 0.22 * roll + 0.1 * fine;
          shape = lerp(soft, shape, rg);
          h += m * along * shape + m * 0.06 + CREST[k] * rg * along * (0.16 + 0.42 * r);
        }
        // rounded uplands
        for (let q = 0; q < GEO.HILLS.length; q++) {
          const hl = GEO.HILLS[q];
          const ddx = (px - hl[0]) / hl[2], ddy = (py - hl[1]) / hl[3];
          const r2 = ddx * ddx + ddy * ddy;
          if (r2 < 1) {
            const bell = (1 - r2) * (1 - r2);
            const tex = lerp(0.55 + 0.3 * roll + 0.15 * fine, 0.3 + 0.9 * nC.ridged(x / 13, y / 13, 4), hl[5]);
            h += hl[4] * bell * tex;
          }
        }
        for (let q = 0; q < GEO.PEAKS.length; q++) {
          const pk = GEO.PEAKS[q];
          const ddx = x - pk[0], ddy = y - pk[1], r2 = (ddx * ddx + ddy * ddy) / (pk[2] * pk[2]);
          if (r2 < 1) { const r = Math.sqrt(r2); h += pk[3] * Math.pow(1 - r, 1.5); }
        }
        // the lone mountain: a cone drawn out into six spurs
        {
          const ddx = x - ex, ddy = y - ey, r = Math.abs(ddx) < 40 && Math.abs(ddy) < 40 ? hyp(ddx, ddy) / eR : 9;
          if (r < 1.4) {
            const ang = Math.atan2(ddy, ddx);
            const arms = 0.5 + 0.5 * Math.cos(6 * ang + 0.6 + 1.5 * nB.simplex(x / 30, y / 30));
            const rr = r / (0.62 + 0.42 * arms);
            if (rr < 1) h += eH * Math.pow(1 - rr, 1.35) * (0.82 + 0.3 * nC.ridged(x / 9, y / 9, 3));
          }
        }
        // the volcano: cone with a crater
        {
          const r = Math.abs(x - dx0) < dR && Math.abs(y - dy0) < dR ? hyp(x - dx0, y - dy0) / dR : 9;
          if (r < 1) {
            const cone = dH * Math.pow(1 - r, 1.6) * (0.9 + 0.22 * nC.ridged(x / 7, y / 7, 3));
            h += Math.min(cone, dH * (0.56 + 1.5 * r));
          }
        }
        // broken, slaggy ground inside the fenced land in the south-east
        if (MB && x > MB[0] && x < MB[1] && y > MB[2] && y < MB[3]) {
          const ms = polySDF(x, y, GEO.MORDOR);
          if (ms > 0) h += sstep(0, 45, ms) * (1.5 * nC.ridged(x / 10, y / 10, 3) + 0.5 * fine);
        }
        if (VALES.length) { const f = valeF(x + WX[k] * 0.25, y + WY[k] * 0.25); if (f < 1) h = plain + (h - plain) * f; }
        const coast = sstep(0, 11, sdf);
        const taper = sstep(EDGE[0], EDGE[1], edgeDist(x, y));
        H[k] = Math.max(0.02, (h * (0.12 + 0.88 * coast)) * taper * sstep(0, 1.5, sdf));
      }
      if (j % 192 === 191) await tick('Shaping hills and plains');
    }

    // ── 4. lakes: shapes and provisional levels ──
    const lakes = {};
    for (const id in GEO.LAKES) {
      const [lx, ly, rx, ry, turn, shape] = GEO.LAKES[id];
      const ph = rnd() * 10, tc = Math.cos(((turn || 0) * Math.PI) / 180), ts = Math.sin(((turn || 0) * Math.PI) / 180);
      // ex, ey: half the size of the box around the (turned) ellipse
      const L = { id, x: lx, y: ly, rx, ry, ph, level: 0, ex: hyp(rx * tc, ry * ts), ey: hyp(rx * ts, ry * tc) };
      if (shape) {
        // a lake traced from a drawing (a sixth value: its shore, around the middle x, y) keeps that shore. The radius
        // multiplier is the shore's distance at each angle, the outermost where a ray crosses it more than once.
        const T = 360, tab = new Float32Array(T);
        for (let a = 0; a < T; a++) {
          const ang = (a / T) * Math.PI * 2, dx = Math.cos(ang) * rx, dy = Math.sin(ang) * ry;
          let best = 0;
          for (let i = 0, n = shape.length; i < n; i++) {
            const p = shape[i], q = shape[(i + 1) % n], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex;
            if (Math.abs(den) < 1e-9) continue;
            const wx = p[0] - lx, wy = p[1] - ly, t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den;
            if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t);
          }
          tab[a] = best || 1;
        }
        L.rad = (ang) => { let f = ((((ang / (Math.PI * 2)) % 1) + 1) % 1) * T; const i = Math.floor(f) % T; f -= Math.floor(f); return tab[i] + (tab[(i + 1) % T] - tab[i]) * f; };
      } else {
        // radius multiplier around the shore, so no lake is a perfect ellipse
        L.rad = (ang) => 1 + 0.13 * Math.sin(ang * 2 + ph) + 0.08 * Math.sin(ang * 3 + ph * 2.3) + 0.05 * Math.sin(ang * 5 + ph * 0.7);
      }
      L.rr = (x, y) => { const dx = x - lx, dy = y - ly, ax = (dx * tc + dy * ts) / rx, ay = (dy * tc - dx * ts) / ry; return hyp(ax, ay) / L.rad(Math.atan2(ay, ax)); };
      // the shore point at an angle around the lake, r times out from its middle
      L.shore = (ang, r) => { const ax = Math.cos(ang) * rx * r, ay = Math.sin(ang) * ry * r; return [lx + ax * tc - ay * ts, ly + ax * ts + ay * tc]; };
      let mn = 1e9;
      for (let a = 0; a < 48; a++) {
        const ang = (a / 48) * Math.PI * 2, q = L.shore(ang, L.rad(ang) * 1.12);
        mn = Math.min(mn, sample(H, q[0], q[1]));
      }
      L.level = Math.max(0.4, mn - 0.12);
      lakes[id] = L;
    }
    const lakeAt = (x, y) => { for (const id in lakes) { const L = lakes[id]; if (Math.abs(x - L.x) < L.ex * 1.3 && Math.abs(y - L.y) < L.ey * 1.3 && L.rr(x, y) < 1) return L; } return null; };

    // ── 5. rivers ──
    await tick('Cutting the river valleys');
    const rivers = {};
    const WT = new Float32Array(NN), BED = new Float32Array(NN);
    for (const def of GEO.RIVERS) {
      const ctrl = def.pts.map((p) => [p[0], p[1]]);
      const parent = rivers[def.into];
      let joinIdx = -1;
      if (parent) {
        const e = ctrl[ctrl.length - 1]; let best = 1e9;
        parent.pts.forEach((p, idx) => { const d = hyp(p[0] - e[0], p[1] - e[1]); if (d < best) { best = d; joinIdx = idx; } });
        ctrl[ctrl.length - 1] = [parent.pts[joinIdx][0], parent.pts[joinIdx][1]];
      }
      // a branch that leaves a river (a delta's arms, def.from naming a river drawn before it) starts on that river
      const src = def.from ? rivers[def.from] : null;
      let srcIdx = -1;
      if (src) {
        const e = ctrl[0]; let best = 1e9;
        src.pts.forEach((p, idx) => { const d = hyp(p[0] - e[0], p[1] - e[1]); if (d < best) { best = d; srcIdx = idx; } });
        ctrl[0] = [src.pts[srcIdx][0], src.pts[srcIdx][1]];
      }
      // a river that feeds a lake runs on into it, and one that leaves a lake starts in it, wherever its line was drawn
      // to (the nearest point a fifth of the way in from the shore)
      const endLake = lakes[def.into] || null, srcLake = def.from ? lakes[def.from] || null : null;
      const inLake = (L, p) => {
        let best = null, bd = 1e9;
        for (let a = 0; a < 120; a++) { const ang = (a / 120) * Math.PI * 2, q = L.shore(ang, L.rad(ang) * 0.8), d = hyp(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = q; } }
        return best;
      };
      if (endLake && endLake.rr(ctrl[ctrl.length - 1][0], ctrl[ctrl.length - 1][1]) > 0.8) ctrl.push(inLake(endLake, ctrl[ctrl.length - 1]));
      if (srcLake && srcLake.rr(ctrl[0][0], ctrl[0][1]) > 0.8) ctrl.unshift(inLake(srcLake, ctrl[0]));
      // a river drawn to the coast runs on downhill to the sea (the coast here wanders a few miles from the drawing's,
      // and a mouth drawn by hand can stop short of it): a control point every five miles, turning gently seaward
      if (def.into === 'sea' && edgeDist(ctrl[ctrl.length - 1][0], ctrl[ctrl.length - 1][1]) > 12) {   // not one that runs off the sheet
        const e = ctrl[ctrl.length - 1], b0 = ctrl[ctrl.length - 2] || e;
        let hx = e[0] - b0[0], hy = e[1] - b0[1], hl = hyp(hx, hy) || 1, q = [e[0], e[1]], walked = 0;
        hx /= hl; hy /= hl;
        for (let st = 0; st < 160 && sample(SDF, q[0], q[1]) > -3.5; st++) {
          const gx = sample(SDF, q[0] + 2, q[1]) - sample(SDF, q[0] - 2, q[1]), gy = sample(SDF, q[0], q[1] + 2) - sample(SDF, q[0], q[1] - 2), gl = hyp(gx, gy) || 1;
          hx = 0.65 * hx - 0.35 * gx / gl; hy = 0.65 * hy - 0.35 * gy / gl; hl = hyp(hx, hy) || 1; hx /= hl; hy /= hl;
          q = [q[0] + hx * 1.5, q[1] + hy * 1.5]; walked += 1.5;
          if (walked >= 5) { ctrl.push(q); walked = 0; }
        }
        if (walked > 0) ctrl.push(q);
      }
      let pts = spline(ctrl, 1.5);
      // meanders, fading out at both ends so sources and confluences stay put
      {
        const n = pts.length, total = (n - 1) * 1.5, seedOff = def.id.length * 13.7 + def.pts[0][0] * 0.01;
        const amp = (def.w > 2 ? 3.4 : 2.3) * (def.meander != null ? def.meander : 1);   // less where a course was traced closely
        const out = [];
        for (let i = 0; i < n; i++) {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
          let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = hyp(tx, ty) || 1; tx /= tl; ty /= tl;
          const s = i * 1.5;
          const fade = sstep(0, 14, s) * sstep(0, 16, total - s);
          const off = amp * fade * (nA.simplex(s / 34 + seedOff, seedOff * 3.1) + 0.42 * nB.simplex(s / 12 + seedOff, 7.7));
          out.push([pts[i][0] - ty * off, pts[i][1] + tx * off]);
        }
        pts = resample(out, 1.5);
      }
      // stop a little way out to sea, past where the drawn shore can wander (the water shader cuts the ribbon off at the
      // shore), or in the lake the river feeds
      if (def.into === 'sea') {
        let cut = -1;
        for (let i = 4; i < pts.length; i++) if (sample(SDF, pts[i][0], pts[i][1]) < -2.8) { cut = i; break; }
        if (cut > 0) pts.length = cut + 1;
        else {   // one that runs off the sheet runs on a little past its edge
          const n = pts.length, a = pts[n - 4], b = pts[n - 1];
          let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = hyp(tx, ty); tx /= tl; ty /= tl;
          for (let s = 1; s < 22; s++) { const q = [b[0] + tx * s * 1.5, b[1] + ty * s * 1.5]; pts.push(q); if (sample(SDF, q[0], q[1]) < -1.2) break; }
        }
      } else if (endLake) {
        for (let i = 2; i < pts.length; i++) if (endLake.rr(pts[i][0], pts[i][1]) < 0.86) { pts.length = i + 1; break; }
      }
      const n = pts.length, total = (n - 1) * 1.5;
      const hw = new Float32Array(n), bed = new Float32Array(n), ground = new Float32Array(n);
      const startW = def.from ? 0.55 * def.w : 0.5;
      // widening downstream, and flaring out a little at a mouth on the sea
      const toSea = def.into === 'sea', sea = toSea ? new Float32Array(n) : null;
      // widths set by hand at some of the drawn points (riverWidths). Each generated point finds its place along the
      // drawn line by walking forward along it, so meanders and the run to the sea or a lake keep the widths in step.
      let localW = null;
      const wAt = riverWidths(def);
      if (wAt) {
        const cp = def.pts, m = cp.length;
        localW = new Float32Array(n);
        let seg = 0;
        for (let i = 0; i < n; i++) {
          let best = 1e9, bk = seg, bt = 0;
          for (let k = seg; k < Math.min(m - 1, seg + 6); k++) {
            const ax = cp[k][0], ay = cp[k][1], ex = cp[k + 1][0] - ax, ey = cp[k + 1][1] - ay, l2 = ex * ex + ey * ey || 1;
            const t = clamp(((pts[i][0] - ax) * ex + (pts[i][1] - ay) * ey) / l2, 0, 1), d = hyp(ax + ex * t - pts[i][0], ay + ey * t - pts[i][1]);
            if (d < best) { best = d; bk = k; bt = t; }
          }
          seg = bk;
          localW[i] = m > 1 ? wAt[bk] + (wAt[bk + 1] - wAt[bk]) * bt : wAt[0];
        }
      }
      for (let i = 0; i < n; i++) {
        hw[i] = 0.5 * (localW ? localW[i] : startW + (def.w - startW) * Math.pow(i / (n - 1), 0.6));
        if (toSea) { sea[i] = sample(SDF, pts[i][0], pts[i][1]); hw[i] *= 1 + 0.45 * sstep(6, -1, sea[i]); }
      }
      let mouth = 0.04;
      if (parent) mouth = parent.bed[joinIdx]; else if (endLake) mouth = endLake.level;
      let run = src ? src.bed[srcIdx] + 0.002 : 1e9;
      for (let i = 0; i < n; i++) {
        const x = pts[i][0], y = pts[i][1];
        const g = sample(H, x, y); ground[i] = g;
        let b = g - (0.3 + 0.3 * hw[i]);
        if (i === 0 && !src) b = g - 0.15;
        const lk = lakeAt(x, y);
        if (lk) { lk.level = Math.min(lk.level, run); b = lk.level; }
        b = Math.min(b, run - 0.002);
        b = Math.min(b, mouth + (total - i * 1.5) * 0.028);
        b = Math.max(b, mouth + 0.01);
        bed[i] = b; run = b;
      }
      // carve: a channel with a valley falling off around it, narrower where the cut is deep
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const depth = Math.max(ground[i] - bed[i], 0);
        const rc = hw[i] + 1.4, rv = rc + lerp(9, 4.5, sstep(1.5, 9, depth)) * (def.valley != null ? def.valley : 1);   // valley: narrower for brooks
        const i0 = clamp(Math.floor((Math.min(a[0], b[0]) - rv - X0) / cell), 0, N - 1), i1 = clamp(Math.ceil((Math.max(a[0], b[0]) + rv - X0) / cell), 0, N - 1);
        const j0 = clamp(Math.floor((Y1 - Math.max(a[1], b[1]) - rv) / cell), 0, N - 1), j1 = clamp(Math.ceil((Y1 - Math.min(a[1], b[1]) + rv) / cell), 0, N - 1);
        for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
          const d = distSeg(xOf(ii), yOf(j), a[0], a[1], b[0], b[1]);
          if (d >= rv) continue;
          const w = d < rc ? 1 : 1 - sstep(0, 1, (d - rc) / (rv - rc));
          const k = j * N + ii, bb = lerp(bed[i], bed[i + 1], DT);
          if (w > WT[k] + 1e-4 || (w > WT[k] - 1e-4 && bb < BED[k])) { WT[k] = w; BED[k] = bb; }
        }
      }
      rivers[def.id] = { id: def.id, pts, hw, bed, w: def.w, total, parentId: parent ? def.into : null, join: joinIdx, toSea, sea, endLake: !!endLake, fromLake: !!def.from };
    }
    for (let k = 0; k < NN; k++) {
      const w = WT[k];
      if (w > 0 && SDF[k] > 0) H[k] = Math.max(0.02, lerp(H[k], BED[k] - 0.22, w * w * (3 - 2 * w) * 0.98));
    }

    // ── 6. lake basins and gentle shores ──
    for (const id in lakes) {
      const L = lakes[id], pad = 1.5;
      const i0 = clamp(Math.floor((L.x - L.ex * pad - X0) / cell), 0, N - 1), i1 = clamp(Math.ceil((L.x + L.ex * pad - X0) / cell), 0, N - 1);
      const j0 = clamp(Math.floor((Y1 - L.y - L.ey * pad) / cell), 0, N - 1), j1 = clamp(Math.ceil((Y1 - L.y + L.ey * pad) / cell), 0, N - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * N + i, rr = L.rr(xOf(i), yOf(j));
        if (rr < 1) H[k] = L.level - 0.12 - 0.5 * sstep(1, 0.55, rr);
        else if (rr < 1.4 && WT[k] < 0.5) {
          const t = sstep(1, 1.4, rr);
          H[k] = lerp(clamp(H[k], L.level + 0.1, L.level + 0.7), Math.max(H[k], L.level + 0.1), t);
        }
      }
    }

    // ── 7. slopes, sun shadow, hollows ──
    await tick('Casting light and shadow');
    const GXa = new Float32Array(NN), GZa = new Float32Array(NN), SHD = new Float32Array(NN), AO = new Float32Array(NN);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const l = H[j * N + Math.max(0, i - 1)], r = H[j * N + Math.min(N - 1, i + 1)];
      const u = H[Math.max(0, j - 1) * N + i], d = H[Math.min(N - 1, j + 1) * N + i];
      GXa[k] = (r - l) / (2 * cell); GZa[k] = (d - u) / (2 * cell);
    }
    const sun = opts.sun; // unit vector toward the sun, world axes (x east, y up, z south)
    {
      const hl = hyp(sun[0], sun[2]), sx = sun[0] / hl, sz = sun[2] / hl, rise = (sun[1] / hl) * cell;
      let hmax = 0; for (let k = 0; k < NN; k++) if (H[k] > hmax) hmax = H[k];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i, h0 = H[k];
        let res = 1, fx = i, fz = j, rh = h0;
        for (let s = 1; s < 60; s++) {
          fx += sx; fz += sz; rh += rise;
          if (rh > hmax) break;
          const xi = (fx + 0.5) | 0, zi = (fz + 0.5) | 0;
          if (xi < 0 || zi < 0 || xi >= N || zi >= N) break;
          const pen = (5 * (rh - H[zi * N + xi])) / (s * cell);
          if (pen < res) { res = pen; if (res < -0.25) break; }
        }
        SHD[k] = clamp(res * 0.8 + 0.2, 0, 1);
      }
    }
    {
      // hollows darker, crests lighter: compare each height with a blurred copy
      const R = 5, tmpA = new Float32Array(NN), blur = new Float32Array(NN);
      for (let j = 0; j < N; j++) { let acc = 0; for (let i = -R; i <= R; i++) acc += H[j * N + clamp(i, 0, N - 1)]; for (let i = 0; i < N; i++) { tmpA[j * N + i] = acc / (2 * R + 1); acc += H[j * N + clamp(i + R + 1, 0, N - 1)] - H[j * N + clamp(i - R, 0, N - 1)]; } }
      for (let i = 0; i < N; i++) { let acc = 0; for (let j = -R; j <= R; j++) acc += tmpA[clamp(j, 0, N - 1) * N + i]; for (let j = 0; j < N; j++) { blur[j * N + i] = acc / (2 * R + 1); acc += tmpA[clamp(j + R + 1, 0, N - 1) * N + i] - tmpA[clamp(j - R, 0, N - 1) * N + i]; } }
      for (let k = 0; k < NN; k++) AO[k] = clamp(1 - (blur[k] - H[k]) * 0.075, 0.55, 1.12);
    }

    // ── 8. land cover masks ──
    await tick('Planting the forests');
    const FOR = new Float32Array(NN), ARID = new Float32Array(NN), ASH = new Float32Array(NN), MARSH = new Float32Array(NN);
    const KIND = new Uint8Array(NN); // 0 wild, then index+1 into GEO.FORESTS
    const LAKEF = new Float32Array(NN);
    GEO.FORESTS.forEach((f, fi) => {
      let bx0, bx1, by0, by1;
      if (f.poly) { bx0 = by0 = 1e9; bx1 = by1 = -1e9; for (const p of f.poly) { bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); by0 = Math.min(by0, p[1]); by1 = Math.max(by1, p[1]); } }
      else { bx0 = f.e[0] - f.e[2]; bx1 = f.e[0] + f.e[2]; by0 = f.e[1] - f.e[3]; by1 = f.e[1] + f.e[3]; }
      const pad = 22;
      const i0 = clamp(Math.floor((bx0 - pad - X0) / cell), 0, N - 1), i1 = clamp(Math.ceil((bx1 + pad - X0) / cell), 0, N - 1);
      const j0 = clamp(Math.floor((Y1 - by1 - pad) / cell), 0, N - 1), j1 = clamp(Math.ceil((Y1 - by0 + pad) / cell), 0, N - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * N + i, x = xOf(i), y = yOf(j);
        const px = x + WX[k] * 0.9, py = y + WY[k] * 0.9;
        const edge = nC.fbm(x / 13 + 2.2, y / 13 - 6.1, 3);
        let v;
        // f.soft: miles from the outline in to full density (9 by default; less for small woods drawn closely)
        if (f.poly) { const sf = f.soft || 9; v = sstep(-sf / 3, sf, polySDF(px, py, f.poly) + 7 * (sf / 9) * edge); }
        else { const q = 1 - hyp((px - f.e[0]) / f.e[2], (py - f.e[1]) / f.e[3]); v = sstep(0, 0.24, q + 0.2 * edge); }
        v *= f.d;
        if (v > FOR[k]) { FOR[k] = v; KIND[k] = fi + 1; }
      }
    });
    await tick('Planting the forests');
    {
      const n1F = (x, y) => nB.fbm(x / 130 + 9.4, y / 130 + 2.8, 2);
      const aridF = coarse(4, (x, y) => {
        const n1 = n1F(x, y); let ar = 0.95 * band(CL.aridSouth, y + 50 * n1) * (1 - band(CL.wetSouth, y + 50 * n1)) * (1 - band(CL.aridEast, x + 50 * n1));   // ours: the extended map's green far south and east
        for (const b of GEO.ARID) { const r = hyp((x - b[0]) / b[2], (y - b[1]) / b[3]); if (r < 1) ar = Math.max(ar, b[4] * sstep(1, 0.3, r + 0.12 * n1)); }
        return ar;
      });
      const ashF = coarse(4, (x, y) => {
        const n1 = n1F(x, y);
        // the fenced land's ash fades out raggedly where no mountains close it (its open east)
        const n2 = GEO.MORDOR ? nB.fbm(x / 45 - 3.1, y / 45 + 7.7, 3) : 0;
        let as = GEO.MORDOR ? 0.72 * sstep(-34, 40, polySDF(x + 8 * n1, y - 8 * n1, GEO.MORDOR) + 30 * n2) : 0;
        for (const b of GEO.ASH) { const r = hyp((x - b[0]) / b[2], (y - b[1]) / b[3]); if (r < 1) as = Math.max(as, b[4] * sstep(1, 0.35, r + 0.15 * n1)); }
        const L = lakes.nurnen;
        if (L && Math.abs(x - L.x) < L.rx * 3 && Math.abs(y - L.y) < L.ry * 3) { const r = L.rr(x, y); if (r < 2.4) as *= lerp(0.45, 1, sstep(1, 2.4, r)); }
        return as;
      });
      const marshF = coarse(2, (x, y) => {
        let ma = 0;
        for (const b of GEO.MARSH) { const r = hyp((x - b[0]) / b[2], (y - b[1]) / b[3]); if (r < 1.2) ma = Math.max(ma, sstep(1.1, 0.4, r + 0.3 * nC.fbm(x / 8, y / 8, 2))); }
        return ma;
      });
      const wnF = coarse(2, (x, y) => nA.fbm(x / 52 - 14.2, y / 52 + 31.7, 3));
      const tg = CL.taiga;
      const taigaF = coarse(4, (x, y) => (tg ? sstep(tg[0], tg[1], lat(x, y)) * (1 - sstep(tg[2], tg[3], lat(x, y))) * sstep(0.0, 0.45, nB.fbm(x / 40, y / 40, 3)) : 0));
      await tick('Planting the forests');
      const LAKEM = new Uint8Array(NN);
      const mc = opts.meshCell || 3.2;
      for (const id in lakes) {
        const L = lakes[id];
        const i0 = clamp(Math.floor((L.x - L.ex * 1.3 - X0) / cell), 0, N - 1), i1 = clamp(Math.ceil((L.x + L.ex * 1.3 - X0) / cell), 0, N - 1);
        const j0 = clamp(Math.floor((Y1 - L.y - L.ey * 1.3) / cell), 0, N - 1), j1 = clamp(Math.ceil((Y1 - L.y + L.ey * 1.3) / cell), 0, N - 1);
        const i2 = clamp(i0 - 8, 0, N - 1), i3 = clamp(i1 + 8, 0, N - 1), j2 = clamp(j0 - 8, 0, N - 1), j3 = clamp(j1 + 8, 0, N - 1);
        for (let j = j2; j <= j3; j++) for (let i = i2; i <= i3; i++) {
          const rr = L.rr(xOf(i), yOf(j)), k = j * N + i;
          if (rr < 1.03) LAKEM[k] = 1;
          LAKEF[k] = Math.max(LAKEF[k], 1 - sstep(1.8 * mc, 1.8 * mc + 5, (rr - 1) * Math.min(L.rx, L.ry)));
        }
      }
      for (let j = 0; j < N; j++) {
        const y = yOf(j);
        for (let i = 0; i < N; i++) {
          const x = xOf(i), k = j * N + i;
          if (SDF[k] <= 0) continue;
          const ar = aridF(i, j), as = ashF(i, j), ma = marshF(i, j);
          ARID[k] = ar; ASH[k] = as; MARSH[k] = ma;
          // woods outside the named forests: scattered copses, pines on the lower slopes, northern taiga
          const cold = band(CL.cold, lat(x, y));
          const fertile = clamp(1 - ar * 1.9, 0, 1) * clamp(1 - as * 2.2, 0, 1);
          const wn = wnF(i, j);
          let wild = 0.5 * sstep(0.22, 0.6, wn) * fertile * (1 - 0.6 * cold);
          const slopeBand = sstep(0.02, 0.25, ENV[k] / 30) * (1 - sstep(8, 12, H[k]));
          wild = Math.max(wild, 0.62 * slopeBand * fertile * sstep(-0.35, 0.25, wn));
          wild = Math.max(wild, 0.3 * taigaF(i, j) * fertile);
          wild = Math.max(wild, 0.35 * WT[k] * fertile * sstep(-0.2, 0.4, wn));
          let f = FOR[k];
          if (wild > f) { f = wild; KIND[k] = 0; }
          f *= 0.72 + 0.28 * sstep(-0.5, 0.2, nC.simplex(x / 6, y / 6));
          const slope = hyp(GXa[k], GZa[k]);
          f *= (1 - sstep(9.5, 13.5, H[k])) * (1 - sstep(0.9, 1.7, slope)) * sstep(1.5, 5, SDF[k]) * (1 - sstep(0.55, 0.95, WT[k])) * (1 - 0.8 * ma);
          f *= sstep(10, 110, edgeDist(x, y));
          if (LAKEM[k]) f = 0;
          FOR[k] = f;
        }
      }
    }

    // ── 9. trees and shrubs ──
    await tick('Planting the forests');
    const g = opts.treeGrid || 1.9;
    const conif = [], broad = [], shrub = [];
    const TS = opts.treeScale || 1;   // ours: the extended map's sparser trees are drawn larger
    const pushTree = (arr, x, y, sx, sy, r, gcol, c) => { arr.push(x, y, sx * TS, sy * TS, r, c[0] * gcol, c[1] * gcol, c[2] * gcol); };
    const PAL = {
      pine: [[0.36, 0.43, 0.33], [0.33, 0.40, 0.31], [0.40, 0.46, 0.34]],
      broad: [[0.47, 0.54, 0.36], [0.43, 0.50, 0.34], [0.52, 0.57, 0.38], [0.49, 0.52, 0.33]],
      dark: [[0.29, 0.35, 0.28], [0.26, 0.32, 0.26], [0.32, 0.37, 0.27]],
      old: [[0.34, 0.42, 0.29], [0.38, 0.45, 0.30], [0.31, 0.38, 0.27]],
      gold: [[0.72, 0.65, 0.42], [0.68, 0.62, 0.40], [0.75, 0.69, 0.46], [0.65, 0.63, 0.42]],
      shrub: [[0.56, 0.57, 0.39], [0.60, 0.58, 0.40], [0.52, 0.55, 0.38]],
      dry: [[0.66, 0.60, 0.41], [0.62, 0.58, 0.40]],
    };
    const pick = (a) => a[(rnd() * a.length) | 0];
    const clumpF = coarse(2, (x, y) => nD.fbm(x / 16 + 50, y / 16 - 20, 3));
    // roads (GEO.ROADS, where a map has them) keep a clear lane through woods and scrub
    let nearRoad = null;
    if (GEO.ROADS) {
      const RB = 4, REACH = 1.9, cells = new Map(), key = (i, j) => (i + 4000) * 8000 + (j + 4000);
      for (const r of GEO.ROADS) for (const p of spline(r.pts, 1.0)) {
        const kk = key(Math.floor(p[0] / RB), Math.floor(p[1] / RB));
        if (!cells.has(kk)) cells.set(kk, []);
        cells.get(kk).push(p);
      }
      nearRoad = (x, y) => {
        const i = Math.floor(x / RB), j = Math.floor(y / RB);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const list = cells.get(key(i + a, j + b));
          if (list) for (const p of list) if (hyp(p[0] - x, p[1] - y) < REACH) return true;
        }
        return false;
      };
    }
    for (let y = B.y0 + 20; y < B.y1 - 20; y += g) for (let x = B.x0 + 20; x < B.x1 - 20; x += g) {
      const tx = x + rnd() * g, ty = y + rnd() * g;
      const fi = ((tx - X0) / cell + 0.5) | 0, fj = ((Y1 - ty) / cell + 0.5) | 0, k = fj * N + fi;
      if (SDF[k] <= 1.5) continue;
      if (nearRoad && nearRoad(tx, ty)) continue;
      const f = FOR[k];
      const r1 = rnd();
      if (r1 < f) {
        const kindIdx = KIND[k], kind = kindIdx ? GEO.FORESTS[kindIdx - 1].kind : 'wild';
        const hgt = H[k], cold = CL.coldTrees ? sstep(CL.coldTrees[0], CL.coldTrees[1], lat(tx, ty)) : 0;
        const gcol = 0.9 + rnd() * 0.22, rot = rnd() * 6.283;
        let size = 1.05 + rnd() * 0.75;
        if (kind === 'gold') { size *= 1.35; pushTree(broad, tx, ty, size * 0.62, size * 1.15, rot, gcol, pick(PAL.gold)); }
        else if (kind === 'dark') { const sth = sstep(-60, -220, ty); const c = pick(PAL.dark); const dk = 1 - 0.16 * sth; if (rnd() < 0.5) pushTree(conif, tx, ty, size * 0.5, size * 1.25, rot, gcol * dk, c); else pushTree(broad, tx, ty, size * 0.62, size * 0.95, rot, gcol * dk, c); }
        else if (kind === 'old') { size *= 1.15; pushTree(broad, tx, ty, size * 0.66, size, rot, gcol, pick(PAL.old)); }
        else if (kind === 'pine') pushTree(conif, tx, ty, size * 0.46, size * 1.3, rot, gcol, pick(PAL.pine));
        else {
          const pineP = clamp(0.12 + cold * 0.8 + sstep(3.5, 8, hgt) * 0.75 + (kind === 'mixed' ? 0.3 : 0), 0, 0.95);
          if (rnd() < pineP) pushTree(conif, tx, ty, size * 0.46, size * 1.25, rot, gcol, pick(PAL.pine));
          else pushTree(broad, tx, ty, size * 0.6, size * 0.9, rot, gcol, pick(PAL.broad));
        }
      } else if (SDF[k] > 2.5 && WT[k] < 0.6 && H[k] < 9) {
        // shrubs in clumps over open country
        const clump = clumpF(fi, fj);
        const as = ASH[k], ar = ARID[k];
        let ps = 0.085 * sstep(-0.1, 0.45, clump) * (1 - as * 1.3) * (1 - 0.55 * ar) * sstep(30, 120, edgeDist(tx, ty));
        ps *= 1 - sstep(0.7, 1.4, hyp(GXa[k], GZa[k]));
        if (MARSH[k] > 0.4) ps *= 1.6;
        if (r1 - f < ps * (1 - f) && !lakeAt(tx, ty)) {
          const s = 0.38 + rnd() * 0.36;
          pushTree(shrub, tx, ty, s * 0.85, s * 0.6, rnd() * 6.283, 0.92 + rnd() * 0.18, ar > 0.45 ? pick(PAL.dry) : pick(PAL.shrub));
        }
      }
    }

    // hedges (GEO.HEDGES): a close row of low dark bushes along a line, like the High Hay of Buckland
    for (const hd of GEO.HEDGES || []) for (const p of spline(hd.pts, 0.5)) {
      const s = 0.3 + rnd() * 0.12;
      pushTree(broad, p[0] + (rnd() - 0.5) * 0.25, p[1] + (rnd() - 0.5) * 0.25, s, s * 1.5, rnd() * 6.283, 0.9 + rnd() * 0.12, pick(PAL.old));
    }

    await tick('Inking the sheet');
    return {
      N, S, cell, X0, Y1, H, SDF, GX: GXa, GZ: GZa, SHD, AO, FOR, ARID, ASH, MARSH, WT, LAKE: LAKEF, rivers, lakes,
      conif: new Float32Array(conif), broad: new Float32Array(broad), shrub: new Float32Array(shrub), sample, lakeAt, edgeDist,
    };
  }

  return { generate, noiseTexture, makeNoise, spline, resample, riverWidths, sstep, clamp, lerp, mulberry32 };
})();

// ───────────────────────── Shaders ─────────────────────────
// Everything is shaded in display space with a shared parchment palette, haze and cloud shadow.
const SHADERS = (() => {
  const common = /* glsl */ `
    uniform sampler2D tNoise;
    uniform float uTime, uRelief, uHaze, uCloudAlt, uFieldSize, uFieldN, uDark, uPlate, uOcean;
    uniform vec3 uSun, uFogColor, uFarColor, uTone, uSurround;
    uniform vec4 uBounds, uPall;

    vec2 fieldUV(vec2 xz) { return ((xz / uFieldSize + 0.5) * (uFieldN - 1.0) + 0.5) / uFieldN; }

    // brooding pall that sits over the ash country (uPall: its middle x, z and its reach, from GEO.PALL)
    float pallAt(vec2 p) { return (1.0 - smoothstep(0.35, 1.0, length((p - uPall.xy) / (uPall.zw * (0.56 + 2.0 * uDark))))) * smoothstep(0.0, 0.06, uDark); }

    // how far a point lies outside the map: beyond it the night interface shows its dark plate
    float plateAt(vec2 xz) {
      vec2 o = max(max(uBounds.xy - xz, xz - uBounds.zw), 0.0);
      return smoothstep(40.0, 560.0, length(o)) * uPlate;
    }

    // ours: no high cloud. What is left is the shadow of the pall over the ash country, at the height their cloud was.
    float cloudShadow(vec3 wp) {
      vec2 p = wp.xz + uSun.xz * ((uCloudAlt - wp.y) / uSun.y);
      vec2 q = mat2(0.921, -0.391, 0.391, 0.921) * (p + vec2(uTime * 2.2, uTime * 0.6));
      vec2 w = texture2D(tNoise, q * 0.00058 + 0.17).rg - 0.5;
      float s1 = texture2D(tNoise, q * vec2(0.0030, 0.0150) + w * 0.9).g;
      return pallAt(p) * (0.34 + 0.5 * s1);
    }

    // haze thickest near the ground, so lowlands veil and far country dissolves while peaks stay clear
    vec3 atmosphere(vec3 col, vec3 wp) {
      float plate = plateAt(wp.xz);
      col = mix(col * uTone, uSurround, plate);
      float t = length(wp - cameraPosition);
      float yc = max(cameraPosition.y, 0.0), yp = max(wp.y, 0.0);
      const float b = 0.11;
      float dy = yc - yp;
      float I = abs(dy) > 0.01 ? (exp(-b * yp) - exp(-b * yc)) / (b * dy) : exp(-b * yp);
      float hz = 1.0 - exp(-0.0064 * uHaze * t * I);
      float far = 1.0 - exp(-pow(t / 9500.0, 2.4));
      return mix(mix(col, uFogColor, hz * (1.0 - plate)), uFarColor, far);
    }

    vec3 paperColor(vec2 xz) {
      float a = texture2D(tNoise, xz * 0.00093 + 0.31).r;
      float b = texture2D(tNoise, xz * 0.0057 + 0.77).g;
      float c = texture2D(tNoise, xz * 0.041).b;
      float f = texture2D(tNoise, xz * vec2(0.55, 0.06) + 0.2).a;
      vec3 p = mix(vec3(0.936, 0.892, 0.776), vec3(0.872, 0.806, 0.660), smoothstep(0.30, 0.80, a * 0.62 + b * 0.38));
      return p * (0.955 + 0.09 * c) * (0.985 + 0.03 * f);
    }

    // the open sea, far from any shore: a pale wash over the parchment (uOcean: an island map, where it runs on past the sheet)
    vec3 seaWash(vec2 xz, float depth, float nLa) {
      return mix(vec3(0.56, 0.71, 0.70), vec3(0.40, 0.58, 0.62), depth) * (0.94 + 0.12 * nLa);   // ours: deeper blue-green
    }
  `;

  const terrainVert = /* glsl */ `
    uniform float uRelief;
    varying vec3 vWorld; varying float vH;
    void main() {
      vH = position.y;
      vec3 p = vec3(position.x, position.y * uRelief, position.z);
      vWorld = p;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }
  `;

  // centerY: the map's middle in miles north; cold: the miles north over which the land greys toward the pole; ours:
  //    centerX, the map's middle in miles east, and milder, GEO.CLIMATE.milder (the cold read further south over a span
  //    of longitudes)
  const terrainFrag = (centerY, cold, centerX = 0, milder = null) => /* glsl */ `
    ${common}
    uniform sampler2D tA, tB, tC;
    varying vec3 vWorld; varying float vH;

    void main() {
      vec2 xz = vWorld.xz;
      vec2 uv = fieldUV(xz);
      vec4 A = texture2D(tA, uv), Bm = texture2D(tB, uv), C = texture2D(tC, uv);
      vec4 nL = texture2D(tNoise, xz * 0.0021 + vec2(0.13, 0.57));
      vec4 nM = texture2D(tNoise, xz * 0.0163 + vec2(0.71, 0.29));
      vec4 nS = texture2D(tNoise, xz * 0.117);
      vec4 nX = texture2D(tNoise, xz * 0.83 + vec2(0.4, 0.1));

      // the map dissolves into bare parchment toward its edges: colour first, ink a little later
      vec2 dmin = xz - uBounds.xy, dmax = uBounds.zw - xz;
      float dEdge = min(min(dmin.x, dmax.x), min(dmin.y, dmax.y));
      float fadeN = (nL.g - 0.5) * 120.0 + (nM.r - 0.5) * 28.0;
      float colorFade = max(smoothstep(-15.0, 100.0, dEdge + fadeN), uOcean);
      float inkFade = max(smoothstep(-140.0, -30.0, dEdge + fadeN * 0.6), uOcean);

      float sdf = A.z + (nM.g - 0.5) * 3.2 + (nS.r - 0.5) * 1.0;
      float aa = max(fwidth(sdf), 1e-4);
      float land = smoothstep(-0.5 * aa, 0.5 * aa, sdf);

      float h = vH;
      vec2 g = A.xy;
      float slope = length(g);
      float forest = Bm.r, arid = Bm.g, ash = Bm.b, marsh = C.r, river = C.g;

      // crags and creases: bump-map a ridged noise where the ground is steep, high or burnt
      float rough = (0.07 + smoothstep(0.12, 0.8, slope) * 0.9 + smoothstep(6.0, 15.0, h) * 0.55 + ash * 0.3) * land;
      vec2 uvm = xz * 0.0163 + vec2(0.71, 0.29);
      const float te = 1.0 / 512.0;
      float b0 = 1.0 - abs(nM.a * 2.0 - 1.0);
      float bx = 1.0 - abs(texture2D(tNoise, uvm + vec2(te, 0.0)).a * 2.0 - 1.0);
      float bz = 1.0 - abs(texture2D(tNoise, uvm + vec2(0.0, te)).a * 2.0 - 1.0);
      vec2 dg = vec2(bx - b0, bz - b0) * 15.0 * rough;
      dg += ((nS.gb - 0.5) * 0.9 + (nX.rg - 0.5) * 0.45) * rough;
      vec3 n = normalize(vec3(-(g.x + dg.x) * uRelief, 1.0, -(g.y + dg.y) * uRelief));

      float mapY = ${centerY.toFixed(1)} - xz.y;
      ${milder ? `float mapX = ${centerX.toFixed(1)} + xz.x;
      mapY -= ${milder.by.toFixed(1)} * smoothstep(${milder.x[0].toFixed(1)}, ${milder.x[1].toFixed(1)}, mapX) * (1.0 - smoothstep(${milder.x[2].toFixed(1)}, ${milder.x[3].toFixed(1)}, mapX));` : ''}
      float cold = smoothstep(${cold[0].toFixed(1)}, ${cold[1].toFixed(1)}, mapY + (nL.b - 0.5) * 90.0);

      // washes of colour, kept pale and a little grey so the sheet shows through
      // ours: greener than theirs
      vec3 col = mix(vec3(0.57, 0.66, 0.46), vec3(0.66, 0.71, 0.50), nL.r);
      col = mix(col, vec3(0.50, 0.62, 0.42), smoothstep(0.42, 0.8, nM.b) * 0.55);
      col = mix(col, vec3(0.55, 0.62, 0.46), river * 0.5 * (1.0 - ash));
      col = mix(col, vec3(0.82, 0.78, 0.62), smoothstep(0.12, 0.5, arid));   // ours: paler deserts
      col = mix(col, vec3(0.90, 0.86, 0.72), smoothstep(0.55, 0.95, arid));
      col = mix(col, vec3(0.71, 0.71, 0.64), cold * 0.85);
      col = mix(col, vec3(0.44, 0.50, 0.38), smoothstep(0.15, 0.6, forest) * 0.85);
      col = mix(col, vec3(0.52, 0.57, 0.47), marsh * 0.8);
      col = mix(col, vec3(0.68, 0.65, 0.53), smoothstep(3.0, 9.0, h) * 0.6 * (1.0 - forest));
      col *= 0.93 + 0.14 * nS.a;
      // ours: burnt land charcoal grey; where it is only half burnt and dry (the Brown Lands, Dagorlad) a dusty
      // grey, hatched in ink further down, instead of their reddish wash
      float waste = smoothstep(0.15, 0.35, ash) * smoothstep(0.2, 0.45, arid) * (1.0 - smoothstep(0.6, 0.85, ash));
      col = mix(col, vec3(0.50, 0.50, 0.52), smoothstep(0.1, 0.5, ash) * (1.0 - waste));
      col = mix(col, vec3(0.74, 0.70, 0.60), waste * 0.8);
      col = mix(col, vec3(0.28, 0.28, 0.31) * (0.82 + 0.36 * nM.b), smoothstep(0.5, 0.95, ash));
      // ours: slate-grey stone without their banded strata
      vec3 rock = mix(vec3(0.55, 0.58, 0.62), vec3(0.43, 0.46, 0.50), nS.a) * (0.84 + 0.3 * b0);
      rock = mix(rock, vec3(0.33, 0.31, 0.30) * (0.8 + 0.4 * b0), smoothstep(0.3, 0.8, ash));
      float rockAmt = max(smoothstep(0.42, 1.0, slope + (nS.b - 0.5) * 0.35), smoothstep(8.5, 15.0, h + (nM.g - 0.5) * 5.0));
      col = mix(col, rock, rockAmt);
      float snowLine = mix(26.5, 13.0, cold) + (nM.r - 0.5) * 4.0;   // ours: snow on the high summits, lower in the north
      float snow = smoothstep(snowLine, snowLine + 4.0, h - slope * 1.5 + (b0 - 0.5) * 3.0) * (1.0 - smoothstep(0.5, 0.9, ash));
      snow = max(snow, cold * cold * smoothstep(0.45, 0.75, nL.a * 0.6 + nM.g * 0.4 + cold * 0.1) * 0.5 * (1.0 - smoothstep(0.5, 0.9, ash)));   // ours: none on ash (Thangorodrim, in the cold north)
      col = mix(col, vec3(0.95, 0.94, 0.90), snow);
      col = mix(vec3(0.86, 0.80, 0.66), col, smoothstep(0.3, 2.6, sdf + (nS.g - 0.5) * 1.5));

      float diff = max(dot(n, uSun), 0.0) / uSun.y;
      float sh = mix(1.0, Bm.a, uRelief);
      float ao = mix(1.0, A.w, uRelief);
      float cs = 1.0 - 0.26 * cloudShadow(vWorld);
      float direct = min(diff, 1.26) * sh * cs;
      col *= vec3(0.57, 0.56, 0.57) * ao + vec3(0.50, 0.47, 0.41) * direct;

      vec3 paper = paperColor(xz);
      vec3 stain = paper / vec3(0.904, 0.849, 0.718);
      float depth = clamp(-sdf / 70.0, 0.0, 1.0);
      vec3 wash = seaWash(xz, depth, nL.a);
      // ours: the sea's colour stronger over the paper, and darker in a band along the shore
      vec3 sea = mix(paper, wash, (0.70 + 0.25 * depth) * colorFade) * mix(1.0, cs, 0.35);
      sea *= 1.0 - 0.16 * (1.0 - smoothstep(2.0, 9.0, -sdf)) * colorFade;
      float lum = dot(col, vec3(0.3, 0.55, 0.15));
      col = mix(col, vec3(lum) * vec3(1.04, 1.0, 0.9), 0.08) * mix(vec3(1.0), stain, 0.55);   // ours: less grey, less paper
      vec3 landc = mix(paper * mix(1.0, cs, 0.6), col, colorFade * 0.84);
      vec3 c = mix(sea, landc, land);

      // ink: the shoreline (ours: one darker, finer shoreline, no ripple lines offshore, no contour lines on the land)
      float ink = (1.0 - smoothstep(0.2 * aa, 0.9 * aa, abs(sdf))) * 0.85;
      float rip = 1.0 - smoothstep(1.2, 3.2, aa);
      if (uOcean > 0.5) {
        // an island map rings its coast with the lines of Christopher Tolkien's Númenórë, out into the open sea
        float far = 0.0;
        for (int i = 0; i < 6; i++) {
          float o = 21.5 + float(i) * (9.0 + float(i) * 1.1) + (nL.g - 0.5) * 2.0 * float(i);
          far = max(far, (1.0 - smoothstep(0.5 * aa, 1.3 * aa, abs(sdf + o))) * (0.11 - float(i) * 0.014));
        }
        ink = max(ink, far * rip);
      }
      c = mix(c, vec3(0.48, 0.37, 0.25), ink * inkFade);   // ours: a lighter brown than the hatching's ink
      // ours: the hatching on half-burnt dry land
      float hu = (xz.x + xz.y) / 2.4, hfw = max(fwidth(hu), 1e-5);
      float hatch = (1.0 - smoothstep(0.5 * hfw, 1.5 * hfw, abs(fract(hu + 0.5) - 0.5))) * (1.0 - smoothstep(0.25, 0.5, hfw));
      c = mix(c, vec3(0.30, 0.24, 0.18), hatch * waste * 0.5 * inkFade);

      c *= 0.97 + 0.06 * nX.b;
      gl_FragColor = vec4(atmosphere(c, vWorld), 1.0);
    }
  `;

  const groundVert = /* glsl */ `
    varying vec3 vWorld;
    void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }
  `;
  const groundFrag = /* glsl */ `
    ${common}
    varying vec3 vWorld;
    void main() {
      vec3 c = paperColor(vWorld.xz) * (1.0 - 0.07 * cloudShadow(vWorld));
      if (uOcean > 0.5) {
        // an island map: the open sea runs on past the sheet, as the terrain's sea far from the shore
        vec2 xz = vWorld.xz;
        float cs = 1.0 - 0.26 * cloudShadow(vWorld);
        vec3 paper = paperColor(xz);
        c = mix(paper, seaWash(xz, 1.0, texture2D(tNoise, xz * 0.0021 + vec2(0.13, 0.57)).a), 0.72) * mix(1.0, cs, 0.35);
        c *= 0.97 + 0.06 * texture2D(tNoise, xz * 0.83 + vec2(0.4, 0.1)).b;
      }
      gl_FragColor = vec4(atmosphere(c, vWorld), 1.0);
    }
  `;

  const skyVert = /* glsl */ `
    varying vec3 vDir;
    void main() { vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }
  `;
  const skyFrag = /* glsl */ `
    uniform vec3 uSun, uFarColor, uSkyZen;
    uniform float uPlate;
    varying vec3 vDir;
    void main() {
      vec3 d = normalize(vDir);
      float y = max(d.y, 0.0);
      vec3 col = mix(uFarColor, uSkyZen, pow(y, 0.6) * 0.92);
      col += vec3(0.10, 0.08, 0.04) * pow(max(dot(d, uSun), 0.0), 5.0) * (1.0 - 0.8 * uPlate);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const treeVert = /* glsl */ `
    uniform float uRelief, uFieldSize, uFieldN;
    uniform sampler2D tB;
    attribute vec3 iPos;   // x, ground height, z
    attribute vec3 iScl;   // radius, height, turn
    attribute vec3 iCol;
    attribute float aWood;   // ours: 1 on trunks
    varying vec3 vCol, vWorld, vN; varying float vUp, vShade;
    void main() {
      float c = cos(iScl.z), s = sin(iScl.z);
      mat2 R = mat2(c, -s, s, c);
      vec3 p = position; p.xz = R * p.xz * iScl.x; p.y *= iScl.y;
      vec3 n = normal; n.xz = R * n.xz;
      vec3 wp = vec3(iPos.x + p.x, (iPos.y + p.y) * uRelief, iPos.z + p.z);
      vWorld = wp; vUp = position.y; vN = n; vCol = mix(iCol, vec3(0.34, 0.26, 0.18), aWood);
      vec2 uv = ((iPos.xz / uFieldSize + 0.5) * (uFieldN - 1.0) + 0.5) / uFieldN;
      vShade = texture2D(tB, uv).a;
      gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
    }
  `;
  const treeFrag = /* glsl */ `
    ${common}
    varying vec3 vCol, vWorld, vN; varying float vUp, vShade;
    void main() {
      vec3 n = normalize(vN);
      float diff = max(dot(n, uSun), 0.0) / uSun.y;
      float cs = 1.0 - 0.26 * cloudShadow(vWorld);
      float sh = mix(1.0, vShade, uRelief);
      vec3 light = vec3(0.52, 0.55, 0.60) + vec3(0.54, 0.51, 0.43) * min(diff, 1.3) * sh * cs;
      vec3 c = vCol * light * mix(0.68, 1.10, vUp);
      c = mix(c, vec3(0.92, 0.88, 0.76), 0.13);
      gl_FragColor = vec4(atmosphere(c, vWorld), 1.0);
    }
  `;

  // rivers and lakes, drawn twice: first every ribbon a little wider in a dark ink (OUTLINE), then the water over all
  // of them, so each river has a dark edge about a pixel wide and no outline crosses the water where rivers meet
  const waterVert = /* glsl */ `
    uniform float uRelief, uPixelK;
    attribute vec4 aSide;  // side direction x,z (a lake's rim: outward) · signed side (-1..1; a lake: 0 middle, 1 rim) · half width (0 for lakes)
    attribute vec3 aInfo;  // distance along · opacity · 1 on the far end of a source's cap
    varying vec3 vWorld; varying float vEdge, vAlong, vAlpha, vWide, vCap;
    void main() {
      vec3 cpos = vec3(position.x, position.y * uRelief + 0.10 * uRelief + 0.03, position.z);
      float px = length(cpos - cameraPosition) * uPixelK;
      float hw = aSide.w > 0.0 ? max(aSide.w, 0.6 * px) : 0.0;
      #ifdef OUTLINE
        hw += 0.95 * px + 0.06 * aSide.w;
      #endif
      vec3 wp = cpos + vec3(aSide.x, 0.0, aSide.y) * aSide.z * hw + vec3(-aSide.y, 0.0, aSide.x) * aInfo.z * hw;   // a cap reaches back upstream
      vCap = aInfo.z;
      vWide = aSide.w > 0.0 ? clamp(aSide.w / (0.6 * px), 0.0, 1.0) : 1.0;
      vWorld = wp; vEdge = aSide.z; vAlong = aInfo.x; vAlpha = aInfo.y * mix(0.6, 1.0, vWide);
      gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
    }
  `;
  // A river bound for the sea is cut off where it meets it, at the shore exactly as the terrain draws it (the same field
  // distance and the same two noises): the water covers the shore's ink across the mouth, so the banks run into the
  // coastline and the mouth opens on the sea, with no fade.
  const waterFrag = /* glsl */ `
    ${common}
    uniform sampler2D tA;
    varying vec3 vWorld; varying float vEdge, vAlong, vAlpha, vWide, vCap;
    void main() {
      // a source's cap: the half disc of the ribbon's own width
      float cd = length(vec2(vCap, vEdge)), cap = vCap > 0.0 ? 1.0 - smoothstep(1.0 - fwidth(cd), 1.0, cd) : 1.0;
      if (cap <= 0.0) discard;
      vec2 xz = vWorld.xz;
      float sdf = texture2D(tA, fieldUV(xz)).z + (texture2D(tNoise, xz * 0.0163 + vec2(0.71, 0.29)).g - 0.5) * 3.2 + (texture2D(tNoise, xz * 0.117).r - 0.5) * 1.0;
      float aa = max(fwidth(sdf), 1e-4);
      float shore = smoothstep(-1.9 * aa, -0.9 * aa, sdf);
      if (shore <= 0.0) discard;
      #ifdef OUTLINE
        vec3 c = mix(vec3(0.24, 0.29, 0.31), paperColor(vWorld.xz), 0.14);
        gl_FragColor = vec4(atmosphere(c, vWorld), vAlpha * 0.72 * shore * cap);
      #else
        float e = vCap > 0.0 ? cd : abs(vEdge);   // the darker rim runs round a cap too
        float fl = texture2D(tNoise, vec2(vAlong * 0.045 - uTime * 0.018, vEdge * 0.22 + 0.5)).r;
        // ours: blue-green like the sea
        vec3 c = vec3(0.48, 0.65, 0.66) * (0.93 + 0.15 * fl);
        c = mix(c, vec3(0.28, 0.44, 0.47), smoothstep(0.6, 1.0, e) * 0.5 * smoothstep(0.5, 1.0, vWide));
        c = mix(c, vec3(0.34, 0.51, 0.53), 0.35 * (1.0 - vWide));
        c *= 1.0 - 0.28 * cloudShadow(vWorld);
        c = mix(c, paperColor(vWorld.xz), 0.14);
        gl_FragColor = vec4(atmosphere(c, vWorld), vAlpha * shore * cap);
      #endif
    }
  `;

  // roads and paths, dotted like the drawing's: round dots a fixed distance apart on the ground, which become a faint
  // unbroken line once they would sit closer than a few pixels. Minor roads (aKind 1) are smaller and fade out from
  // afar; borders (aKind 2) are dash-dot lines, also only seen close to.
  const roadVert = /* glsl */ `
    uniform float uRelief, uPixelK;
    attribute vec4 aSide;   // side direction x,z · signed side (-1..1) · half width
    attribute float aAlong; // distance along the road
    attribute float aKind;  // 0 road, 1 minor road, 2 border, 3 wall
    varying vec3 vWorld; varying float vEdge, vAlong, vHw, vPx, vKind;
    void main() {
      vec3 c = vec3(position.x, position.y * uRelief + 0.14 * uRelief + 0.04, position.z);
      float px = length(c - cameraPosition) * uPixelK;
      float hw = max(aSide.w, (aKind > 0.5 ? 0.6 : 0.8) * px);
      vec3 wp = c + vec3(aSide.x, 0.0, aSide.y) * aSide.z * hw;
      vWorld = wp; vEdge = aSide.z; vAlong = aAlong; vHw = hw; vPx = px; vKind = aKind;
      gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
    }
  `;
  const roadFrag = /* glsl */ `
    ${common}
    varying vec3 vWorld; varying float vEdge, vAlong, vHw, vPx, vKind;
    void main() {
      float a; vec3 inkc = vec3(0.33, 0.27, 0.20);
      if (vKind < 1.5) {
        // ours: a road is a thin double line (one where it is too narrow on screen), a minor road a single thin line
        float single = 1.0 - smoothstep(0.55, 1.0, abs(vEdge));
        if (vKind < 0.5) {
          float e = abs(vEdge) * vHw, lw = 0.5 * vPx;
          float dbl = 1.0 - smoothstep(lw, lw + vPx, abs(e - vHw * 0.8));
          a = mix(0.7 * single, 0.9 * dbl, smoothstep(2.5, 4.5, vHw / vPx));
        } else {
          a = 0.55 * single * (1.0 - smoothstep(0.22, 0.45, vPx));
        }
      } else if (vKind > 2.5) {
        // a wall: an unbroken dark line, seen close to
        a = (1.0 - smoothstep(0.6, 1.0, abs(vEdge))) * 0.95 * (1.0 - smoothstep(0.3, 0.6, vPx));
      } else {
        // ours: a border is a fine dotted ink line on a light red band, instead of their dash-dot
        const float P = 1.1;
        float u = (fract(vAlong / P) - 0.5) * P;
        float r = max(0.13, 0.7 * vPx);
        float dotA = 1.0 - smoothstep(r, r + vPx, length(vec2(u, vEdge * vHw)));
        dotA = mix(0.5 * (1.0 - smoothstep(0.05, 0.2, abs(vEdge))), dotA, smoothstep(3.0, 6.0, P / vPx));
        float band = (1.0 - smoothstep(0.35, 1.0, abs(vEdge))) * 0.24;
        a = max(dotA, band) * 0.9 * (1.0 - smoothstep(0.25, 0.5, vPx));
        inkc = mix(vec3(0.62, 0.36, 0.30), inkc, smoothstep(0.0, 0.4, dotA));
      }
      vec3 c = mix(inkc, paperColor(vWorld.xz), 0.1);
      gl_FragColor = vec4(atmosphere(c, vWorld), 0.88 * a * uRelief);
    }
  `;

  const solidVert = /* glsl */ `
    uniform float uRelief;
    attribute vec3 color; attribute float aGlow;
    varying vec3 vCol, vWorld, vN; varying float vGlow;
    void main() {
      vec3 wp = vec3(position.x, position.y * uRelief, position.z);
      vWorld = wp; vN = normal; vCol = color; vGlow = aGlow;
      gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
    }
  `;
  const solidFrag = /* glsl */ `
    ${common}
    varying vec3 vCol, vWorld, vN; varying float vGlow;
    void main() {
      vec3 n = normalize(vN);
      float diff = max(dot(n, uSun), 0.0) / uSun.y;
      float cs = 1.0 - 0.26 * cloudShadow(vWorld);
      vec3 light = vec3(0.56, 0.58, 0.63) + vec3(0.52, 0.49, 0.42) * min(diff, 1.35) * cs;
      vec3 c = mix(vCol * light, vCol * (1.25 + 0.2 * sin(uTime * 1.7)), vGlow);
      c = mix(c, vec3(0.92, 0.88, 0.76), 0.06 * (1.0 - vGlow));
      gl_FragColor = vec4(atmosphere(c, vWorld), 1.0);
    }
  `;

  const smokeVert = /* glsl */ `
    uniform float uTime, uRelief;
    attribute vec4 aPuff;  // origin x,y,z · phase
    varying vec2 vUv; varying float vLife; varying vec3 vWorld;
    void main() {
      float life = fract(aPuff.w + uTime * 0.035);
      vec3 o = vec3(aPuff.x, aPuff.y * uRelief, aPuff.z);
      o += vec3(life * life * 34.0 + sin(aPuff.w * 40.0) * 2.0 * life, life * 26.0 * uRelief, life * 9.0 + cos(aPuff.w * 33.0) * 2.0 * life);
      float size = (3.0 + life * 16.0) * (0.3 + 0.7 * uRelief);
      vec4 mv = viewMatrix * vec4(o, 1.0);
      mv.xy += position.xy * size;
      vUv = position.xy; vLife = life; vWorld = o;
      gl_Position = projectionMatrix * mv;
    }
  `;
  const smokeFrag = /* glsl */ `
    ${common}
    varying vec2 vUv; varying float vLife; varying vec3 vWorld;
    void main() {
      float r = length(vUv);
      float n = texture2D(tNoise, vUv * 0.11 + vWorld.xz * 0.004 + vLife * 0.2).r;
      float a = (1.0 - smoothstep(0.1, 1.0, r + (n - 0.5) * 0.6)) * smoothstep(0.0, 0.06, vLife) * (1.0 - vLife) * 0.46 * uRelief;
      vec3 col = mix(vec3(0.22, 0.19, 0.18), vec3(0.50, 0.47, 0.45), vLife);
      col = mix(col, vec3(0.85, 0.36, 0.14), (1.0 - smoothstep(0.0, 0.12, vLife)) * 0.5);
      gl_FragColor = vec4(atmosphere(col, vWorld), a);
    }
  `;

  const journeyVert = /* glsl */ `
    uniform float uRelief, uPixelK, uLane, uWidth;   // uWidth: 1 for a journey; Follow along's lines are wider
    uniform float uTotal;   // ours: the journey's length in miles, for its dashes
    attribute vec3 aSide;   // side direction x,z · signed edge
    attribute float aT;     // 0..1 along the journey
    varying float vT, vEdge, vDash; varying vec3 vWorld;
    void main() {
      vec3 c = vec3(position.x, position.y * uRelief + 0.2 * uRelief + 0.05, position.z);
      float px = length(c - cameraPosition) * uPixelK;
      float hw = clamp(1.55 * px * uWidth, 0.16, 7.0 * uWidth);
      vec3 wp = c + vec3(aSide.x, 0.0, aSide.y) * (aSide.z * hw + uLane * min(2.7 * px, 3.0));
      vec4 mv = viewMatrix * vec4(wp, 1.0);
      mv.z += 0.4 + 3.2 * uRelief;   // stay on top of the relief and the trees it crosses
      vT = aT; vEdge = aSide.z; vWorld = wp;
      vDash = aT * uTotal / px;   // ours: screen pixels along the line
      gl_Position = projectionMatrix * mv;
    }
  `;
  const journeyFrag = /* glsl */ `
    ${common}
    uniform vec3 uColor;
    uniform float uReveal, uOpacity, uHighlight;
    varying float vT, vEdge, vDash; varying vec3 vWorld;
    void main() {
      if (vT > uReveal) discard;
      if (fract(vDash / 10.0) > 0.6) discard;   // ours: dashes 6 pixels long, 4 apart
      float e = abs(vEdge), aa = fwidth(vEdge);
      float alpha = 1.0 - smoothstep(1.0 - aa * 1.5, 1.0, e);
      vec3 col = mix(uColor, uColor * 0.6, smoothstep(0.5, 0.95, e) * (0.4 + 0.6 * uHighlight));
      col = mix(col, vec3(0.92, 0.88, 0.76), 0.12);
      gl_FragColor = vec4(atmosphere(col, vWorld), alpha * uOpacity);
    }
  `;

  // ours: the route of the directions, solid gold with a dark edge
  const routeFrag = /* glsl */ `
    ${common}
    uniform vec3 uColor;
    uniform float uReveal, uOpacity, uHighlight;
    varying float vT, vEdge, vDash; varying vec3 vWorld;
    void main() {
      // (while a traveller walks it, the way still ahead stays drawn, faint)
      float ahead = step(uReveal, vT);
      float e = abs(vEdge), aa = fwidth(vEdge);
      float alpha = 1.0 - smoothstep(1.0 - aa * 1.5, 1.0, e);
      vec3 col = mix(uColor, vec3(0.16, 0.12, 0.08), smoothstep(0.56 - aa, 0.56 + aa, e));
      gl_FragColor = vec4(atmosphere(col, vWorld), alpha * uOpacity * (1.0 - 0.6 * ahead));
    }
  `;
  return { common, journeyVert, journeyFrag, routeFrag, terrainVert, terrainFrag, groundVert, groundFrag, skyVert, skyFrag, treeVert, treeFrag, waterVert, waterFrag, roadVert, roadFrag, solidVert, solidFrag, smokeVert, smokeFrag };
})();

// ours: the map's own look for the models on it (models.js): the places, the ships, the travellers and their horses
// (places3d.js, characters.js, horses.js). Their colours are kept a little grey, and but
// for the darkest pale, as the land's washes are, and lit as the map's trees and other solids are (SHADERS.solidFrag),
// with the same light, parchment wash and shadow of the pall, in place of three's lighting; they and their ink edges
// take the land's tint and some of its haze (not all, so that they still mark their places from further out); so that
// they sit in the land rather than on it. A material's own change to its shaders (a traveller's ink outline) is kept.
// Returns look(root), for each model as it comes; U: the land's uniforms, shared so that they follow it.
function landLook(U) {
  const done = new WeakSet();
  const lit = /* glsl */ `
    float landL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 landC = mix(vec3(landL), diffuseColor.rgb, 0.62);
    landC = mix(landC, vec3(0.90, 0.86, 0.74), 0.1 * smoothstep(0.08, 0.45, landL));
    vec3 landN = inverseTransformDirection(normal, viewMatrix);
    float landDiff = max(dot(landN, uSun), 0.0) / uSun.y;
    vec3 landLight = vec3(0.56, 0.58, 0.63) + vec3(0.52, 0.49, 0.42) * min(landDiff, 1.35) * (1.0 - 0.26 * cloudShadow(vLand));
    outgoingLight = mix(landC * landLight, vec3(0.92, 0.88, 0.76), 0.06) + totalEmissiveRadiance;
  `;
  const patch = (m) => {
    if (done.has(m)) return;
    done.add(m);
    const shaded = !!m.isMeshStandardMaterial, own = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, renderer) => {
      own.call(m, sh, renderer);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vLand;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vLand = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = SHADERS.common + 'varying vec3 vLand;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `${shaded ? lit : ''}\n  outgoingLight = mix(outgoingLight, atmosphere(outgoingLight, vLand), 0.6);\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => key + (shaded ? '|land-shaded' : '|land');
  };
  return (root) => root.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) patch(m); });
}

// ───────────────────────── Camera controls ─────────────────────────
// Map-style: drag pans the ground, wheel or pinch zooms toward the pointer,
// right-drag / shift-drag / twist turns, two-finger vertical drag tilts.
function createControls(THREE, camera, dom, opts) {
  const cur = { tx: 0, ty: 0, tz: 0, dist: 2800, az: 0, pol: 0.7 };
  const goal = { tx: 0, tz: 0, dist: 2800, az: 0, pol: 0.7 };
  const lim = { minDist: opts.minDist, maxDist: opts.maxDist, minPol: 0.03, maxPol: 1.46 };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let rate = 9, flying = false;
  const listeners = [];
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3();

  function place() {
    const sp = Math.sin(cur.pol), cp = Math.cos(cur.pol);
    let x = cur.tx + cur.dist * sp * Math.sin(cur.az), y = cur.ty + cur.dist * cp, z = cur.tz + cur.dist * sp * Math.cos(cur.az);
    const floor = opts.heightAt(x, z) + 3.5;
    if (y < floor) y = floor;
    camera.position.set(x, y, z);
    camera.lookAt(cur.tx, cur.ty, cur.tz);
    camera.updateMatrixWorld();
  }

  // where a screen point's ray meets the plane through the orbit target
  function groundPoint(px, py) {
    const r = dom.getBoundingClientRect();
    tmp.set(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2, 0.5).unproject(camera);
    dir.copy(tmp).sub(camera.position).normalize();
    if (dir.y > -0.035) return null;
    const t = (cur.ty - camera.position.y) / dir.y;
    if (t > 9000) return null;
    return { x: camera.position.x + dir.x * t, z: camera.position.z + dir.z * t };
  }

  function clampGoal() {
    goal.dist = clamp(goal.dist, lim.minDist, lim.maxDist);
    goal.pol = clamp(goal.pol, lim.minPol, lim.maxPol);
    goal.tx = clamp(goal.tx, opts.bounds.minX, opts.bounds.maxX);
    goal.tz = clamp(goal.tz, opts.bounds.minZ, opts.bounds.maxZ);
  }
  function touched() { flying = false; rate = 9; for (const f of listeners) f(); }

  function panBy(x0, y0, x1, y1) {
    const a = groundPoint(x0, y0), b = groundPoint(x1, y1);
    if (!a || !b) return;
    let dx = a.x - b.x, dz = a.z - b.z;
    const m = Math.hypot(dx, dz), cap = cur.dist * 0.6;
    if (m > cap) { dx *= cap / m; dz *= cap / m; }
    goal.tx += dx; goal.tz += dz; clampGoal();
    cur.tx = goal.tx; cur.tz = goal.tz;
    place();
  }
  function zoomAt(factor, px, py) {
    const nd = clamp(goal.dist * factor, lim.minDist, lim.maxDist), k = nd / goal.dist;
    const p = px === undefined ? null : groundPoint(px, py);
    if (p) { goal.tx = p.x + (goal.tx - p.x) * k; goal.tz = p.z + (goal.tz - p.z) * k; }
    goal.dist = nd; clampGoal();
  }

  const pts = new Map();
  let mode = null, gest = null;
  dom.addEventListener('pointerdown', (e) => {
    dom.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    touched();
    if (pts.size === 1) mode = e.pointerType === 'mouse' && (e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) ? 'turn' : 'pan';
    else if (pts.size === 2) { mode = 'two'; gest = null; for (const p of pts.values()) { p.sx = p.x; p.sy = p.y; } }
    dom.classList.add('grabbing');
  });
  dom.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const ox = p.x, oy = p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (mode === 'pan' && pts.size === 1) panBy(ox, oy, p.x, p.y);
    else if (mode === 'turn') {
      goal.az -= (p.x - ox) * 0.0052; goal.pol = clamp(goal.pol - (p.y - oy) * 0.0042, lim.minPol, lim.maxPol);
    } else if (mode === 'two' && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const o = e.pointerId === [...pts.keys()][0] ? { ax: ox, ay: oy, bx: b.x, by: b.y } : { ax: a.x, ay: a.y, bx: ox, by: oy };
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, pcx = (o.ax + o.bx) / 2, pcy = (o.ay + o.by) / 2;
      const d = Math.hypot(a.x - b.x, a.y - b.y), pd = Math.hypot(o.ax - o.bx, o.ay - o.by);
      const ang = Math.atan2(b.y - a.y, b.x - a.x), pang = Math.atan2(o.by - o.ay, o.bx - o.ax);
      if (!gest) {
        const d0 = Math.hypot(a.sx - b.sx, a.sy - b.sy), a0 = Math.atan2(b.sy - a.sy, b.sx - a.sx);
        let da = ang - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
        const m1 = a.y - a.sy, m2 = b.y - b.sy, mx = (a.x - a.sx + b.x - b.sx) / 2;
        if (Math.abs(d - d0) > 14 || Math.abs(da) > 0.14) gest = 'pinch';
        else if (Math.abs(m1) > 14 && Math.abs(m2) > 14 && m1 * m2 > 0 && Math.abs(mx) < Math.abs(m1 + m2) * 0.35) gest = 'tilt';
        else if (Math.hypot(mx, (m1 + m2) / 2) > 24) gest = 'pinch';
      }
      if (gest === 'pinch') {
        if (d > 1 && pd > 1) zoomAt(pd / d, cx, cy);
        let da = ang - pang; da = Math.atan2(Math.sin(da), Math.cos(da));
        goal.az += da; cur.az += da; cur.dist = goal.dist;
        place();
        panBy(pcx, pcy, cx, cy);
      } else if (gest === 'tilt') goal.pol = clamp(goal.pol - (cy - pcy) * 0.007, lim.minPol, lim.maxPol);
    }
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size === 1) mode = 'pan'; else if (pts.size === 0) { mode = null; dom.classList.remove('grabbing'); }
    gest = null;
  };
  dom.addEventListener('pointerup', up);
  dom.addEventListener('pointercancel', up);
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  dom.addEventListener('wheel', (e) => {
    e.preventDefault(); touched();
    const unit = e.deltaMode === 1 ? 32 : 1;
    zoomAt(Math.exp(clamp(e.deltaY * unit, -240, 240) * (e.ctrlKey ? 0.008 : 0.0014)), e.clientX, e.clientY);
  }, { passive: false });
  dom.addEventListener('dblclick', (e) => { touched(); zoomAt(0.5, e.clientX, e.clientY); });
  dom.addEventListener('keydown', (e) => {
    const step = goal.dist * 0.14, fx = -Math.sin(goal.az), fz = -Math.cos(goal.az);
    let used = true;
    switch (e.key) {
      case 'ArrowUp': goal.tx += fx * step; goal.tz += fz * step; break;
      case 'ArrowDown': goal.tx -= fx * step; goal.tz -= fz * step; break;
      case 'ArrowLeft': goal.tx += fz * step; goal.tz -= fx * step; break;
      case 'ArrowRight': goal.tx -= fz * step; goal.tz += fx * step; break;
      case 'q': case 'Q': goal.az += 0.2; break;
      case 'e': case 'E': goal.az -= 0.2; break;
      case 'PageUp': goal.pol -= 0.12; break;
      case 'PageDown': goal.pol += 0.12; break;
      default: used = false;
    }
    if (used) { e.preventDefault(); touched(); clampGoal(); }
  });

  function update(dt) {
    const k = 1 - Math.exp(-dt * rate);
    cur.tx += (goal.tx - cur.tx) * k; cur.tz += (goal.tz - cur.tz) * k;
    cur.dist *= Math.pow(goal.dist / cur.dist, k);
    cur.pol += (goal.pol - cur.pol) * k;
    cur.az += (goal.az - cur.az) * k;
    const wantY = opts.heightAt(cur.tx, cur.tz) * (1 - Math.min(1, Math.max(0, (cur.dist - 250) / 1300)));
    cur.ty += (wantY - cur.ty) * (1 - Math.exp(-dt * 4));
    if (flying && Math.abs(goal.dist - cur.dist) < goal.dist * 0.01 && Math.hypot(goal.tx - cur.tx, goal.tz - cur.tz) < 2) { flying = false; rate = 9; }
    place();
  }
  function setView(v, instant) {
    if (v.x !== undefined) { goal.tx = v.x; goal.tz = v.z; }
    if (v.dist !== undefined) goal.dist = v.dist;
    if (v.az !== undefined) { let d = v.az - goal.az; d = Math.atan2(Math.sin(d), Math.cos(d)); goal.az += d; }
    if (v.pol !== undefined) goal.pol = v.pol;
    clampGoal();
    if (instant) { cur.tx = goal.tx; cur.tz = goal.tz; cur.dist = goal.dist; cur.az = goal.az; cur.pol = goal.pol; cur.ty = 0; place(); }
  }
  function flyTo(v, speed) { flying = true; rate = speed || 2.2; setView(v, false); }
  return { cur, goal, lim, update, setView, flyTo, groundPoint, clampGoal, onInteract: (f) => listeners.push(f), isFlying: () => flying };
}

// ───────────────────────── Names ─────────────────────────
// Drawn on a 2D canvas above the scene so text stays crisp and near-constant in size.
// Each name fades by distance, haze and terrain in the way; rivers, roads and ranges follow their line.
function createLabels(THREE, canvas, items, env) {
  const ctx = canvas.getContext('2d');
  const REST = ', "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
  const FF = { ro: '"Alegreya"' + REST, it: '"Alegreya"' + REST, sc: '"Alegreya SC"' + REST };   // ours
  // ours: darker inks than theirs, and smaller sizes, as Alegreya's letters are larger than IM Fell's
  const STYLES = {
    realm: { f: 'sc', size: 19.5, sp: 0.3, ink: '58,42,28', a: 0.8, near: 330, far: 1e9, prio: 100 },
    land: { f: 'sc', size: 12.5, sp: 0.18, ink: '62,46,30', a: 0.86, near: 100, far: 1900, prio: 50 },
    sea: { f: 'it', size: 18, sp: 0.12, ink: '30,72,86', a: 0.86, near: 250, far: 1e9, prio: 90 },
    water: { f: 'it', size: 12.5, sp: 0.04, ink: '28,68,82', a: 0.92, near: 0, far: 2800, prio: 60 },
    forest: { f: 'it', size: 13.5, sp: 0.08, ink: '38,64,34', a: 0.92, near: 60, far: 2700, prio: 70 },
    hills: { f: 'sc', size: 11.2, sp: 0.12, ink: '72,54,36', a: 0.86, near: 0, far: 1500, prio: 45 },
    district: { f: 'sc', size: 10.3, sp: 0.14, ink: '72,54,36', a: 0.82, near: 0, far: 620, prio: 26 },
    peak: { f: 'it', size: 10.8, sp: 0.02, ink: '72,54,36', a: 0.9, near: 0, far: 1200, prio: 30 },
    range: { f: 'sc', size: 13, sp: 0.26, ink: '70,50,32', a: 0.88, near: 0, far: 3600, prio: 80 },
    river: { f: 'it', size: 11.8, sp: 0.06, ink: '28,68,82', a: 0.94, near: 0, far: 1700, prio: 40 },
    road: { f: 'it', size: 10.8, sp: 0.05, ink: '66,46,28', a: 0.9, near: 0, far: 1800, prio: 28 },
    city: { f: 'ro', size: 13.5, sp: 0.02, ink: '32,24,16', a: 1, near: 0, far: 2500, prio: 85 },
    town: { f: 'ro', size: 11.8, sp: 0.02, ink: '40,30,20', a: 0.96, near: 0, far: 1000, prio: 55 },
    site: { f: 'it', size: 10.8, sp: 0.02, ink: '50,38,26', a: 0.92, near: 0, far: 460, prio: 25 },
  };
  const TIER_FAR = [1, 1, 0.72, 0.5, 0.34];
  const HALO = 'rgba(241,232,208,0.9)';
  let dpr = 1, res = 1, W = 1, H = 1, scOK = true, enabled = true, guesses = false, when = null;   // guesses and when (a dayNumber, or null for every date): ours
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const fontOf = (st, size) => (st.f === 'it' ? 'italic ' : '') + size + 'px ' + FF[st.f];
  const mctx = document.createElement('canvas').getContext('2d');
  const glyphs = new Map();

  function shown(text, st) { return st.f === 'sc' && !scOK ? text.toUpperCase() : text; }
  function sizeOf(st) { return st.f === 'sc' && !scOK ? st.size * 0.86 : st.size; }

  // ours: a label's second line (another name for the place) shows only while the pointer is on it, or after a tap on
  // a touch screen, so each such label keeps two bitmaps
  function makeBitmap(L) {
    const sub = L.sub;
    if (sub) { L.sub = null; drawBitmap(L); L.bmpPlain = { bmp: L.bmp, w: L.w, h: L.h }; L.sub = sub; }
    drawBitmap(L);
    if (sub) { L.bmpSub = { bmp: L.bmp, w: L.w, h: L.h }; const v = L.bmpPlain; L.bmp = v.bmp; L.w = v.w; L.h = v.h; }
  }

  // one bitmap for a whole straight label (with optional second line)
  function drawBitmap(L) {
    const st = L.st, size = sizeOf(st), text = shown(L.text, st);
    mctx.font = fontOf(st, size);
    const chars = [...text], adv = chars.map((c) => mctx.measureText(c).width + st.sp * size);
    const whole = st.sp < 0.03;
    const tw = whole ? mctx.measureText(text).width : adv.reduce((a, b) => a + b, 0) - st.sp * size;
    let sw = 0; const ssize = size * 0.8, sfont = 'italic ' + ssize + 'px ' + FF.it;
    if (L.sub) { mctx.font = sfont; sw = mctx.measureText(L.sub).width; }
    const pad = size * 0.7, w = Math.max(tw, sw) + pad * 2, h = size * 1.3 + (L.sub ? ssize * 1.2 : 0) + pad * 2;
    const c = document.createElement('canvas'); c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
    const g = c.getContext('2d'); g.scale(res, res); g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    const line = (str, font, y, width, spaced, advs, spSize) => {
      g.font = font;
      const x0 = (w - width) / 2;
      const each = (fn) => { if (!spaced) fn(str, x0); else { let x = x0; [...str].forEach((ch, i) => { fn(ch, x); x += advs[i]; }); } };
      g.shadowColor = HALO; g.shadowBlur = size * 0.45 * res; g.strokeStyle = HALO; g.lineWidth = size * 0.26;
      each((s, x) => g.strokeText(s, x, y)); each((s, x) => g.strokeText(s, x, y));
      g.shadowBlur = 0; g.shadowColor = 'transparent'; g.fillStyle = 'rgb(' + st.ink + ')';
      each((s, x) => g.fillText(s, x, y));
    };
    line(text, fontOf(st, size), pad + size, tw, !whole, adv);
    if (L.sub) line(L.sub, sfont, pad + size * 1.3 + ssize * 0.95, sw, false);
    L.bmp = c; L.w = w; L.h = h; L.textW = tw;
  }

  // per-glyph bitmaps (halo and ink apart) for names set along a curve
  function glyph(st, ch) {
    const size = sizeOf(st), key = st.f + size + st.ink + ch;
    let gl = glyphs.get(key);
    if (gl) return gl;
    mctx.font = fontOf(st, size);
    const aw = mctx.measureText(ch).width, pad = size * 0.6, w = aw + pad * 2, h = size * 1.4 + pad * 2;
    const mk = (halo) => {
      const c = document.createElement('canvas'); c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
      const g = c.getContext('2d'); g.scale(res, res); g.font = fontOf(st, size); g.lineJoin = 'round';
      if (halo) { g.shadowColor = HALO; g.shadowBlur = size * 0.45 * res; g.strokeStyle = HALO; g.lineWidth = size * 0.26; g.strokeText(ch, pad, pad + size); g.strokeText(ch, pad, pad + size); }
      else { g.fillStyle = 'rgb(' + st.ink + ')'; g.fillText(ch, pad, pad + size); }
      return c;
    };
    gl = { halo: mk(true), ink: mk(false), aw, w, h, pad, size };
    glyphs.set(key, gl);
    return gl;
  }
  function makePathGlyphs(L) {
    const st = L.st, size = sizeOf(st);
    L.gl = [...shown(L.text, st)].map((ch) => glyph(st, ch));
    L.adv = L.gl.map((g) => g.aw + st.sp * size);
    L.textW = L.adv.reduce((a, b) => a + b, 0) - st.sp * size;
    L.h = size * 1.3;
  }

  function rebuild() {
    dpr = Math.min(window.devicePixelRatio || 1, 2); res = dpr * 1.2;
    scOK = !document.fonts || document.fonts.check('12px "Alegreya SC"');
    glyphs.clear();
    for (const L of items) { if (L.path) makePathGlyphs(L); else makeBitmap(L); }
  }
  function resize(w, h) { W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; }

  items.forEach((L, i) => {
    L.idx = i; L.st = STYLES[L.kind]; L.alpha = 0; L.target = 0; L.occ = 1; L.occA = 1;
    L.far = L.st.far * TIER_FAR[L.tier || 1]; L.prio = L.st.prio - (L.tier || 1) * 5;
    L.box = [0, 0, 0, 0];
  });

  const v = new THREE.Vector3(), cam = env.camera;
  const view = new THREE.Matrix4(), vp = new THREE.Matrix4();
  // project a world point to CSS pixels; false when behind the camera
  const out = [0, 0];
  function project(x, y, z) {
    v.set(x, y, z).applyMatrix4(view);
    if (v.z > -1) return false;
    v.applyMatrix4(cam.projectionMatrix);
    out[0] = (v.x * 0.5 + 0.5) * W; out[1] = (0.5 - v.y * 0.5) * H;
    return true;
  }
  function occluded(x, y, z, relief) {
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    for (let i = 1; i < 22; i++) {
      const t = 0.1 + (i / 22) * 0.86;
      const px = cx + (x - cx) * t, py = cy + (y - cy) * t, pz = cz + (z - cz) * t;
      if (env.heightAt(px, pz) * relief > py + 0.5) return true;
    }
    return false;
  }
  function pathAt(P, s, o) {
    const n = P.cum.length, total = P.cum[n - 1];
    if (s <= 0) { const k = s / (P.cum[1] || 1); o[0] = P.x[0] + (P.x[1] - P.x[0]) * k; o[1] = P.y[0]; o[2] = P.z[0] + (P.z[1] - P.z[0]) * k; return; }
    if (s >= total) { const k = (s - total) / (total - P.cum[n - 2] || 1); o[0] = P.x[n - 1] + (P.x[n - 1] - P.x[n - 2]) * k; o[1] = P.y[n - 1]; o[2] = P.z[n - 1] + (P.z[n - 1] - P.z[n - 2]) * k; return; }
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.cum[m] <= s) lo = m; else hi = m; }
    const k = (s - P.cum[lo]) / (P.cum[hi] - P.cum[lo] || 1);
    o[0] = P.x[lo] + (P.x[hi] - P.x[lo]) * k; o[1] = P.y[lo] + (P.y[hi] - P.y[lo]) * k; o[2] = P.z[lo] + (P.z[hi] - P.z[lo]) * k;
  }

  const c5 = new Float32Array(10), curve = new Float32Array(34), clen = new Float32Array(17), w3 = [0, 0, 0], pt = [0, 0];
  function curveAt(arc, total) {
    if (arc <= 0) { const dx = curve[2] - curve[0], dy = curve[3] - curve[1], l = Math.hypot(dx, dy) || 1; pt[0] = curve[0] + (dx / l) * arc; pt[1] = curve[1] + (dy / l) * arc; return; }
    if (arc >= total) { const dx = curve[32] - curve[30], dy = curve[33] - curve[31], l = Math.hypot(dx, dy) || 1; pt[0] = curve[32] + (dx / l) * (arc - total); pt[1] = curve[33] + (dy / l) * (arc - total); return; }
    let i = 1; while (clen[i] < arc) i++;
    const k = (arc - clen[i - 1]) / (clen[i] - clen[i - 1] || 1);
    pt[0] = curve[i * 2 - 2] + (curve[i * 2] - curve[i * 2 - 2]) * k; pt[1] = curve[i * 2 - 1] + (curve[i * 2 + 1] - curve[i * 2 - 1]) * k;
  }
  // lay a name along its river or ridge: five points spaced to suit the text, smoothed, then walked glyph by glyph
  function layoutPath(L, relief, pixelK) {
    const P = L.path, Lpx = L.textW * L.scale;
    const ds = Math.max(Lpx * L.d * pixelK * 0.27, 0.4);
    for (let k = 0; k < 5; k++) {
      pathAt(P, L.s0 + (k - 2) * ds, w3);
      if (!project(w3[0], (w3[1] + L.lift) * relief + 0.2, w3[2])) return false;
      c5[k * 2] = out[0]; c5[k * 2 + 1] = out[1];
    }
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const i0 = Math.max(i - 1, 0) * 2, i1 = i * 2, i2 = (i + 1) * 2, i3 = Math.min(i + 2, 4) * 2;
      for (let s = 0; s < 4; s++) {
        const t = s / 4, t2 = t * t, t3 = t2 * t;
        for (let a = 0; a < 2; a++) curve[n * 2 + a] = 0.5 * (2 * c5[i1 + a] + (-c5[i0 + a] + c5[i2 + a]) * t + (2 * c5[i0 + a] - 5 * c5[i1 + a] + 4 * c5[i2 + a] - c5[i3 + a]) * t2 + (-c5[i0 + a] + 3 * c5[i1 + a] - 3 * c5[i2 + a] + c5[i3 + a]) * t3);
        n++;
      }
    }
    curve[32] = c5[8]; curve[33] = c5[9];
    if (curve[32] < curve[0]) for (let i = 0; i < 8; i++) for (let a = 0; a < 2; a++) { const p = i * 2 + a, q = (16 - i) * 2 + a, tt = curve[p]; curve[p] = curve[q]; curve[q] = tt; }
    clen[0] = 0;
    for (let i = 1; i < 17; i++) clen[i] = clen[i - 1] + Math.hypot(curve[i * 2] - curve[i * 2 - 2], curve[i * 2 + 1] - curve[i * 2 - 1]);
    const total = clen[16], start = clen[8] - Lpx / 2, G = L.gpos || (L.gpos = new Float32Array(L.gl.length * 3));
    let acc = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, a0 = 0;
    const off = L.kind === 'river' || L.kind === 'road' ? 8 * L.scale : 0;
    for (let i = 0; i < L.gl.length; i++) {
      const aw = L.gl[i].aw * L.scale, mid = start + acc + aw / 2;
      curveAt(mid - aw * 0.6, total); const ax = pt[0], ay = pt[1];
      curveAt(mid + aw * 0.6, total); const ang = Math.atan2(pt[1] - ay, pt[0] - ax);
      curveAt(mid, total);
      const gx = pt[0] + Math.sin(ang) * off, gy = pt[1] - Math.cos(ang) * off;
      G[i * 3] = gx; G[i * 3 + 1] = gy; G[i * 3 + 2] = ang;
      if (i === 0) a0 = ang;
      if (gx < x0) x0 = gx; if (gx > x1) x1 = gx; if (gy < y0) y0 = gy; if (gy > y1) y1 = gy;
      acc += L.adv[i] * L.scale;
    }
    let turn = G[(L.gl.length - 1) * 3 + 2] - a0; turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    L.bend = turn;
    const m = L.h * 0.6 * L.scale;
    L.box[0] = x0 - m; L.box[1] = y0 - m; L.box[2] = x1 + m; L.box[3] = y1 + m;
    return true;
  }

  // ours: a place's marker, by its size: a dark dot in a pale rim, and round a city a ring
  function marker(L) {
    if (L.icon) return;   // a place with a model (models.js) has no dot
    const r = L.kind === 'city' ? 3.2 : L.kind === 'town' ? 2.7 : 2.1, ink = 'rgb(' + L.st.ink + ')';
    ctx.fillStyle = HALO; ctx.beginPath(); ctx.arc(L.sx, L.sy, r + 1.4, 0, 6.283); ctx.fill();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(L.sx, L.sy, r, 0, 6.283); ctx.fill();
    if (L.kind === 'city') { ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(L.sx, L.sy, r + 3, 0, 6.283); ctx.stroke(); }
  }

  const cands = [], placed = [];
  let frame = 0;
  // ours: where a name with a marker can stand: above it, as theirs do, or else right, left or below it, in that order
  const SIDES = ['above', 'right', 'left', 'below'];
  function toSide(L, side) {
    const w = L.hw, h = L.hh, g = L.kind === 'city' ? 9 : 6;
    // ours: a place with a model keeps its name clear of the model's box (L.icon, in pixels), above it or beside it
    const ih = L.icon ? L.icon.h * L.scale : 0, iw = L.icon ? (L.icon.w * L.scale) / 2 : 0;
    let cx = L.sx, cy = L.sy - h - 5 - ih;
    if (side === 'right') { cx = L.sx + g + w + iw; cy = L.sy - ih / 2; }
    else if (side === 'left') { cx = L.sx - g - w - iw; cy = L.sy - ih / 2; }
    else if (side === 'below') cy = L.sy + g + 1 + h;
    L.cx = cx; L.cy = cy; L.box[0] = cx - w; L.box[1] = cy - h; L.box[2] = cx + w; L.box[3] = cy + h;
  }
  function hits(b) {
    for (let i = 0; i < placed.length; i++) { const o = placed[i]; if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return true; }
    return false;
  }
  // ours: whether a marker meets a name's box, less the box's 3 pixels of halo
  const meets = (b, M) => {
    if (M.icon) { const iw = (M.icon.w * M.scale) / 2; return b[0] + 3 < M.sx + iw && b[2] - 3 > M.sx - iw && b[1] + 3 < M.sy + 3 && b[3] - 3 > M.sy - M.icon.h * M.scale; }
    const r = M.kind === 'city' ? 7 : 4;
    return b[0] + 3 < M.sx + r && b[2] - 3 > M.sx - r && b[1] + 3 < M.sy + r && b[3] - 3 > M.sy - r;
  };
  function onMarker(b, self) {
    for (const M of cands) if (M !== self && M.dot && meets(b, M)) return true;
    return false;
  }
  // ours: whether a name's box covers another place's model (onScreen: those on screen, with their names or not)
  const onScreen = [];
  function onModel(b, self) {
    for (const M of onScreen) if (M !== self && meets(b, M)) return true;
    return false;
  }
  function underName(L) {
    for (let i = 0; i < placed.length; i++) if (meets(placed[i], L)) return true;
    return false;
  }
  // under (ours): draws what goes beneath the names, such as the journeys' stops
  function update(dt, relief, pixelK, haze, under) {
    frame++;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (under) under();
    view.copy(cam.matrixWorldInverse);
    const k = 1 - Math.exp(-dt * 7);
    cands.length = 0; placed.length = 0; onScreen.length = 0;
    for (const L of items) {
      L.target = 0; L.live = false; L.vis = 0;
      const ay = (L.baseY + L.lift) * relief + 0.2;
      const dx = L.wx - cam.position.x, dy = ay - cam.position.y, dz = L.wz - cam.position.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const on = enabled && shows(L);
      let a = on ? L.st.a * (1 - sstep(L.far * 0.8, L.far, d)) : 0;
      if (L.st.near > 0) a *= sstep(L.st.near * 0.65, L.st.near, d);
      if (L === chosen && on && !L.dot) a = Math.max(a, L.st.a);   // ours: a name chosen in the search bar shows from any distance
      if (on && today.has(L)) a = Math.max(a, L.st.a);   // ours: so does the place of an event of the day set
      // ours: a place's model (L.icon) shows from as far as a city's name, whatever its own name's range
      const m = L.icon && on ? 1 - sstep(STYLES.city.far * 0.8, STYLES.city.far, d) : 0;
      if (a < 0.01 && m < 0.01 && L.alpha < 0.01) continue;
      if (!project(L.wx, ay, L.wz)) continue;
      const sx = out[0], sy = out[1];
      if (sx < -80 || sx > W + 80 || sy < -60 || sy > H + 60) continue;
      L.d = d; L.sx = sx; L.sy = sy;
      L.scale = Math.min(1.22, Math.max(0.8, Math.pow(700 / d, 0.2)));
      if ((frame + L.idx) % 5 === 0) L.occ = occluded(L.wx, ay + 0.6, L.wz, relief) ? 0 : 1;
      L.occA += (L.occ - L.occA) * k;
      const seen = L.occA * (1 - 0.85 * haze(d, ay));
      a *= seen;
      L.vis = L.icon ? m * seen : a;   // ours: how far its model shows (models.js reads it)
      if (L.icon && L.vis > 0.05) onScreen.push(L);
      if (L.path) {
        if (!layoutPath(L, relief, pixelK)) continue;
        if (L.bend > 1.5) a = 0;
      } else {
        if (L.bmpSub) { const v = L === hovered || L === chosen ? L.bmpSub : L.bmpPlain; L.bmp = v.bmp; L.w = v.w; L.h = v.h; }   // ours
        L.hw = L.w * L.scale * 0.5 - L.st.size * 0.5; L.hh = L.h * L.scale * 0.5 - L.st.size * 0.45;
        if (L.above) toSide(L, L.prefer || 'above');
        else { L.cx = sx; L.cy = sy; L.box[0] = sx - L.hw; L.box[1] = sy - L.hh; L.box[2] = sx + L.hw; L.box[3] = sy + L.hh; }
      }
      L.live = true; L.want = a; L.eff = L.prio + (L.alpha > 0.25 ? 7 : 0) + (L === chosen || ends.includes(L) ? 1000 : 0) + (today.has(L) ? 500 : 0);   // ours: chosen and a route's ends first, then the day's events
      if (a > 0.01) cands.push(L);
    }
    cands.sort((p, q) => q.eff - p.eff);
    const rest = [];
    for (const L of cands) {
      // (ours: a name with a marker that would cover another place's model tries its other sides too)
      if (!hits(L.box) && !(L.above && onModel(L.box, L))) { placed.push(L.box); L.target = L.want; if (L.above) L.side = L.prefer || 'above'; }
      else if (L.above) rest.push(L);
    }
    // ours: then a name with no room above its marker (or on the side it prefers, L.prefer) tries the marker's other
    // sides (the one it shows on first), where it covers no other marker and no other name covers its own
    for (const L of rest) {
      const first = L.prefer || 'above', was = L.alpha > 0.25 && L.side !== first ? L.side : null;
      let side = null;
      for (let i = -1; i < SIDES.length && !side; i++) {
        const s = i < 0 ? was : SIDES[i];
        if (!s || s === first || (i >= 0 && s === was)) continue;
        toSide(L, s);
        if (!hits(L.box) && !onMarker(L.box, L) && !underName(L)) side = s;
      }
      if (side) { L.side = side; placed.push(L.box); L.target = L.want; } else toSide(L, L.side || first);
    }
    for (const L of items) {
      L.alpha += (L.target - L.alpha) * k;
      if (L.alpha < 0.012 || !L.live) { if (!L.live) L.alpha *= 0.8; continue; }
      ctx.globalAlpha = L.alpha;
      if (L.path) {
        const G = L.gpos, s = L.scale * dpr;
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < L.gl.length; i++) {
          const g = L.gl[i], ang = G[i * 3 + 2], c = Math.cos(ang) * s, sn = Math.sin(ang) * s;
          ctx.setTransform(c, sn, -sn, c, G[i * 3] * dpr, G[i * 3 + 1] * dpr);
          ctx.drawImage(pass ? g.ink : g.halo, -g.w / 2, -(g.pad + g.size * 0.68), g.w, g.h);
        }
      } else {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = L.w * L.scale, h = L.h * L.scale;
        ctx.drawImage(L.bmp, L.cx - w / 2, L.cy - h / 2, w, h);
        if (L.dot) marker(L);
      }
    }
    for (const [L, kind] of today) if (L.live && L.alpha > 0.05) mark(L, kind);
    ctx.globalAlpha = 1;
    if (chosen?.live && chosen.alpha > 0.05 && chosen.dot) ring(chosen);
    ends.forEach((L, i) => { if (L && (i === 0 || pin) && project(L.wx, (L.baseY + L.lift) * relief + 0.2, L.wz)) end(i, out[0], out[1]); });
  }
  // ours: the mark of an event of the day set at a place, at its marker's upper right (beside its model, where it has
  //    one): a battle's crossed swords in a red disc, any other event's star in a dark one, both in a pale rim
  function mark(L, kind) {
    const iw = L.icon ? (L.icon.w * L.scale) / 2 : 0, ih = L.icon ? L.icon.h * L.scale : 0;
    const x = L.sx + Math.max(9, iw + 4), y = L.sy - Math.max(9, ih * 0.7);
    ctx.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
    ctx.globalAlpha = Math.min(1, L.alpha * 1.3);
    ctx.fillStyle = HALO; ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = kind === 'battle' ? '#8e3324' : '#2a1f15'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 6.283); ctx.fill();
    if (kind === 'battle') {
      ctx.strokeStyle = '#f3e9d2'; ctx.lineCap = 'round';
      ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-4.4, 4.4); ctx.lineTo(4, -4); ctx.moveTo(4.4, 4.4); ctx.lineTo(-4, -4); ctx.stroke();
      ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-4, 1.2); ctx.lineTo(-1.2, 4); ctx.moveTo(4, 1.2); ctx.lineTo(1.2, 4); ctx.stroke();
    } else {
      ctx.fillStyle = '#d6a94e'; ctx.beginPath();
      for (let k = 0; k < 8; k++) { const r = k % 2 ? 1.9 : 5.4, t = (k * Math.PI) / 4 - Math.PI / 2; ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r); }
      ctx.fill();
    }
  }
  // ours: a route's ends: a ring at its start, a pin at its end
  function end(i, x, y) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.strokeStyle = '#2a1f15';
    if (i === 0) { ctx.fillStyle = '#efe6d2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 6, 0, 6.283); ctx.fill(); ctx.stroke(); return; }
    ctx.translate(x, y); ctx.scale(0.85, 0.85);
    ctx.fillStyle = '#d9705a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-7, -9, -11, -13, -11, -19); ctx.arc(0, -19, 11, Math.PI, 0); ctx.bezierCurveTo(11, -13, 7, -9, 0, 0); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a1f15'; ctx.beginPath(); ctx.arc(0, -19, 4, 0, 6.283); ctx.fill();
  }
  // ours: the place chosen in the search bar: a gold ring round its marker, with a wave going out from it at first
  function ring(L) {
    const t = (performance.now() - chosenAt) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (t < 2.4) {
      const u = (t % 1.2) / 1.2;
      ctx.globalAlpha = 0.8 * (1 - u); ctx.strokeStyle = '#d6a94e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(L.sx, L.sy, 10 + 26 * u, 0, 6.283); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(42,31,21,0.85)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(L.sx, L.sy, 9, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = '#d6a94e'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(L.sx, L.sy, 9, 0, 6.283); ctx.stroke();
  }

  // the lettered name under a screen point, if one is showing there
  function pick(x, y) {
    let best = null;
    for (const L of items) {
      if (!L.live || L.alpha < 0.25 || !L.ref) continue;
      const b = L.box;
      if (x >= b[0] - 3 && x <= b[2] + 3 && y >= b[1] - 3 && y <= b[3] + 3 && (!best || L.eff > best.eff)) best = L;
    }
    return best ? best.ref : null;
  }
  // ours: whether a name is shown at all: guessed places only on request, and with a date set, only the places that
  //    stood then
  function shows(L) {
    const then = when === null || ((L.from === undefined || when >= L.from) && (L.to === undefined || when <= L.to));
    return then && (guesses || !L.guess);
  }
  let chosen = null, chosenAt = 0;   // ours: the place chosen in the search bar, and when
  // ours: the places of the events of the day set (env.events, GEO.EVENTS), each with its event's kind (a battle's
  //    first, where two fall on one day)
  let today = new Map();
  function setDay(n) {
    today = new Map();
    if (n === null) return;
    for (const e of env.events || []) {
      if (n < e.from || n > e.to) continue;
      for (const L of items) if (L.dot && e.places.includes(L.id) && today.get(L) !== 'battle') today.set(L, e.kind);
    }
  }
  const ends = [null, null];   // ours: the start and end of a route of the directions
  // ours: the label with a second line under a screen point, if any, shows that line
  let hovered = null;
  function hover(x, y) {
    hovered = null;
    for (const L of items) {
      if (!L.live || L.alpha < 0.25 || !L.bmpSub || L.path) continue;
      const b = L.box;
      if (x >= b[0] - 3 && x <= b[2] + 3 && y >= b[1] - 3 && y <= b[3] + 3) { hovered = L; break; }
    }
  }
  // ours: the place under a screen point, if one is showing there: its marker (or model) or its name, the nearest
  //    marker where several are
  function placeAt(x, y) {
    let best = null, bestD = Infinity;
    for (const L of items) {
      if (!L.dot || !L.live || L.alpha < 0.25 || !shows(L)) continue;
      const b = L.box, d = Math.hypot(x - L.sx, y - L.sy), iw = L.icon ? (L.icon.w * L.scale) / 2 : 0;
      const onName = x >= b[0] - 3 && x <= b[2] + 3 && y >= b[1] - 3 && y <= b[3] + 3;
      const onModel = L.icon && Math.abs(x - L.sx) < iw && y < L.sy + 3 && y > L.sy - L.icon.h * L.scale;
      if (d > 12 && !onName && !onModel) continue;
      if (d < bestD) { best = L; bestD = d; }
    }
    return best;
  }
  // ours: setIcons, the places' models on or off; off, a place with a model is a dot like the others (L.iconBox: models.js)
  const setIcons = (b) => { for (const L of items) if (L.iconBox) L.icon = b ? L.iconBox : null; };
  // ours: setChosen, the place chosen in the search bar (or null)
  const setChosen = (L) => { chosen = L; chosenAt = performance.now(); };
  // ours: setEnds, a route's start and end (or nulls), and whether the end has its pin (not once a traveller stands there)
  let pin = true;
  const setEnds = (a, b, withPin = true) => { ends[0] = a; ends[1] = b; pin = withPin; };
  return { update, rebuild, resize, pick, placeAt, hover, setEnabled: (b) => { enabled = b; }, setGuesses: (b) => { guesses = b; }, setDate: (n) => { when = n; setDay(n); }, setIcons, setChosen, setEnds, shows, items };
}

// ───────────────────────── Journeys ─────────────────────────
// Routes from the earlier atlas, fitted to this map, drawn as ribbons that follow the terrain.
// Each ribbon can be revealed progressively to "play" a journey.
const JourneyKit = (() => {
  const hyp = (a, b) => Math.sqrt(a * a + b * b);
  function resample(points, step) {
    const out = [points[0]];
    let carry = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i];
      const len = hyp(bx - ax, by - ay);
      let d = step - carry;
      while (d <= len) { const t = d / len; out.push([ax + (bx - ax) * t, ay + (by - ay) * t]); d += step; }
      carry = len - (d - step);
    }
    const last = points[points.length - 1], tail = out[out.length - 1];
    if (hyp(last[0] - tail[0], last[1] - tail[1]) > 0.3) out.push(last);
    return out;
  }
  const nearest = (arr, q, i0) => { let b = -1, bd = 1e9; for (let i = i0 || 0; i < arr.length; i++) { const d = hyp(arr[i][0] - q[0], arr[i][1] - q[1]); if (d < bd) { bd = d; b = i; } } return [b, bd]; };

  // a stretch travelled by water is swapped for this map's own river between the same two places; a stretch given as
  // points (whole) is swapped for those points as they are, up to the journey's end when there is no `to`. `after`
  // starts the search for `from` past the point nearest to it, for a journey that passes `from` twice
  function applyLeg(P, R, from, to, after, whole) {
    const [i0, d0] = nearest(P, from, after ? nearest(P, after)[0] : 0);
    if (d0 > 45) return P;
    const [i1, d1] = to ? nearest(P, to, i0 + 1) : [P.length - 1, 0];
    if (i1 < 0 || d1 > 45) return P;
    let seg = R;
    if (!whole) {
      const r0 = nearest(R, P[i0])[0], r1 = nearest(R, P[i1])[0];
      seg = r0 <= r1 ? R.slice(r0, r1 + 1) : R.slice(r1, r0 + 1).reverse();
    }
    return P.slice(0, i0).concat(seg.map((p) => [p[0], p[1]]), P.slice(i1 + 1));
  }
  // `edited` (GEO.JOURNEYS, from the map editor) holds routes set by hand, which are taken as they are
  function fit(atlas, rivers, edited) {
    return atlas.journeys.map((j) => {
      const own = edited && edited[j.id];
      if (own) return { id: j.id, name: j.name, who: j.who, route: j.route, color: j.color, pts: resample(own.map((p) => [p[0], p[1]]), 1.5) };
      let pts = [];
      for (let i = 0; i < j.pts.length; i += 2) pts.push([j.pts[i], j.pts[i + 1]]);
      pts = resample(pts, 2);
      for (const leg of atlas.legs) {
        if (!leg.ids.includes(j.id)) continue;
        if (leg.pts) pts = applyLeg(pts, leg.pts, leg.pts[0], leg.end ? null : leg.pts[leg.pts.length - 1], leg.after, true);
        else if (rivers[leg.river]) pts = applyLeg(pts, rivers[leg.river].pts, leg.from, leg.to);
      }
      return { id: j.id, name: j.name, who: j.who, route: j.route, color: j.color, pts: resample(pts, 1.5) };
    });
  }

  // lanes keep companions who share a road visible side by side (an atlas can bring its own: ATLAS.lanes, passed as env.lanes)
  const LANE = { 'frodo-sam': 0, merry: 1, pippin: 2, aragorn: -1, 'legolas-gimli': -2, boromir: 3, 'gandalf-grey': -3, 'gandalf-white': 1, thorin: 0 };

  // env: heightAt, U, CX, CY, vert, frag, and optionally lanes, width (of the ribbons, 1 by default), opacity, order (renderOrder)
  function create(THREE, fitted, env) {
    const group = new THREE.Group(), items = new Map();
    for (const j of fitted) {
      const pts = j.pts, n = pts.length;
      const cum = new Float32Array(n);
      for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const total = cum[n - 1];
      const position = new Float32Array(n * 6), side = new Float32Array(n * 6), tt = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 2)], b = pts[Math.min(n - 1, i + 2)];
        let dx = b[0] - a[0], dz = -(b[1] - a[1]);
        const L = hyp(dx, dz) || 1; dx /= L; dz /= L;
        const wx = pts[i][0] - env.CX, wz = env.CY - pts[i][1];
        const h = Math.max(env.heightAt(wx, wz), env.heightAt(wx + 1.5, wz), env.heightAt(wx - 1.5, wz), env.heightAt(wx, wz + 1.5), env.heightAt(wx, wz - 1.5));
        for (let s = 0; s < 2; s++) {
          const k = i * 2 + s, sign = s ? 1 : -1;
          position.set([wx, h, wz], k * 3); side.set([-dz, dx, sign], k * 3); tt[k] = cum[i] / total;
        }
      }
      const index = [];
      for (let i = 0; i < n - 1; i++) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geo.setAttribute('aSide', new THREE.BufferAttribute(side, 3));
      geo.setAttribute('aT', new THREE.BufferAttribute(tt, 1));
      geo.setIndex(index);
      const uniforms = Object.assign({}, env.U, {
        uColor: { value: new THREE.Color(j.color) }, uTotal: { value: total }, uReveal: { value: 1 }, uOpacity: { value: env.opacity || 0.92 }, uHighlight: { value: 0 }, uLane: { value: (env.lanes || LANE)[j.id] || 0 },
        uWidth: { value: env.width || 1 },
      });
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: env.vert, fragmentShader: env.frag, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      mesh.frustumCulled = false; mesh.renderOrder = env.order || 6;
      group.add(mesh);
      items.set(j.id, { id: j.id, name: j.name, who: j.who, route: j.route, color: j.color, mesh, uniforms, pts, cum, total, playing: false, startTime: 0, duration: 0, target: 1 });
    }
    const api = {
      group, items,
      ids: () => [...items.keys()],
      setVisible(id, v) { const it = items.get(id); if (it) it.mesh.visible = v; },
      isVisible: (id) => !!(items.get(id) && items.get(id).mesh.visible),
      setHighlight(id) {
        for (const [k, it] of items) { it.uniforms.uHighlight.value = k === id ? 1 : 0; it.uniforms.uOpacity.value = id && k !== id ? 0.3 : 0.92; it.mesh.renderOrder = k === id ? 7 : 6; }
      },
      // map position (miles) at fraction f along a journey
      pointAt(id, f) {
        const it = items.get(id), target = f * it.total;
        let lo = 0, hi = it.cum.length - 1;
        while (lo < hi - 1) { const m = (lo + hi) >> 1; if (it.cum[m] < target) lo = m; else hi = m; }
        const t = (target - it.cum[lo]) / (it.cum[hi] - it.cum[lo] || 1);
        return [it.pts[lo][0] + (it.pts[hi][0] - it.pts[lo][0]) * t, it.pts[lo][1] + (it.pts[hi][1] - it.pts[lo][1]) * t];
      },
      distanceTo(id, x, y) { const it = items.get(id); let best = 1e9; for (let i = 0; i < it.pts.length; i += 2) best = Math.min(best, hyp(it.pts[i][0] - x, it.pts[i][1] - y)); return best; },
      // ours: `to`, the share of the route to stop at (all of it when left out)
      play(id, to) {
        const it = items.get(id); if (!it) return;
        it.mesh.visible = true; it.playing = true; it.duration = Math.min(26000, 5000 + it.total * 6); it.startTime = performance.now(); it.uniforms.uReveal.value = 0;
        it.target = to === undefined ? 1 : to;
      },
      stop(id) { const it = items.get(id); if (!it) return; it.playing = false; it.uniforms.uReveal.value = 1; },
      update(now) {
        const moving = [];
        for (const [id, it] of items) {
          if (!it.playing) continue;
          const f = Math.min(1, (now - it.startTime) / it.duration);
          const eased = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
          it.uniforms.uReveal.value = eased * it.target;
          moving.push({ id, name: it.who || it.name, color: it.color, f: eased, at: api.pointAt(id, eased) });
          if (f >= 1) it.playing = false;
        }
        return moving;
      },
      anyPlaying() { for (const it of items.values()) if (it.playing) return true; return false; },
    };
    return api;
  }
  return { fit, create, resample };
})();


// ───────────────────────── Assembly ─────────────────────────
// Draws the map in `element`, which holds a canvas.ground for the 3D view and a canvas.names over it.
export async function startMap(element) {
  GEO = await (await fetch(element.dataset.world || '/world.json')).json();   // ours: the extended map reads its own
  const canvas = element.querySelector('canvas.ground'), names = element.querySelector('canvas.names');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { throw new Error('This browser could not start WebGL 2, which the map needs.'); }
  THREE.ColorManagement.enabled = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const { sstep, clamp, lerp } = WorldGen;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = matchMedia('(pointer: coarse)').matches;
  const small = touch || Math.min(screen.width, screen.height) < 700;
  // ours: the extended map's larger world sets its own detail (GEO.QUALITY)
  const Q = GEO.QUALITY ? (small ? GEO.QUALITY.small : GEO.QUALITY) : small ? { N: 513, seg: 384, treeGrid: 2.1 } : { N: 769, seg: 640, treeGrid: 1.5 };
  const CX = GEO.CENTER.x, CY = GEO.CENTER.y, B = GEO.BOUNDS;
  // ours: a lower sun than theirs, from the south-west, and a warmer light (uTone)
  const sunV = new THREE.Vector3(-0.6, 0.4, 0.45).normalize();
  const FOG = new THREE.Vector3(0.89, 0.83, 0.69);   // ours: parchment haze

  // fonts load alongside generation; names are redrawn if they arrive late
  const fontsReady = document.fonts
    ? Promise.race([Promise.all([document.fonts.load('16px "Alegreya"', 'aû'), document.fonts.load('italic 16px "Alegreya"', 'aû'), document.fonts.load('16px "Alegreya SC"', 'aû')]).catch(() => {}), new Promise((r) => setTimeout(r, 2600))])
    : Promise.resolve();

  const W = await WorldGen.generate({ N: Q.N, coastN: Q.coastN, sun: [sunV.x, sunV.y, sunV.z], treeGrid: Q.treeGrid, treeScale: Q.treeScale, meshCell: GEO.SIZE / Q.seg }, async () => { await new Promise((r) => setTimeout(r, 0)); });
  const { N, S, H } = W;

  // ── shared uniforms ──
  const noiseData = WorldGen.noiseTexture(512), noiseTex = new THREE.DataTexture(noiseData, 512, 512, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true; noiseTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); noiseTex.needsUpdate = true;
  const half = THREE.DataUtils.toHalfFloat;
  const dA = new Uint16Array(N * N * 4), dB = new Uint8Array(N * N * 4), dC = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    dA[k * 4] = half(W.GX[k]); dA[k * 4 + 1] = half(W.GZ[k]); dA[k * 4 + 2] = half(clamp(W.SDF[k], -90, 90)); dA[k * 4 + 3] = half(W.AO[k]);
    dB[k * 4] = W.FOR[k] * 255; dB[k * 4 + 1] = W.ARID[k] * 255; dB[k * 4 + 2] = W.ASH[k] * 255; dB[k * 4 + 3] = W.SHD[k] * 255;
    dC[k * 4] = W.MARSH[k] * 255; dC[k * 4 + 1] = W.WT[k] * 255; dC[k * 4 + 2] = W.LAKE[k] * 255; dC[k * 4 + 3] = 255;
  }
  const dataTex = (arr, type) => { const t = new THREE.DataTexture(arr, N, N, THREE.RGBAFormat, type); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  const U = {
    tNoise: { value: noiseTex }, tA: { value: dataTex(dA, THREE.HalfFloatType) }, tB: { value: dataTex(dB, THREE.UnsignedByteType) }, tC: { value: dataTex(dC, THREE.UnsignedByteType) },
    uTime: { value: 0 }, uRelief: { value: 1 }, uHaze: { value: 1 }, uCloudAlt: { value: 82 },
    uFieldSize: { value: S }, uFieldN: { value: N }, uSun: { value: sunV }, uFogColor: { value: FOG },
    uBounds: { value: new THREE.Vector4(B.x0 - CX, CY - B.y1, B.x1 - CX, CY - B.y0) }, uPixelK: { value: 0.001 },
    uDark: { value: 0.22 }, uPlate: { value: 0 }, uOcean: { value: GEO.OCEAN ? 1 : 0 }, uTone: { value: new THREE.Vector3(1.05, 1.0, 0.9) },
    uPall: { value: new THREE.Vector4(...(GEO.PALL || [0, 0, 1, 1])) },
    uSurround: { value: new THREE.Vector3(0.059, 0.102, 0.122) }, uFarColor: { value: new THREE.Vector3(0.89, 0.83, 0.69) }, uSkyZen: { value: new THREE.Vector3(0.86, 0.80, 0.66) },   // ours: parchment sky
  };
  const mat = (vs, fs, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms: U, vertexShader: vs, fragmentShader: fs }, extra || {}));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 2, 60000);

  // ── terrain mesh ──
  await new Promise((r) => setTimeout(r, 12));
  const seg = Q.seg, ms = S / seg, V = seg + 1, TILES = 8;
  const MH = new Float32Array(V * V);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const fi = Math.min((i * (N - 1)) / seg, N - 1.001), fj = Math.min((j * (N - 1)) / seg, N - 1.001);
    const a = fi | 0, b = fj | 0, tx = fi - a, ty = fj - b, k = b * N + a;
    MH[j * V + i] = lerp(lerp(H[k], H[k + 1], tx), lerp(H[k + N], H[k + N + 1], tx), ty);
  }
  for (const id in W.lakes) {
    const L = W.lakes[id], m = 1 + (1.7 * ms) / Math.min(L.rx, L.ry), wx = L.x - CX, wz = CY - L.y;
    const i0 = clamp(Math.floor((wx - L.ex * m * 1.2 + S / 2) / ms), 0, seg), i1 = clamp(Math.ceil((wx + L.ex * m * 1.2 + S / 2) / ms), 0, seg);
    const j0 = clamp(Math.floor((wz - L.ey * m * 1.2 + S / 2) / ms), 0, seg), j1 = clamp(Math.ceil((wz + L.ey * m * 1.2 + S / 2) / ms), 0, seg);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (L.rr(i * ms - S / 2 + CX, CY - (j * ms - S / 2)) < m) MH[j * V + i] = Math.min(MH[j * V + i], L.level - 0.3);
    }
  }
  // the rivers' channels, which are narrower than the mesh's cells: sampled at its vertices alone, the mesh mostly misses
  // a channel and stands well above it in a steep valley. The water below is laid on the mesh and never runs uphill,
  // so one such spot held a whole river up in the air above the valley upstream of it. Every vertex near a river comes
  // down to the channel's floor, and those a little out from it to no more than a gentle slope up from there.
  for (const id in W.rivers) {
    const R = W.rivers[id], P = R.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], rc = R.hw[i] + 1.4, rv = rc + ms;
      const fa = Math.min(W.sample(H, a[0], a[1]), R.bed[i] - 0.2), fb = Math.min(W.sample(H, b[0], b[1]), R.bed[i + 1] - 0.2);
      const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1;
      const i0 = clamp(Math.floor((Math.min(a[0], b[0]) - rv - CX + S / 2) / ms), 0, seg), i1 = clamp(Math.ceil((Math.max(a[0], b[0]) + rv - CX + S / 2) / ms), 0, seg);
      const j0 = clamp(Math.floor((CY - Math.max(a[1], b[1]) - rv + S / 2) / ms), 0, seg), j1 = clamp(Math.ceil((CY - Math.min(a[1], b[1]) + rv + S / 2) / ms), 0, seg);
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const px = ii * ms - S / 2 + CX, py = CY - (j * ms - S / 2);
        const t = clamp(((px - a[0]) * ex + (py - a[1]) * ey) / l2, 0, 1), d = Math.hypot(a[0] + ex * t - px, a[1] + ey * t - py);
        if (d >= rv) continue;
        const k = j * V + ii;
        MH[k] = Math.min(MH[k], lerp(fa, fb, t) + Math.max(0, d - rc) * 0.5);
      }
    }
  }
  // height of the mesh surface itself, so everything placed on it sits flush
  function meshHeight(wx, wz) {
    const fx = (wx + S / 2) / ms, fz = (wz + S / 2) / ms;
    if (fx < 0 || fz < 0 || fx >= seg || fz >= seg) return 0;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * V + i;
    const ha = MH[k], hd = MH[k + 1], hb = MH[k + V], hc = MH[k + V + 1];
    return u + v <= 1 ? ha + (hd - ha) * u + (hb - ha) * v : hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
  }
  {
    const pos = new Float32Array(V * V * 3), idx = new Uint32Array(seg * seg * 6);
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const k = (j * V + i) * 3; pos[k] = i * ms - S / 2; pos[k + 1] = MH[j * V + i]; pos[k + 2] = j * ms - S / 2; }
    let q = 0;
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * V + i, b = a + V, c = b + 1, d = a + 1; idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    // cut into tiles that share one vertex buffer, so off-screen country is skipped when zoomed in
    const posAttr = new THREE.BufferAttribute(pos, 3), tMat = mat(SHADERS.terrainVert, SHADERS.terrainFrag(CY, (GEO.CLIMATE && GEO.CLIMATE.cold) || [1e5, 1e5 + 1], CX, GEO.CLIMATE && GEO.CLIMATE.milder));
    const TS = seg / TILES;
    for (let tj = 0; tj < TILES; tj++) for (let ti = 0; ti < TILES; ti++) {
      const sub = new Uint32Array(TS * TS * 6); let n = 0, hi = 0;
      for (let j = tj * TS; j < (tj + 1) * TS; j++) for (let i = ti * TS; i < (ti + 1) * TS; i++) { const o = (j * seg + i) * 6; for (let k = 0; k < 6; k++) sub[n++] = idx[o + k]; hi = Math.max(hi, MH[j * V + i]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', posAttr); g.setIndex(new THREE.BufferAttribute(sub, 1));
      const half = (TS * ms) / 2;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3((ti + 0.5) * TS * ms - S / 2, hi * 0.8, (tj + 0.5) * TS * ms - S / 2), Math.hypot(half, half, hi * 0.9) + 4);
      scene.add(new THREE.Mesh(g, tMat));
    }
  }
  {
    // the parchment beyond the sheet is a frame around it, not a plane beneath it: a plane under the
    // flat sea sat so close below it that the two fought for the same depth when seen from far off
    const o = 45000, i = S / 2 - 12, gp = new Float32Array([-o, 0, -o, o, 0, -o, o, 0, o, -o, 0, o, -i, 0, -i, i, 0, -i, i, 0, i, -i, 0, i]);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
    gg.setIndex([0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 3, 6, 7, 3, 7, 0, 0, 7, 4]);
    const ground = new THREE.Mesh(gg, mat(SHADERS.groundVert, SHADERS.groundFrag, { side: THREE.DoubleSide }));
    ground.position.y = -0.4; ground.frustumCulled = false; scene.add(ground);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat(SHADERS.skyVert, SHADERS.skyFrag, { side: THREE.BackSide, depthWrite: false, depthTest: false }));
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  }

  // ── rivers and lakes ──
  const riverY = {}, riverW = {};
  // the distance to the shore as the water shader draws it close up (shaders.js, waterFrag: the field's distance and the
  // same two noises, sampled as the GPU samples them), at a scene point x, z
  const noiseAt = (u, v, ch) => {   // the noise texture, repeating and linearly filtered, at uv
    u = u * 512 - 0.5; v = v * 512 - 0.5;
    const i = Math.floor(u), j = Math.floor(v), tx = u - i, ty = v - j;
    const at = (a, b) => noiseData[((b & 511) * 512 + (a & 511)) * 4 + ch] / 255;
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty;
  };
  const drawnShore = (x, z) => W.sample(W.SDF, x + CX, CY - z) + (noiseAt(x * 0.0163 + 0.71, z * 0.0163 + 0.29, 1) - 0.5) * 3.2 + (noiseAt(x * 0.117, z * 0.117, 0) - 0.5);
  {
    const pos = [], side = [], info = [], idx = [];
    for (const def of GEO.RIVERS) {
      const R = W.rivers[def.id], n = R.pts.length;
      const xs = new Float32Array(n), zs = new Float32Array(n), ys = new Float32Array(n), sxs = new Float32Array(n), szs = new Float32Array(n);
      for (let i = 0; i < n; i++) { xs[i] = R.pts[i][0] - CX; zs[i] = CY - R.pts[i][1]; }
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
        let tx = xs[b] - xs[a], tz = zs[b] - zs[a]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        sxs[i] = -tz; szs[i] = tx;
        const hw = R.hw[i];
        ys[i] = Math.max(meshHeight(xs[i], zs[i]), meshHeight(xs[i] + sxs[i] * hw, zs[i] + szs[i] * hw), meshHeight(xs[i] - sxs[i] * hw, zs[i] - szs[i] * hw));
      }
      if (R.parentId) ys[n - 1] = Math.max(ys[n - 1], riverY[R.parentId][R.join]);
      for (let i = n - 2; i >= 0; i--) ys[i] = Math.max(ys[i], ys[i + 1]);
      riverY[def.id] = ys; riverW[def.id] = { xs, zs };
      // one bound for the sea ends at the first row of it that lies wholly on the water as the shore is drawn. Beyond,
      // its course runs on hidden out to sea, and down a narrow firth it could pass close enough by the shore to show
      // again on the land beside it. The search starts past the last row that is inland wherever the noise takes the shore.
      let nd = n;
      if (R.toSea) {
        let i0 = 0;
        for (let i = 0; i < n; i++) if (R.sea[i] > 2.3 + R.hw[i]) i0 = i + 1;
        for (let i = i0; i < n - 1 && nd === n; i++) {
          let wet = true;
          for (let t = -1; t <= 1 && wet; t += 0.5) wet = drawnShore(xs[i] + sxs[i] * R.hw[i] * t, zs[i] + szs[i] * R.hw[i] * t) < -0.15;
          if (wet) nd = i + 1;
        }
      }
      // a river that rises on its own starts with a round cap: a pair of vertices on its first point that the vertex
      // shader pushes back upstream by the half width, and the fragment shader rounds off
      const base = pos.length / 3, cap = !R.fromLake, b0 = base + (cap ? 2 : 0);
      if (cap) {
        for (const sg of [-1, 1]) { pos.push(xs[0], ys[0], zs[0]); side.push(sxs[0], szs[0], sg, R.hw[0]); info.push(0, 1, 1); }
        idx.push(base, base + 1, b0, base + 1, b0 + 1, b0);
      }
      for (let i = 0; i < nd; i++) {
        const s = i * 1.5;
        // full strength from source to mouth: one that reaches the sea is cut off at the shore by the water shader,
        // and only one that runs off the sheet fades out
        const al = R.toSea && R.sea[n - 1] > -1 ? sstep(0, 5, R.total - s) : 1;
        for (const sg of [-1, 1]) { pos.push(xs[i], ys[i], zs[i]); side.push(sxs[i], szs[i], sg, R.hw[i]); info.push(s, al, 0); }
        if (i < nd - 1) { const a = b0 + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
    for (const id in W.lakes) {
      const L = W.lakes[id], base = pos.length / 3, M = 96;
      pos.push(L.x - CX, L.level, CY - L.y); side.push(0, 0, 0, 0); info.push(0, 1, 0);
      for (let ring = 0; ring < 2; ring++) for (let a = 0; a < M; a++) {
        const ang = (a / M) * Math.PI * 2, r = L.rad(ang) * (ring ? 1.0 : 0.93);
        const q = L.shore(ang, r), ox = q[0] - L.x, oz = L.y - q[1], ol = Math.hypot(ox, oz) || 1;
        pos.push(q[0] - CX, L.level, CY - q[1]);
        side.push(ox / ol, oz / ol, ring, 0); info.push(ang * L.rx, 1, 0);
      }
      for (let a = 0; a < M; a++) {
        const b = (a + 1) % M, i0 = base + 1 + a, i1 = base + 1 + b, o0 = i0 + M, o1 = i1 + M;
        idx.push(base, i1, i0, i0, i1, o0, i1, o1, o0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 4));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx);
    const wopt = (defines) => ({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, defines });
    const ink = new THREE.Mesh(g, mat(SHADERS.waterVert, SHADERS.waterFrag, wopt({ OUTLINE: 1 })));
    ink.frustumCulled = false; ink.renderOrder = 2; scene.add(ink);
    const water = new THREE.Mesh(g, mat(SHADERS.waterVert, SHADERS.waterFrag, wopt({})));
    water.frustumCulled = false; water.renderOrder = 2.5; scene.add(water);
  }

  // ── roads and paths (GEO.ROADS, where a map has them; minor ones narrower and only seen close to), and borders
  //    (GEO.BORDERS, drawn dash-dot like the Shire map's farthing lines) and walls (GEO.WALLS, a solid line like the
  //    Rammas Echor on Tolkien's map of Gondor), draped on the mesh like the rivers ──
  const roadW = {};
  if (GEO.ROADS || GEO.BORDERS || GEO.WALLS) {
    const pos = [], side = [], along = [], kinds = [], idx = [];
    const lines = (GEO.ROADS || []).map((r) => [r, r.minor ? 1 : 0]).concat((GEO.BORDERS || []).map((r) => [r, 2]), (GEO.WALLS || []).map((r) => [r, 3]));
    for (const [r, kind] of lines) {
      const HW = [0.75, 0.3, 1.0, 0.28][kind];   // ours: borders wider, for their band
      const sp = WorldGen.spline(r.pts, 1.0), n = sp.length;
      const xs = new Float32Array(n), zs = new Float32Array(n), ys = new Float32Array(n);
      for (let i = 0; i < n; i++) { xs[i] = sp[i][0] - CX; zs[i] = CY - sp[i][1]; }
      const base = pos.length / 3;
      let s = 0;
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
        let tx = xs[b] - xs[a], tz = zs[b] - zs[a]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        if (i) s += Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
        ys[i] = Math.max(meshHeight(xs[i], zs[i]), meshHeight(xs[i] - tz * HW, zs[i] + tx * HW), meshHeight(xs[i] + tz * HW, zs[i] - tx * HW));
        for (const sg of [-1, 1]) { pos.push(xs[i], ys[i], zs[i]); side.push(-tz, tx, sg, HW); along.push(s); kinds.push(kind); }
        if (i < n - 1) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      if (kind < 2) roadW[r.id] = { xs, ys, zs };
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 4));
    g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1)); g.setIndex(idx);
    const roads = new THREE.Mesh(g, mat(SHADERS.roadVert, SHADERS.roadFrag, { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    roads.frustumCulled = false; roads.renderOrder = 3; scene.add(roads);
  }

  // ── trees and shrubs ──
  const woods = new THREE.Group(); scene.add(woods);
  {
    // ours, not their faceted ones: smooth crowns of three lobes on a trunk, slender spires, low three-lobed bushes.
    // Each shape stands in a unit cylinder (radius 1, height 1) that the instance scales.
    const part = (g, wood) => { g.setAttribute('aWood', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(wood), 1)); return g; };
    const merge = (list) => {
      const p = [], n = [], w = [], ix = []; let off = 0;
      for (const g of list) {
        p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); w.push(...g.attributes.aWood.array);
        for (const i of g.index.array) ix.push(i + off);
        off += g.attributes.position.count;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('aWood', new THREE.Float32BufferAttribute(w, 1)); g.setIndex(ix); return g;
    };
    const trunk = (r, h) => part(new THREE.CylinderGeometry(r * 0.7, r, h, 5, 1, true).translate(0, h / 2, 0), 1);
    const lobe = (r, x, y, z, sy) => part(new THREE.SphereGeometry(r, 8, 5).scale(1, sy, 1).translate(x, y, z), 0);
    const broadleaf = merge([trunk(0.12, 0.4), lobe(0.66, 0, 0.66, 0, 0.52), lobe(0.53, 0.44, 0.47, 0.22, 0.6), lobe(0.51, -0.4, 0.49, -0.3, 0.6)]);
    const conifer = merge([trunk(0.09, 0.22), part(new THREE.ConeGeometry(0.5, 0.86, 7, 1, true).translate(0, 0.57, 0), 0)]);
    const bush = merge([lobe(0.62, 0.3, 0.38, 0.12, 0.6), lobe(0.56, -0.34, 0.34, 0.2, 0.6), lobe(0.5, 0, 0.3, -0.4, 0.6)]);
    const treeMat = mat(SHADERS.treeVert, SHADERS.treeFrag);
    const tile = S / TILES;
    const plant = (base, data) => {
      const n = data.length / 8, buckets = new Map();
      for (let i = 0; i < n; i++) {
        const x = data[i * 8] - CX, z = CY - data[i * 8 + 1];
        const key = Math.floor((z + S / 2) / tile) * TILES + Math.floor((x + S / 2) / tile);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(i);
      }
      for (const [key, list] of buckets) {
        const m = list.length, g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); g.setAttribute('aWood', base.attributes.aWood); g.setIndex(base.index);
        const iPos = new Float32Array(m * 3), iScl = new Float32Array(m * 3), iCol = new Float32Array(m * 3);
        let hi = 0;
        list.forEach((i, q) => {
          const x = data[i * 8] - CX, z = CY - data[i * 8 + 1], y = meshHeight(x, z) - 0.04;
          iPos[q * 3] = x; iPos[q * 3 + 1] = y; iPos[q * 3 + 2] = z; if (y > hi) hi = y;
          iScl[q * 3] = data[i * 8 + 2]; iScl[q * 3 + 1] = data[i * 8 + 3]; iScl[q * 3 + 2] = data[i * 8 + 4];
          iCol[q * 3] = data[i * 8 + 5]; iCol[q * 3 + 1] = data[i * 8 + 6]; iCol[q * 3 + 2] = data[i * 8 + 7];
        });
        g.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3)); g.setAttribute('iScl', new THREE.InstancedBufferAttribute(iScl, 3)); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(iCol, 3));
        g.instanceCount = m;
        const tx = key % TILES, tz = Math.floor(key / TILES);
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3((tx + 0.5) * tile - S / 2, hi * 0.8, (tz + 0.5) * tile - S / 2), Math.hypot(tile / 2, tile / 2, hi) + 6);
        woods.add(new THREE.Mesh(g, treeMat));
      }
    };
    plant(conifer, W.conif); plant(broadleaf, W.broad); plant(bush, W.shrub);
  }

  // ── places (ours: drawn as markers by createLabels; their small buildings are gone) ──
  const places = GEO.PLACES.map((p) => {
    const o = { name: p.name, id: p.id, x: p.x, y: p.y, kind: p.size, sub: p.alt, also: p.also, guess: p.guess, from: p.from, to: p.to, prefer: p.label };
    // a place on a river stands on the river as generated here, meanders and all
    const R = p.river && W.rivers[p.river];
    if (R) {
      let bi = 0, bd = 1e9;
      R.pts.forEach((q, i) => { const d = Math.hypot(q[0] - o.x, q[1] - o.y); if (d < bd) { bd = d; bi = i; } });
      o.x = R.pts[bi][0]; o.y = R.pts[bi][1];
    }
    o.wx = o.x - CX; o.wz = CY - o.y;
    return o;
  });
  if (GEO.DOOM && !GEO.DOOM_QUIET) {   // ours: GEO.DOOM_QUIET, the mountain without its fire (the First Age)
    // the volcano's ember and its plume
    const dx = GEO.DOOM[0] - CX, dz = CY - GEO.DOOM[1], dy = meshHeight(dx, dz);
    const ember = new THREE.CylinderGeometry(1.7, 1.7, 0.2, 12).toNonIndexed().translate(dx, dy + 0.35, dz), cnt = ember.attributes.position.count;
    ember.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: cnt }, () => [1.0, 0.44, 0.14]).flat(), 3));
    ember.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Array(cnt).fill(1), 1));
    const emberMesh = new THREE.Mesh(ember, mat(SHADERS.solidVert, SHADERS.solidFrag)); emberMesh.frustumCulled = false; scene.add(emberMesh);

    const sg = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    sg.index = quad.index; sg.setAttribute('position', quad.attributes.position);
    const puffs = new Float32Array(16 * 4);
    for (let i = 0; i < 16; i++) puffs.set([dx, dy + 1.2, dz, i / 16 + Math.random() * 0.03], i * 4);
    sg.setAttribute('aPuff', new THREE.InstancedBufferAttribute(puffs, 4)); sg.instanceCount = 16;
    const smokeMesh = new THREE.Mesh(sg, mat(SHADERS.smokeVert, SHADERS.smokeFrag, { transparent: true, depthWrite: false }));
    smokeMesh.frustumCulled = false; smokeMesh.renderOrder = 15; scene.add(smokeMesh);
  }

  // ── names ──
  const items = [];
  for (const p of places) {
    if (p.kind === 'none') continue;
    const lake = W.lakeAt(p.x, p.y), baseY = lake ? lake.level : meshHeight(p.wx, p.wz);   // Lake-town stands on its lake
    items.push({ text: p.name, id: p.id, sub: p.sub, also: p.also, kind: p.kind, tier: 1, wx: p.wx, wz: p.wz, baseY, lift: 1.1, above: true, dot: true, guess: p.guess, from: p.from, to: p.to, prefer: p.prefer });
  }
  for (const nm of GEO.NAMES) {
    const wx = nm[1] - CX, wz = CY - nm[2];
    items.push({ text: nm[0], sub: nm[5], kind: nm[3], tier: nm[4], wx, wz, baseY: meshHeight(wx, wz), lift: nm[3] === 'peak' ? 2.5 : 0.8 });
  }
  {
    const smooth = (a, r) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - r); k <= Math.min(a.length - 1, i + r); k++) { s += a[k]; c++; } o[i] = s / c; } return o; };
    const pathOf = (xs, ys, zs) => { const cum = new Float32Array(xs.length); for (let i = 1; i < xs.length; i++) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]); return { x: xs, y: ys, z: zs, cum }; };
    const paths = {};
    for (const id in riverW) paths[id] = pathOf(smooth(riverW[id].xs, 6), smooth(riverY[id], 6), smooth(riverW[id].zs, 6));
    for (const id in roadW) paths[id] = pathOf(smooth(roadW[id].xs, 6), smooth(roadW[id].ys, 6), smooth(roadW[id].zs, 6));
    for (const id in GEO.RANGES) {
      const sp = WorldGen.spline(GEO.RANGES[id].pts.map((p) => [p[0], p[1]]), 4);
      const xs = Float32Array.from(sp, (p) => p[0] - CX), zs = Float32Array.from(sp, (p) => CY - p[1]);
      paths[id] = pathOf(xs, smooth(Float32Array.from(sp, (p, i) => meshHeight(xs[i], zs[i])), 9), zs);
    }
    const o = [0, 0, 0];
    for (const pn of GEO.PATH_NAMES) {
      const P = paths[pn[2]]; if (!P) continue;
      const total = P.cum[P.cum.length - 1], s0 = total * pn[3];
      let i = 0; while (i < P.cum.length - 2 && P.cum[i + 1] < s0) i++;
      o[0] = P.x[i]; o[1] = P.y[i]; o[2] = P.z[i];
      items.push({ text: pn[0], kind: pn[1], tier: pn[4], wx: o[0], wz: o[2], baseY: o[1], lift: pn[1] === 'range' ? 3.0 : 0.3, path: P, s0 });
    }
  }

  const hazeAt = (t, yp) => {
    const yc = Math.max(camera.position.y, 0), b = 0.11; yp = Math.max(yp, 0);
    const dy = yc - yp, I = Math.abs(dy) > 0.01 ? (Math.exp(-b * yp) - Math.exp(-b * yc)) / (b * dy) : Math.exp(-b * yp);
    return 1 - Math.exp(-0.0064 * U.uHaze.value * t * I) * Math.exp(-Math.pow(t / 9500, 2.4));
  };
  await fontsReady;
  const labels = createLabels(THREE, names, items, { camera, heightAt: meshHeight, events: GEO.EVENTS });
  labels.rebuild();
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => labels.rebuild());
  // ours: a name's second line on hover, or on a tap on a touch screen
  const hoverAt = (e) => { const r = canvas.getBoundingClientRect(); labels.hover(e.clientX - r.left, e.clientY - r.top); };
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') hoverAt(e); });
  canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') hoverAt(e); });
  // ── journeys (ours: through their stops, in our colour, dashed and thicker) ──
  //    A journey's route is joined from its legs (GEO.JOURNEYS); a leg by river is swapped for the river as generated
  //    here, meanders and all, and a stop within 8 miles of that river moves onto it; a leg by `route` goes the way the
  //    directions would find on foot over this terrain (straight where they find none).
  let routeW = null;
  const routeLand = () => (routeW ??= routeWorld(GEO, W, (pts) => WorldGen.spline(pts, 1.0)));
  const nearestTo = (P, q) => { let bi = 0, bd = 1e9; P.forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; bi = i; } }); return [bi, bd]; };
  const routes = GEO.JOURNEYS.map((j) => {
    const pts = [], at = [];
    for (const leg of j.legs) {
      let P = leg.pts;
      if (leg.route) P = overland(routeLand(), P[0], P[P.length - 1]) ?? P;
      const R = leg.river && W.rivers[leg.river];
      if (R) {
        const a = P[0], b = P[P.length - 1], [ra, da] = nearestTo(R.pts, a), [rb, db] = nearestTo(R.pts, b);
        const S = (ra <= rb ? R.pts.slice(ra, rb + 1) : R.pts.slice(rb, ra + 1).reverse()).map((p) => [p[0], p[1]]);
        P = (da > 8 ? [a] : []).concat(S, db > 8 ? [b] : []);
      }
      if (!pts.length) { pts.push(P[0]); at.push(0); } else if (R) pts[pts.length - 1] = P[0];
      for (let i = 1; i < P.length; i++) pts.push(P[i]);
      at.push(pts.length - 1);
    }
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1] || 1;
    // where along the route each stop is (a share of its length)
    return { pts, share: at.map((i) => cum[i] / total), stops: at.map((i) => pts[i]) };
  });
  // companions who part (or one journey that takes up another's road) keep lanes of their own, side by side
  const LANES = { 'three-hunters': -1, 'merry-and-pippin': 1, 'bilbo-there-and-back': 1, 'gandalf-and-pippin': -1, 'hobbits-road-home': 1 };
  const journeys = JourneyKit.create(THREE, GEO.JOURNEYS.map((j, i) => ({ ...j, color: JOURNEY_COLOUR, pts: JourneyKit.resample(routes[i].pts, 1.5) })), { heightAt: meshHeight, U, CX, CY, width: 2.2, vert: SHADERS.journeyVert, frag: SHADERS.journeyFrag, lanes: LANES });
  scene.add(journeys.group);
  // ours: the great places' models, and a traveller walking each journey that is drawn
  const models = createModels({ scene, camera, items, journeys, routes, GEO, CX, CY, meshHeight, atSea: (x, y) => W.sample(W.SDF, x, y) < -1.5, look: landLook(U) });
  // their stops: a red dot in a pale rim at each, under the names
  const stops = routes.flatMap((r, i) => r.stops.map(([x, y], k) => { const wx = x - CX, wz = CY - y; return { v: new THREE.Vector3(wx, meshHeight(wx, wz) + 0.3, wz), j: i, share: r.share[k] }; }));
  // the map at a date (a dayNumber, or null for every date): each journey drawn as far as its travellers had come by
  // then, at an even pace along the route from one dated stop to the next, and only the places that stood then
  //    (reach: how far, a share of the route, or -1 before the journey begins). A journey is drawn only once a reader
  //    has started it from the menu (shown), and is then revealed from its start up to that point.
  const reach = GEO.JOURNEYS.map(() => 1), shown = new Set(), kit = GEO.JOURNEYS.map((j) => journeys.items.get(j.id));
  function apply(i, play) {
    const it = kit[i], on = shown.has(it.id) && reach[i] >= 0;
    if (on && play) journeys.play(it.id, reach[i]);
    else { it.playing = false; it.mesh.visible = on; it.uniforms.uReveal.value = Math.max(0, reach[i]); }
  }
  function setDate(n) {
    labels.setDate(n);
    GEO.JOURNEYS.forEach((j, i) => {
      const { dates } = j, { share } = routes[i];
      let f = 1;
      if (n !== null) {
        let prev = -1, next = -1;
        for (let k = 0; k < dates.length && next < 0; k++) if (dates[k] !== null) { if (n < dates[k]) next = k; else prev = k; }
        if (next >= 0) f = prev < 0 ? -1 : share[prev] + ((share[next] - share[prev]) * (n - dates[prev])) / (dates[next] - dates[prev]);
        else if (prev >= 0) f = share[prev];   // past its last dated stop: as far as that stop
      }
      reach[i] = f;
      apply(i, false);
    });
  }
  GEO.JOURNEYS.forEach((_, i) => apply(i, false));
  const namesCtx = names.getContext('2d'), sp = new THREE.Vector3();
  function drawStops() {
    const k = names.width / vw;
    namesCtx.setTransform(k, 0, 0, k, 0, 0);
    for (const { v: p, j, share } of stops) {
      if (!kit[j].mesh.visible || share > kit[j].uniforms.uReveal.value + 1e-6) continue;
      sp.copy(p).project(camera);
      if (sp.z > 1 || Math.abs(sp.x) > 1.05 || Math.abs(sp.y) > 1.05) continue;
      const x = (sp.x * 0.5 + 0.5) * vw, y = (0.5 - sp.y * 0.5) * vh;
      namesCtx.globalAlpha = 1 - 0.85 * hazeAt(camera.position.distanceTo(p), p.y);
      namesCtx.fillStyle = 'rgb(243,236,220)'; namesCtx.beginPath(); namesCtx.arc(x, y, 4.2, 0, 6.283); namesCtx.fill();
      namesCtx.fillStyle = JOURNEY_COLOUR; namesCtx.beginPath(); namesCtx.arc(x, y, 3, 0, 6.283); namesCtx.fill();
    }
    namesCtx.globalAlpha = 1;
  }

  // ── camera ──
  const controls = createControls(THREE, camera, canvas, {
    heightAt: (x, z) => meshHeight(x, z), minDist: 80, maxDist: 6000,
    bounds: { minX: B.x0 - CX, maxX: B.x1 - CX, minZ: CY - B.y1, maxZ: CY - B.y0 },
  });
  const rad = (d) => (d * Math.PI) / 180;
  // the distance that shows the whole map, with a little room around it
  const halfW = (B.x1 - B.x0) / 2 + 30, halfH = (B.y1 - B.y0) / 2 + 25;
  const fitDist = () => { const a = camera.aspect, t = Math.tan(rad(camera.fov) / 2); return Math.max(halfH / t, halfW / (t * a)) * 0.88; };
  let vw = 1, vh = 1, pr = Math.min(window.devicePixelRatio || 1, 1.75);
  function resize() {
    vw = Math.max(1, element.clientWidth); vh = Math.max(1, element.clientHeight);
    renderer.setPixelRatio(pr); renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh; camera.updateProjectionMatrix();
    controls.lim.maxDist = fitDist() * 1.7;
    labels.resize(vw, vh);
  }
  resize();
  new ResizeObserver(resize).observe(element);
  const HOME = { x: 0, z: 30, az: 0, pol: 0.72 };
  // ours: pad, a margin in pixels kept free around the points
  function fitView(pts, left, pol, right, bottom, top, pad) {
    const m = pad || 0, cam = camera.clone(), v = new THREE.Vector3(), t = Math.tan(rad(camera.fov) / 2), rw = vw - left - 2 * m, top0 = (top || 0) + m, rh = vh - (bottom || 0) - top0 - m;
    let tx = 0, tz = 0, dist = fitDist();
    for (const p of pts) { tx += (p[0] - CX) / pts.length; tz += (CY - p[1]) / pts.length; }
    for (let k = 0; k < 60; k++) {
      cam.position.set(tx, dist * Math.cos(pol), tz + dist * Math.sin(pol)); cam.lookAt(tx, 0, tz); cam.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) {
        v.set(p[0] - CX, 0, CY - p[1]).project(cam);
        const sx = ((v.x + 1) / 2) * vw, sy = ((1 - v.y) / 2) * vh;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      // s rescales the view; the points' middle then moves to the middle of the free part of the screen, worked out at
      // the new distance (at the old one, a free part far off the screen's middle, as on a phone under the chapter bar,
      // sent the view past the points and on down to the closest zoom)
      const s = Math.min(4, Math.max(0.25, (x1 - x0) / rw, (y1 - y0) / rh)), kx = (2 * dist * t * camera.aspect) / vw, kz = (2 * dist * t) / vh / Math.cos(pol);
      tx += right ? (x1 - (vw * (1 + s)) / 2) * kx : ((x0 + x1) / 2 - vw / 2) * kx - (left + m + rw / 2 - vw / 2) * kx * s;
      tz += ((y0 + y1) / 2 - vh / 2) * kz - (top0 + rh / 2 - vh / 2) * kz * s;
      dist *= s;
    }
    return { x: tx, z: tz, dist, az: 0, pol };
  }
  // the whole map as the whole-map view shows it beside the rail: where the edges of that part of the screen meet the ground

  // ── opening view ──
  // A wide screen opens on the whole land: the west coast of Lindon, the Ice Bay of Forochel, the Bay of Belfalas
  // and the east end of the Sea of Núrnen, the last against the right edge. A narrow one opens closer, on the Misty
  // Mountains to Mordor, where the whole would be too small to read.
  const narrow = () => vw <= 720;
  let OPEN, start;
  if (!narrow()) {
    OPEN = fitView(GEO.OPEN || [[-422.3, 55.4], [-42.4, 316.1], [305.3, -907.1], [1088.4, -696.9]], 0, HOME.pol, true);   // ours: GEO.OPEN for the extended map
    start = OPEN.dist;
  } else {
    const [[x0, y0], [x1, y1]] = GEO.OPEN_NARROW || [[122.4, -73.5], [892.4, -651]], t = Math.tan(rad(camera.fov) / 2);   // ours: GEO.OPEN_NARROW for the earlier ages' map
    OPEN = Object.assign({}, HOME, { x: (x0 + x1) / 2 - CX, z: CY - (y0 + y1) / 2 + 20 });
    start = Math.max(Math.abs(y0 - y1) / 2 / t, Math.abs(x1 - x0) / 2 / (t * camera.aspect)) * 0.95;
  }
  // ours: the view opens as it stays, without their opening in which the flat sheet tilts and the land rises
  controls.setView(Object.assign({ dist: start }, OPEN), true);

  // ── buttons, and the switch for places whose position is a guess ──
  // ours: the menu's controls stand beside the map, in the atlas round it (site/components/ArdaMap.astro)
  const ui = element.closest('.atlas') || element;
  const tabbed = () => matchMedia('(max-width: 720px)').matches;   // the menu as a tab bar, as ArdaMap.astro's styles have it
  const guessSwitch = ui.querySelector('.guesses');
  if (guessSwitch) { labels.setGuesses(guessSwitch.checked); guessSwitch.addEventListener('change', () => labels.setGuesses(guessSwitch.checked)); }
  // ours: the place icons switch, in the map options under the date card
  const iconSwitch = ui.querySelector('.icons');
  if (iconSwitch) { labels.setIcons(iconSwitch.checked); iconSwitch.addEventListener('change', () => labels.setIcons(iconSwitch.checked)); }
  // ours: a dayNumber (src/dates.ts) as the Tale of Years gives a date, and its year with its age
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // ours: the months in short, for the date card on a phone
  const MONS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  const AGES = ['YL', 'YT', 'FA', 'SA', 'TA', 'FoA'];   // src/dates.ts
  const yearName = (n) => { const y = Math.floor(n / 360); return `${AGES[Math.floor(y / 100000)]} ${y % 100000}`; };
  const dayName = (n) => { const y = Math.floor(n / 360), d = n - y * 360; return `${(d % 30) + 1} ${MONTHS[Math.floor(d / 30)]}, ${yearName(n)}`; };
  const fly = (v, speed) => controls.flyTo(v, reduceMotion ? 60 : speed);
  // the days the journeys take, from each one's first dated stop to its last, and the days of the events the map marks
  const span = (a, b) => { const out = []; for (let n = a; n <= b; n++) out.push(n); return out; };
  const days = [...new Set([
    ...GEO.JOURNEYS.flatMap((j) => { const d = j.dates.filter((n) => n !== null); return d.length ? span(d[0], d[d.length - 1]) : []; }),
    ...(GEO.EVENTS || []).flatMap((e) => span(e.from, e.to)),
  ])].sort((a, b) => a - b);
  let when = null, onCard = null;   // the day set with the date control (null for every date), and the day the date card shows

  // ours: the Journeys page, earliest first. Choosing one starts it: it is drawn from its start, and the view moves to
  // take it in, beside the page where the page stays open (on a narrow screen the page closes to show it). Choosing it
  // again takes it away.
  const list = ui.querySelector('.journey-list'), sheet = ui.querySelector('.sheet');
  // ours: the search bar (site/map/search.js): a place chosen there is ringed, and the view flies to it, closer if it is
  //    far, north up; beside the menu's page where it stays open (on a narrow screen the page closes)
  let lastChosen = null;
  // ours: a place's card (site/map/card.js): a place chosen in the search bar or clicked on the map opens it, ringed;
  //    closing it takes the ring away
  const placeCard = createCard({ root: ui, closed: () => { lastChosen = null; labels.setChosen(null); }, route: (L) => directions?.to(L) });
  const go = (L) => {
    const open = sheet && !sheet.hidden;
    if (open && tabbed()) ui.querySelector('.sheet-close')?.click();
    const left = open && !tabbed() ? sheet.offsetWidth : 0, dist = Math.min(controls.goal.dist, 220), k = (2 * dist * Math.tan(rad(camera.fov) / 2)) / vh;
    lastChosen = L;
    labels.setChosen(L);
    fly({ x: L.wx - (left / 2) * k, z: L.wz, dist, az: 0, pol: HOME.pol });
    if (L.dot) placeCard.show(L); else placeCard.hide(true);
  };
  // ours: the people and events the search bar finds as well (/search.json, src/search-index.ts): a person opens their
  //    page; an event this map marks on its day sets the date control to that day (toDay, set with the control below);
  //    any other event with a place shown on this map opens that place's card, which lists it (go, as for a place
  //    chosen; the first of its places that the map shows); and any other event opens its page
  let toDay = null;
  const FIGURE = '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="7.5" r="3.5"/><path d="M4.5 18.5c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/></svg>';
  const more = () => fetch('/search.json').then((r) => (r.ok ? r.json() : {})).then(({ people = [], events = [] }) => [
    ...people.map((p) => ({ name: p.name, also: p.also, kind: 'person', icon: FIGURE, go: () => { location.href = `/people/${p.id}`; } })),
    ...events.map((e) => {
      const on = (GEO.EVENTS || []).find((x) => x.id === e.id), mark = e.kind === 'battle' ? 'battle' : 'other';
      return {
        name: e.name, also: e.also, kind: e.kind === 'battle' ? 'battle' : 'event', note: e.when, icon: `<svg viewBox="-9 -9 18 18">${MARK[mark]}</svg>`,
        go: () => {
          if (on && toDay) {
            if (sheet && !sheet.hidden && tabbed()) ui.querySelector('.sheet-close')?.click();
            lastChosen = null; labels.setChosen(null); placeCard.hide();
            toDay(on.from);
            return;
          }
          const at = (e.places || []).map((id) => labels.items.find((L) => L.dot && L.id === id && labels.shows(L))).find(Boolean);
          if (at) go(at); else location.href = `/events/${e.id}`;
        },
      };
    }),
  ]);
  createSearch({ root: ui, items: labels.items, shows: labels.shows, clear: () => { lastChosen = null; labels.setChosen(null); placeCard.hide(); }, go, more });
  // a click (a press let go where it was made) on a place opens its card, and on bare land closes it; with the
  //    directions open, it fills their empty field instead, or with both filled changes their To
  let press = null;
  canvas.addEventListener('pointerdown', (e) => { press = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  canvas.addEventListener('pointerup', (e) => {
    const p = press;
    press = null;
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6 || performance.now() - p.t > 600) return;
    const r = canvas.getBoundingClientRect(), L = labels.placeAt(e.clientX - r.left, e.clientY - r.top);
    if (!L) { placeCard.hide(); return; }
    if (directions?.pick(L)) return;
    lastChosen = L;
    labels.setChosen(L);
    placeCard.show(L);
  });
  // a link to the map with ?place=<id> (from a place's page) opens that place's card, the view flown to it
  const asked = new URLSearchParams(location.search).get('place'), askedL = asked && labels.items.find((L) => L.id === asked);
  if (askedL) go(askedL);
  // ours: the directions (site/map/directions.js), opened from the search bar with the place last chosen there as their
  //    end (or from a place's card, with that place): the route drawn on the land in gold, its ends marked, and the view moved to take it in beside the card (on a
  //    narrow screen, between the card and the result's sheet, the menu's page closing); the traveller chosen there walks
  //    it as a journey's does, or rides it (models.js), the line drawn behind them
  let routeLine = null, routeEnds = [null, null];
  const directions = createDirections({
    root: ui, items: labels.items, shows: labels.shows, chosen: () => lastChosen, at: (L) => [L.wx + CX, CY - L.wz],
    world: routeLand,
    opened: () => { placeCard.hide(true); if (sheet && !sheet.hidden && tabbed()) ui.querySelector('.sheet-close')?.click(); },
    walk: (who, ride) => { if (routeLine) { labels.setEnds(...routeEnds); models.setRoute(routeLine, who, ride); routeLine.play('route'); } },
    prepare: (who, ride) => models.prepare(who, ride),
    show: (route, a, b) => {
      models.setRoute(null);
      if (routeLine) {
        scene.remove(routeLine.group);
        for (const it of routeLine.items.values()) { it.mesh.geometry.dispose(); it.mesh.material.dispose(); }
        routeLine = null;
      }
      labels.setChosen(null);
      routeEnds = [a, b];
      labels.setEnds(a, b);
      if (!route) return;
      routeLine = JourneyKit.create(THREE, [{ id: 'route', pts: JourneyKit.resample(route.pts, 1.5), color: '#e0b75a' }], { heightAt: meshHeight, U, CX, CY, width: 2.8, vert: SHADERS.journeyVert, frag: SHADERS.routeFrag, order: 8 });
      scene.add(routeLine.group);
      const box = element.getBoundingClientRect(), rect = (sel) => ui.querySelector(sel)?.getBoundingClientRect();
      const res = ui.querySelector('.dir-result'), card = rect('.directions'), top = rect('.dir-top');
      const left = tabbed() || !card ? 0 : card.right - box.left, above = tabbed() && top ? top.bottom - box.top : 0;
      const below = tabbed() && res && !res.hidden ? box.bottom - res.getBoundingClientRect().top : 0;
      // (fitView takes the points at sea level: a margin wider than the journeys' keeps the ends of a route in the
      // mountains, which stand nearer the eye, and their names in view)
      fly(fitView(route.pts, left, HOME.pol, false, below, above, tabbed() ? 28 : 90));
    },
  });
  // a link to the map with ?to=<id> (from a place's page) opens the directions to that place, the view flown to it
  const toId = new URLSearchParams(location.search).get('to'), toL = toId && labels.items.find((L) => L.id === toId);
  if (toL) { go(toL); directions?.to(toL); }
  // ours: the travellers start loading when the Journeys page first opens, so the first is there when a journey starts
  ui.querySelector('.tab[data-page="journeys"]')?.addEventListener('click', () => models.preload(), { once: true });
  if (list) {
    const buttons = new Map();   // each journey's button, by its id
    const order = GEO.JOURNEYS.map((j, i) => ({ i, d: j.dates.filter((n) => n !== null) })).sort((a, b) => (a.d[0] ?? Infinity) - (b.d[0] ?? Infinity));
    for (const { i, d } of order) {
      const j = GEO.JOURNEYS[i], li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('span'), span = document.createElement('span');
      b.type = 'button'; b.className = 'journey'; b.title = j.who; b.setAttribute('aria-pressed', 'false');
      name.className = 'journey-name'; name.textContent = j.name;
      span.className = 'journey-when';
      if (d.length) { const a = yearName(d[0]), z = yearName(d[d.length - 1]); span.textContent = a === z ? a : `${a} to ${z.split(' ')[1]}`; }
      b.append(name, span); li.append(b); list.append(li); buttons.set(j.id, b);
      b.addEventListener('click', () => {
        const on = !shown.has(j.id);
        if (on) shown.add(j.id); else shown.delete(j.id);
        b.setAttribute('aria-pressed', String(on));
        apply(i, on);
        if (!on) return;
        const open = sheet && !sheet.hidden;
        if (open && tabbed()) ui.querySelector('.sheet-close')?.click();
        fly(fitView(routes[i].pts, open && !tabbed() ? sheet.offsetWidth : 0, HOME.pol, false, 0, 0, tabbed() ? 24 : 60));
      });
    }
    // a link to the map with ?journey=<id> (from a person's page) starts that journey, as its button does
    const askedJ = new URLSearchParams(location.search).get('journey');
    if (askedJ && buttons.has(askedJ)) buttons.get(askedJ).click();
  }

  // ours: the date control, opened from the date card. Off, the map shows every date at once; on, one of the days the
  // journeys take or an event happens, with that day's events listed under it, each a link to its page (and marked on
  // the map by the labels).
  const dateSwitch = ui.querySelector('.by-date'), slider = ui.querySelector('.date'), dateText = ui.querySelector('.date-text');
  const card = ui.querySelector('.date-card'), dayEvents = ui.querySelector('.day-events');
  function listDay(n) {
    if (!dayEvents) return;
    const on = n === null ? [] : (GEO.EVENTS || []).filter((e) => n >= e.from && n <= e.to);
    dayEvents.replaceChildren(...on.map((e) => {
      const li = document.createElement('li'), a = document.createElement('a');
      li.innerHTML = `<svg viewBox="-9 -9 18 18" aria-hidden="true">${MARK[e.kind === 'battle' ? 'battle' : 'other']}</svg>`;
      a.href = `/events/${e.id}`; a.textContent = e.name;
      li.append(a);
      return li;
    }));
    dayEvents.hidden = !on.length;
  }
  if (dateSwitch && slider && dateText) {
    const show = () => { when = days[+slider.value]; dateText.textContent = dayName(when); slider.setAttribute('aria-valuetext', dateText.textContent); setDate(when); listDay(when); };
    slider.max = String(Math.max(0, days.length - 1));
    slider.addEventListener('input', show);
    const ends = ui.querySelectorAll('.date-ends span');
    if (days.length && ends.length === 2) { ends[0].textContent = yearName(days[0]); ends[1].textContent = yearName(days[days.length - 1]); }
    // switched on, the control starts at the day the card shows, if it shows one
    const turn = () => {
      ui.classList.toggle('dated', dateSwitch.checked);
      if (!dateSwitch.checked) { when = null; setDate(null); listDay(null); return; }
      if (onCard !== null) { let k = 0; while (k < days.length - 1 && days[k] < onCard) k++; slider.value = String(k); }
      show();
    };
    dateSwitch.addEventListener('change', turn);
    if (days.length) turn(); else if (card) card.disabled = true;
    // the control set to day n (dayNumber), or the next one it has, with its panel open, and the view moved to the
    //    places of that day's events: for a link to the map with ?date=TA3019-03-15 (from the timeline), and for an event
    //    chosen in the search bar
    if (days.length) toDay = (n) => {
      let k = 0; while (k < days.length - 1 && days[k] < n) k++;
      if (card && card.getAttribute('aria-expanded') !== 'true') card.click();
      dateSwitch.checked = true; turn(); slider.value = String(k); show();
      const at = new Set((GEO.EVENTS || []).filter((e) => days[k] >= e.from && days[k] <= e.to).flatMap((e) => e.places));
      const pts = GEO.PLACES.filter((p) => at.has(p.id)).map((p) => [p.x, p.y]);
      // (fitView needs points apart: for one place, whose spread is nothing, it shrinks the distance to nothing, and the
      //    view to NaN; so the view goes straight to it)
      const one = new Set(pts.map(String)).size === 1;
      const v = !pts.length ? null : one ? { x: pts[0][0] - CX, z: CY - pts[0][1], dist: 0, az: 0, pol: HOME.pol } : fitView(pts, 0, HOME.pol, false, 0, 0, tabbed() ? 40 : 90);
      if (v) fly({ ...v, dist: Math.max(v.dist, 220) });
    };
    const asked = /^(FA|SA|TA)(\d+)-(\d+)-(\d+)$/.exec(new URLSearchParams(location.search).get('date') ?? '');
    if (asked && toDay) toDay((AGES.indexOf(asked[1]) * 100000 + +asked[2]) * 360 + (+asked[3] - 1) * 30 + (+asked[4] - 1));
  }

  // ours: the date card. With no journey on, it shows only the year: the map's own (as the page wrote it), or that of the
  // day set. With one on, the day and the month too (where its stops give them): the day its travellers have reached while it is drawn (the one
  // started last), its last day once it is drawn, or the day set; and a bar for how far through the journeys' days it is.
  const cardDay = card && card.querySelector('.card-day'), cardMonth = card && card.querySelector('.card-month');
  const cardYear = card && card.querySelector('.card-year'), cardBar = card && card.querySelector('.card-bar i'), cardMon = card && card.querySelector('.card-mon');
  const ownYear = cardYear ? cardYear.textContent : '';
  const index = new Map(GEO.JOURNEYS.map((j, i) => [j.id, i]));
  // the day at a share f of a journey's route, at an even pace between its dated stops
  function dayAt(i, f) {
    const { dates } = GEO.JOURNEYS[i], { share } = routes[i];
    let prev = -1;
    for (let k = 0; k < dates.length; k++) {
      if (dates[k] === null) continue;
      if (share[k] >= f - 1e-9) return prev < 0 ? dates[k] : Math.round(dates[prev] + ((dates[k] - dates[prev]) * (f - share[prev])) / (share[k] - share[prev] || 1));
      prev = k;
    }
    return prev < 0 ? null : dates[prev];
  }
  let cardShown = '';
  function drawCard() {
    if (!card) return;
    const on = [...shown].map((id) => index.get(id)), drawing = on.filter((i) => kit[i].playing).pop();
    // (a journey whose stops give only years, as the earlier ages' do, shows only the year)
    let n = when, full = false;
    if (drawing !== undefined) { n = dayAt(drawing, kit[drawing].uniforms.uReveal.value); full = GEO.JOURNEYS[drawing].days; }
    else if (on.length) { const last = on[on.length - 1]; if (n === null) { n = dayAt(last, 1); full = GEO.JOURNEYS[last].days; } else full = true; }
    full = full && n !== null;
    onCard = full ? n : null;
    const key = `${n} ${full}`;
    if (key === cardShown) return;
    cardShown = key;
    card.classList.toggle('with-day', full);
    cardYear.textContent = n === null ? ownYear : yearName(n);
    if (full) {
      const d = n - Math.floor(n / 360) * 360;
      cardDay.textContent = String((d % 30) + 1); cardMonth.textContent = MONTHS[Math.floor(d / 30)];
      if (cardMon) cardMon.textContent = MONS[Math.floor(d / 30)];
      let k = 0; while (k < days.length - 1 && days[k] < n) k++;
      if (cardBar) cardBar.style.width = `${days.length > 1 ? (100 * k) / (days.length - 1) : 100}%`;
    }
    card.setAttribute('aria-label', `Date: ${full ? dayName(n) : cardYear.textContent}. ${card.dataset.choose || 'Choose a day'}`);
  }
  drawCard();
  element.querySelector('.zoom-in')?.addEventListener('click', () => fly({ dist: controls.goal.dist / 1.6 }, 7));
  element.querySelector('.zoom-out')?.addEventListener('click', () => fly({ dist: controls.goal.dist * 1.6 }, 7));
  element.querySelector('.north')?.addEventListener('click', () => fly({ az: 0, pol: HOME.pol }, 5));
  const compass = element.querySelector('.compass');

  // ── frame loop ──
  const hazeGoal = 1, darknessBase = 0.22, darkOn = true, windOn = !reduceMotion;
  let last = performance.now(), ema = 16, slow = 0, shownOnce = false;
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now;
    if (windOn) U.uTime.value += dt;
    const k3 = 1 - Math.exp(-dt * 3);
    U.uHaze.value += (hazeGoal - U.uHaze.value) * k3;
    U.uDark.value += ((darkOn ? darknessBase * (0.84 + 0.16 * Math.sin(U.uTime.value * 0.05)) : 0) - U.uDark.value) * k3;
    controls.update(dt);
    // keep the near plane as far out as the camera's height allows: depth precision at the ground
    // then stays fine enough that lakes, rivers and trees never shimmer against the land
    const near = Math.min(1500, Math.max(1.5, (camera.position.y - 90) * 0.25));
    if (Math.abs(near - camera.near) > camera.near * 0.03) { camera.near = near; camera.updateProjectionMatrix(); }
    const pixelK = (2 * Math.tan(rad(camera.fov) / 2)) / vh;
    U.uPixelK.value = pixelK;
    if (journeys.anyPlaying()) journeys.update(now);
    if (routeLine?.anyPlaying()) { routeLine.update(now); if (!routeLine.anyPlaying()) labels.setEnds(...routeEnds, false); }
    models.update(now, dt, pixelK);
    drawCard();
    renderer.render(scene, camera);
    labels.update(dt, 1, pixelK, hazeAt, drawStops);
    if (compass) compass.style.transform = `rotate(${controls.cur.az}rad)`;
    if (!shownOnce) { shownOnce = true; element.classList.add('ready'); }
    // ease off the resolution if frames run long
    ema += (dt * 1000 - ema) * 0.08;
    if (ema > 36 && pr > 0.85) { if (++slow > 45) { pr = Math.max(0.85, pr * 0.8); slow = 0; ema = 20; renderer.setPixelRatio(pr); renderer.setSize(vw, vh, false); } } else slow = 0;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // for checking the view from the console
  return { camera, controls, world: W };
}
