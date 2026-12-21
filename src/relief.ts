import { crc32, deflateSync } from "node:zlib";
import { MILES_PER_DEGREE } from "./geo.ts";

// The ground of the map's 3D view: heights made from our own outlines of the coast, mountains, hills
// and lakes, roughened with noise. The heights are made up. The books give almost none, and
// true ones would look flat on a map 1,700 miles across, so peaks stand about five miles high.
// MapLibre reads them as height tiles (raster-dem, "mapbox" encoding) served under /relief/.

type Position = [number, number];
type Polygon = Position[][];
// Features as the page gets them, in degrees: the entries (MapData.features) and the base map.
type Collection = { features: { geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> }[] };

// Heights in miles of relief: land at the shore, land far from the sea, the rise and fall of the
// lowlands, hilltops and mountain peaks.
const SHORE = 0.06;
const INLAND = 0.3;
const ROLLING = 0.25;
const HILLS = 0.9;
const MOUNTAINS = 5;

// Metres per mile of the map: MapLibre measures heights in metres of its own globe, where one degree
// (2πR / 360 metres at the equator) is MILES_PER_DEGREE miles.
const METRES_PER_MILE = (2 * Math.PI * 6378137) / 360 / MILES_PER_DEGREE;

/** The deepest zoom with tiles of its own; MapLibre stretches them past it. */
export const RELIEF_MAXZOOM = 11;
const TILE_SIZE = 256;

export type Tile = { z: number; x: number; y: number };

export class Relief {
  /** West, south, east and north edges of the tiles, in degrees. */
  readonly bounds: [number, number, number, number];
  private readonly coast: Grid;
  private readonly mountains: Grid;
  private readonly hills: Grid;
  // Where the ground is level.
  private readonly lakes: Grid;

  constructor(collections: Collection[]) {
    const polygons = (kinds: string[]) =>
      collections.flatMap((c) => c.features.filter((f) => kinds.includes(String(f.properties.kind))).flatMap((f) => polygonsOf(f.geometry)));
    const land = polygons(["land"]);
    const xs = land.flatMap((p) => (p[0] ?? []).map(([x]) => x));
    const ys = land.flatMap((p) => (p[0] ?? []).map(([, y]) => y));
    if (xs.length === 0) throw new Error("The relief needs the coast: no feature has kind \"land\".");
    // A loop, not Math.min(...xs): the coast has more points than a call can take as arguments.
    const [west, south] = [xs.reduce((a, b) => Math.min(a, b)) - MARGIN, ys.reduce((a, b) => Math.min(a, b)) - MARGIN];
    const [east, north] = [xs.reduce((a, b) => Math.max(a, b)) + MARGIN, ys.reduce((a, b) => Math.max(a, b)) + MARGIN];
    const frame = { west, south, width: Math.ceil(east - west) + 1, height: Math.ceil(north - south) + 1 };
    this.coast = signedDistance(frame, land);
    this.mountains = signedDistance(frame, polygons(["mountains"]));
    this.hills = signedDistance(frame, polygons(["hills"]));
    this.lakes = signedDistance(frame, polygons(["lake"]));
    this.bounds = [west / MILES_PER_DEGREE, south / MILES_PER_DEGREE, east / MILES_PER_DEGREE, north / MILES_PER_DEGREE];
  }

  /**
   * Height in metres at x miles east and y miles north of Hobbiton. `pixel` is the size in miles of
   * one point of the tile asked for: noise finer than two of them is left out, or it would only add
   * speckle.
   */
  height(x: number, y: number, pixel = 0.5): number {
    const coast = this.coast.at(x, y);
    if (coast <= -1) return 0;
    const octaves = (wavelength: number, most: number) => Math.max(0, Math.min(most, Math.floor(Math.log2(wavelength / (2 * pixel))) + 1));

    const lowland = SHORE + (INLAND - SHORE) * smoothstep(0, 60, coast);
    let h = lowland + ROLLING * fbm(x / 40, y / 40, octaves(40, 4));
    // Hills are mostly ellipses in the base map: read their outline a few miles off, so its edge wanders,
    // and round them up to the middle.
    const hills = this.hills.at(x + 4 * noise(x / 15, y / 15), y + 4 * noise(x / 15 + 9, y / 15 - 4));
    if (hills > -6) h += HILLS * smoothstep(-6, 12, hills) * (0.55 + 0.45 * fbm(x / 9 + 31, y / 9 + 17, octaves(9, 4)));
    const mountains = this.mountains.at(x, y);
    if (mountains > -5) {
      const crags = ridged(x / 20, y / 20, octaves(20, 6));
      // Some stretches of a range stand higher than others.
      const stretch = 0.8 + 0.2 * fbm(x / 80 + 7, y / 80 - 3, octaves(80, 2));
      // Up from five miles outside the outline, and on toward the middle of the wide ranges.
      const rise = smoothstep(-5, 5, mountains) * (0.65 + 0.35 * smoothstep(4, 16, mountains));
      h += MOUNTAINS * rise * (0.2 + 0.8 * crags) * stretch;
    }
    const lakes = this.lakes.at(x, y);
    if (lakes > -3) h += (lowland - h) * smoothstep(-3, 0.5, lakes);
    return Math.max(0, h * smoothstep(-1, 0.5, coast)) * METRES_PER_MILE;
  }

  /** One tile of heights as a PNG, in MapLibre's "mapbox" encoding. */
  tile({ z, x, y }: Tile): Uint8Array<ArrayBuffer> {
    const rgb = new Uint8Array(TILE_SIZE * TILE_SIZE * 3);
    const scale = TILE_SIZE * 2 ** z;
    // Miles per point of this tile, from the width of one degree of it.
    const pixel = (360 / scale) * MILES_PER_DEGREE;
    for (let row = 0; row < TILE_SIZE; row++) {
      const lat = latitude((y * TILE_SIZE + row + 0.5) / scale);
      for (let col = 0; col < TILE_SIZE; col++) {
        const lng = ((x * TILE_SIZE + col + 0.5) / scale) * 360 - 180;
        const value = Math.round((this.height(lng * MILES_PER_DEGREE, lat * MILES_PER_DEGREE, pixel) + 10000) * 10);
        const i = (row * TILE_SIZE + col) * 3;
        rgb[i] = (value >> 16) & 255;
        rgb[i + 1] = (value >> 8) & 255;
        rgb[i + 2] = value & 255;
      }
    }
    return png(TILE_SIZE, TILE_SIZE, rgb);
  }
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

// ---- Distance grids ----

// Miles of ground around the coast in every grid.
const MARGIN = 10;

type Frame = { west: number; south: number; width: number; height: number };

// Values one mile apart over a frame, read between points by linear interpolation.
class Grid {
  private readonly frame: Frame;
  private readonly values: Float32Array;

  constructor(frame: Frame, values: Float32Array) {
    this.frame = frame;
    this.values = values;
  }

  at(x: number, y: number): number {
    const { west, south, width, height } = this.frame;
    const gx = Math.max(0, Math.min(width - 1.001, x - west));
    const gy = Math.max(0, Math.min(height - 1.001, y - south));
    const [c, r] = [Math.floor(gx), Math.floor(gy)];
    const [fx, fy] = [gx - c, gy - r];
    const i = r * width + c;
    const v = this.values;
    const top = (v[i] ?? 0) * (1 - fx) + (v[i + 1] ?? 0) * fx;
    const bottom = (v[i + width] ?? 0) * (1 - fx) + (v[i + width + 1] ?? 0) * fx;
    return top * (1 - fy) + bottom * fy;
  }
}

// Miles from each point of the frame to the edge of the polygons: positive inside, negative outside.
function signedDistance(frame: Frame, polygons: Polygon[]): Grid {
  const inside = rasterize(frame, polygons);
  const toInside = squaredDistances(inside, frame);
  const toOutside = squaredDistances(inside.map((v) => 1 - v), frame);
  const values = new Float32Array(inside.length);
  // The edge lies between a point and its nearest neighbour on the other side: half a mile closer.
  for (let i = 0; i < values.length; i++) values[i] = inside[i] ? Math.sqrt(toOutside[i] ?? 0) - 0.5 : 0.5 - Math.sqrt(toInside[i] ?? 0);
  return new Grid(frame, values);
}

// 1 at the points inside any of the polygons (even-odd within each, so holes stay out), 0 elsewhere.
function rasterize({ west, south, width, height }: Frame, polygons: Polygon[]): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (const polygon of polygons) {
    let [low, high] = [Infinity, -Infinity];
    for (const ring of polygon) for (const [, y] of ring) [low, high] = [Math.min(low, y), Math.max(high, y)];
    const first = Math.max(0, Math.ceil(low - south));
    const last = Math.min(height - 1, Math.floor(high - south));
    for (let r = first; r <= last; r++) {
      const y = south + r;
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
        const from = Math.max(0, Math.ceil((crossings[k] ?? 0) - west));
        const to = Math.min(width - 1, Math.floor((crossings[k + 1] ?? 0) - west));
        for (let c = from; c <= to; c++) mask[r * width + c] = 1;
      }
    }
  }
  return mask;
}

// Squared distance from each point to the nearest marked one, by Felzenszwalb and Huttenlocher's
// method: exact, in two passes of one dimension each.
function squaredDistances(marked: Uint8Array, { width, height }: Frame): Float64Array {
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
  for (let c = 0; c < width; c++) {
    for (let r = 0; r < height; r++) f[r] = out[r * width + c] ?? 0;
    pass(height);
    for (let r = 0; r < height; r++) out[r * width + c] = d[r] ?? 0;
  }
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) f[c] = out[r * width + c] ?? 0;
    pass(width);
    for (let c = 0; c < width; c++) out[r * width + c] = d[c] ?? 0;
  }
  return out;
}

// ---- Noise ----

// Sixteen directions for gradient noise.
const GRADIENTS = Array.from({ length: 16 }, (_, i): Position => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);

function hash(x: number, y: number): number {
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

// Layers of noise, each twice as fine and half as strong as the last, turned a little each time so
// no grid shows. Between about -1 and 1; 0 with no layers.
function fbm(x: number, y: number, octaves: number): number {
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

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// ---- PNG ----

// A truecolour PNG, each row filtered with Paeth's predictor, which suits slowly changing heights.
function png(width: number, height: number, rgb: Uint8Array): Uint8Array<ArrayBuffer> {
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
