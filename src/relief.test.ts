import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { RELIEF_MAXZOOM, Relief, reliefTiles } from "./relief.ts";

// A square island 400 miles across with a range, hills and a lake, in degrees as the page gets them.
type Ring = [number, number][];
const box = (west: number, south: number, east: number, north: number): Ring =>
  [[west, south], [east, south], [east, north], [west, north], [west, south]].map(([x = 0, y = 0]) => [x / 1000, y / 1000]);
const area = (kind: string, ring: Ring) => ({ geometry: { type: "Polygon", coordinates: [ring] }, properties: { kind } });
const relief = new Relief([
  {
    features: [
      area("land", box(0, 0, 400, 400)),
      area("mountains", box(50, 150, 350, 200)),
      area("hills", box(150, 300, 250, 360)),
      area("lake", box(260, 40, 340, 100)),
    ],
  },
]);

// The highest point along a line of y, from x to x + length, a mile apart.
const highest = (x: number, y: number, length: number) =>
  Math.max(...Array.from({ length: length + 1 }, (_, i) => relief.height(x + i, y)));

test("the sea is flat, the land low, hills higher and mountains highest", () => {
  assert.equal(relief.height(-50, 200), 0);
  const plain = relief.height(100, 250);
  const hills = highest(160, 330, 80);
  const mountains = highest(60, 175, 280);
  assert.ok(plain > 0 && plain < 60, `plain ${plain}`);
  assert.ok(hills > plain, `hills ${hills}, plain ${plain}`);
  assert.ok(mountains > 300 && mountains > hills, `mountains ${mountains}, hills ${hills}`);
});

test("lakes are level", () => {
  assert.ok(Math.abs(relief.height(280, 60) - relief.height(320, 80)) < 0.5);
});

// Edges of a tile in degrees.
const west = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const north = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

test("the tiles cover the relief at every zoom", () => {
  const tiles = reliefTiles(relief.bounds);
  assert.deepEqual(tiles[0], { z: 0, x: 0, y: 0 });
  const [w, s, e, n] = relief.bounds;
  for (let z = 0; z <= RELIEF_MAXZOOM; z++) {
    const xs = tiles.filter((t) => t.z === z).map((t) => t.x);
    const ys = tiles.filter((t) => t.z === z).map((t) => t.y);
    assert.ok(west(Math.min(...xs), z) <= w && west(Math.max(...xs) + 1, z) >= e, `zoom ${z} across`);
    assert.ok(north(Math.min(...ys), z) >= n && north(Math.max(...ys) + 1, z) <= s, `zoom ${z} down`);
  }
});

test("a tile is a PNG of the heights in MapLibre's mapbox encoding", () => {
  // The tile at the deepest zoom over the middle of the range.
  const z = RELIEF_MAXZOOM;
  const x = Math.floor(((0.2 + 180) / 360) * 2 ** z);
  const lat = (0.175 * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * 2 ** z);
  const png = relief.tile({ z, x, y });

  // Signature, then the IHDR, IDAT and IEND chunks.
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(png.buffer, png.byteOffset);
  const chunks = new Map<string, Uint8Array>();
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    chunks.set(new TextDecoder().decode(png.subarray(at + 4, at + 8)), png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const header = chunks.get("IHDR") ?? new Uint8Array(13);
  const size = new DataView(header.buffer, header.byteOffset).getUint32(0);
  assert.equal(size, 256);
  assert.deepEqual([...header.subarray(8)], [8, 2, 0, 0, 0]);

  // Undo the Paeth filter and compare points with the heights they stand for.
  const raw = inflateSync(chunks.get("IDAT") ?? new Uint8Array(0));
  const stride = size * 3;
  const rgb = new Uint8Array(stride * size);
  for (let r = 0; r < size; r++) {
    assert.equal(raw[r * (stride + 1)], 4);
    for (let i = 0; i < stride; i++) {
      const at = r * stride + i;
      const left = i >= 3 ? (rgb[at - 3] ?? 0) : 0;
      const up = r > 0 ? (rgb[at - stride] ?? 0) : 0;
      const corner = i >= 3 && r > 0 ? (rgb[at - stride - 3] ?? 0) : 0;
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      rgb[at] = ((raw[r * (stride + 1) + 1 + i] ?? 0) + (pa <= pb && pa <= pc ? left : pb <= pc ? up : corner)) & 255;
    }
  }
  const scale = 256 * 2 ** z;
  for (const [row, col] of [[0, 0], [100, 37], [255, 255]] as const) {
    const i = (row * size + col) * 3;
    const decoded = -10000 + ((rgb[i] ?? 0) * 65536 + (rgb[i + 1] ?? 0) * 256 + (rgb[i + 2] ?? 0)) * 0.1;
    const lng = ((x * 256 + col + 0.5) / scale) * 360 - 180;
    const lat = north((y * 256 + row + 0.5) / 256, z);
    const expected = relief.height(lng * 1000, lat * 1000, (360 / scale) * 1000);
    assert.ok(Math.abs(decoded - expected) <= 0.06, `${row},${col}: ${decoded} for ${expected}`);
  }
});
