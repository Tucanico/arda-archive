import assert from "node:assert/strict";
import { test } from "node:test";
import type { BaseMap, BaseMapFeature } from "./geo.ts";
import type { Dataset } from "./schema.ts";
import { buildWorld, follow, inOrder } from "./world.ts";

const ta = (year: number) => ({ age: "third" as const, year });
const sources = [{ work: "lotr", ref: "Prologue" }];
const at = (x: number, y: number) => ({ type: "Point" as const, coordinates: [x, y] as [number, number] });
const line = (...pts: [number, number][]) => ({ type: "LineString" as const, coordinates: pts });
const ring = (...pts: [number, number][]) => ({ type: "Polygon" as const, coordinates: [[...pts, pts[0] as [number, number]]] });
const base = (...features: [BaseMapFeature["geometry"], Record<string, string | number>][]): BaseMap => ({
  type: "FeatureCollection",
  features: features.map(([geometry, properties]) => ({ type: "Feature", geometry, properties })),
});

const data: Dataset = {
  works: [],
  places: [
    { id: "hobbiton", name: "Hobbiton", type: "settlement", summary: "s", sources, position: { x: 0, y: 0, confidence: "stated" } },
    {
      id: "rivendell",
      name: "Rivendell",
      names: [{ name: "Imladris", lang: "sindarin" }, { name: "Karningul", lang: "westron" }],
      type: "settlement",
      summary: "s",
      sources,
      position: { x: 398, y: 11, confidence: "conjecture" },
    },
    { id: "gamwich", name: "Gamwich", type: "settlement", summary: "s", sources, position: { x: 10, y: 30, confidence: "guess" } },
  ],
  features: [
    {
      id: "middle-earth",
      name: "Middle-earth",
      kind: "land",
      summary: "s",
      sources,
      // The mainland stops at the frame's west edge (x -570.6); the island is the smaller shape.
      versions: [{ geometry: { type: "MultiPolygon", coordinates: [ring([-570.6, -100], [500, -100], [500, 300], [-570.6, 300]).coordinates, ring([-400, 0], [-390, 0], [-390, 10]).coordinates] }, confidence: "conjecture" }],
    },
    {
      id: "brandywine",
      name: "Brandywine",
      kind: "river",
      summary: "s",
      sources,
      versions: [
        { period: { to: ta(1) }, geometry: line([0, 0], [1, 1]), confidence: "conjecture" },
        { period: { from: ta(2) }, geometry: line([50, 100], [60, -90]), confidence: "conjecture" },
      ],
    },
  ],
  regions: [{ id: "the-shire", name: "The Shire", kind: "realm", summary: "s", sources, versions: [{ geometry: ring([-40, -50], [60, -50], [60, 50], [-40, 50]), confidence: "stated" }] }],
  events: [
    { id: "council", name: "Council", kind: "gathering", date: { ...ta(3018), month: 10, day: 25 }, places: ["rivendell"], summary: "s", sources },
    { id: "siege", name: "Siege", kind: "battle", date: { ...ta(3018), month: 3, day: 2 }, end: { ...ta(3018), month: 3, day: 3 }, places: ["hobbiton", "gamwich"], summary: "s", sources },
    { id: "party", name: "Party", kind: "gathering", date: ta(3001), places: ["hobbiton"], summary: "s", sources },
  ],
  journeys: [
    {
      id: "there",
      name: "There",
      travellers: ["Frodo", "Sam"],
      summary: "s",
      sources,
      stops: [{ place: "hobbiton", date: { ...ta(3018), month: 9, day: 23 } }, { at: { x: 200, y: 5 } }, { place: "rivendell", along: "east-road", date: { ...ta(3018), month: 10, day: 20 } }],
    },
    { id: "down", name: "Down", travellers: ["Tom"], summary: "s", sources, stops: [{ at: { x: 55, y: 42 } }, { at: { x: 70, y: 30 }, along: "withywindle" }] },
  ],
  people: [],
};

const basemap = base(
  [at(400, 200), { kind: "height", h: 30, rough: 1, range: "misty", w: 32 }],
  [at(100, 50), { kind: "height", h: 4, rough: 0.2, rx: 20, ry: 10 }],
  [at(410, 150), { kind: "height", h: 28, rough: 1, range: "misty", w: 30 }],
  [at(748, 136), { kind: "height", h: 27, rough: 1, lone: "erebor", r: 26 }],
  [line([55, 40], [70, 30]), { id: "withywindle", kind: "river", w: 0.7, into: "brandywine", meander: 0.4 }],
  [ring([740, 80], [746, 80], [746, 100], [740, 100]), { id: "longlake", kind: "lake", rx: 5, ry: 15, turn: 0 }],
  [ring([1100, -300], [1250, -300], [1200, -150]), { id: "rhun", kind: "lake", x: 1172, y: -225, rx: 93, ry: 75 }],
  [ring([10, -10], [30, -10], [30, 0], [10, 0]), { id: "marsh-1", kind: "marsh" }],
  [line([200, 5], [300, 30], [398, 11]), { id: "east-road", kind: "road" }],
  [at(-80, 20), { kind: "place", name: "Tharbad", size: "site", river: "brandywine", label: "below" }],
  [at(-60, 40), { kind: "place", name: "Sarn Ford", size: "site", confidence: "guess" }],
  [at(75, -170), { kind: "name", name: "Eriador", class: "realm", tier: 1 }],
  [at(420, 100), { kind: "name", name: "Misty Mountains", class: "range", tier: 1, rotate: 80, path: "misty", t: 0.36 }],
);

test("a world in LotR Project's shape from the entries in force and the base map", () => {
  const w = buildWorld(data, basemap, ta(3018));
  // The mainland is the coast, pushed out where it stops at the frame; smaller shapes are islands.
  assert.deepEqual(w.COAST, [[-970.6, -100], [500, -100], [500, 300], [-970.6, 300]]);
  assert.deepEqual(w.ISLANDS, [[[-400, 0], [-390, 0], [-390, 10]]]);
  // Height points make ranges (in order), hills and lone mountains.
  assert.deepEqual(w.RANGES, { misty: { rough: 1, pts: [[400, 200, 32, 30], [410, 150, 30, 28]] } });
  assert.deepEqual(w.HILLS, [[100, 50, 20, 10, 4, 0.2]]);
  assert.deepEqual(w.EREBOR, [748, 136, 26, 27]);
  // Entries take their look from the table of their data, and the version of the date.
  assert.deepEqual(w.RIVERS.map((r) => r.id), ["brandywine", "withywindle"]);
  assert.deepEqual(w.RIVERS[0], { id: "brandywine", w: 2.2, into: "sea", from: "lake-evendim", meander: 0.25, pts: [[50, 100], [60, -90]] });
  // An ellipse keeps its box's middle; a traced lake keeps its own middle and its shore.
  assert.deepEqual(w.LAKES["longlake"], [743, 90, 5, 15, 0]);
  assert.deepEqual(w.LAKES["rhun"]?.slice(0, 5), [1172, -225, 93, 75, 0]);
  assert.equal((w.LAKES["rhun"]?.[5] as unknown[]).length, 3);
  assert.deepEqual(w.MARSH, [[20, -5, 10, 5]]);
  // Places: the first entries with their size, id and other names (the first under the name, the rest for the search
  // bar), base map places with theirs and their river,
  // then the other entries; entries and base map places alike are flagged when their position is a guess.
  assert.deepEqual(w.PLACES, [
    { name: "Hobbiton", x: 0, y: 0, size: "city", id: "hobbiton" },
    { name: "Rivendell", x: 398, y: 11, size: "city", id: "rivendell", alt: "Imladris", also: ["Karningul"] },
    { name: "Tharbad", x: -80, y: 20, size: "site", river: "brandywine", label: "below" },
    { name: "Sarn Ford", x: -60, y: 40, size: "site", guess: true },
    { name: "Gamwich", x: 10, y: 30, size: "site", id: "gamwich", guess: true },
  ]);
  // Names on a point, names along a line, and the names of entries that are areas.
  assert.deepEqual(w.NAMES[0], ["Eriador", 75, -170, "realm", 1]);
  assert.deepEqual(w.NAMES[1]?.slice(0, 1).concat(w.NAMES[1].slice(3)), ["The Shire", "land", 1]);
  assert.deepEqual(w.PATH_NAMES, [["Misty Mountains", "range", "misty", 0.36, 1]]);
  // A region is drawn as a border; a journey runs from stop to stop, along a road or river where a leg says so,
  // with the day of each stop.
  assert.deepEqual(w.BORDERS.map((b) => b.id), ["the-shire"]);
  assert.deepEqual(w.JOURNEYS, [
    {
      id: "there",
      name: "There",
      who: "Frodo, Sam",
      legs: [{ pts: [[0, 0], [200, 5]] }, { pts: [[200, 5], [300, 30], [398, 11]] }],
      dates: [(4 * 100000 + 3018) * 360 + 8 * 30 + 22, null, (4 * 100000 + 3018) * 360 + 9 * 30 + 19],
      days: true,
    },
    { id: "down", name: "Down", who: "Tom", legs: [{ pts: [[55, 42], [55, 40], [70, 30]], river: "withywindle" }], dates: [null, null], days: false },
  ]);
  assert.throws(() => buildWorld({ ...data, journeys: [{ ...data.journeys[1]!, stops: [{ at: { x: 0, y: 0 } }, { at: { x: 1, y: 1 }, along: "nowhere" }] }] }, basemap, ta(3018)), /journey "down", stop 2: no river or road "nowhere" on the map/);
  // The events the date control can mark: those whose day is known, from their first day to their last.
  const day = (m: number, d: number) => (4 * 100000 + 3018) * 360 + (m - 1) * 30 + d - 1;
  assert.deepEqual(w.EVENTS, [
    { id: "council", name: "Council", kind: "gathering", from: day(10, 25), to: day(10, 25), places: ["rivendell"] },
    { id: "siege", name: "Siege", kind: "battle", from: day(3, 2), to: day(3, 3), places: ["hobbiton", "gamwich"] },
  ]);
});

test("a leg along a line leaves it where it comes nearest each end, in either direction", () => {
  const road: [number, number][] = [[0, 0], [10, 0], [20, 0]];
  assert.deepEqual(follow(road, [2, 3], [15, -4]), [[2, 3], [2, 0], [10, 0], [15, 0], [15, -4]]);
  assert.deepEqual(follow(road, [15, -4], [2, 3]), [[15, -4], [15, 0], [10, 0], [2, 0], [2, 3]]);
  assert.deepEqual(follow(road, [12, 0], [18, 1]), [[12, 0], [18, 0], [18, 1]]);
});

test("the extended map joins another base map's land and features to ours, in a larger frame", () => {
  const extra = base(
    [ring([1300, -1300], [2000, -1300], [2000, -900]), { id: "merp-land-1", kind: "land" }],
    [ring([1500, -1200], [1600, -1200], [1600, -1100]), { id: "merp-forest-1", kind: "forest", forest: "broad", d: 0.9 }],
    [at(1700, -1000), { kind: "height", h: 20, rough: 1, range: "merp-1", w: 20 }],
    [at(300, -400), { kind: "name", name: "Eriador", class: "realm", tier: 1, replaces: "Eriador" }],
  );
  const w = buildWorld(data, basemap, ta(3018), extra);
  assert.deepEqual(w.BOUNDS, { x0: -650, x1: 4250, y0: -3450, y1: 1250 });
  // A name of its own can stand in for one of ours, elsewhere.
  assert.deepEqual(w.NAMES.filter((n) => n[0] === "Eriador"), [["Eriador", 300, -400, "realm", 1]]);
  // Our coast stops inside the larger frame, so it isn't pushed out; the other land is added as islands.
  assert.deepEqual(w.COAST[0], [-570.6, -100]);
  assert.deepEqual(w.ISLANDS, [[[-400, 0], [-390, 0], [-390, 10]], [[1300, -1300], [2000, -1300], [2000, -900]]]);
  assert.deepEqual(w.FORESTS.at(-1), { poly: [[1500, -1200], [1600, -1200], [1600, -1100]], d: 0.9, kind: "broad" });
  assert.deepEqual(w.RANGES["merp-1"], { rough: 1, pts: [[1700, -1000, 20, 20]] });
  assert.ok(w.QUALITY && w.OPEN && w.CLIMATE.wetSouth && w.CLIMATE.aridEast);
  // The main map has none of it.
  const main = buildWorld(data, basemap, ta(3018));
  assert.equal(main.QUALITY, undefined);
  assert.equal(main.CLIMATE.wetSouth, undefined);
  assert.deepEqual(main.NAMES[0], ["Eriador", 75, -170, "realm", 1]);
});

test("the earlier ages' map adds the lands of its age to ours, and keeps only the lie of ours", () => {
  const ages = base(
    [ring([-1000, 0], [-300, 0], [-300, 300]), { id: "beleriand", kind: "land", age: "first" }],
    [ring([-1200, -500], [-900, -500], [-900, -300]), { id: "numenor", kind: "land", age: "second" }],
    [ring([-2600, -1640], [-1600, -1640], [-1500, 860]), { id: "aman", kind: "land" }],
    [line([-300, 0], [-250, 10]), { id: "lune", kind: "river", w: 1, into: "sea" }],
    [at(-500, 100), { kind: "place", name: "Gondolin", size: "city", age: "first" }],
    [at(-1000, -400), { kind: "place", name: "Armenelos", size: "city", age: "second" }],
    [at(-1800, -470), { kind: "place", name: "Tirion", size: "city" }],
    [at(-1720, -20), { kind: "place", name: "Formenos", size: "site", confidence: "guess" }],
    [at(-500, 150), { kind: "name", name: "Doriath", class: "realm", tier: 1, age: "first" }],
    [at(-280, 40), { kind: "name", name: "Lindon", class: "realm", tier: 1, age: "second" }],
    [at(-275, 20), { kind: "name", name: "Lhûn", class: "river", tier: 2, path: "lune", t: 0.5, age: "second" }],
    [line([-1000, -400], [-700, -300], [-300, 0], [-260, 8], [-200, 20]), { kind: "journey", id: "to-lindon", name: "To Lindon", travellers: "Elendil", age: "second" }],
    [at(-200, 20), { kind: "stop", journey: "to-lindon", n: 3, route: "land", note: "Over the land.", age: "second" }],
    [at(-260, 8), { kind: "stop", journey: "to-lindon", n: 2, along: "lune", year: 3320, note: "Up the river.", age: "second" }],
    [at(-1000, -400), { kind: "stop", journey: "to-lindon", n: 0, place: "Armenelos", year: 3319, note: "Away.", age: "second" }],
    [at(-300, 0), { kind: "stop", journey: "to-lindon", n: 1, note: "Ashore.", age: "second" }],
  );
  // ours with a name known only from the Third Age, Mordor's plain, the ash of Gorgoroth, the Brown Lands' ash and dry
  // ground, and Dol Guldur's ash
  const later = base(
    [at(-42.4, 291.1), { kind: "name", name: "Ice Bay of Forochel", class: "sea", tier: 2 }],
    [ring([750, -790], [1170, -790], [1170, -490]), { id: "plain-of-mordor", kind: "terrain", terrain: "plain", strength: 1 }],
    [ring([765, -628], [942, -628], [942, -497], [765, -497]), { id: "ash-1", kind: "terrain", terrain: "ash", strength: 1 }],
    [ring([546, -347], [680, -347], [680, -232], [546, -232]), { id: "ash-2", kind: "terrain", terrain: "ash", strength: 0.4 }],
    [ring([546, -347], [680, -347], [680, -232], [546, -232]), { id: "arid-6", kind: "terrain", terrain: "arid", strength: 0.7 }],
    [ring([556, -205], [598, -205], [598, -162], [556, -162]), { id: "ash-5", kind: "terrain", terrain: "ash", strength: 0.4 }],
  );
  const ours = { ...basemap, features: [...basemap.features, ...later.features] };
  const first = buildWorld(data, ours, ta(3018), ages, "first"), second = buildWorld(data, ours, ta(3018), ages, "second");
  assert.deepEqual(first.BOUNDS, { x0: -2200, x1: 1354.4, y0: -1226.2, y1: 800 });
  // Each age has its own land, and land with no age stands in both; in the First Age Lindon's rivers lie under Beleriand.
  assert.deepEqual(first.ISLANDS.map((r) => r[0]), [[-400, 0], [-1000, 0], [-2600, -1640]]);
  assert.deepEqual(second.ISLANDS.map((r) => r[0]), [[-400, 0], [-1200, -500], [-2600, -1640]]);
  assert.equal(first.RIVERS.some((r) => r.id === "lune"), false);
  assert.equal(second.RIVERS.some((r) => r.id === "lune"), true);
  // No places, roads, borders or journeys of the Third Age, and only the names of ranges, rivers, seas, lakes and peaks.
  assert.deepEqual([first.ROADS, first.BORDERS, first.JOURNEYS, first.EVENTS], [[], [], [], []]);
  // Its own journeys, each in its age: stop to stop in their order, by the bends of its line between them, along a river
  // or by the directions' way over the land where a leg says so, dated by the year.
  assert.deepEqual(second.JOURNEYS, [
    {
      id: "to-lindon",
      name: "To Lindon",
      who: "Elendil",
      legs: [{ pts: [[-1000, -400], [-700, -300], [-300, 0]] }, { pts: [[-300, 0], [-260, 8]], river: "lune" }, { pts: [[-260, 8], [-200, 20]], route: true }],
      dates: [(3 * 100000 + 3319) * 360, null, (3 * 100000 + 3320) * 360, null],
      days: false,
    },
  ]);
  // Its own names it keeps whole, each in its age.
  assert.deepEqual(first.NAMES, [["Doriath", -500, 150, "realm", 1]]);
  assert.deepEqual(second.NAMES, [["Lindon", -280, 40, "realm", 1]]);
  assert.deepEqual(second.PATH_NAMES.at(-1), ["Lhûn", "river", "lune", 0.5, 2]);
  // Each age has its own places, and places with no age stand in both.
  assert.deepEqual(first.PLACES.map((p) => p.name), ["Gondolin", "Tirion", "Formenos"]);
  assert.deepEqual([first.AGE, second.AGE, buildWorld(data, basemap, ta(3018)).AGE], ["first", "second", undefined]);
  assert.deepEqual(second.PLACES, [
    { name: "Armenelos", x: -1000, y: -400, size: "city" },
    { name: "Tirion", x: -1800, y: -470, size: "city" },
    { name: "Formenos", x: -1720, y: -20, size: "site", guess: true },
  ]);
  assert.deepEqual(first.PATH_NAMES, [["Misty Mountains", "range", "misty", 0.36, 1]]);
  // Mordor is not yet Sauron's in the First Age, nor are the Brown Lands laid waste; neither age has Dol Guldur's ash.
  assert.deepEqual([first.MORDOR, first.ASH, first.ARID], [undefined, [], []]);
  assert.deepEqual([second.MORDOR?.length, second.ASH, second.ARID], [3, [[853.5, -562.5, 88.5, 65.5, 1], [613, -289.5, 67, 57.5, 0.4]], [[613, -289.5, 67, 57.5, 0.7]]]);
  assert.equal(buildWorld(data, ours, ta(3018)).ASH.length, 3);
  // Mount Doom stands in both ages, without its fire in the First.
  const doom = { ...ours, features: [...ours.features, ...base([at(817.4, -550.2), { kind: "height", h: 20, lone: "doom", r: 12 }]).features] };
  const [d1, d2, d3] = [buildWorld(data, doom, ta(3018), ages, "first"), buildWorld(data, doom, ta(3018), ages, "second"), buildWorld(data, doom, ta(3018))];
  assert.deepEqual([d1.DOOM, d1.DOOM_QUIET, d2.DOOM_QUIET, d3.DOOM_QUIET], [[817.4, -550.2, 12, 20], true, undefined, undefined]);
  // A name of ours known only from the Third Age is left out of both ages.
  assert.equal([...first.NAMES, ...second.NAMES].some(([name]) => name === "Ice Bay of Forochel"), false);
  // Beleriand's north is green: the cold is read further south there, and only on this map.
  assert.equal(first.CLIMATE.milder?.by, 340);
  assert.equal(buildWorld(data, basemap, ta(3018)).CLIMATE.milder, undefined);
  // No darkness over Mirkwood, and a narrow screen opens on the age's own land.
  assert.equal(first.PALL[1], 100000);
  assert.deepEqual([first.OPEN_NARROW?.[0], second.OPEN_NARROW?.[0]], [[-1020, 320], [-1470, -200]]);
});

test("rivers come after the river they flow into and the one they leave", () => {
  const river = (id: string, into: string, from?: string) => ({ id, w: 1, into, pts: [], ...(from ? { from } : {}) });
  const order = inOrder([river("stream", "tributary"), river("arm", "sea", "great"), river("tributary", "great"), river("great", "sea")]);
  assert.deepEqual(order.map((r) => r.id), ["great", "tributary", "stream", "arm"]);
});
