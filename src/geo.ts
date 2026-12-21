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
  journeys: FeatureCollection;
  // South-west and north-east corners of everything drawn; missing when nothing is.
  bounds?: [Position, Position];
};

// The base map in data/basemap/: plain GeoJSON in miles, drawn under the entries until they replace it.
export type BaseMapFeature = { type: "Feature"; geometry: Geometry; properties: Record<string, string | number> };
export type BaseMap = { type: "FeatureCollection"; features: BaseMapFeature[] };

export function baseMapToDegrees(map: BaseMap): BaseMap {
  return {
    type: "FeatureCollection",
    features: map.features.map((f) => ({ ...f, geometry: toDegrees(f.geometry) as Geometry })),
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

  const versioned = <T extends { id: string; name: string; kind: string; versions: Version[] }>(entries: T[]) =>
    entries.flatMap((e) => {
      const version = e.versions.find((v) => isWithin(date, v.period));
      if (!version) return [];
      return [feature(version.geometry, { id: e.id, name: e.name, kind: e.kind, confidence: version.confidence })];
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

  const result: MapData = {
    places: collection(places),
    features: collection(versioned(data.features)),
    regions: collection(versioned(data.regions)),
    journeys: collection(journeys),
  };
  const bounds = boundsOf([result.places, result.features, result.regions, result.journeys]);
  if (bounds) result.bounds = bounds;
  return result;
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
