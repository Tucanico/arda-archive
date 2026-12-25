import assert from "node:assert/strict";
import { test } from "node:test";
import { buildGrid, COST, findRoute, PACE, SEA, type Land, type XY } from "./route.ts";

// open, flat land 40 miles square: x = i, y = 40 - j (coast: the distance to the coast, below 0 at sea)
function land(height?: (x: number, y: number) => number, coast?: (x: number, y: number) => number): Land {
  const n = 41, f = (fn: (x: number, y: number) => number) => Float32Array.from({ length: n * n }, (_, k) => fn(k % n, 40 - Math.floor(k / n)));
  return { n, cell: 1, x0: 0, y1: 40, height: f(height ?? (() => 0)), coast: f(coast ?? (() => 10)), forest: f(() => 0), marsh: f(() => 0), lake: f(() => 0) };
}
const line = (...pts: XY[]) => pts;

test("a road is taken where it saves time", () => {
  const g = buildGrid(land(), [{ name: "Road", pts: line([0, 20], [40, 20]) }], [], []);
  const r = findRoute(g, [2, 17], [38, 17]);
  assert.ok(r);
  const onRoad = r.runs.filter((x) => x.way === 0).reduce((s, x) => s + x.to - x.from, 0);
  assert.ok(onRoad > 28, `${onRoad} miles on the road`);
  assert.ok(r.time < 36 * COST.open, "quicker than across country");
});

test("a barrier river is crossed only at its crossing", () => {
  const river = { name: "Brandywine", pts: line([20.3, -5], [20.3, 45]), w: 2, barrier: true };
  const g = buildGrid(land(), [], [river], [{ name: "Sarn Ford", x: 20.3, y: 5 }]);
  const r = findRoute(g, [10, 30], [30, 30], false, [{ name: "Sarn Ford", x: 20.3, y: 5 }]);
  assert.ok(r);
  assert.equal(r.rivers.length, 1);
  assert.equal(r.rivers[0]!.crossing, 0);
  assert.ok(r.miles > 2 * Math.hypot(10, 25) - 2, `${r.miles} miles`);
});

test("a road over a barrier river crosses it where the road does", () => {
  const river = { name: "Hoarwell", pts: line([20.3, -5], [20.3, 45]), w: 2, barrier: true };
  const g = buildGrid(land(), [{ name: "Road", pts: line([0, 30], [40, 30]) }], [river], []);
  const r = findRoute(g, [5, 30], [35, 30]);
  assert.ok(r);
  assert.ok(r.miles < 31, `${r.miles} miles`);
  assert.equal(r.rivers[0]!.waded, false);
});

test("mountains are crossed only by a path, and a path on foot only is not for horses", () => {
  const ridge = (x: number) => (x >= 18 && x <= 22 ? 20 : 0);
  const pass = { name: "Pass", pts: line([15, 20], [25, 20]), path: true };
  const r = findRoute(buildGrid(land(ridge), [pass], [], []), [10, 35], [30, 35]);
  assert.ok(r);
  assert.ok(r.runs.some((x) => x.way === 0), "over the pass");
  assert.equal(findRoute(buildGrid(land(ridge), [{ ...pass, foot: true }], [], []), [10, 35], [30, 35], true), null);
});

test("other rivers are waded, at a delay", () => {
  const river = { name: "Entwash", pts: line([20.3, -5], [20.3, 45]), w: 2 };
  const r = findRoute(buildGrid(land(), [], [river], []), [10, 20], [30, 20]);
  assert.ok(r);
  assert.equal(r.rivers.length, 1);
  assert.equal(r.rivers[0]!.waded, true);
  assert.ok(Math.abs(r.time - (20 * COST.open + COST.wade * 2)) < 1.5, `${r.time}`);
});

test("a river waded elsewhere is crossed dry at a ford of its own, where the route goes out of its way for it", () => {
  const river = { name: "Sirion", pts: line([20.3, -5], [20.3, 45]), w: 2 };
  const ford = { name: "Brithiach", x: 20.3, y: 23 };
  const r = findRoute(buildGrid(land(), [], [river], [ford]), [10, 20], [30, 20], false, [ford]);
  assert.ok(r);
  assert.equal(r.rivers.length, 1);
  assert.equal(r.rivers[0]!.waded, false);
  assert.equal(r.rivers[0]!.crossing, 0);
  assert.ok(r.time < 20 * COST.open + COST.wade * 2, `${r.time}`);
});

test("a route by sea takes ship at one haven and comes ashore at another, and only there", () => {
  // two shores with a sound between them, from x = 10 to x = 30
  const sound = land(undefined, (x) => (x > 9 && x < 31 ? -1 : 10));
  const havens = [{ name: "West Haven", x: 9, y: 20 }, { name: "East Haven", x: 31, y: 20 }];
  assert.equal(findRoute(buildGrid(sound, [], [], [], 1, havens), [3, 20], [37, 20]), null, "not by land");
  const r = findRoute(buildGrid(sound, [], [], [], 1, havens), [3, 38], [37, 38], false, [], true);
  assert.ok(r);
  const sea = r.runs.filter((x) => x.way === SEA), wet = sea.reduce((s, x) => s + x.to - x.from, 0);
  assert.equal(sea.length, 1);
  assert.ok(wet > 20 && wet < 26, `${wet} miles at sea`);
  // from and to the havens' waters (12 miles about them, and the shore's cell beside them), not the shortest way across
  const off = (p: XY, h: { x: number; y: number }) => Math.hypot(p[0] - h.x, p[1] - h.y);
  assert.ok(off(sea[0]!.pts[0]!, havens[0]!) < 14 && off(sea[0]!.pts.at(-1)!, havens[1]!) < 14, "from and to the havens");
  // a mile at sea takes what it does at the pace by ship
  assert.ok(Math.abs(sea[0]!.time - (wet * PACE.foot) / PACE.ship) < 0.01, `${sea[0]!.time}`);
  // with no haven on the far shore, no way
  assert.equal(findRoute(buildGrid(sound, [], [], [], 1, havens.slice(0, 1)), [3, 38], [37, 38], false, [], true), null);
});
