// Ours: routes across the land, for the directions on the map (site/map/directions.js).
//
// The land is a grid of cells, each holding the time a mile of it takes, a road's mile taking 1. Roads are the quickest,
// then open country, then hills, woods and marshes. Mountains, the sea and lakes can't be crossed except along the
// paths given (the passes, the mines). A river is a barrier when it is crossed only at its fords, bridges and ferries
// (the crossings) and where a road or path crosses it. The other rivers are waded, at a delay, except at a crossing of
// theirs. The quickest way between
// two points over the grid is found by A*.

export type XY = [number, number];

// a road, a lane (minor), or a path (over a pass, where the land alone would bar the way); foot: not for horses
export interface Way { name: string; pts: XY[]; minor?: boolean; path?: boolean; foot?: boolean }
// a river; barrier: crossed only at a crossing or where a way crosses it; w: its width, which sets the delay of wading it
export interface RiverCourse { name: string; pts: XY[]; w: number; barrier?: boolean }
export interface Crossing { name: string; x: number; y: number }

// The land as the map's terrain has it: samples on a square grid, n to a side and `cell` miles apart, the first at
// (x0, y1), x growing with i and y falling with j. height: the terrain's; coast: the distance to the coast, above 0 on
// land; forest, marsh and lake: how much of each (0 to 1).
export interface Land {
  n: number; cell: number; x0: number; y1: number;
  height: ArrayLike<number>; coast: ArrayLike<number>; forest: ArrayLike<number>; marsh: ArrayLike<number>; lake: ArrayLike<number>;
}

// Road miles a day: the paces the days are counted at. On foot this fits the hobbits' legs dated in Appendix B (3018:
// Bree to Weathertop, and Weathertop to the Last Bridge, 6 days each; on the main map's roads, 5.6). By horse it is a
// steady pace, slower than the books' hard rides (the Rohirrim from Dunharrow to the Pelennor in 5 days, The Return of
// the King, Book V ch. 5 and Appendix B, 3019; on the main map, 7.3).
export const PACE = { foot: 20, horse: 40 };

// The time a mile takes, a road's being 1: a lane; a path over a pass; open country; hills, from a height of hillFrom up, `hill`
// more for each unit of height above it; mountains, from that height up, barred; a wood and a marsh, at their thickest,
// `wood` and `marsh` times more. wade: the delay of wading a river, in road miles for each unit of its width; rivers
// narrower than `stream` are stepped over.
export const COST = { road: 1, lane: 1.1, path: 1.6, open: 1.25, hillFrom: 4.5, hill: 0.25, mountain: 9, wood: 1.2, marsh: 1.5, wade: 4, stream: 1 };

export interface Grid {
  n: number; cell: number; x0: number; y1: number;
  time: Float32Array;   // a mile of the cell's land; Infinity where the land bars the way
  way: Int16Array;      // the way through the cell (its index in ways), -1 for none
  river: Int16Array;    // the river through the cell (its index in rivers), -1 for none
  open: Uint8Array;     // 1 where a barrier river may be crossed, or a river waded elsewhere is crossed without wading
  ways: Way[]; rivers: RiverCourse[];
}

const at = (a: ArrayLike<number>, k: number): number => a[k] ?? 0;
const pace = (w: Way): number => (w.path ? COST.path : w.minor ? COST.lane : COST.road);

// The grid, every `step` samples of the land (so its cells are `step` samples wide).
export function buildGrid(land: Land, ways: Way[], rivers: RiverCourse[], crossings: Crossing[], step = 1): Grid {
  const n = Math.floor((land.n - 1) / step) + 1, N = n * n;
  const g: Grid = {
    n, cell: land.cell * step, x0: land.x0, y1: land.y1,
    time: new Float32Array(N), way: new Int16Array(N).fill(-1), river: new Int16Array(N).fill(-1), open: new Uint8Array(N), ways, rivers,
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const s = j * step * land.n + i * step, h = at(land.height, s);
    g.time[j * n + i] = at(land.coast, s) <= 0 || at(land.lake, s) > 0.5 || h >= COST.mountain ? Infinity
      : COST.open * (1 + COST.hill * Math.max(0, h - COST.hillFrom)) * (1 + COST.wood * at(land.forest, s)) * (1 + COST.marsh * at(land.marsh, s));
  }
  // the rivers stepped over are left out; the waded ones go first, so that a barrier river keeps a cell they share
  const order = rivers.map((_, i) => i).filter((i) => rivers[i]!.barrier || rivers[i]!.w >= COST.stream);
  order.sort((a, b) => Number(!!rivers[a]!.barrier) - Number(!!rivers[b]!.barrier));
  for (const r of order) trace(g, rivers[r]!.pts, (k) => { g.river[k] = r; });
  // roads first, then paths, then those on foot only: where two meet, the cell keeps the one more can use
  const rank = (w: Way) => (w.foot ? 2 : w.path ? 1 : 0);
  const wo = ways.map((_, i) => i).sort((a, b) => rank(ways[a]!) - rank(ways[b]!));
  for (const w of wo) trace(g, ways[w]!.pts, (k) => { if (g.way[k]! < 0) g.way[k] = w; });

  // a barrier river is open at its crossings and where a way crosses it, for a cell and a half around, down to a cell
  // where cells are wider than 4 miles (a bigger map's), so that the opening stays about as wide; a crossing of a river
  // waded elsewhere (a ford with no barrier river by it) opens the waded rivers about it alike, to be crossed dry
  const openAt = ([x, y]: XY, waded = false) => {
    const [u, v] = gridOf(g, [x, y]), r = Math.min(1.5, Math.max(1, 6 / g.cell));
    for (let j = Math.floor(v - r); j <= Math.ceil(v + r); j++) for (let i = Math.floor(u - r); i <= Math.ceil(u + r); i++) {
      if (i < 0 || j < 0 || i >= n || j >= n || Math.hypot(i + 0.5 - u, j + 0.5 - v) > r + 0.5) continue;
      const k = j * n + i, ri = g.river[k]!;
      if (ri >= 0 && !!rivers[ri]!.barrier !== waded) g.open[k] = 1;
    }
  };
  const barriers = rivers.filter((r) => r.barrier), others = order.filter((i) => !rivers[i]!.barrier).map((i) => rivers[i]!);
  const nearest = (rs: RiverCourse[], c: Crossing) => {
    let best: XY | null = null, bestD = 8;
    for (const r of rs) { const p = nearestOn(r.pts, [c.x, c.y]); if (p.d < bestD) [best, bestD] = [p.pt, p.d]; }
    return best;
  };
  for (const c of crossings) {
    const bar = nearest(barriers, c), ford = bar ? null : nearest(others, c);
    if (bar) openAt(bar);
    else if (ford) openAt(ford, true);
  }
  for (const w of ways) for (const r of barriers) for (const p of crossingsOf(w.pts, r.pts)) openAt(p);
  return g;
}

// map position to grid position (cell (i, j) spans i to i + 1 and j to j + 1, its sample at its centre)
const gridOf = (g: Grid, [x, y]: XY): XY => [(x - g.x0) / g.cell + 0.5, (g.y1 - y) / g.cell + 0.5];
const centre = (g: Grid, k: number): XY => [g.x0 + (k % g.n) * g.cell, g.y1 - Math.floor(k / g.n) * g.cell];
const cellOf = (g: Grid, p: XY): number => {
  const [u, v] = gridOf(g, p), i = Math.min(g.n - 1, Math.max(0, Math.floor(u))), j = Math.min(g.n - 1, Math.max(0, Math.floor(v)));
  return j * g.n + i;
};

// Every cell a line passes through, side by side (never only corner to corner), so that a river traced this way can't
// be crossed diagonally between two of its cells.
function trace(g: Grid, pts: XY[], fn: (k: number) => void) {
  for (let s = 0; s < pts.length - 1; s++) {
    const [u0, v0] = gridOf(g, pts[s]!), [u1, v1] = gridOf(g, pts[s + 1]!);
    let i = Math.floor(u0), j = Math.floor(v0);
    const i1 = Math.floor(u1), j1 = Math.floor(v1), du = u1 - u0, dv = v1 - v0, si = Math.sign(du), sj = Math.sign(dv);
    const tdu = si ? Math.abs(1 / du) : Infinity, tdv = sj ? Math.abs(1 / dv) : Infinity;
    let tu = si > 0 ? (i + 1 - u0) * tdu : si < 0 ? (u0 - i) * tdu : Infinity;
    let tv = sj > 0 ? (j + 1 - v0) * tdv : sj < 0 ? (v0 - j) * tdv : Infinity;
    for (let guard = 0; guard < 100000; guard++) {
      if (i >= 0 && j >= 0 && i < g.n && j < g.n) fn(j * g.n + i);
      if ((i === i1 && j === j1) || (tu > 1 && tv > 1)) break;
      if (tu < tv) { tu += tdu; i += si; } else { tv += tdv; j += sj; }
    }
  }
}

// The points where two lines cross.
function crossingsOf(a: XY[], b: XY[]): XY[] {
  const out: XY[] = [];
  for (let i = 0; i < a.length - 1; i++) {
    const [p, q] = [a[i]!, a[i + 1]!];
    for (let j = 0; j < b.length - 1; j++) {
      const [r, s] = [b[j]!, b[j + 1]!];
      if (Math.max(p[0], q[0]) < Math.min(r[0], s[0]) || Math.min(p[0], q[0]) > Math.max(r[0], s[0])) continue;
      if (Math.max(p[1], q[1]) < Math.min(r[1], s[1]) || Math.min(p[1], q[1]) > Math.max(r[1], s[1])) continue;
      const dx = q[0] - p[0], dy = q[1] - p[1], ex = s[0] - r[0], ey = s[1] - r[1], den = dx * ey - dy * ex;
      if (!den) continue;
      const t = ((r[0] - p[0]) * ey - (r[1] - p[1]) * ex) / den, u = ((r[0] - p[0]) * dy - (r[1] - p[1]) * dx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push([p[0] + dx * t, p[1] + dy * t]);
    }
  }
  return out;
}

// The point of a line nearest another, how far it is, and where it is along the line (segment index plus fraction).
export function nearestOn(line: XY[], [x, y]: XY): { pt: XY; d: number; at: number } {
  let best = { pt: line[0] ?? ([x, y] as XY), d: Infinity, at: 0 };
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i]!, [bx, by] = line[i + 1]!, dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len)) : 0, px = ax + dx * t, py = ay + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < best.d) best = { pt: [px, py], d, at: i + t };
  }
  return best;
}

// The stretch of a line between the points nearest a and b, in the direction from a to b.
function stretch(line: XY[], a: XY, b: XY): XY[] {
  const p = nearestOn(line, a), q = nearestOn(line, b), fwd = p.at <= q.at, [lo, hi] = fwd ? [p, q] : [q, p];
  const pts = [lo.pt, ...line.slice(Math.floor(lo.at) + 1, Math.ceil(hi.at)), hi.pt];
  return fwd ? pts : pts.reverse();
}

const length = (pts: XY[]): number => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) : 0), 0);

// A stretch of a route: along a way (its index) or across country (-1), from and to (miles from the start), the
// time it takes (road miles), and its points.
export interface Run { way: number; from: number; to: number; time: number; pts: XY[] }
// where the route crosses a river: a barrier at a crossing (its index) or where a way crosses it, or waded
export interface RiverCrossing { river: number; crossing: number; waded: boolean; miles: number; pt: XY }
export interface Route { pts: XY[]; miles: number; time: number; runs: Run[]; rivers: RiverCrossing[] }

// The quickest route from one point to another, on foot or on horseback (which can't take the ways on foot only), or
// null where there is none. The crossings are those the grid was built with, to name where the route crosses.
export function findRoute(g: Grid, from: XY, to: XY, horse = false, crossings: Crossing[] = []): Route | null {
  const { n, time, way, river, open, ways, rivers } = g, N = n * n;
  const usable = (k: number) => way[k]! >= 0 && !(horse && ways[way[k]!]!.foot);
  const passable = (k: number) => usable(k) || time[k]! < Infinity;
  const wall = (k: number) => river[k]! >= 0 && !!rivers[river[k]!]!.barrier && !open[k];
  const free = (k: number) => passable(k) && !wall(k);
  const [a0, b0] = [cellOf(g, from), cellOf(g, to)], start = nearestFree(g, a0, free, b0), goal = nearestFree(g, b0, free, a0);
  if (start < 0 || goal < 0) return null;

  const cost = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const [gx, gy] = [goal % n, Math.floor(goal / n)];
  const heap = new Heap();
  cost[start] = 0;
  heap.push(start, 0);
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  while (heap.size) {
    const a = heap.pop();
    if (done[a]) continue;
    done[a] = 1;
    if (a === goal) break;
    const ai = a % n, aj = Math.floor(a / n), onWay = usable(a);
    for (const [di, dj] of D) {
      const bi = ai + di, bj = aj + dj;
      if (bi < 0 || bj < 0 || bi >= n || bj >= n) continue;
      const b = bj * n + bi;
      if (done[b] || !free(b)) continue;
      const along = onWay && usable(b), diag = di !== 0 && dj !== 0;
      let c: number;
      if (along) c = pace(ways[way[b]!]!);
      else {
        const ta = time[a]!, tb = time[b]!;
        if (tb === Infinity) continue;   // a path where the land bars the way is entered only from its own cells
        c = ta < Infinity ? (ta + tb) / 2 : tb;
      }
      if (diag) {
        // never between two cells that touch only at a corner where the cells beside the step are barred
        const o1 = aj * n + bi, o2 = bj * n + ai;
        if (along ? !(usable(o1) && !wall(o1)) && !(usable(o2) && !wall(o2)) : !free(o1) || !free(o2)) continue;
        c *= Math.SQRT2;
      }
      const r = river[b]!;
      if (r >= 0 && !along && river[a] !== r && !rivers[r]!.barrier && !open[b]) c += (COST.wade * rivers[r]!.w) / g.cell;
      const nc = cost[a]! + c;
      if (nc < cost[b]!) {
        cost[b] = nc;
        prev[b] = a;
        heap.push(b, nc + Math.hypot(bi - gx, bj - gy) * COST.road);
      }
    }
  }
  if (!done[goal]) return null;
  const cells: number[] = [];
  for (let k = goal; k >= 0; k = prev[k]!) cells.push(k);
  cells.reverse();
  return shape(g, cells, from, to, usable, crossings);
}

// The nearest cell to k that `ok` allows (k itself if it does), or -1 within 12 cells: of those as near, the one on the
// side of `toward` (the route's other end), so that a place on a peak is reached from the side the route comes from.
function nearestFree(g: Grid, k: number, ok: (k: number) => boolean, toward: number): number {
  if (ok(k)) return k;
  const ki = k % g.n, kj = Math.floor(k / g.n), ti = toward % g.n, tj = Math.floor(toward / g.n);
  for (let r = 1; r <= 12; r++) {
    let best = -1, bestD = Infinity;
    for (let j = kj - r; j <= kj + r; j++) for (let i = ki - r; i <= ki + r; i++) {
      if (i < 0 || j < 0 || i >= g.n || j >= g.n || (Math.abs(i - ki) !== r && Math.abs(j - kj) !== r)) continue;
      const c = j * g.n + i, d = Math.hypot(i - ti, j - tj);
      if (d < bestD && ok(c)) [best, bestD] = [c, d];
    }
    if (best >= 0) return best;
  }
  return -1;
}

// The route's shape from its cells: the stretches along a way follow the way's own line, those across country run
// through the cells' centres, straightened and then rounded, and it starts and ends at the points asked for.
function shape(g: Grid, cells: number[], from: XY, to: XY, usable: (k: number) => boolean, crossings: Crossing[]): Route {
  const { way, rivers, ways, time } = g;
  // stretches of steps: along one way, or across country
  const parts: { way: number; cells: number[] }[] = [];
  for (let i = 1; i < cells.length; i++) {
    const a = cells[i - 1]!, b = cells[i]!, w = usable(a) && usable(b) ? way[b]! : -1, last = parts[parts.length - 1];
    if (last && last.way === w) last.cells.push(b);
    else parts.push({ way: w, cells: [a, b] });
  }
  if (!parts.length) parts.push({ way: -1, cells: [cells[0]!] });
  const runs: Run[] = [];
  let pts: XY[] = [from], miles = 0;
  for (const [pi, part] of parts.entries()) {
    const c = part.cells.map((k) => centre(g, k));
    let line: XY[];
    if (part.way >= 0) {
      const w = ways[part.way]!, s = stretch(w.pts, c[0]!, c[c.length - 1]!);
      line = nearestOn(w.pts, c[0]!).d < 2 * g.cell && nearestOn(w.pts, c[c.length - 1]!).d < 2 * g.cell ? s : c;
    } else line = round(simplify(c, 0.6 * g.cell), 2);
    if (pi === 0) line[0] = from;
    if (pi === parts.length - 1) line[line.length - 1] = to;
    const seg = [pts[pts.length - 1]!, ...line], len = length(seg);
    const unit = part.way >= 0 ? pace(ways[part.way]!)
      : part.cells.reduce((s, k) => s + (time[k]! < Infinity ? time[k]! : COST.path), 0) / part.cells.length;
    runs.push({ way: part.way, from: miles, to: miles + len, time: len * unit, pts: seg });
    pts = pts.concat(line);
    miles += len;
  }
  // the rivers crossed, where the route's line crosses them; a river crossed and crossed back within a few miles, or a
  // cell and a half where cells are wider (where the line was rounded at a bend), is left out, and the waded ones add their delay to their stretch (a river waded
  // elsewhere is crossed dry, at a crossing of its own, where the grid opens it)
  let crossed: (RiverCrossing & { run: number; d: number })[] = [];
  for (const [ri, R] of rivers.entries()) {
    if (!R.barrier && R.w < COST.stream) continue;
    for (const [ui, run] of runs.entries()) {
      if (!R.barrier && run.way >= 0) continue;
      for (const c of along(run.pts, R.pts)) {
        // (a crossing named within 12 miles; across country, within the two cells a wide map's opening may take)
        let best = -1, bestD = run.way >= 0 ? 12 : Math.max(12, 2 * g.cell);
        const dry = R.barrier || !!g.open[cellOf(g, c.pt)];
        if (dry) for (const [ci, x] of crossings.entries()) { const d = Math.hypot(x.x - c.pt[0], x.y - c.pt[1]); if (d < bestD) [best, bestD] = [ci, d]; }
        crossed.push({ river: ri, crossing: best, waded: !R.barrier && best < 0, miles: run.from + c.at, pt: c.pt, run: ui, d: bestD });
      }
    }
  }
  crossed.sort((a, b) => a.miles - b.miles);
  const kept: typeof crossed = [];
  for (const c of crossed) {
    const last = kept[kept.length - 1];
    if (last && last.river === c.river && c.miles - last.miles < Math.max(4, 1.5 * g.cell)) kept.pop();
    else kept.push(c);
  }
  crossed = kept;
  // a crossing place names one crossing of the route, the nearest to it (no route takes the same ford twice); another
  // crossing near it takes the river's name
  const nearest = new Map<number, number>();
  for (const c of crossed) if (c.crossing >= 0 && !(nearest.get(c.crossing)! <= c.d)) nearest.set(c.crossing, c.d);
  for (const c of crossed) if (c.crossing >= 0 && c.d > nearest.get(c.crossing)!) { c.crossing = -1; c.waded = !rivers[c.river]!.barrier; }
  for (const c of crossed) if (c.waded) runs[c.run]!.time += COST.wade * rivers[c.river]!.w;
  const total = runs.reduce((s, r) => s + r.time, 0);
  pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) > 1e-6);
  return { pts, miles, time: total, runs, rivers: crossed.map(({ run: _, d: _d, ...c }) => c) };
}

// Where a line crosses another: the points, and how far along the first line each is.
function along(pts: XY[], other: XY[]): { pt: XY; at: number }[] {
  const out: { pt: XY; at: number }[] = [];
  let m = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i]!, pts[i + 1]!], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const pt of crossingsOf([a, b], other)) out.push({ pt, at: m + Math.hypot(pt[0] - a[0], pt[1] - a[1]) });
    m += len;
  }
  return out;
}

// Douglas-Peucker: the fewest points within `tol` of the line.
function simplify(pts: XY[], tol: number): XY[] {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!, [ax, ay] = pts[a]!, [bx, by] = pts[b]!, dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let far = -1, farD = tol;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i]![0] - ax) * dy - (pts[i]![1] - ay) * dx) / len; if (d > farD) [far, farD] = [i, d]; }
    if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Chaikin's corner cutting, `times` over, keeping the ends.
function round(pts: XY[], times: number): XY[] {
  let p = pts;
  for (let t = 0; t < times && p.length > 2; t++) {
    const q: XY[] = [p[0]!];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i]!, p[i + 1]!];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    q.push(p[p.length - 1]!);
    p = q;
  }
  return p;
}

// A binary heap of cells by priority, lowest first.
class Heap {
  k: number[] = [];
  p: number[] = [];
  get size() { return this.k.length; }
  push(k: number, p: number) {
    const K = this.k, P = this.p;
    let i = K.length;
    K.push(k); P.push(p);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (P[up]! <= p) break;
      K[i] = K[up]!; P[i] = P[up]!; i = up;
    }
    K[i] = k; P[i] = p;
  }
  pop(): number {
    const K = this.k, P = this.p, top = K[0]!, k = K.pop()!, p = P.pop()!, n = K.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && P[c + 1]! < P[c]!) c++;
        if (P[c]! >= p) break;
        K[i] = K[c]!; P[i] = P[c]!; i = c;
      }
      K[i] = k; P[i] = p;
    }
    return top;
  }
}
