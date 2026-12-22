import assert from "node:assert/strict";
import { test } from "node:test";
import { labelPoint } from "./geo.ts";

const square = (size: number): [number, number][][] => [[[0, 0], [size, 0], [size, size], [0, size], [0, 0]]];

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
