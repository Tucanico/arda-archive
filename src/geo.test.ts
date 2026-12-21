import assert from "node:assert/strict";
import { test } from "node:test";
import { baseMapToDegrees, buildMapData, labelPoint, toLngLat } from "./geo.ts";
import type { Dataset } from "./schema.ts";

const ta = (year: number) => ({ age: "third" as const, year });
const sources = [{ work: "lotr", ref: "Prologue" }];
const square = (size: number): [number, number][][] => [[[0, 0], [size, 0], [size, size], [0, size], [0, 0]]];

const data: Dataset = {
  works: [],
  places: [
    { id: "hobbiton", name: "Hobbiton", type: "settlement", summary: "s", sources, position: { x: 0, y: 0, confidence: "stated" } },
    { id: "bree", name: "Bree", type: "settlement", summary: "s", sources, position: { x: 95, y: -5, confidence: "conjecture" } },
    {
      id: "new-town",
      name: "New Town",
      type: "settlement",
      summary: "s",
      sources,
      position: { x: 10, y: 10, confidence: "conjecture" },
      existed: { from: ta(3019) },
    },
  ],
  features: [],
  regions: [
    {
      id: "the-shire",
      name: "The Shire",
      kind: "realm",
      summary: "s",
      sources,
      versions: [
        { period: { to: ta(1601) }, geometry: { type: "Polygon", coordinates: square(10) }, confidence: "conjecture" },
        { period: { from: ta(1602) }, geometry: { type: "Polygon", coordinates: square(20) }, confidence: "inferred" },
      ],
    },
  ],
  events: [],
  journeys: [
    {
      id: "walk",
      name: "A walk",
      travellers: ["Frodo"],
      summary: "s",
      sources,
      stops: [{ place: "hobbiton" }, { at: { x: 50, y: 50 } }, { place: "bree" }],
    },
  ],
};

test("toLngLat turns miles into a thousandth of a degree each", () => {
  assert.deepEqual(toLngLat([95, -5]), [0.095, -0.005]);
});

test("buildMapData leaves out places that didn't exist yet", () => {
  const ids = buildMapData(data, ta(3018)).places.features.map((f) => f.properties.id);
  assert.deepEqual(ids, ["hobbiton", "bree"]);
});

test("buildMapData picks the version in force at the date", () => {
  const [shire] = buildMapData(data, ta(3018)).regions.features;
  assert.equal(shire?.properties.confidence, "inferred");
  assert.deepEqual(shire?.geometry.coordinates, [square(20)[0]?.map(toLngLat)]);
});

test("buildMapData gives each region one point for its name, inside it", () => {
  const names = buildMapData(data, ta(3018)).regionNames.features;
  assert.equal(names.length, 1);
  assert.equal(names[0]?.properties.name, "The Shire");
  const [lng = NaN, lat = NaN] = names[0]?.geometry.type === "Point" ? names[0].geometry.coordinates : [];
  assert.ok(Math.abs(lng - 0.01) < 0.0005 && Math.abs(lat - 0.01) < 0.0005, `${lng}, ${lat}`);
});

test("labelPoint finds the roomiest point inside, not the middle of a U", () => {
  // A U whose middle, 15,15, is in the gap between its arms. Every part of it is 10 miles wide.
  const u: [number, number][] = [[0, 0], [30, 0], [30, 30], [20, 30], [20, 10], [10, 10], [10, 30], [0, 30], [0, 0]];
  const [x = NaN, y = NaN] = labelPoint({ type: "Polygon", coordinates: [u] }) ?? [];
  assert.ok(!(x > 10 && x < 20 && y > 10), `${x}, ${y} is in the gap`);
  // The best is 5.86, in a corner between the bottom and an arm, from the outside and the gap's corner.
  const toGap = Math.hypot(Math.max(10 - x, 0, x - 20), Math.max(10 - y, 0));
  const room = Math.min(x, 30 - x, y, 30 - y, toGap);
  assert.ok(room > 5.5, `${x}, ${y} is ${room} from the edge`);
});

test("labelPoint uses a multipolygon's largest part, and lines get none", () => {
  const small = square(10)[0]?.map(([x, y]): [number, number] => [x + 100, y]) ?? [];
  const [x = NaN] = labelPoint({ type: "MultiPolygon", coordinates: [[small], square(20)] }) ?? [];
  assert.ok(x < 20, `${x} is not in the larger square`);
  assert.equal(labelPoint({ type: "LineString", coordinates: [[0, 0], [5, 5]] }), undefined);
});

test("buildMapData joins journey stops by place or position", () => {
  const [walk] = buildMapData(data, ta(3018)).journeys.features;
  assert.deepEqual(walk?.geometry.coordinates, [toLngLat([0, 0]), toLngLat([50, 50]), toLngLat([95, -5])]);
});

test("buildMapData bounds cover everything drawn", () => {
  assert.deepEqual(buildMapData(data, ta(3018)).bounds, [toLngLat([0, -5]), toLngLat([95, 50])]);
  assert.equal(buildMapData({ ...data, places: [], regions: [], journeys: [] }, ta(3018)).bounds, undefined);
});

test("the base map is turned into degrees and keeps its properties", () => {
  const map = baseMapToDegrees({
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: { kind: "river", w: 2 }, geometry: { type: "LineString", coordinates: [[0, 0], [500, -250]] } },
    ],
  });
  assert.deepEqual(map.features[0], {
    type: "Feature",
    properties: { kind: "river", w: 2 },
    geometry: { type: "LineString", coordinates: [[0, 0], [0.5, -0.25]] },
  });
});
