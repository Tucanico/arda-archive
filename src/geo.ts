import { isWithin } from "./dates.ts";
import type { ArdaDate, Dataset, Geometry, Version } from "./schema.ts";

// MapLibre only takes longitude and latitude. Shrinking the world to a few degrees around 0,0 keeps
// Web Mercator's stretch under 0.4% even 5,000 miles from Hobbiton, so the map still matches the
// miles in data/.
export const MILES_PER_DEGREE = 1000;

type Position = [number, number];
type Point = { type: "Point"; coordinates: Position };

export type MapFeature = {
  type: "Feature";
  geometry: Geometry | Point;
  properties: Record<string, string>;
};
export type FeatureCollection = { type: "FeatureCollection"; features: MapFeature[] };

export type MapData = {
  places: FeatureCollection;
  features: FeatureCollection;
  regions: FeatureCollection;
  // One point per region to put its name on. MapLibre names each tile's piece of a polygon on its own,
  // and Hobbiton, at 0,0, is a tile corner at every zoom, so the Shire would be named up to four times.
  regionNames: FeatureCollection;
  journeys: FeatureCollection;
  // The coast as lines, without the straight edges where the copied map stops (see coastLines).
  coast: FeatureCollection;
  // South-west and north-east corners of everything drawn; missing when nothing is.
  bounds?: [Position, Position];
  // South-west and north-east corners of the sea and land the map shows (see mapFrame); missing with no
  // land.
  frame?: [Position, Position];
};

// The base map in data/basemap/: plain GeoJSON in miles, drawn under the entries until they replace it.
export type BaseMapFeature = { type: "Feature"; geometry: Geometry | Point; properties: Record<string, string | number> };
export type BaseMap = { type: "FeatureCollection"; features: BaseMapFeature[] };

export function baseMapToDegrees(map: BaseMap): BaseMap {
  return {
    type: "FeatureCollection",
    features: map.features.map((f) => ({ ...f, geometry: toDegrees(f.geometry) })),
  };
}

export function toLngLat([x, y]: Position): Position {
  return [x / MILES_PER_DEGREE, y / MILES_PER_DEGREE];
}

// The world as it stood at `date`: places that existed then and the version of each feature and
// region in force. Journeys are all drawn until the map gets a timeline.
export function buildMapData(data: Dataset, date: ArdaDate): MapData {
  const positions = new Map(data.places.map((p) => [p.id, [p.position.x, p.position.y] as Position]));

  const places = data.places
    .filter((p) => isWithin(date, p.existed))
    .map((p) =>
      feature({ type: "Point", coordinates: [p.position.x, p.position.y] }, {
        id: p.id,
        name: p.name,
        type: p.type,
        confidence: p.position.confidence,
      }),
    );

  const inForce = (versions: Version[]) => versions.find((v) => isWithin(date, v.period));
  const versioned = <T extends { id: string; name: string; kind: string; versions: Version[] }>(entries: T[]) =>
    entries.flatMap((e) => {
      const version = inForce(e.versions);
      if (!version) return [];
      return [feature(version.geometry, { id: e.id, name: e.name, kind: e.kind, confidence: version.confidence })];
    });

  const regionNames = data.regions.flatMap((r) => {
    const geometry = inForce(r.versions)?.geometry;
    const at = geometry && labelPoint(geometry);
    return at ? [feature({ type: "Point", coordinates: at }, { id: r.id, name: r.name })] : [];
  });

  const journeys = data.journeys.map((j) =>
    feature(
      {
        type: "LineString",
        // The validator guarantees every stop has a known place or an `at` position.
        coordinates: j.stops.map((s) => (s.at ? [s.at.x, s.at.y] : positions.get(s.place ?? "")) as Position),
      },
      { id: j.id, name: j.name },
    ),
  );

  const land = data.features.flatMap((f) => {
    const geometry = f.kind === "land" ? inForce(f.versions)?.geometry : undefined;
    return geometry?.type === "Polygon" ? [geometry.coordinates] : geometry?.type === "MultiPolygon" ? geometry.coordinates : [];
  });
  const coast = coastLines(land);

  const result: MapData = {
    places: collection(places),
    features: collection(versioned(data.features)),
    regions: collection(versioned(data.regions)),
    regionNames: collection(regionNames),
    journeys: collection(journeys),
    coast: collection(coast.length > 0 ? [feature({ type: "MultiLineString", coordinates: coast }, { kind: "coast" })] : []),
  };
  const bounds = boundsOf([result.places, result.features, result.regions, result.journeys]);
  if (bounds) result.bounds = bounds;
  const frame = mapFrame(land);
  if (frame) result.frame = [toLngLat(frame[0]), toLngLat(frame[1])];
  return result;
}

// The coast of the base map stops where LotR Project's map did, in straight lines along the box
// around the land. The shore and the sea's ripples are drawn along these lines, which leave those
// edges out. Outer rings run anticlockwise and holes clockwise, so the sea is always on the right.
export function coastLines(land: Position[][][]): Position[][] {
  const box = boxOf(land);
  if (!box) return [];
  const lines: Position[][] = [];
  for (const polygon of land) {
    polygon.forEach((ring, i) => {
      const clockwise = signedArea(ring) < 0;
      const points = clockwise === (i === 0) ? [...ring].reverse() : ring;
      const edges = segments(points).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
      const cut = edges.findIndex((edge) => onEdgeOf(box, edge));
      if (cut === -1) {
        lines.push(points);
        return;
      }
      // Walk the ring from just after a cut, so no line runs across where it starts.
      let line: Position[] = [];
      for (let k = 1; k <= edges.length; k++) {
        const edge = edges[(cut + k) % edges.length];
        if (!edge) continue;
        if (onEdgeOf(box, edge)) {
          if (line.length > 1) lines.push(line);
          line = [];
        } else {
          if (line.length === 0) line.push(edge[0]);
          line.push(edge[1]);
        }
      }
      if (line.length > 1) lines.push(line);
    });
  }
  return lines;
}

// Sea beyond the land where no cut stops it, in miles.
export const OPEN_SEA = 150;

// The box around the land, made OPEN_SEA miles wider on each side where the land isn't cut off.
export function mapFrame(land: Position[][][]): [Position, Position] | undefined {
  const box = boxOf(land);
  if (!box) return undefined;
  const [[west, south], [east, north]] = box;
  const cut = { west: false, south: false, east: false, north: false };
  for (const [a, b] of land.flat().flatMap(segments)) {
    if (a[0] === b[0] && a[1] === b[1]) continue;
    if (a[0] === west && b[0] === west) cut.west = true;
    if (a[0] === east && b[0] === east) cut.east = true;
    if (a[1] === south && b[1] === south) cut.south = true;
    if (a[1] === north && b[1] === north) cut.north = true;
  }
  const out = (isCut: boolean) => (isCut ? 0 : OPEN_SEA);
  return [
    [west - out(cut.west), south - out(cut.south)],
    [east + out(cut.east), north + out(cut.north)],
  ];
}

function boxOf(polygons: Position[][][]): [Position, Position] | undefined {
  let box: [Position, Position] | undefined;
  for (const [x, y] of polygons.flat(2)) {
    if (!box) box = [[x, y], [x, y]];
    box = [
      [Math.min(box[0][0], x), Math.min(box[0][1], y)],
      [Math.max(box[1][0], x), Math.max(box[1][1], y)],
    ];
  }
  return box;
}

// Whether a segment runs along one side of the box.
function onEdgeOf([[west, south], [east, north]]: [Position, Position], [a, b]: Segment): boolean {
  return (a[0] === b[0] && (a[0] === west || a[0] === east)) || (a[1] === b[1] && (a[1] === south || a[1] === north));
}

function signedArea(ring: Position[]): number {
  return segments(ring).reduce((sum, [[x1, y1], [x2, y2]]) => sum + x1 * y2 - x2 * y1, 0) / 2;
}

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

function feature(geometry: Geometry | Point, properties: Record<string, string>): MapFeature {
  return { type: "Feature", geometry: toDegrees(geometry), properties };
}

function collection(features: MapFeature[]): FeatureCollection {
  return { type: "FeatureCollection", features };
}

function toDegrees(g: Geometry | Point): Geometry | Point {
  switch (g.type) {
    case "Point":
      return { type: g.type, coordinates: toLngLat(g.coordinates) };
    case "LineString":
      return { type: g.type, coordinates: g.coordinates.map(toLngLat) };
    case "MultiLineString":
    case "Polygon":
      return { type: g.type, coordinates: g.coordinates.map((line) => line.map(toLngLat)) };
    case "MultiPolygon":
      return { type: g.type, coordinates: g.coordinates.map((poly) => poly.map((ring) => ring.map(toLngLat))) };
  }
}

function boundsOf(collections: FeatureCollection[]): [Position, Position] | undefined {
  let bounds: [Position, Position] | undefined;
  // A loop, not Math.min(...all): coastlines will have more points than a call can take as arguments.
  for (const c of collections) {
    for (const f of c.features) {
      for (const [x, y] of positionsOf(f.geometry)) {
        if (!bounds) bounds = [[x, y], [x, y]];
        const [sw, ne] = bounds;
        bounds = [
          [Math.min(sw[0], x), Math.min(sw[1], y)],
          [Math.max(ne[0], x), Math.max(ne[1], y)],
        ];
      }
    }
  }
  return bounds;
}

function positionsOf(g: Geometry | Point): Position[] {
  switch (g.type) {
    case "Point":
      return [g.coordinates];
    case "LineString":
      return g.coordinates;
    case "MultiLineString":
    case "Polygon":
      return g.coordinates.flat();
    case "MultiPolygon":
      return g.coordinates.flat(2);
  }
}
