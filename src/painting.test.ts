import assert from "node:assert/strict";
import { test } from "node:test";
import { paintTile } from "./painting.ts";
import { decodePng } from "./png.testing.ts";
import { Relief } from "./relief.ts";

// A diamond-shaped island 400 miles across with a forest, in degrees as the page gets them. No edge of
// it lies on its box, so the map's frame reaches 150 miles of open sea past it on every side.
const ring = (points: [number, number][]) => [...points, points[0] ?? [0, 0]].map(([x, y]) => [x / 1000, y / 1000]);
const relief = new Relief([
  {
    features: [
      { geometry: { type: "Polygon", coordinates: [ring([[200, 0], [400, 200], [200, 400], [0, 200]])] }, properties: { kind: "land" } },
      { geometry: { type: "Polygon", coordinates: [ring([[170, 230], [250, 230], [250, 310], [170, 310]])] }, properties: { kind: "forest" } },
    ],
  },
]);

// The zoom 8 tile with the island in its south-west corner, about 5.5 miles to a point.
const tile = { z: 8, x: 128, y: 127 };
const { size, rgb } = decodePng(paintTile(relief, tile));
// The colour at x, y miles.
const colour = (x: number, y: number): [number, number, number] => {
  const scale = 256 * 2 ** tile.z;
  const col = Math.floor(((x / 1000 + 180) / 360) * scale) - tile.x * 256;
  const lat = (y / 1000) * (Math.PI / 180);
  const row = Math.floor(((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * scale) - tile.y * 256;
  const i = (row * size + col) * 3;
  return [rgb[i] ?? 0, rgb[i + 1] ?? 0, rgb[i + 2] ?? 0];
};

test("a painting tile is a PNG 256 points across", () => {
  assert.equal(size, 256);
});

test("past the frame is haze, the sea grey-blue, the land olive and woods greener", () => {
  const haze = [0xd4, 0xcd, 0xb2];
  assert.deepEqual(colour(1000, 1000), haze);
  assert.deepEqual(colour(700, 200), haze);

  const [seaR, , seaB] = colour(500, 200);
  assert.ok(seaB >= seaR, `sea ${colour(500, 200)}`);
  const land = colour(120, 180);
  assert.ok(land[0] - land[2] > 25, `land ${land}`);
  // Mostly tree tops: averaged over a few points, greener than the open land around.
  const woods = [colour(200, 260), colour(210, 270), colour(220, 280), colour(210, 250), colour(190, 270)];
  const green = (c: [number, number, number]) => c[1] - c[0];
  const woodsGreen = woods.reduce((sum, c) => sum + green(c), 0) / woods.length;
  assert.ok(woodsGreen > green(land), `woods ${woods}, land ${land}`);
});
