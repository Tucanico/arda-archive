import { compareDates, formatDate, isWithin, LAST_YEAR, spansOverlap } from "./dates.ts";
import type { ArdaDate, Dataset, FeatureKind, Geometry, Issue, Place, Span, Version } from "./schema.ts";

const LINES = ["LineString", "MultiLineString"] as const;
const AREAS = ["Polygon", "MultiPolygon"] as const;

const GEOMETRY_FOR: Record<FeatureKind, readonly Geometry["type"][]> = {
  land: AREAS,
  river: LINES,
  lake: AREAS,
  mountains: [...AREAS, ...LINES],
  hills: [...AREAS, ...LINES],
  forest: AREAS,
  marsh: AREAS,
  desert: AREAS,
  road: LINES,
  wall: LINES,
};

// The checks a schema can't express: links between entries, dates against the chronology, shapes.
export function checkDataset(data: Dataset): Issue[] {
  const issues: Issue[] = [];
  const works = new Set<string>();
  for (const work of data.works) {
    if (works.has(work.id)) issues.push({ where: "sources.json", message: `work "${work.id}" is listed twice` });
    works.add(work.id);
  }
  const places = new Map(data.places.map((p) => [p.id, p]));
  const people = new Set(data.people.map((p) => p.id));
  const checkPeople = (add: Add, ids: string[] | undefined) => {
    for (const id of ids ?? []) if (!people.has(id)) add(`person "${id}" does not exist`);
  };

  const entries = [
    ...data.places.map((e) => ({ folder: "places", e })),
    ...data.features.map((e) => ({ folder: "features", e })),
    ...data.regions.map((e) => ({ folder: "regions", e })),
    ...data.events.map((e) => ({ folder: "events", e })),
    ...data.journeys.map((e) => ({ folder: "journeys", e })),
    ...data.people.map((e) => ({ folder: "people", e })),
  ];
  for (const { folder, e } of entries) {
    const where = `${folder}/${e.id}.json`;
    const add = (message: string) => issues.push({ where, message });
    for (const source of e.sources) {
      if (!works.has(source.work)) add(`source "${source.work}" is not in sources.json`);
    }
    for (const name of e.names ?? []) checkSpan(add, `name "${name.name}"`, name.period);
  }

  for (const place of data.places) {
    checkSpan(at("places", place.id, issues), "existed", place.existed);
  }

  for (const feature of data.features) {
    const add = at("features", feature.id, issues);
    checkVersions(add, feature.versions, GEOMETRY_FOR[feature.kind]);
  }

  for (const region of data.regions) {
    checkVersions(at("regions", region.id, issues), region.versions, AREAS);
  }

  for (const event of data.events) {
    const add = at("events", event.id, issues);
    checkDate(add, "date", event.date);
    if (event.end) {
      checkDate(add, "end", event.end);
      if (compareDates(event.end, event.date) < 0) add("end is before date");
    }
    for (const id of event.places) checkPlaceAt(add, places, id, event.date);
    checkPeople(add, event.people);
  }

  for (const journey of data.journeys) {
    const add = at("journeys", journey.id, issues);
    let previous: ArdaDate | undefined;
    journey.stops.forEach((stop, i) => {
      if (stop.date) {
        checkDate(add, `stop ${i + 1}`, stop.date);
        if (previous && compareDates(stop.date, previous) < 0) add(`stop ${i + 1} is dated before the stop before it`);
        previous = stop.date;
      }
      if (stop.place) checkPlaceAt(add, places, stop.place, stop.date);
      if (i === 0 && stop.along) add("stop 1 has 'along', but no leg leads to it");
    });
    checkPeople(add, journey.people);
  }

  for (const person of data.people) {
    checkSpan(at("people", person.id, issues), "life", { from: person.born, to: person.died });
  }

  return issues;
}

type Add = (message: string) => void;

function at(folder: string, id: string, issues: Issue[]): Add {
  return (message) => issues.push({ where: `${folder}/${id}.json`, message });
}

function checkDate(add: Add, label: string, date: ArdaDate): void {
  const last = LAST_YEAR[date.age];
  if (last !== undefined && date.year > last) add(`${label} ${formatDate(date)} is after the end of that age (${last})`);
}

function checkSpan(add: Add, label: string, span: Span | undefined): void {
  if (span?.from) checkDate(add, `${label} from`, span.from);
  if (span?.to) checkDate(add, `${label} to`, span.to);
  if (span?.from && span.to && compareDates(span.to, span.from) < 0) add(`${label} ends before it starts`);
}

function checkPlaceAt(add: Add, places: Map<string, Place>, id: string, date: ArdaDate | undefined): void {
  const place = places.get(id);
  if (!place) return add(`place "${id}" does not exist`);
  if (date && !isWithin(date, place.existed)) add(`place "${id}" did not exist in ${formatDate(date)}`);
}

function checkVersions(add: Add, versions: Version[], allowed: readonly Geometry["type"][]): void {
  versions.forEach((version, i) => {
    const label = `version ${i + 1}`;
    checkSpan(add, label, version.period);
    if (!allowed.includes(version.geometry.type)) {
      add(`${label}: ${version.geometry.type} is not allowed here (use ${allowed.join(" or ")})`);
    }
    if (!ringsClosed(version.geometry)) add(`${label}: every polygon ring must end on its first point`);
    for (let j = 0; j < i; j++) {
      if (spansOverlap(versions[j]!.period, version.period)) add(`versions ${j + 1} and ${i + 1} overlap in time`);
    }
  });
}

function ringsClosed(geometry: Geometry): boolean {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
  return polygons.every((rings) =>
    rings.every((ring) => {
      const first = ring[0]!;
      const last = ring[ring.length - 1]!;
      return first[0] === last[0] && first[1] === last[1];
    }),
  );
}
