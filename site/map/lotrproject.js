// LotR Project's 3D map of Middle-earth (lotrproject.com/map): their code, used with their permission, on
// condition that the map's final look is changed (data/basemap/README.md). Taken on 2026-12-21 from their map's
// script (app.js): the world generation, shaders, landmarks, camera controls, names and journeys whole, and from
// its assembly only what draws the 3D view, without their panels, search, timeline, drawn map and loading screen.
// Their comments are kept. What is ours: the data comes from data/ (src/world.ts, served as /world.json), the view
// fills the map's element instead of the window, and the buttons. So is the look, changed from theirs as their
// permission asks (comments marked "ours"): names in Alegreya with darker inks, ink markers for places instead of
// their small buildings, greener land under a lower, warmer sun, a deeper sea with one inked shoreline, journeys as
// dashed red lines with their stops, no clouds, and no opening in which the land rises.
//
// It stays their plain JavaScript, so it isn't type-checked.
import * as THREE from "three";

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
    const Ns = 385, cs = S / (Ns - 1);
    const raw = new Float32Array(Ns * Ns);
    {
      const landSDF = (x, y) => { let d = polySDF(x, y, GEO.COAST); for (const isl of GEO.ISLANDS) d = Math.max(d, polySDF(x, y, isl)); return d; };
      const Nc = 97, st = (Ns - 1) / (Nc - 1), far = new Float32Array(Nc * Nc);
      for (let j = 0; j < Nc; j++) for (let i = 0; i < Nc; i++) far[j * Nc + i] = landSDF(X0 + i * st * cs, Y1 - j * st * cs);
      for (let j = 0; j < Ns; j++) for (let i = 0; i < Ns; i++) {
        const fi = Math.min(i / st, Nc - 1.001), fj = Math.min(j / st, Nc - 1.001), a = fi | 0, b = fj | 0, tx = fi - a, ty = fj - b, k = b * Nc + a;
        const approx = lerp(lerp(far[k], far[k + 1], tx), lerp(far[k + Nc], far[k + Nc + 1], tx), ty);
        raw[j * Ns + i] = Math.abs(approx) > 48 ? approx : landSDF(X0 + i * cs, Y1 - j * cs);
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
        const n1 = n1F(x, y); let ar = 0.95 * band(CL.aridSouth, y + 50 * n1);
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
      const taigaF = coarse(4, (x, y) => (tg ? sstep(tg[0], tg[1], y) * (1 - sstep(tg[2], tg[3], y)) * sstep(0.0, 0.45, nB.fbm(x / 40, y / 40, 3)) : 0));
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
          const cold = band(CL.cold, y);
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
    const pushTree = (arr, x, y, sx, sy, r, gcol, c) => { arr.push(x, y, sx, sy, r, c[0] * gcol, c[1] * gcol, c[2] * gcol); };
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
        const hgt = H[k], cold = CL.coldTrees ? sstep(CL.coldTrees[0], CL.coldTrees[1], ty) : 0;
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

  // centerY: the map's middle in miles north; cold: the miles north over which the land greys toward the pole
  const terrainFrag = (centerY, cold) => /* glsl */ `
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
      float cold = smoothstep(${cold[0].toFixed(1)}, ${cold[1].toFixed(1)}, mapY + (nL.b - 0.5) * 90.0);

      // washes of colour, kept pale and a little grey so the sheet shows through
      // ours: greener than theirs
      vec3 col = mix(vec3(0.57, 0.66, 0.46), vec3(0.66, 0.71, 0.50), nL.r);
      col = mix(col, vec3(0.50, 0.62, 0.42), smoothstep(0.42, 0.8, nM.b) * 0.55);
      col = mix(col, vec3(0.55, 0.62, 0.46), river * 0.5 * (1.0 - ash));
      col = mix(col, vec3(0.77, 0.71, 0.53), smoothstep(0.12, 0.5, arid));
      col = mix(col, vec3(0.85, 0.78, 0.61), smoothstep(0.55, 0.95, arid));
      col = mix(col, vec3(0.71, 0.71, 0.64), cold * 0.85);
      col = mix(col, vec3(0.44, 0.50, 0.38), smoothstep(0.15, 0.6, forest) * 0.85);
      col = mix(col, vec3(0.52, 0.57, 0.47), marsh * 0.8);
      col = mix(col, vec3(0.68, 0.65, 0.53), smoothstep(3.0, 9.0, h) * 0.6 * (1.0 - forest));
      col *= 0.93 + 0.14 * nS.a;
      col = mix(col, vec3(0.61, 0.54, 0.45), smoothstep(0.1, 0.5, ash));
      col = mix(col, vec3(0.42, 0.39, 0.37) * (0.82 + 0.36 * nM.b), smoothstep(0.5, 0.95, ash));
      float strata = texture2D(tNoise, vec2(h * 0.055 + nM.r * 0.25, 0.37)).g;
      vec3 rock = mix(vec3(0.59, 0.56, 0.51), vec3(0.49, 0.46, 0.43), nS.a) * (0.86 + 0.26 * strata) * (0.84 + 0.3 * b0);
      rock = mix(rock, vec3(0.33, 0.31, 0.30) * (0.8 + 0.4 * b0), smoothstep(0.3, 0.8, ash));
      float rockAmt = max(smoothstep(0.42, 1.0, slope + (nS.b - 0.5) * 0.35), smoothstep(8.5, 15.0, h + (nM.g - 0.5) * 5.0));
      col = mix(col, rock, rockAmt);
      float snowLine = mix(20.0, 8.0, cold) + (nM.r - 0.5) * 6.0;
      float snow = smoothstep(snowLine, snowLine + 4.0, h - slope * 1.5 + (b0 - 0.5) * 3.0) * (1.0 - smoothstep(0.5, 0.9, ash));
      snow = max(snow, cold * cold * smoothstep(0.45, 0.75, nL.a * 0.6 + nM.g * 0.4 + cold * 0.1) * 0.5);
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

      // ink: the shoreline and faint contours on the land (ours: one bolder shoreline, no ripple lines offshore)
      float ink = (1.0 - smoothstep(1.0 * aa, 2.2 * aa, abs(sdf))) * 0.85;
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
      float ci = (h + (nM.r - 0.5) * 0.45 + (nS.g - 0.5) * 0.12) / 2.5, cw = max(fwidth(ci), 1e-5);
      float cl = 1.0 - smoothstep(0.6 * cw, 1.5 * cw, abs(fract(ci - 0.5) - 0.5));
      cl *= (1.0 - smoothstep(0.22, 0.55, cw)) * land * step(0.4, h) * smoothstep(60.0, 175.0, dEdge) * (1.0 - C.b) * mix(0.5, 1.0, smoothstep(0.02, 0.2, slope));
      ink = max(ink, cl * 0.2 * (1.0 - snow * 0.5));
      c = mix(c, vec3(0.30, 0.24, 0.18), ink * inkFade);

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
    varying vec3 vCol, vWorld, vN; varying float vUp, vShade;
    void main() {
      float c = cos(iScl.z), s = sin(iScl.z);
      mat2 R = mat2(c, -s, s, c);
      vec3 p = position; p.xz = R * p.xz * iScl.x; p.y *= iScl.y;
      vec3 n = normal; n.xz = R * n.xz;
      vec3 wp = vec3(iPos.x + p.x, (iPos.y + p.y) * uRelief, iPos.z + p.z);
      vWorld = wp; vUp = position.y; vN = n; vCol = iCol;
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
      float a;
      if (vKind < 1.5) {
        float GAP = vKind < 0.5 ? 4.2 : 1.7;
        float u = (fract(vAlong / GAP) - 0.5) * GAP;
        float d = length(vec2(u, vEdge * vHw));
        float dots = 1.0 - smoothstep(vHw - 0.7 * vPx, vHw + 0.3 * vPx, d);
        float line = 1.0 - 0.5 * smoothstep(0.4, 1.0, abs(vEdge));
        a = mix(0.6 * line, dots, smoothstep(5.0, 9.0, GAP / vPx));
        if (vKind > 0.5) a *= 1.0 - smoothstep(0.22, 0.45, vPx);
      } else if (vKind > 2.5) {
        // a wall: an unbroken dark line, seen close to
        a = (1.0 - smoothstep(0.6, 1.0, abs(vEdge))) * 0.95 * (1.0 - smoothstep(0.3, 0.6, vPx));
      } else {
        const float P = 4.6;
        float u = fract(vAlong / P) * P;
        float dash = smoothstep(0.0, vPx, u) * (1.0 - smoothstep(2.4, 2.4 + vPx, u));
        float dot = 1.0 - smoothstep(0.22, 0.22 + vPx, abs(u - 3.5));
        float line = 1.0 - smoothstep(0.55, 1.0, abs(vEdge));
        a = mix(0.45, max(dash, dot), smoothstep(5.0, 9.0, P / vPx)) * line;
        a *= 0.8 * (1.0 - smoothstep(0.2, 0.4, vPx));
      }
      vec3 c = mix(vec3(0.33, 0.27, 0.20), paperColor(vWorld.xz), 0.1);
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

  return { common, journeyVert, journeyFrag, terrainVert, terrainFrag, groundVert, groundFrag, skyVert, skyFrag, treeVert, treeFrag, waterVert, waterFrag, roadVert, roadFrag, solidVert, solidFrag, smokeVert, smokeFrag };
})();

// ───────────────────────── Landmarks ─────────────────────────
// Small symbolic models built from boxes, cylinders and cones, merged into one mesh.
function buildLandmarks(THREE, places, groundAt, lakeLevelAt, rnd) {
  const pos = [], nor = [], col = [], glow = [];
  const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  const q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3(), eul = new THREE.Euler();

  const unit = (g) => (g.index ? g.toNonIndexed() : g);
  const G = {
    box: unit(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
    cyl: {}, dome: unit(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2)),
    blob: unit(new THREE.IcosahedronGeometry(1, 0)),
    ring: unit(new THREE.TorusGeometry(1, 0.045, 4, 28).rotateX(Math.PI / 2)),
  };
  const cylGeo = (top, segs) => {
    const key = top.toFixed(2) + '/' + segs;
    if (!G.cyl[key]) G.cyl[key] = unit(new THREE.CylinderGeometry(top, 1, 1, segs, 1, false).translate(0, 0.5, 0));
    return G.cyl[key];
  };

  function add(geo, matrix, color, g) {
    const p = geo.attributes.position, n = geo.attributes.normal;
    n3.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z);
      col.push(color[0], color[1], color[2]); glow.push(g || 0);
    }
  }

  // a drawing context anchored at one place: local x east, y up, z south, turned by rot and scaled by s
  function at(wx, gy, wz, rot, s) {
    const c = Math.cos(rot), sn = Math.sin(rot);
    const place = (geo, x, y, z, sx, sy, sz, color, ry, g) => {
      tr.set(wx + (x * c + z * sn) * s, gy + y * s, wz + (-x * sn + z * c) * s);
      q.setFromEuler(eul.set(0, rot + (ry || 0), 0));
      sc.set(sx * s, sy * s, sz * s);
      add(geo, m4.compose(tr, q, sc), color, g);
    };
    const api = {
      box: (x, y, z, w, h, d, color, ry, g) => place(G.box, x, y, z, w, h, d, color, ry, g),
      cyl: (x, y, z, r, h, color, top = 1, segs = 8, g) => place(cylGeo(top, segs), x, y, z, r, h, r, color, 0, g),
      cone: (x, y, z, r, h, color, segs = 8, g) => place(cylGeo(0, segs), x, y, z, r, h, r, color, 0, g),
      dome: (x, y, z, r, h, color) => place(G.dome, x, y, z, r, h, r, color),
      blob: (x, y, z, r, h, color, g) => place(G.blob, x, y, z, r, h, r, color, 0, g),
      ring: (x, y, z, r, color, thick = 1) => place(G.ring, x, y, z, r, r * thick, r, color),
      house: (x, z, w, h, d, wall, roof, ry, y0 = 0) => {
        place(G.box, x, y0, z, w, h, d, wall, ry);
        tr.set(wx + (x * c + z * sn) * s, gy + (y0 + h) * s, wz + (-x * sn + z * c) * s);
        q.setFromEuler(eul.set(0, rot + (ry || 0) + Math.PI / 4, 0));
        sc.set(w * 0.78 * s, h * 0.8 * s, d * 0.78 * s);
        add(cylGeo(0, 4), m4.compose(tr, q, sc), roof);
      },
      tower: (x, z, r, h, wall, roof, segs = 8) => { api.cyl(x, 0, z, r, h, wall, 0.86, segs); api.cone(x, h, z, r * 1.25, r * 2.2, roof, segs); },
      boat: (x, z, ry, hull) => {
        place(G.box, x, 0, z, 0.5, 0.09, 0.16, hull, ry);
        place(G.box, x, 0.09, z, 0.02, 0.42, 0.02, C.wood, ry);
        place(G.box, x, 0.2, z, 0.3, 0.24, 0.015, C.sail, ry);
      },
    };
    return api;
  }

  const C = {
    white: [0.92, 0.9, 0.84], pale: [0.84, 0.82, 0.76], grey: [0.66, 0.64, 0.6], greyD: [0.5, 0.49, 0.47],
    dark: [0.2, 0.19, 0.2], iron: [0.29, 0.28, 0.29], slate: [0.42, 0.45, 0.5], thatch: [0.76, 0.66, 0.42],
    wood: [0.52, 0.42, 0.3], red: [0.64, 0.4, 0.32], gold: [0.82, 0.7, 0.38], morgul: [0.74, 0.82, 0.74],
    grass: [0.52, 0.6, 0.4], sail: [0.93, 0.9, 0.8], ember: [1.0, 0.46, 0.16], silver: [0.78, 0.78, 0.74],
    mallorn: [0.8, 0.7, 0.4], doorG: [0.32, 0.47, 0.3], doorY: [0.82, 0.68, 0.28], doorB: [0.36, 0.46, 0.56], doorR: [0.62, 0.34, 0.26],
    tree: [0.45, 0.53, 0.35], turf: [0.42, 0.52, 0.33], path: [0.82, 0.76, 0.6],
  };
  const SCALE = 1.7;
  const rr = (a, b) => a + rnd() * (b - a);
  const tops = {};

  function village(L, n, radius, wall, roofs) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rr(-0.4, 0.4), r = radius * rr(0.25, 1);
      L.house(Math.cos(a) * r, Math.sin(a) * r, rr(0.36, 0.5), rr(0.24, 0.34), rr(0.3, 0.4), wall, roofs[(rnd() * roofs.length) | 0], rr(0, 3.14));
    }
  }
  function ruins(L, n, radius) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rr(-0.3, 0.3), r = radius * rr(0.55, 1);
      L.cyl(Math.cos(a) * r, 0, Math.sin(a) * r, 0.085, rr(0.25, 0.95), C.pale, 0.9, 6);
    }
    L.box(0.15, 0, -0.1, 0.5, 0.14, 0.2, C.grey, 0.5); L.box(-0.3, 0, 0.3, 0.34, 0.1, 0.16, C.pale, 1.9);
  }
  function door(L, w, h) {
    L.box(0, 0, -0.25, w * 1.7, h * 1.35, 0.5, C.grey);
    L.box(0, 0, 0.02, w, h, 0.06, C.dark);
    L.box(-w * 0.62, 0, 0.04, w * 0.2, h * 1.12, 0.14, C.pale); L.box(w * 0.62, 0, 0.04, w * 0.2, h * 1.12, 0.14, C.pale);
    L.box(0, h, 0.04, w * 1.5, h * 0.16, 0.16, C.pale);
  }
  function darkfort(L) {
    L.box(0, 0, 0, 1.5, 0.9, 1.3, C.dark, 0.2);
    L.cyl(-0.5, 0, 0.2, 0.3, 2.4, C.iron, 0.8, 6); L.cone(-0.5, 2.4, 0.2, 0.36, 0.9, C.dark, 6);
    L.cyl(0.5, 0, -0.2, 0.36, 3.3, C.dark, 0.75, 6); L.cone(0.5, 3.3, -0.2, 0.4, 1.2, C.iron, 6);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; L.cone(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.85, 0.16, rr(0.6, 1.1), C.iron, 4); }
  }

  const build = {
    burrows(L) {
      const doors = [C.doorG, C.doorY, C.doorB, C.doorR, C.doorG];
      L.cyl(0, 0, 0.3, 1.9, 0.03, C.path, 1, 18);
      [[0, -0.2, 0.62], [-0.95, 0.25, 0.5], [0.95, 0.15, 0.52], [-0.45, -0.95, 0.46], [0.55, -0.9, 0.44]].forEach((d, i) => {
        L.dome(d[0], 0, d[1], d[2], d[2] * 0.66, C.turf);
        L.cyl(d[0], d[2] * 0.06, d[1] + d[2] * 0.86, d[2] * 0.3, 0.07, doors[i], 1, 10);
        L.box(d[0] + d[2] * 0.3, d[2] * 0.5, d[1] - d[2] * 0.2, 0.09, 0.3, 0.09, C.red);
      });
      L.cyl(1.6, 0, -0.5, 0.07, 0.8, C.wood, 0.7, 5); L.blob(1.6, 1.15, -0.5, 0.62, 0.56, C.tree);
      L.house(-1.5, 0.9, 0.42, 0.3, 0.34, C.pale, C.thatch, 0.5);
      return 1.8;
    },
    'burrows-s'(L) {
      L.cyl(0, 0, 0.2, 1.3, 0.03, C.path, 1, 14);
      [[0, 0, 0.5], [-0.75, 0.3, 0.42], [0.7, -0.3, 0.42]].forEach((d, i) => { L.dome(d[0], 0, d[1], d[2], d[2] * 0.62, C.turf); L.cyl(d[0], d[2] * 0.06, d[1] + d[2] * 0.86, d[2] * 0.3, 0.07, [C.doorY, C.doorG, C.doorR][i], 1, 10); });
      return 1.0;
    },
    beacon(L) { L.cyl(0, 0, 0, 0.32, 0.36, C.grey, 0.75, 6); L.cone(0, 0.36, 0, 0.26, 0.42, C.wood, 6); L.blob(0, 0.62, 0, 0.17, 0.3, C.ember, 0.9); return 1.0; },
    village(L) { village(L, 9, 1.25, C.pale, [C.thatch, C.red, C.wood]); L.house(0, 0, 0.62, 0.42, 0.46, C.wood, C.thatch, 0.4); return 1.5; },
    'village-s'(L) { village(L, 5, 0.9, C.pale, [C.thatch, C.wood]); return 1.2; },
    town(L) { village(L, 12, 1.4, C.pale, [C.red, C.slate, C.red]); L.tower(0, 0, 0.16, 1.3, C.pale, C.red); return 2.2; },
    hall(L) {
      L.ring(0, 0.12, 0, 1.75, C.wood, 3.2);
      village(L, 9, 1.5, C.wood, [C.thatch]);
      L.box(0, 0, 0, 1.25, 0.2, 0.72, C.greyD);
      L.house(0, 0, 0.62, 0.55, 0.42, C.wood, C.gold, 0); L.house(0.3, 0, 0.62, 0.55, 0.42, C.wood, C.gold, 0); L.house(-0.3, 0, 0.62, 0.55, 0.42, C.wood, C.gold, 0);
      return 2.0;
    },
    'hall-s'(L) { L.house(0, 0, 1.0, 0.42, 0.5, C.wood, C.thatch, 0.3); L.house(0.8, 0.5, 0.4, 0.26, 0.3, C.wood, C.thatch, 1.2); L.house(-0.7, 0.4, 0.36, 0.24, 0.3, C.wood, C.thatch, 2.0); return 1.3; },
    elven(L) {
      L.house(0, 0, 0.5, 0.5, 0.4, C.white, C.slate, 0.3); L.house(0.6, 0.35, 0.4, 0.42, 0.34, C.white, C.slate, 1.0); L.house(-0.55, 0.3, 0.42, 0.46, 0.32, C.white, C.slate, -0.5);
      L.tower(0.25, -0.5, 0.11, 1.15, C.white, C.slate, 6); L.tower(-0.4, -0.35, 0.09, 0.85, C.white, C.slate, 6);
      L.box(0.1, 0.02, 0.85, 0.7, 0.06, 0.12, C.pale, 0.2);
      return 2.0;
    },
    haven(L) {
      L.tower(0, 0, 0.17, 1.5, C.white, C.slate, 8); L.tower(0.55, -0.35, 0.13, 1.1, C.white, C.slate, 8);
      L.house(-0.5, -0.4, 0.46, 0.34, 0.36, C.white, C.slate, 0.4); L.house(0.2, -0.75, 0.4, 0.3, 0.34, C.white, C.slate, 1.2);
      L.box(-0.5, 0, 0.75, 1.5, 0.07, 0.16, C.pale, 0.35);
      L.boat(-1.3, 1.15, 0.5, C.white); L.boat(-0.5, 1.6, 0.2, C.white);
      return 2.4;
    },
    tower(L) { L.cyl(0, 0, 0, 0.5, 0.16, C.pale, 1, 10); L.tower(0, 0, 0.17, 1.9, C.white, C.pale, 8); return 2.3; },
    towers3(L) { L.tower(0, 0, 0.12, 1.5, C.white, C.pale, 6); L.tower(-0.7, 0.9, 0.1, 1.1, C.white, C.pale, 6); L.tower(0.5, -1.0, 0.1, 1.0, C.white, C.pale, 6); return 2.2; },
    ruin(L) { ruins(L, 7, 0.75); return 1.3; },
    ringruin(L) { for (let i = 0; i < 9; i++) { if (i === 3 || i === 6) continue; const a = i * 0.698; L.box(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62, 0.3, rr(0.1, 0.36), 0.1, C.pale, -a + 1.57); } return 1.0; },
    ruinbridge(L) { for (let i = -2; i <= 2; i++) L.box(i * 0.62, 0, 0, 0.16, rr(0.2, 0.5), 0.24, C.grey); L.box(-1.0, 0.42, 0, 0.9, 0.08, 0.24, C.pale); L.box(1.15, 0.4, 0, 0.5, 0.08, 0.24, C.pale); ruins(L, 4, 1.4); return 1.2; },
    bridge(L) { L.box(0, 0.34, 0, 2.2, 0.1, 0.26, C.pale); for (let i = -1; i <= 1; i++) L.box(i * 0.66, 0, 0, 0.16, 0.36, 0.3, C.grey); return 1.0; },
    darkfort(L) { darkfort(L); return 4.8; },
    'darktower-s'(L) { L.cyl(0, 0, 0, 0.26, 2.3, C.iron, 0.8, 6); L.cone(0, 2.3, 0, 0.32, 0.8, C.dark, 6); L.box(0, 1.7, 0.2, 0.1, 0.14, 0.06, C.ember, 0, 0.8); return 3.4; },
    darktower(L) {
      L.box(0, 0, 0, 2.6, 1.1, 2.6, C.dark, 0.78);
      const tiers = [[1.9, 3.2], [1.45, 3.0], [1.05, 2.8], [0.72, 2.4], [0.44, 2.0]];
      let y = 1.1;
      tiers.forEach((t, i) => { L.cyl(0, y, 0, t[0] * 0.62, t[1], i % 2 ? C.iron : C.dark, 0.78, 4); y += t[1]; });
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; L.cone(Math.cos(a) * 0.26, y - 0.2, Math.sin(a) * 0.26, 0.11, 1.3, C.dark, 4); }
      L.cone(0, y, 0, 0.14, 1.9, C.iron, 4);
      for (let i = 0; i < 4; i++) { const a = i * 1.571; L.cone(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5, 0.42, 3.4, C.iron, 4); }
      L.box(0, 8.2, 0.5, 0.16, 0.3, 0.1, C.ember, 0, 0.85); L.box(0.5, 5.0, 0, 0.1, 0.26, 0.14, C.ember, 0, 0.7);
      return 16.4;
    },
    orthanc(L) {
      L.ring(0, 0.14, 0, 2.5, C.greyD, 4.5);
      L.cyl(0, 0, 0, 0.46, 0.5, C.dark, 0.85, 4);
      L.cyl(0, 0.5, 0, 0.36, 4.4, C.dark, 0.82, 4);
      for (let i = 0; i < 4; i++) { const a = i * 1.571; L.cone(Math.cos(a) * 0.22, 4.9, Math.sin(a) * 0.22, 0.1, 0.8, C.iron, 4); }
      return 6.4;
    },
    whitecity(L) {
      const tiers = [2.7, 2.3, 1.92, 1.56, 1.22, 0.9, 0.6];
      tiers.forEach((r, i) => L.cyl(0, i * 0.56, 0, r, 0.58, i % 2 ? C.pale : C.white, 0.96, 20));
      L.box(1.25, 0, 0, 2.9, 3.9, 0.3, C.pale);
      L.cyl(0, 3.92, 0, 0.17, 2.0, C.white, 0.8, 8); L.cone(0, 5.92, 0, 0.22, 0.6, C.silver, 8);
      return 7.2;
    },
    morgul(L) {
      [1.5, 1.15, 0.8].forEach((r, i) => L.cyl(0, i * 0.6, 0, r, 0.62, C.morgul, 0.94, 14));
      L.cyl(0, 1.8, 0, 0.2, 2.2, C.morgul, 0.85, 8, 0.25); L.cone(0, 4.0, 0, 0.3, 0.7, [0.6, 0.72, 0.62], 8, 0.35);
      return 5.4;
    },
    ruincity(L) {
      for (const sx of [-1, 1]) { L.dome(sx * 0.95, 0, 0.1, 0.42, 0.36, C.pale); L.dome(sx * 1.5, 0, -0.5, 0.3, 0.26, C.grey); ruins(at2(L, sx * 1.2, 0.5), 4, 0.5); }
      L.box(-0.55, 0.26, 0, 0.5, 0.08, 0.22, C.pale); L.box(0.5, 0.26, 0, 0.6, 0.08, 0.22, C.pale);
      for (let i = -1; i <= 1; i++) L.box(i * 0.5, 0, 0, 0.12, 0.28, 0.24, C.grey);
      return 1.3;
    },
    gate(L) {
      L.box(0, 0, 0, 6.4, 1.5, 0.5, C.iron); L.box(0, 0, 0.05, 1.5, 1.25, 0.56, C.dark);
      for (const sx of [-1, 1]) { L.cyl(sx * 3.3, 0, 0, 0.6, 3.0, C.dark, 0.8, 6); L.cone(sx * 3.3, 3.0, 0, 0.62, 1.1, C.iron, 6); }
      for (let i = -5; i <= 5; i++) L.box(i * 0.56, 1.5, 0, 0.26, 0.24, 0.5, C.dark);
      return 4.6;
    },
    pillars(L) {
      // one on each bank: far enough apart that the river (L.span, its half width in miles) runs between them
      const d = Math.max(1.25, (L.span + 0.75) / L.s + 0.35);
      for (const sx of [-1, 1]) {
        L.box(sx * d, 0, 0, 0.7, 0.5, 0.7, C.grey);
        L.cyl(sx * d, 0.5, 0, 0.3, 2.5, C.pale, 0.72, 5); L.box(sx * d, 3.0, 0, 0.3, 0.36, 0.3, C.pale);
        L.box(sx * d - sx * 0.3, 2.2, -0.24, 0.14, 0.14, 0.6, C.pale);
      }
      return 4.0;
    },
    fort(L) {
      L.box(0.9, 0, 0.3, 2.6, 0.55, 0.2, C.grey, 0.25);
      L.cyl(-0.5, 0, 0, 0.6, 1.0, C.grey, 0.92, 10); L.cyl(-0.5, 1.0, 0, 0.42, 0.7, C.pale, 0.9, 10); L.cone(-0.5, 1.7, 0, 0.3, 0.4, C.greyD, 10);
      L.cyl(0.5, 0, -0.5, 0.2, 1.1, C.grey, 0.9, 6);
      return 2.6;
    },
    'fort-s'(L) { L.cyl(0, 0, 0, 0.42, 0.6, C.grey, 0.92, 8); L.cyl(0, 0.6, 0, 0.2, 0.7, C.pale, 0.9, 6); return 1.7; },
    castle(L) {
      L.box(0, 0, 0, 1.3, 0.8, 1.0, C.white);
      for (const a of [[-0.65, -0.5], [0.65, -0.5], [-0.65, 0.5], [0.65, 0.5]]) L.tower(a[0], a[1], 0.2, 1.25, C.white, C.doorB, 8);
      L.tower(0, 0, 0.26, 1.9, C.white, C.doorB, 8);
      village(at2(L, 0.3, 1.5), 5, 0.8, C.pale, [C.slate, C.red]);
      return 3.2;
    },
    port(L) {
      village(L, 14, 1.5, C.pale, [C.red, C.slate, C.thatch]);
      L.tower(0.2, -0.2, 0.16, 1.2, C.pale, C.red);
      L.box(0, 0, 1.75, 2.6, 0.07, 0.18, C.grey);
      L.boat(-0.9, 2.2, 0.3, C.wood); L.boat(0.3, 2.45, -0.2, C.wood); L.boat(1.2, 2.15, 0.6, C.wood);
      return 2.2;
    },
    laketown(L) {
      L.cyl(0, 0.12, 0, 1.15, 0.08, C.wood, 1, 14);
      for (let i = 0; i < 8; i++) { const a = i * 0.785; L.cyl(Math.cos(a) * 0.95, -0.4, Math.sin(a) * 0.95, 0.04, 0.55, C.wood, 1, 4); }
      village(at2(L, 0, 0, 0.2), 10, 0.95, C.wood, [C.thatch, C.red]);
      L.box(-1.6, 0.12, 0, 1.0, 0.05, 0.12, C.wood);
      return 1.5;
    },
    mallorn(L) {
      [[0, 0, 1.3], [0.9, 0.5, 1], [-0.8, 0.6, 1], [0.4, -0.9, 0.95], [-0.7, -0.6, 1.05], [1.4, -0.4, 0.85]].forEach((t) => {
        const h = 2.1 * t[2];
        L.cyl(t[0], 0, t[1], 0.1 * t[2], h, C.silver, 0.6, 6);
        L.blob(t[0], h + 0.25, t[1], 0.78 * t[2], 0.62 * t[2], C.mallorn);
        L.cyl(t[0], h * 0.62, t[1], 0.3 * t[2], 0.04, C.white, 1, 8);
      });
      return 4.0;
    },
    stone(L) { L.blob(0, 0.26, 0, 0.3, 0.3, C.dark); return 1.0; },
    rock(L) { L.blob(0, 0.2, 0, 0.55, 0.5, C.greyD); L.blob(0.3, 0.1, 0.2, 0.3, 0.24, C.grey); return 1.2; },
    door(L) { door(L, 0.5, 0.8); return 1.8; },
    bigdoor(L) { door(L, 0.9, 1.4); L.box(-1.1, 0, 0.5, 0.3, 1.1, 0.3, C.pale); L.box(1.1, 0, 0.5, 0.3, 1.1, 0.3, C.pale); return 2.8; },
  };
  // offset sub-context helper
  function at2(L, dx, dz, dy) { return { ...L, house: (x, z, w, h, d, wall, roof, ry) => L.house(x + dx, z + dz, w, h, d, wall, roof, ry, dy || 0), cyl: (x, y, z, ...r) => L.cyl(x + dx, y + (dy || 0), z + dz, ...r), box: (x, y, z, ...r) => L.box(x + dx, y + (dy || 0), z + dz, ...r) }; }

  // model name → [builder, turn (radians), scale]
  const SPEC = {
    'door-e': ['door', -Math.PI / 2, 1.2], 'door-s': ['door', 0.5, 1.1], 'door-s2': ['bigdoor', 0, 1.3],
    'burrows-xs': ['burrows-s', 0.4, 0.6], whitecity: ['whitecity', 0, 0.82], gate: ['gate', 0.98, 1.0], pillars: ['pillars', 0.15, 1.0],
    haven: ['haven', -0.8, 1.0], port: ['port', 0.78, 1.0], fort: ['fort', 3.14, 1.0], ruinbridge: ['ruinbridge', 0.75, 1.0],
    ruincity: ['ruincity', 0.05, 1.0], castle: ['castle', 2.2, 1.0], hall: ['hall', 0.3, 1.0], morgul: ['morgul', 0, 0.9],
  };

  places.forEach((p) => {
    const { name, x, y, model } = p;
    if (model === 'none') { tops[name] = 0.6; return; }
    const spec = SPEC[model] || [model, rr(0, 6.28) * (model.startsWith('village') || model === 'ruin' || model === 'town' ? 1 : 0), 1];
    let gy = groundAt(x, y);
    if (model === 'laketown') gy = lakeLevelAt(x, y) + 0.02;
    if (model === 'pillars' && p.span) {   // stand on the two banks, not in the riverbed between them
      const r = p.span + 1.2, c = Math.cos(p.rot), sn = Math.sin(p.rot);
      gy = 0.5 * (groundAt(x + c * r, y + sn * r) + groundAt(x - c * r, y - sn * r));
    }
    let rot = p.rot != null ? p.rot : spec[1];
    if (name === 'Umbar') rot = -1.57;
    const L = at(p.wx, gy, p.wz, rot, spec[2] * SCALE);
    L.s = spec[2] * SCALE; L.span = p.span || 0;
    tops[name] = build[spec[0]](L) * spec[2] * SCALE;
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
  return { geo, tops, at, C };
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
  let dpr = 1, res = 1, W = 1, H = 1, scOK = true, enabled = true;
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const fontOf = (st, size) => (st.f === 'it' ? 'italic ' : '') + size + 'px ' + FF[st.f];
  const mctx = document.createElement('canvas').getContext('2d');
  const glyphs = new Map();

  function shown(text, st) { return st.f === 'sc' && !scOK ? text.toUpperCase() : text; }
  function sizeOf(st) { return st.f === 'sc' && !scOK ? st.size * 0.86 : st.size; }

  // one bitmap for a whole straight label (with optional second line)
  function makeBitmap(L) {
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
    const r = L.kind === 'city' ? 3.2 : L.kind === 'town' ? 2.7 : 2.1, ink = 'rgb(' + L.st.ink + ')';
    ctx.fillStyle = HALO; ctx.beginPath(); ctx.arc(L.sx, L.sy, r + 1.4, 0, 6.283); ctx.fill();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(L.sx, L.sy, r, 0, 6.283); ctx.fill();
    if (L.kind === 'city') { ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(L.sx, L.sy, r + 3, 0, 6.283); ctx.stroke(); }
  }

  const cands = [], placed = [];
  let frame = 0;
  // under (ours): draws what goes beneath the names, such as the journeys' stops
  function update(dt, relief, pixelK, haze, under) {
    frame++;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (under) under();
    view.copy(cam.matrixWorldInverse);
    const k = 1 - Math.exp(-dt * 7);
    cands.length = 0; placed.length = 0;
    for (const L of items) {
      L.target = 0; L.live = false;
      const ay = (L.baseY + L.lift) * relief + 0.2;
      const dx = L.wx - cam.position.x, dy = ay - cam.position.y, dz = L.wz - cam.position.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      let a = enabled ? L.st.a * (1 - sstep(L.far * 0.8, L.far, d)) : 0;
      if (L.st.near > 0) a *= sstep(L.st.near * 0.65, L.st.near, d);
      if (a < 0.01 && L.alpha < 0.01) continue;
      if (!project(L.wx, ay, L.wz)) continue;
      const sx = out[0], sy = out[1];
      if (sx < -80 || sx > W + 80 || sy < -60 || sy > H + 60) continue;
      L.d = d; L.sx = sx; L.sy = sy;
      L.scale = Math.min(1.22, Math.max(0.8, Math.pow(700 / d, 0.2)));
      if ((frame + L.idx) % 5 === 0) L.occ = occluded(L.wx, ay + 0.6, L.wz, relief) ? 0 : 1;
      L.occA += (L.occ - L.occA) * k;
      a *= L.occA * (1 - 0.85 * haze(d, ay));
      if (L.path) {
        if (!layoutPath(L, relief, pixelK)) continue;
        if (L.bend > 1.5) a = 0;
      } else {
        const w = L.w * L.scale * 0.5 - L.st.size * 0.5, h = L.h * L.scale * 0.5 - L.st.size * 0.45;
        L.cy = L.above ? sy - h - 5 : sy;
        L.box[0] = sx - w; L.box[1] = L.cy - h; L.box[2] = sx + w; L.box[3] = L.cy + h;
      }
      L.live = true; L.want = a; L.eff = L.prio + (L.alpha > 0.25 ? 7 : 0);
      if (a > 0.01) cands.push(L);
    }
    cands.sort((p, q) => q.eff - p.eff);
    for (const L of cands) {
      const b = L.box; let hit = false;
      for (let i = 0; i < placed.length; i++) { const o = placed[i]; if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) { hit = true; break; } }
      if (!hit) { placed.push(b); L.target = L.want; }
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
        ctx.drawImage(L.bmp, L.sx - w / 2, L.cy - h / 2, w, h);
        if (L.dot) marker(L);
      }
    }
    ctx.globalAlpha = 1;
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
  return { update, rebuild, resize, pick, setEnabled: (b) => { enabled = b; }, items };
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
      items.set(j.id, { id: j.id, name: j.name, who: j.who, route: j.route, color: j.color, mesh, uniforms, pts, cum, total, playing: false, startTime: 0, duration: 0 });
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
      play(id) {
        const it = items.get(id); if (!it) return;
        it.mesh.visible = true; it.playing = true; it.duration = Math.min(26000, 5000 + it.total * 6); it.startTime = performance.now(); it.uniforms.uReveal.value = 0;
      },
      stop(id) { const it = items.get(id); if (!it) return; it.playing = false; it.uniforms.uReveal.value = 1; },
      update(now) {
        const moving = [];
        for (const [id, it] of items) {
          if (!it.playing) continue;
          const f = Math.min(1, (now - it.startTime) / it.duration);
          const eased = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
          it.uniforms.uReveal.value = eased;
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
  GEO = await (await fetch('/world.json')).json();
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
  const Q = small ? { N: 513, seg: 384, treeGrid: 2.1 } : { N: 769, seg: 640, treeGrid: 1.5 };
  const CX = GEO.CENTER.x, CY = GEO.CENTER.y, B = GEO.BOUNDS;
  // ours: a lower sun than theirs, from the south-west, and a warmer light (uTone)
  const sunV = new THREE.Vector3(-0.6, 0.4, 0.45).normalize();
  const FOG = new THREE.Vector3(0.925, 0.89, 0.8);

  // fonts load alongside generation; names are redrawn if they arrive late
  const fontsReady = document.fonts
    ? Promise.race([Promise.all([document.fonts.load('16px "Alegreya"', 'aû'), document.fonts.load('italic 16px "Alegreya"', 'aû'), document.fonts.load('16px "Alegreya SC"', 'aû')]).catch(() => {}), new Promise((r) => setTimeout(r, 2600))])
    : Promise.resolve();

  const W = await WorldGen.generate({ N: Q.N, sun: [sunV.x, sunV.y, sunV.z], treeGrid: Q.treeGrid, meshCell: GEO.SIZE / Q.seg }, async () => { await new Promise((r) => setTimeout(r, 0)); });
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
    uSurround: { value: new THREE.Vector3(0.059, 0.102, 0.122) }, uFarColor: { value: new THREE.Vector3(0.925, 0.89, 0.8) }, uSkyZen: { value: new THREE.Vector3(0.70, 0.76, 0.77) },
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
  const groundAt = (x, y) => meshHeight(x - CX, CY - y);
  {
    const pos = new Float32Array(V * V * 3), idx = new Uint32Array(seg * seg * 6);
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const k = (j * V + i) * 3; pos[k] = i * ms - S / 2; pos[k + 1] = MH[j * V + i]; pos[k + 2] = j * ms - S / 2; }
    let q = 0;
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * V + i, b = a + V, c = b + 1, d = a + 1; idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    // cut into tiles that share one vertex buffer, so off-screen country is skipped when zoomed in
    const posAttr = new THREE.BufferAttribute(pos, 3), tMat = mat(SHADERS.terrainVert, SHADERS.terrainFrag(CY, (GEO.CLIMATE && GEO.CLIMATE.cold) || [1e5, 1e5 + 1]));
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
      const HW = [0.75, 0.3, 0.32, 0.28][kind];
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
    const merge = (list) => {
      const p = [], n = [];
      for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
    };
    const conifer = merge([new THREE.ConeGeometry(1, 0.62, 5, 1, true).translate(0, 0.31, 0), new THREE.ConeGeometry(0.68, 0.6, 5, 1, true).translate(0, 0.7, 0)]);
    const blob = new THREE.IcosahedronGeometry(1, 0).scale(1, 0.5, 1).translate(0, 0.5, 0); blob.computeVertexNormals();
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
        g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal);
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
    const low = new THREE.OctahedronGeometry(1, 0).scale(1, 0.5, 1).translate(0, 0.5, 0); low.computeVertexNormals();
    plant(conifer, W.conif); plant(blob.index ? blob.toNonIndexed() : blob, W.broad); plant(low.index ? low.toNonIndexed() : low, W.shrub);
  }

  // ── landmarks ──
  const places = GEO.PLACES.map((p) => {
    const o = { name: p[0], x: p[1], y: p[2], model: p[3], kind: p[4], sub: p[5] };
    // a place set on a river (a seventh value names it) stands on the river as generated here, meanders and all,
    // turned so that its bridge or pillars span the stream (rot: the model's north faces upstream)
    const R = p[6] && W.rivers[p[6]];
    if (R) {
      let bi = 0, bd = 1e9;
      R.pts.forEach((q, i) => { const d = Math.hypot(q[0] - o.x, q[1] - o.y); if (d < bd) { bd = d; bi = i; } });
      const a = R.pts[Math.max(0, bi - 2)], b = R.pts[Math.min(R.pts.length - 1, bi + 2)];
      o.x = R.pts[bi][0]; o.y = R.pts[bi][1]; o.rot = Math.atan2(b[0] - a[0], a[1] - b[1]); o.span = R.hw[bi];
    }
    o.wx = o.x - CX; o.wz = CY - o.y;
    return o;
  });
  const lakeLevelAt = (x, y) => { const L = W.lakeAt(x, y); return L ? L.level : groundAt(x, y); };
  let landmarkMesh, smokeMesh;
  // ours: places get markers (createLabels), not their buildings, so none is built; Mount Doom keeps its glow
  const marks = buildLandmarks(THREE, places.map((p) => ({ ...p, model: 'none' })), groundAt, lakeLevelAt, WorldGen.mulberry32(77));
  if (!GEO.DOOM) { landmarkMesh = new THREE.Mesh(marks.geo, mat(SHADERS.solidVert, SHADERS.solidFrag)); landmarkMesh.frustumCulled = false; scene.add(landmarkMesh); }
  else {
    // the volcano's ember and its plume
    const dx = GEO.DOOM[0] - CX, dz = CY - GEO.DOOM[1], dy = meshHeight(dx, dz);
    const g = marks.geo, ember = new THREE.CylinderGeometry(1.7, 1.7, 0.2, 12).toNonIndexed();
    const add = (name, arr, size) => { const old = g.attributes[name].array, out = new Float32Array(old.length + arr.length); out.set(old); out.set(arr, old.length); g.setAttribute(name, new THREE.BufferAttribute(out, size)); };
    const ep = Array.from(ember.attributes.position.array); for (let i = 0; i < ep.length; i += 3) { ep[i] += dx; ep[i + 1] += dy + 0.35; ep[i + 2] += dz; }
    const cnt = ep.length / 3, ec = [], eg = [];
    for (let i = 0; i < cnt; i++) { ec.push(1.0, 0.44, 0.14); eg.push(1); }
    add('position', ep, 3); add('normal', Array.from(ember.attributes.normal.array), 3); add('color', ec, 3); add('aGlow', eg, 1);
    landmarkMesh = new THREE.Mesh(g, mat(SHADERS.solidVert, SHADERS.solidFrag)); landmarkMesh.frustumCulled = false; scene.add(landmarkMesh);

    const sg = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    sg.index = quad.index; sg.setAttribute('position', quad.attributes.position);
    const puffs = new Float32Array(16 * 4);
    for (let i = 0; i < 16; i++) puffs.set([dx, dy + 1.2, dz, i / 16 + Math.random() * 0.03], i * 4);
    sg.setAttribute('aPuff', new THREE.InstancedBufferAttribute(puffs, 4)); sg.instanceCount = 16;
    smokeMesh = new THREE.Mesh(sg, mat(SHADERS.smokeVert, SHADERS.smokeFrag, { transparent: true, depthWrite: false }));
    smokeMesh.frustumCulled = false; smokeMesh.renderOrder = 15; scene.add(smokeMesh);
  }

  // ── names ──
  const items = [];
  for (const p of places) {
    if (p.kind === 'none') continue;
    const baseY = p.model === 'laketown' ? lakeLevelAt(p.x, p.y) : meshHeight(p.wx, p.wz);
    items.push({ text: p.name, sub: p.sub, kind: p.kind, tier: 1, wx: p.wx, wz: p.wz, baseY, lift: marks.tops[p.name] + 0.5, above: true, dot: true });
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
  const labels = createLabels(THREE, names, items, { camera, heightAt: meshHeight });
  labels.rebuild();
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => labels.rebuild());
  // ── journeys (ours: through their stops, in our colour, dashed and thicker) ──
  const journeys = JourneyKit.create(THREE, GEO.JOURNEYS.map((j) => ({ ...j, color: JOURNEY_COLOUR, pts: JourneyKit.resample(j.pts, 1.5) })), { heightAt: meshHeight, U, CX, CY, width: 2.2, vert: SHADERS.journeyVert, frag: SHADERS.journeyFrag });
  scene.add(journeys.group);
  // their stops: a red dot in a pale rim at each, under the names
  const stops = GEO.JOURNEYS.flatMap((j) => j.pts.map(([x, y]) => { const wx = x - CX, wz = CY - y; return new THREE.Vector3(wx, meshHeight(wx, wz) + 0.3, wz); }));
  const namesCtx = names.getContext('2d'), sp = new THREE.Vector3();
  function drawStops() {
    const k = names.width / vw;
    namesCtx.setTransform(k, 0, 0, k, 0, 0);
    for (const p of stops) {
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
  function fitView(pts, left, pol, right, bottom, top) {
    const cam = camera.clone(), v = new THREE.Vector3(), t = Math.tan(rad(camera.fov) / 2), rw = vw - left, top0 = top || 0, rh = vh - (bottom || 0) - top0;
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
      tx += right ? (x1 - (vw * (1 + s)) / 2) * kx : ((x0 + x1) / 2 - vw / 2) * kx - (left + rw / 2 - vw / 2) * kx * s;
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
    OPEN = fitView([[-422.3, 55.4], [-42.4, 316.1], [305.3, -907.1], [1088.4, -696.9]], 0, HOME.pol, true);
    start = OPEN.dist;
  } else {
    const [[x0, y0], [x1, y1]] = [[122.4, -73.5], [892.4, -651]], t = Math.tan(rad(camera.fov) / 2);
    OPEN = Object.assign({}, HOME, { x: (x0 + x1) / 2 - CX, z: CY - (y0 + y1) / 2 + 20 });
    start = Math.max(Math.abs(y0 - y1) / 2 / t, Math.abs(x1 - x0) / 2 / (t * camera.aspect)) * 0.95;
  }
  // ours: the view opens as it stays, without their opening in which the flat sheet tilts and the land rises
  controls.setView(Object.assign({ dist: start }, OPEN), true);

  // ── buttons ──
  const fly = (v, speed) => controls.flyTo(v, reduceMotion ? 60 : speed);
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
