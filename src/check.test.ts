import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkDataset } from "./check.ts";
import { loadDataset } from "./load.ts";
import type { Dataset } from "./schema.ts";

const source = [{ work: "lotr", ref: "Prologue" }];

function dataset(): Dataset {
  return {
    works: [{ id: "lotr", title: "The Lord of the Rings", author: "J.R.R. Tolkien", published: 1954 }],
    places: [
      {
        id: "bree",
        name: "Bree",
        type: "settlement",
        position: { x: 0, y: 0, confidence: "conjecture" },
        summary: "A village.",
        sources: source,
      },
    ],
    features: [
      {
        id: "river",
        name: "River",
        kind: "river",
        versions: [{ geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] }, confidence: "conjecture" }],
        summary: "A river.",
        sources: source,
      },
    ],
    regions: [
      {
        id: "land",
        name: "Land",
        kind: "land",
        versions: [
          {
            geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
            confidence: "conjecture",
          },
        ],
        summary: "A land.",
        sources: source,
      },
    ],
    events: [
      {
        id: "meeting",
        name: "Meeting",
        kind: "gathering",
        date: { age: "third", year: 3018 },
        places: ["bree"],
        people: ["someone"],
        summary: "A meeting.",
        sources: source,
      },
    ],
    journeys: [
      {
        id: "walk",
        name: "Walk",
        travellers: ["Someone"],
        people: ["someone"],
        stops: [
          { place: "bree", date: { age: "third", year: 3018, month: 9 } },
          { at: { x: 5, y: 5 }, date: { age: "third", year: 3018, month: 10 } },
        ],
        summary: "A walk.",
        sources: source,
      },
    ],
    people: [{ id: "someone", name: "Someone", kind: "hobbit", born: { age: "third", year: 2968 }, summary: "A hobbit.", sources: source }],
  };
}

const messages = (data: Dataset) => checkDataset(data).map((i) => `${i.where}: ${i.message}`);

test("a consistent dataset has no issues", () => {
  assert.deepEqual(messages(dataset()), []);
});

test("reports a source that is not in sources.json", () => {
  const data = dataset();
  data.places[0]!.sources = [{ work: "hobbit", ref: "ch. 1" }];
  assert.deepEqual(messages(data), ['places/bree.json: source "hobbit" is not in sources.json']);
});

test("reports a link to a missing place, and a place used before it existed", () => {
  const data = dataset();
  data.events[0]!.places = ["rivendell"];
  data.places[0]!.existed = { from: { age: "third", year: 3019 } };
  assert.deepEqual(messages(data), [
    'events/meeting.json: place "rivendell" does not exist',
    'journeys/walk.json: place "bree" did not exist in TA 3018-09',
  ]);
});

test("reports a link to a missing person, and a life that ends before it starts", () => {
  const data = dataset();
  data.events[0]!.people = ["nobody"];
  data.people[0]!.died = { age: "third", year: 2941 };
  assert.deepEqual(messages(data), [
    'events/meeting.json: person "nobody" does not exist',
    "people/someone.json: life ends before it starts",
  ]);
});

test("reports a year after the end of its age", () => {
  const data = dataset();
  data.events[0]!.date = { age: "third", year: 3022 };
  assert.deepEqual(messages(data), ["events/meeting.json: date TA 3022 is after the end of that age (3021)"]);
});

test("reports journey stops out of order", () => {
  const data = dataset();
  data.journeys[0]!.stops.reverse();
  assert.deepEqual(messages(data), ["journeys/walk.json: stop 2 is dated before the stop before it"]);
});

test("reports a first stop that goes along a line, since no leg leads to it", () => {
  const data = dataset();
  data.journeys[0]!.stops[0]!.along = "great-east-road";
  assert.deepEqual(messages(data), ["journeys/walk.json: stop 1 has 'along', but no leg leads to it"]);
});

test("reports open polygon rings, wrong geometry and overlapping versions", () => {
  const data = dataset();
  data.regions[0]!.versions[0]!.geometry = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] };
  data.features[0]!.versions.push({
    period: { from: { age: "third", year: 1 } },
    geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
    confidence: "conjecture",
  });
  assert.deepEqual(messages(data), [
    "features/river.json: version 2: Polygon is not allowed here (use LineString or MultiLineString)",
    "features/river.json: versions 1 and 2 overlap in time",
    "regions/land.json: version 1: every polygon ring must end on its first point",
  ]);
});

test("the loader reports schema errors and ids that don't match the file name", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "arda-"));
  try {
    await writeFile(path.join(dir, "sources.json"), "[]");
    await mkdir(path.join(dir, "places"));
    const place = { ...dataset().places[0]!, id: "bree" };
    await writeFile(path.join(dir, "places", "bree-land.json"), JSON.stringify(place));
    await writeFile(path.join(dir, "places", "broken.json"), JSON.stringify({ ...place, id: "broken", sources: [] }));
    const { data, issues } = await loadDataset(dir);
    assert.equal(data.places.length, 1);
    assert.deepEqual(
      issues.map((i) => `${i.where}: ${i.message}`),
      [
        'places/bree-land.json: id "bree" must match the file name',
        "places/broken.json: sources: every entry needs at least one source",
      ],
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
