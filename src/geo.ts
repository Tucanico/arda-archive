import type { Geometry } from "./schema.ts";

type Position = [number, number];
type Point = { type: "Point"; coordinates: Position };

// The base map in data/basemap/: plain GeoJSON in miles, which the map is drawn from with the entries
// until they replace it (world.ts).
export type BaseMapFeature = { type: "Feature"; geometry: Geometry | Point; properties: Record<string, string | number> };
export type BaseMap = { type: "FeatureCollection"; features: BaseMapFeature[] };

// Where an area's name goes: the point inside it furthest from its edges, in its largest part if it has
// several. It is searched for on a 64 by 64 grid over that part, so it is found to within 1/64 of its
// size. Lines have no inside, so they get none.
export function labelPoint(g: Geometry): Position | undefined {
  const parts = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  const part = parts.reduce<Position[][] | undefined>(
    (largest, p) => (!largest || ringArea(p[0] ?? []) > ringArea(largest[0] ?? []) ? p : largest),
    undefined,
  );
  if (!part) return undefined;

  const edges = part.flatMap(segments);
  const xs = (part[0] ?? []).map(([x]) => x);
  const ys = (part[0] ?? []).map(([, y]) => y);
  const [west, east, south, north] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const STEPS = 64;
  let best: { at: Position; room: number } | undefined;
  for (let i = 0; i < STEPS; i++) {
    for (let j = 0; j < STEPS; j++) {
      const at: Position = [west + ((i + 0.5) * (east - west)) / STEPS, south + ((j + 0.5) * (north - south)) / STEPS];
      if (!isInside(at, edges)) continue;
      const room = Math.min(...edges.map((edge) => distanceTo(at, edge)));
      if (!best || room > best.room) best = { at, room };
    }
  }
  return best?.at;
}

type Segment = [Position, Position];

// A ring's edges, closing it if its last point doesn't repeat its first.
function segments(ring: Position[]): Segment[] {
  const result: Segment[] = [];
  let previous = ring[ring.length - 1];
  for (const point of ring) {
    if (previous) result.push([previous, point]);
    previous = point;
  }
  return result;
}

function ringArea(ring: Position[]): number {
  return Math.abs(signedArea(ring));
}

// Even-odd rule: a point is inside if a line from it to the east crosses the edges an odd number of
// times. Holes count, being edges too.
function isInside([x, y]: Position, edges: Segment[]): boolean {
  let inside = false;
  for (const [[x1, y1], [x2, y2]] of edges) {
    if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
  }
  return inside;
}

function distanceTo([x, y]: Position, [[x1, y1], [x2, y2]]: Segment): number {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const along = dx || dy ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(x - (x1 + along * dx), y - (y1 + along * dy));
}

function signedArea(ring: Position[]): number {
  return segments(ring).reduce((sum, [[x1, y1], [x2, y2]]) => sum + x1 * y2 - x2 * y1, 0) / 2;
}
