import { crc32, deflateSync } from "node:zlib";
import { MILES_PER_DEGREE, mapFrame } from "./geo.ts";

// The ground of the map's 3D view, after LotR Project's: heights for MapLibre's 3D terrain here, and a
// painting of the land to lay over them (painting.ts). Our outlines of the coast, mountains, hills,
// lakes and woods say where things are; LotR Project's heights, roughness, peaks and terrain colours
// (copied into the base map with their permission) say how high and what colour. None of their code
// is used. MapLibre reads the heights as tiles (raster-dem, "mapbox" encoding) served under /relief/.

type Position = [number, number];
type Polygon = Position[][];
// Features as the page gets them, in degrees: the entries (MapData.features) and the base map.
type Feature = { geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> };
type Collection = { features: Feature[] };

// Heights in miles: land at the shore and far from the sea, and the rise and fall of the lowlands.
const SHORE = 0.06;
const INLAND = 0.3;
const ROLLING = 0.25;
// LotR Project's heights are in units of their own: about 30 for the Misty Mountains, 3 to 8 for
// hills. Miles per unit, and the height where they give none nearby. The high ranges (from about 10
// units up) are drawn up to TALLER times higher still, so they stand out as on their map; hills keep
// their height.
const MILES_PER_UNIT = 0.3;
const UNKNOWN_HEIGHT = 10;
const TALLER = 1.5;

// Metres per mile of the map: MapLibre measures heights in metres of its own globe, where one degree
// (2πR / 360 metres at the equator) is MILES_PER_DEGREE miles.
export const METRES_PER_MILE = (2 * Math.PI * 6378137) / 360 / MILES_PER_DEGREE;

/** The deepest zoom with tiles of its own; MapLibre stretches them past it. */
export const RELIEF_MAXZOOM = 11;
export const TILE_SIZE = 256;

export type Tile = { z: number; x: number; y: number };
type HeightPoint = { x: number; y: number; h: number; rough: number };
type Peak = { x: number; y: number; r: number; h: number };
type Vale = { line: Position[]; half: number };

export class Relief {
  /** West, south, east and north edges of the tiles, in degrees: the map's frame (geo.ts). */
  readonly bounds: [number, number, number, number];
  /** Signed distances in miles, positive inside: to the coast, to the mountains and hills, to lakes. */
  readonly coast: Grid;
  readonly upland: Grid;
  readonly lakes: Grid;
  /** How craggy the ground is, from 0 (smooth hills) to 1, spread from LotR Project's points. */
  readonly roughness: Grid;
  /** Where woods, marshes and LotR Project's terrain colours lie, from 0 to 1, with soft edges. */
  readonly woods: { green: Grid; dark: Grid; gold: Grid };
  readonly marsh: Grid;
  readonly arid: Grid;
  readonly ash: Grid;
  readonly plain: Grid;
  // The deepest point of the mountains or hills around each point, in miles from their edge.
  private readonly crest: Grid;
  // LotR Project's heights, spread from their points, in their units.
  private readonly heights: Grid;
  private readonly peaks: Peak[];
  private readonly vales: Vale[];
  // Height tiles already made, by z/x/y.
  private readonly made = new Map<string, Uint8Array<ArrayBuffer>>();

  constructor(collections: Collection[]) {
    const features = collections.flatMap((c) => c.features);
    const of = (kind: string, test: (p: Record<string, unknown>) => boolean = () => true) =>
      features.filter((f) => f.properties.kind === kind && test(f.properties));
    const polygons = (list: Feature[]) => list.flatMap((f) => polygonsOf(f.geometry));
    const weighted = (list: Feature[]) => list.flatMap((f) => polygonsOf(f.geometry).map((p): [Polygon, number] => [p, Number(f.properties.strength ?? 1)]));
    const point = (f: Feature): Position => {
      const [x = 0, y = 0] = f.geometry.coordinates as Position;
      return [x * MILES_PER_DEGREE, y * MILES_PER_DEGREE];
    };

    const land = polygons(of("land"));
    const box = mapFrame(land);
    if (!box) throw new Error('The relief needs the coast: no feature has kind "land".');
    const [[w, s], [e, n]] = box;
    const [west, south, east, north] = [w - MARGIN, s - MARGIN, e + MARGIN, n + MARGIN];
    const fine = frameOf(west, south, east, north, 1);
    const coarse = frameOf(west, south, east, north, 2);

    this.coast = signedDistance(fine, land);
    this.upland = signedDistance(fine, polygons([...of("mountains"), ...of("hills")]));
    this.lakes = signedDistance(fine, polygons(of("lake")));
    this.crest = deepest(this.upland, 25);
    const points = of("height").map((f): HeightPoint => {
      const [x, y] = point(f);
      return { x, y, h: Number(f.properties.h), rough: Number(f.properties.rough ?? 1) };
    });
    [this.heights, this.roughness] = spread(coarse, points, this.upland);
    this.peaks = of("peak").map((f) => {
      const [x, y] = point(f);
      return { x, y, r: Number(f.properties.r), h: Number(f.properties.h) };
    });
    this.vales = of("vale").map((f) => ({
      line: (f.geometry.coordinates as Position[]).map(([x, y]): Position => [x * MILES_PER_DEGREE, y * MILES_PER_DEGREE]),
      half: Number(f.properties.w) / 2,
    }));

    const forest = (types: string[] | undefined) =>
      of("forest", (p) => (types ? types.includes(String(p.forest)) : !["dark", "old", "pine", "gold"].includes(String(p.forest))));
    this.woods = {
      green: softMask(fine, weighted(forest(undefined)), 1.5),
      dark: softMask(fine, weighted(forest(["dark", "old", "pine"])), 1.5),
      gold: softMask(fine, weighted(forest(["gold"])), 1.5),
    };
    this.marsh = softMask(coarse, weighted(of("marsh")), 3);
    const terrain = (name: string) => weighted(of("terrain", (p) => p.terrain === name));
    this.arid = softMask(coarse, terrain("arid"), 30);
    this.ash = softMask(coarse, terrain("ash"), 20);
    this.plain = softMask(coarse, terrain("plain"), 8);
    this.bounds = [west / MILES_PER_DEGREE, south / MILES_PER_DEGREE, east / MILES_PER_DEGREE, north / MILES_PER_DEGREE];
  }

  /**
   * Height in metres at x miles east and y miles north of Hobbiton. `pixel` is the size in miles of
   * one point of the tile asked for: noise finer than two of them is left out, or it would only add
   * speckle.
   */
  height(x: number, y: number, pixel = 0.5): number {
    if (!this.covers(x, y)) return 0;
    const coast = this.coast.at(x, y);
    if (coast <= -1) return 0;
    const octaves = (wavelength: number, most: number) => Math.max(0, Math.min(most, Math.floor(Math.log2(wavelength / (2 * pixel))) + 1));
    const lowland = SHORE + (INLAND - SHORE) * smoothstep(0, 60, coast);
    let h = lowland + ROLLING * fbm(x / 40, y / 40, octaves(40, 4));

    const edge = this.upland.at(x, y);
    if (edge > -8) {
      // From the edge up to the crest, wherever it is: a narrow range rises as high as a wide one, on
      // steady slopes from low foothills.
      const t = edge > 0 ? Math.min(1, edge / Math.max(1.5, this.crest.at(x, y))) : 0;
      const body = edge > 0 ? 0.12 + 0.88 * t ** 0.9 : 0.12 * smoothstep(-8, 0, edge);
      const rough = this.roughness.at(x, y);
      const units = this.heights.at(x, y);
      const high = smoothstep(10, 25, units);
      // Spurs and gullies running down the flanks of the high ranges: noise taken at the nearest point
      // of the range's edge (one step down the slope of the distance to it) is the same all along each
      // line from the edge inward. They fade out at the foot and toward the crest.
      const [gx, gy] = [this.upland.at(x + 1, y) - this.upland.at(x - 1, y), this.upland.at(x, y + 1) - this.upland.at(x, y - 1)];
      const length = Math.hypot(gx, gy) || 1;
      const [nx, ny] = [x - (edge * gx) / length, y - (edge * gy) / length];
      const flank = high * smoothstep(0.05, 0.3, t) * (1 - smoothstep(0.7, 1, t));
      const spurs = 1 - 0.28 * flank * smoothstep(-0.5, 0.5, -fbm(nx / 7, ny / 7, octaves(7, 2)));
      // Massifs and saddles along the crest, a little roughness all over and crags near the top.
      const massifs =
        1 + 0.35 * fbm(x / 30 + 5, y / 30 - 3, octaves(30, 3)) + 0.2 * fbm(x / 11 - 4, y / 11 + 8, octaves(11, 2)) +
        0.1 * fbm(x / 5, y / 5, octaves(5, 3)) +
        0.12 * smoothstep(0.5, 1, t) * (ridged(x / 4, y / 4, octaves(4, 2)) - 0.5);
      const scale = MILES_PER_UNIT * (1 + (TALLER - 1) * high);
      h += units * scale * body * (1 - rough + rough * spurs * massifs) * this.valeAt(x, y);
    }
    for (const p of this.peaks) {
      const d2 = ((x - p.x) ** 2 + (y - p.y) ** 2) / (p.r * p.r);
      if (d2 < 1) h += p.h * MILES_PER_UNIT * (1 - d2) ** 2;
    }
    const lakes = this.lakes.at(x, y);
    if (lakes > -3) h += (lowland - h) * smoothstep(-3, 0.5, lakes);
    return Math.max(0, h * smoothstep(-1, 0.5, coast)) * METRES_PER_MILE;
  }

  /** One tile of heights as a PNG, in MapLibre's "mapbox" encoding. */
  heightTile({ z, x, y }: Tile): Uint8Array<ArrayBuffer> {
    return kept(this.made, `${z}/${x}/${y}`, () => {
      const rgb = new Uint8Array(TILE_SIZE * TILE_SIZE * 3);
      const { pixel, mileX, mileY } = tileGeometry({ z, x, y });
      for (let row = 0; row < TILE_SIZE; row++) {
        for (let col = 0; col < TILE_SIZE; col++) {
          const value = Math.round((this.height(mileX(col), mileY(row), pixel) + 10000) * 10);
          rgb.set([(value >> 16) & 255, (value >> 8) & 255, value & 255], (row * TILE_SIZE + col) * 3);
        }
      }
      return png(TILE_SIZE, TILE_SIZE, rgb);
    });
  }

  /** Whether x, y (in miles) is inside the frame: outside it there is only haze, at sea level. */
  covers(x: number, y: number): boolean {
    const [west, south, east, north] = this.bounds.map((v) => v * MILES_PER_DEGREE) as [number, number, number, number];
    return x >= west && x <= east && y >= south && y <= north;
  }

  // How much of the mountains' height is left in a vale cut into them: none on its line.
  private valeAt(x: number, y: number): number {
    let left = 1;
    for (const { line, half } of this.vales) {
      let nearest = Infinity;
      for (let i = 1; i < line.length; i++) nearest = Math.min(nearest, distanceToSegment([x, y], line[i - 1] ?? [0, 0], line[i] ?? [0, 0]));
      left = Math.min(left, 0.15 + 0.85 * smoothstep(0, half, nearest));
    }
    return left;
  }
}

/** A tile made once and kept in `tiles`. A Relief is made again whenever the data changes. */
export function kept<T>(tiles: Map<string, T>, key: string, make: () => T): T {
  let tile = tiles.get(key);
  if (tile === undefined) tiles.set(key, (tile = make()));
  return tile;
}

/** Where each column and row of a tile is, in miles, and how many miles one of its points spans. */
export function tileGeometry({ z, x, y }: Tile) {
  const scale = TILE_SIZE * 2 ** z;
  return {
    pixel: (360 / scale) * MILES_PER_DEGREE,
    mileX: (col: number) => (((x * TILE_SIZE + col + 0.5) / scale) * 360 - 180) * MILES_PER_DEGREE,
    mileY: (row: number) => latitude((y * TILE_SIZE + row + 0.5) / scale) * MILES_PER_DEGREE,
  };
}

/** Every tile from zoom 0 to RELIEF_MAXZOOM that covers `bounds` (west, south, east, north in degrees). */
export function reliefTiles([west, south, east, north]: [number, number, number, number]): Tile[] {
  const tiles: Tile[] = [];
  for (let z = 0; z <= RELIEF_MAXZOOM; z++) {
    const n = 2 ** z;
    const column = (lng: number) => Math.min(n - 1, Math.floor(((lng + 180) / 360) * n));
    const row = (lat: number) => {
      const r = (lat * Math.PI) / 180;
      return Math.min(n - 1, Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n));
    };
    for (let x = column(west); x <= column(east); x++) {
      for (let y = row(north); y <= row(south); y++) tiles.push({ z, x, y });
    }
  }
  return tiles;
}

// Latitude in degrees of a point `t` of the way down a Web Mercator world.
function latitude(t: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * t))) * 180) / Math.PI;
}

function polygonsOf(g: { type: string; coordinates: unknown }): Polygon[] {
  const toMiles = (ring: Position[]) => ring.map(([x, y]): Position => [x * MILES_PER_DEGREE, y * MILES_PER_DEGREE]);
  if (g.type === "Polygon") return [(g.coordinates as Polygon).map(toMiles)];
  if (g.type === "MultiPolygon") return (g.coordinates as Polygon[]).map((p) => p.map(toMiles));
  return [];
}

function distanceToSegment([x, y]: Position, [x1, y1]: Position, [x2, y2]: Position): number {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const along = dx || dy ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(x - (x1 + along * dx), y - (y1 + along * dy));
}

// ---- Grids ----

// Miles of ground around the frame in every grid.
const MARGIN = 10;

// Points `step` miles apart from the south-west corner.
type Frame = { west: number; south: number; width: number; height: number; step: number };

function frameOf(west: number, south: number, east: number, north: number, step: number): Frame {
  return { west, south, width: Math.ceil((east - west) / step) + 1, height: Math.ceil((north - south) / step) + 1, step };
}

// Values over a frame, read between points by linear interpolation.
export class Grid {
  readonly frame: Frame;
  readonly values: Float32Array;

  constructor(frame: Frame, values: Float32Array) {
    this.frame = frame;
    this.values = values;
  }

  at(x: number, y: number): number {
    const { west, south, width, height, step } = this.frame;
    const gx = Math.max(0, Math.min(width - 1.001, (x - west) / step));
    const gy = Math.max(0, Math.min(height - 1.001, (y - south) / step));
    const [c, r] = [Math.floor(gx), Math.floor(gy)];
    const [fx, fy] = [gx - c, gy - r];
    const i = r * width + c;
    const v = this.values;
    const top = (v[i] ?? 0) * (1 - fx) + (v[i + 1] ?? 0) * fx;
    const bottom = (v[i + width] ?? 0) * (1 - fx) + (v[i + width + 1] ?? 0) * fx;
    return top * (1 - fy) + bottom * fy;
  }

  /** Where point number i of the frame is, in miles. */
  position(i: number): Position {
    const { west, south, width, step } = this.frame;
    return [west + (i % width) * step, south + Math.floor(i / width) * step];
  }
}

// Miles from each point of the frame to the edge of the polygons: positive inside, negative outside.
function signedDistance(frame: Frame, polygons: Polygon[]): Grid {
  const inside = new Float32Array(frame.width * frame.height);
  for (const p of polygons) rasterize(frame, p, 1, inside);
  const toInside = squaredDistances(inside, frame);
  const toOutside = squaredDistances(inside.map((v) => 1 - v), frame);
  const values = new Float32Array(inside.length);
  // The edge lies between a point and its nearest neighbour on the other side: half a step closer.
  for (let i = 0; i < values.length; i++) {
    values[i] = frame.step * (inside[i] ? Math.sqrt(toOutside[i] ?? 0) - 0.5 : 0.5 - Math.sqrt(toInside[i] ?? 0));
  }
  return new Grid(frame, values);
}

// Each polygon's weight where it lies (the largest where they overlap), blurred over about `blur`
// miles so its edge fades.
function softMask(frame: Frame, polygons: [Polygon, number][], blur: number): Grid {
  const values = new Float32Array(frame.width * frame.height);
  for (const [p, weight] of polygons) rasterize(frame, p, weight, values);
  // Three box blurs come close to a Gaussian one.
  const radius = Math.max(1, Math.round(blur / frame.step / 2));
  for (let pass = 0; pass < 3; pass++) boxBlur(values, frame, radius);
  return new Grid(frame, values);
}

// `value` at the points inside the polygon (even-odd, so holes stay out), keeping any larger one.
function rasterize({ west, south, width, height, step }: Frame, polygon: Polygon, value: number, into: Float32Array): void {
  let [low, high] = [Infinity, -Infinity];
  for (const ring of polygon) for (const [, y] of ring) [low, high] = [Math.min(low, y), Math.max(high, y)];
  const first = Math.max(0, Math.ceil((low - south) / step));
  const last = Math.min(height - 1, Math.floor((high - south) / step));
  for (let r = first; r <= last; r++) {
    const y = south + r * step;
    const crossings: number[] = [];
    for (const ring of polygon) {
      let previous = ring[ring.length - 1];
      for (const point of ring) {
        if (previous) {
          const [[x1, y1], [x2, y2]] = [previous, point];
          if (y1 > y !== y2 > y) crossings.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
        }
        previous = point;
      }
    }
    crossings.sort((a, b) => a - b);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      const from = Math.max(0, Math.ceil(((crossings[k] ?? 0) - west) / step));
      const to = Math.min(width - 1, Math.floor(((crossings[k + 1] ?? 0) - west) / step));
      for (let c = from; c <= to; c++) into[r * width + c] = Math.max(into[r * width + c] ?? 0, value);
    }
  }
}

// Squared distance, in points, from each point to the nearest marked one (non-zero), by Felzenszwalb
// and Huttenlocher's method: exact, in two passes of one dimension each.
function squaredDistances(marked: Float32Array, { width, height }: Frame): Float64Array {
  const FAR = 1e20;
  const out = Float64Array.from(marked, (m) => (m ? 0 : FAR));
  const n = Math.max(width, height);
  const [f, d, z, v] = [new Float64Array(n), new Float64Array(n), new Float64Array(n + 1), new Int32Array(n)];
  const pass = (length: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    const meet = (q: number, p: number) => ((f[q] ?? 0) + q * q - (f[p] ?? 0) - p * p) / (2 * q - 2 * p);
    for (let q = 1; q < length; q++) {
      let s = meet(q, v[k] ?? 0);
      while (s <= (z[k] ?? 0)) s = meet(q, v[--k] ?? 0);
      v[++k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while ((z[k + 1] ?? 0) < q) k++;
      const p = v[k] ?? 0;
      d[q] = (q - p) ** 2 + (f[p] ?? 0);
    }
  };
  alongRows(out, width, height, f, d, pass, true);
  alongRows(out, width, height, f, d, pass, false);
  return out;
}

// Runs `pass` on every column (or row) of `values`, through the buffers `from` and `to`.
function alongRows(
  values: Float64Array | Float32Array,
  width: number,
  height: number,
  from: Float64Array | Float32Array,
  to: Float64Array | Float32Array,
  pass: (length: number) => void,
  columns: boolean,
): void {
  const [lines, length] = columns ? [width, height] : [height, width];
  const at = (line: number, i: number) => (columns ? i * width + line : line * width + i);
  for (let line = 0; line < lines; line++) {
    for (let i = 0; i < length; i++) from[i] = values[at(line, i)] ?? 0;
    pass(length);
    for (let i = 0; i < length; i++) values[at(line, i)] = to[i] ?? 0;
  }
}

function boxBlur(values: Float32Array, { width, height }: Frame, radius: number): void {
  const n = Math.max(width, height);
  const [from, to] = [new Float32Array(n), new Float32Array(n)];
  const pass = (length: number) => {
    let sum = 0;
    const get = (i: number) => from[Math.max(0, Math.min(length - 1, i))] ?? 0;
    for (let i = -radius; i <= radius; i++) sum += get(i);
    for (let i = 0; i < length; i++) {
      to[i] = sum / (2 * radius + 1);
      sum += get(i + radius + 1) - get(i - radius);
    }
  };
  alongRows(values, width, height, from, to, pass, false);
  alongRows(values, width, height, from, to, pass, true);
}

// The deepest inside (largest positive distance) within `radius` points of each point.
function deepest(distances: Grid, radius: number): Grid {
  const frame = distances.frame;
  const values = distances.values.map((v) => Math.max(0, v));
  const n = Math.max(frame.width, frame.height);
  const [from, to] = [new Float32Array(n), new Float32Array(n)];
  const queue = new Int32Array(n);
  // Sliding maximum: the queue holds indices whose values fall from front to back.
  const pass = (length: number) => {
    let [head, tail] = [0, 0];
    for (let i = 0; i < length + radius; i++) {
      if (i < length) {
        while (tail > head && (from[queue[tail - 1] ?? 0] ?? 0) <= (from[i] ?? 0)) tail--;
        queue[tail++] = i;
      }
      const centre = i - radius;
      if (centre < 0) continue;
      while ((queue[head] ?? 0) < centre - radius) head++;
      to[centre] = from[queue[head] ?? 0] ?? 0;
    }
  };
  alongRows(values, frame.width, frame.height, from, to, pass, false);
  alongRows(values, frame.width, frame.height, from, to, pass, true);
  return new Grid(frame, values);
}

// LotR Project's heights and roughness, spread from their points over the mountains and hills: each
// point of the frame takes the average of the points within 60 miles, the nearest counting most.
function spread(frame: Frame, points: HeightPoint[], upland: Grid): [Grid, Grid] {
  const size = frame.width * frame.height;
  const heights = new Float32Array(size).fill(UNKNOWN_HEIGHT);
  const rough = new Float32Array(size).fill(1);
  const BUCKET = 30;
  const buckets = new Map<string, HeightPoint[]>();
  for (const p of points) {
    const key = `${Math.floor(p.x / BUCKET)},${Math.floor(p.y / BUCKET)}`;
    buckets.set(key, [...(buckets.get(key) ?? []), p]);
  }
  const grid = new Grid(frame, heights);
  for (let i = 0; i < size; i++) {
    const [x, y] = grid.position(i);
    if (upland.at(x, y) < -8) continue;
    let [weights, h, r] = [0, 0, 0];
    const [bx, by] = [Math.floor(x / BUCKET), Math.floor(y / BUCKET)];
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        for (const p of buckets.get(`${bx + dx},${by + dy}`) ?? []) {
          const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
          if (d2 > 3600) continue;
          const w = 1 / (d2 + 9);
          [weights, h, r] = [weights + w, h + w * p.h, r + w * p.rough];
        }
      }
    }
    if (weights > 0) [heights[i], rough[i]] = [h / weights, r / weights];
  }
  return [grid, new Grid(frame, rough)];
}

// ---- Noise ----

// Sixteen directions for gradient noise.
const GRADIENTS = Array.from({ length: 16 }, (_, i): Position => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);

/** A well-mixed 32-bit number from two integers. */
export function hash(x: number, y: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

// Gradient noise, between about -1 and 1, changing over a distance of 1.
function noise(x: number, y: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const corner = (i: number, j: number) => {
    const [gx, gy] = GRADIENTS[hash(ix + i, iy + j) & 15] ?? [1, 0];
    return gx * (fx - i) + gy * (fy - j);
  };
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const [u, w] = [fade(fx), fade(fy)];
  const bottom = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u;
  const top = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * u;
  return 1.4 * (bottom + (top - bottom) * w);
}

/**
 * Layers of noise, each twice as fine and half as strong as the last, turned a little each time so
 * no grid shows. Between about -1 and 1; 0 with no layers.
 */
export function fbm(x: number, y: number, octaves: number): number {
  let [sum, weight, amplitude] = [0, 0, 1];
  for (let o = 0; o < octaves; o++) {
    sum += amplitude * noise(x, y);
    weight += amplitude;
    amplitude /= 2;
    [x, y] = [1.6 * x + 1.2 * y, -1.2 * x + 1.6 * y];
  }
  return weight ? sum / weight : 0;
}

// The same with sharp crests, for mountains: between 0 and 1, about 0.5 with no layers. Each layer is
// weighted by the one before, so the fine crags gather on the ridges and the valleys stay smooth.
function ridged(x: number, y: number, octaves: number): number {
  let [sum, weight, amplitude, previous] = [0, 0, 1, 1];
  for (let o = 0; o < octaves; o++) {
    const crest = (1 - Math.abs(noise(x, y))) ** 2;
    sum += amplitude * crest * previous;
    weight += amplitude;
    previous = Math.min(1, crest * 1.5);
    amplitude /= 2;
    [x, y] = [1.6 * x + 1.2 * y, -1.2 * x + 1.6 * y];
  }
  return weight ? sum / weight : 0.5;
}

export function smoothstep(from: number, to: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// ---- PNG ----

/** A truecolour PNG, each row filtered with Paeth's predictor, which suits slowly changing images. */
export function png(width: number, height: number, rgb: Uint8Array): Uint8Array<ArrayBuffer> {
  const stride = width * 3;
  const raw = new Uint8Array((stride + 1) * height);
  for (let r = 0; r < height; r++) {
    raw[r * (stride + 1)] = 4;
    for (let i = 0; i < stride; i++) {
      const at = r * stride + i;
      const left = i >= 3 ? (rgb[at - 3] ?? 0) : 0;
      const up = r > 0 ? (rgb[at - stride] ?? 0) : 0;
      const corner = i >= 3 && r > 0 ? (rgb[at - stride - 3] ?? 0) : 0;
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      raw[r * (stride + 1) + 1 + i] = ((rgb[at] ?? 0) - predicted) & 255;
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits per channel, truecolour, deflate, standard filters, no interlace
  return concat([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
