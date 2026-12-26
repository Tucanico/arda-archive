import { dayNumber, isWithin } from "./dates.ts";
import { labelPoint, type BaseMap, type BaseMapFeature } from "./geo.ts";
import type { ArdaDate, Dataset, Geometry, Version } from "./schema.ts";

// The map page draws Middle-earth with LotR Project's 3D view (site/map/lotrproject.js, their code, used
// with their permission). Their view is made from one object of their own shape, which their code calls
// GEO; this builds it from data/: the entries in force at the map's date and the base map copied from
// them (data/basemap/README.md). Everything is in miles east and north of Hobbiton, as in data/.

type XY = [number, number];
type Line = { id: string; pts: XY[]; minor?: true };
type River = { id: string; w: number; into: string; from?: string; meander?: number; valley?: number; pts: XY[] };

export type World = {
  BOUNDS: { x0: number; x1: number; y0: number; y1: number };
  CENTER: { x: number; y: number };
  SIZE: number;
  COAST: XY[];
  ISLANDS: XY[][];
  RANGES: Record<string, { rough: number; pts: [number, number, number, number][] }>;
  HILLS: [number, number, number, number, number, number][];
  PEAKS: [number, number, number, number][];
  VALES: [number, number, number][][];
  EREBOR?: [number, number, number, number];
  DOOM?: [number, number, number, number];
  // ours: Mount Doom stands without its fire and smoke (the First Age: its fires are told of only from Sauron's time in
  // Mordor, from about the year 1000 of the Second Age, Appendix B)
  DOOM_QUIET?: true;
  RIVERS: River[];
  ROADS: Line[];
  BORDERS: Line[];
  HEDGES: Line[];
  WALLS: Line[];
  LAKES: Record<string, [number, number, number, number, number] | [number, number, number, number, number, XY[]]>;
  FORESTS: { poly: XY[]; d: number; kind: string }[];
  ARID: [number, number, number, number, number][];
  ASH: [number, number, number, number, number][];
  MORDOR?: XY[];
  MARSH: [number, number, number, number][];
  // size: city, town or site; alt: another name, written under its name; also: its other names besides, for the
  // search bar; river: the river it stands on; guess: only its area is known;
  // from and to: the days it stood from and to (dayNumber), for the page's date control; label: the side of its
  // marker its name tries first (right, left or below; above when left out)
  // (ours: `id`, the entry a place is, for its card and page; the base map's places have none)
  PLACES: { name: string; x: number; y: number; size: string; id?: string; alt?: string; also?: string[]; river?: string; guess?: true; from?: number; to?: number; label?: string }[];
  // name, x, y, kind, tier (1 shows furthest out), another name
  NAMES: [string, number, number, string, number, string?][];
  // name, kind, the river, road or range it follows, where along it (0 to 1), tier
  PATH_NAMES: [string, string, string, number, number][];
  // wetSouth and aridEast: where the dry south turns green again, south and east (the extended map's); milder: over a
  // span of longitudes (miles east, rising then falling), the taiga and the cold of `by` miles further south (the
  // earlier ages' map's)
  CLIMATE: {
    aridSouth: XY; wetSouth?: XY; aridEast?: XY; taiga: [number, number, number, number]; cold: XY; coldTrees: XY;
    milder?: { x: [number, number, number, number]; by: number };
  };
  PALL: [number, number, number, number];
  // The extended map only: the points its view first fits, and the 3D view's detail, finer for its larger world.
  OPEN?: XY[];
  // The earlier ages' map only: the box (north-west and south-east corners) a narrow screen first shows, the Misty
  // Mountains to Mordor otherwise.
  OPEN_NARROW?: [XY, XY];
  // The earlier ages' map only: the age it shows, which picks its places' models.
  AGE?: "first" | "second";
  // the terrain grid (N), the mesh (seg), the trees' spacing and size, and the coast's grid (coastN, 385 if left out)
  QUALITY?: {
    N: number; seg: number; treeGrid: number; treeScale: number; coastN: number;
    small: { N: number; seg: number; treeGrid: number; treeScale: number; coastN: number };
  };
  WARP: number;
  // Ours, not theirs: the journeys, leg by leg from stop to stop (a leg on a river names it, for their view to draw
  // it on the river as generated; `route`, a leg that goes the directions' way over the land, which the view finds on
  // its terrain), and the day of each stop (dayNumber; null where the sources give none).
  JOURNEYS: { id: string; name: string; who: string; legs: { pts: XY[]; river?: string; route?: true }[]; dates: (number | null)[]; days: boolean }[];
  // Ours: the events whose day the sources give and that happen at a place on this map, for the page's date control to
  // mark: their first and last day (dayNumber) and the places, by id.
  EVENTS: { id: string; name: string; kind: string; from: number; to: number; places: string[] }[];
};

// LotR Project's frame for Middle-earth: the box their drawing covers, the square their view lays the
// land out in, the latitudes where the land turns dry, wooded with pines or cold (miles north), the
// darkness over Mirkwood, and how far their coast may wander from its outline (a share of 10 miles).
const FRAME = {
  BOUNDS: { x0: -570.6, x1: 1354.4, y0: -1226.2, y1: 446.2 },
  CENTER: { x: 391.9, y: -390.0 },
  SIZE: 2064,
  CLIMATE: { aridSouth: [-750.4, -963.7], taiga: [88.2, 146.7, 191.3, 245.6], cold: [118.2, 311.1], coldTrees: [88.2, 209.4] },
  PALL: [531.3, 226.4, 225, 165],
  WARP: 0.35,
} satisfies Pick<World, "BOUNDS" | "CENTER" | "SIZE" | "CLIMATE" | "PALL" | "WARP">;

// The extended map's frame: the lands of Iron Crown Enterprises' map for Middle-earth Role Playing, east, south
// and north of LotR Project's frame (data/basemap/merp.json). The dry south turns green again in the far south,
// and the larger world is drawn at a finer grid, with sparser trees.
const EXTENDED_FRAME = {
  BOUNDS: { x0: -650, x1: 4250, y0: -3450, y1: 1250 },
  CENTER: { x: 1800, y: -1100 },
  SIZE: 5000,
  CLIMATE: { ...FRAME.CLIMATE, wetSouth: [-1950, -2350] as XY, aridEast: [1900, 2400] as XY },
  PALL: FRAME.PALL,
  WARP: FRAME.WARP,
  OPEN: [[-422.3, 55.4], [1600, 1150], [1500, -3350], [4100, -1000]] as XY[],
  // the coast's grid as fine as the terrain's, so narrow inlets keep their shape
  QUALITY: { N: 1153, seg: 960, treeGrid: 4, treeScale: 2.4, coastN: 1153, small: { N: 769, seg: 576, treeGrid: 5, treeScale: 3, coastN: 769 } },
} satisfies Pick<World, "BOUNDS" | "CENTER" | "SIZE" | "CLIMATE" | "PALL" | "WARP" | "OPEN" | "QUALITY">;

// The earlier ages' frame (/ages/first and /ages/second): LotR Project's carried west over Beleriand, Númenor and Aman
// (data/basemap/ages.json), so that Middle-earth's coast is still pushed out past its north, south and east edges. The
// darkness over Mirkwood came only in the Third Age, so the pall is put far off the map. Beleriand's north is green
// (Ard-galen, "the Green Region", was a plain of grass until the Dagor Bragollach burned it: The Silmarillion, ch. 18
// and its index; the map draws it burned, as Anfauglith, but Hithlum and Dorthonion keep the milder north), so between Aman's coast and the Blue Mountains the cold is read 340 miles further south; Aman's north
// (Araman, on the way to the cold of the Helcaraxë, ch. 9) and Middle-earth's keep it. Its north edge is carried 350
// miles past LotR Project's, so that Angband stands at its distance from Menegroth, 150 leagues (ch. 14).
const AGES_FRAME = {
  BOUNDS: { ...FRAME.BOUNDS, x0: -2200, y1: 800 },
  CENTER: { x: -422.8, y: -390.0 },
  SIZE: 3700,
  CLIMATE: { ...FRAME.CLIMATE, milder: { x: [-1200, -1080, -260, -180], by: 340 } },
  PALL: [0, 100000, 1, 1],
  WARP: FRAME.WARP,
  OPEN: [[-1800, 380], [-100, 380], [-1800, -700], [-100, -700]] as XY[],
  QUALITY: EXTENDED_FRAME.QUALITY,
} satisfies Pick<World, "BOUNDS" | "CENTER" | "SIZE" | "CLIMATE" | "PALL" | "WARP" | "OPEN" | "QUALITY">;
// In the First Age, Lindon's rivers and woods lie under Beleriand: the Lhûn and its two streams, the Forlond's river
// and two woods; Mordor is not yet Sauron's (he chose it about the year 1000 of the Second Age: Appendix B), so
// neither its burnt and broken plain nor the ash of Gorgoroth is drawn; nor are the wastes of the Second Age's last war:
// the Brown Lands, where war passed over the Entwives' gardens (The Two Towers, "Treebeard"), and the west of
// Dagorlad and the deadness of the Dead Marshes, after the battle of 3434 (Appendix B; "The Passage of the Marshes").
// (Entries and base map ids.)
const FIRST_AGE_GONE = new Set([
  ...["lune", "lune-w", "lune-e", "forlond", "forest-1", "forest-3"],
  ...["plain-of-mordor", "ash-1", "ash-2", "arid-6", "ash-3", "arid-7", "ash-4"],
]);
// In both earlier ages, none of the Third Age's wastes: Dol Guldur's (Sauron there from about 1050 of the Third Age)
// and Angmar's (the Witch-king's from about 1300: Appendix B), and the Withered Heath's, known only from The Hobbit.
const AGES_GONE = new Set(["ash-5", "ash-7", "ash-6"]);
// The earlier ages' map keeps only the names of seas, lakes, ranges, rivers and peaks of ours, none of the realms, lands,
// roads and hills that the Third Age named, and in the First Age none west of the Blue Mountains (Lindon's, the Gulf of
// Lhûn's and the sea's off them); its own names it keeps whole.
const AGES_NAMES = new Set(["sea", "water", "range", "river", "peak"]);
// and none of those known only from the Third Age (Forochel: Appendix A, I iii)
const AGES_UNNAMED = new Set(["Ice Bay of Forochel"]);
const FIRST_AGE_WEST = -260;

// How their view draws the features and places that became entries, from their data: a river's width
// (miles), what it flows into and leaves, how much it winds; a place's size. Their Hoarwell is our
// Hoarwell above Tharbad and the Greyflood below.
const ENTRY_RIVERS: Record<string, Omit<River, "id" | "pts">> = {
  lune: { w: 1.6, into: "sea" },
  brandywine: { w: 2.2, into: "sea", from: "lake-evendim", meander: 0.25 },
  hoarwell: { w: 2.6, into: "greyflood" },
  greyflood: { w: 2.6, into: "sea" },
  loudwater: { w: 1.4, into: "hoarwell" },
  glanduin: { w: 1.2, into: "hoarwell" },
};
// In the order their names give way to each other's: the first entries, then the base map's cities and towns as its
// file had them, then its sites the same way.
const ENTRY_PLACES: Record<string, string> = {
  bree: "town",
  "grey-havens": "city",
  hobbiton: "city",
  rivendell: "city",
  "tower-hills": "site",
  weathertop: "town",
  annuminas: "town",
  fornost: "town",
  tharbad: "town",
  "carn-dum": "town",
  "mount-gundabad": "town",
  moria: "city",
  "caras-galadhon": "town",
  "dol-guldur": "city",
  "elvenkings-halls": "town",
  erebor: "city",
  dale: "town",
  "lake-town": "town",
  isengard: "city",
  "helms-deep": "city",
  edoras: "city",
  "minas-tirith": "city",
  osgiliath: "town",
  "minas-morgul": "city",
  "barad-dur": "city",
  "mount-doom": "city",
  "black-gate": "city",
  argonath: "town",
  pelargir: "town",
  "dol-amroth": "city",
  umbar: "city",
  "michel-delving": "site",
  "last-bridge": "site",
  "sarn-ford": "site",
  "lond-daer": "site",
  "high-pass": "site",
  caradhras: "site",
  "dimrill-dale": "site",
  "beorns-hall": "site",
  carrock: "site",
  "old-ford": "site",
  "front-gate": "site",
  "fords-of-isen": "site",
  dunharrow: "site",
  "cirith-ungol": "site",
  "falls-of-rauros": "site",
  "amon-hen": "site",
  "cair-andros": "site",
  "henneth-annun": "site",
  edhellond: "site",
  linhir: "site",
  erech: "site",
  ethring: "site",
  calembel: "site",
  "crossings-of-erui": "site",
  "crossings-of-poros": "site",
  isenmouthe: "site",
  "harlond-lindon": "site",
  "west-gate": "site",
  "ford-of-bruinen": "site",
  framsburg: "site",
  "eagles-eyrie": "site",
  "ost-in-edhil": "site",
  "goblin-gate": "site",
  "goblin-town": "site",
  "stair-falls": "site",
  "redhorn-gate": "site",
  "durins-stone": "site",
  "tol-brandir": "site",
  "parth-galen": "site",
  "amon-lhaw": "site",
  "hand-of-saruman": "site",
  "dol-baran": "site",
  "glittering-caves": "site",
  "paths-of-the-dead": "site",
  "shelobs-lair": "site",
  "field-of-cormallen": "site",
  ravenhill: "site",
  "sarn-gebir": "site",
  "cross-roads": "site",
  "causeway-forts": "site",
  durthang: "site",
  tuckborough: "site",
  bywater: "site",
  "brandy-hall": "site",
  bucklebury: "site",
  "brandywine-bridge": "site",
  frogmorton: "site",
  stock: "site",
  waymeet: "site",
  "three-farthing-stone": "site",
  crickhollow: "site",
  woodhall: "site",
  scary: "site",
  whitfurrows: "site",
  overhill: "site",
  deephallow: "site",
  haysend: "site",
  willowbottom: "site",
  brockenborings: "site",
  needlehole: "site",
  nobottle: "site",
  tookbank: "site",
  pincup: "site",
  rushy: "site",
  budgeford: "site",
  "bucklebury-ferry": "site",
  "amon-din": "site",
  eilenach: "site",
  nardol: "site",
  erelas: "site",
  "min-rimmon": "site",
  calenhad: "site",
  halifirien: "site",
  entwade: "site",
  "tarlangs-neck": "site",
};
// Places that are entries standing on a river: the map sets them on it as it draws it.
const ENTRY_ON_RIVER: Record<string, string> = {
  tharbad: "greyflood",
  osgiliath: "anduin",
  argonath: "anduin",
  "last-bridge": "hoarwell",
  "cair-andros": "anduin",
  "brandywine-bridge": "brandywine",
};
// Places that are entries whose map names have no second line, though they have other names (on their cards and
// pages, and found by the search bar): an old name (Minas Anor, Minas Ithil) or a plain translation of theirs, or
// another people's name.
const ENTRY_NO_ALT = new Set([
  "minas-tirith", "minas-morgul", "barad-dur", "argonath", "brandywine-bridge", "halifirien", "henneth-annun", "tol-brandir",
  "amon-hen", "amon-lhaw", "caradhras", "dimrill-dale", "west-gate", "lond-daer", "fornost", "isenmouthe",
]);
// Places that are entries whose names try another side of their marker first, where markers stand close together
// (base map places say so with their own `label`).
const ENTRY_LABELS: Record<string, string> = {
  underharrow: "right",
  dunharrow: "below",
};
// Lakes that are entries: the middle their shore is measured from, and its size across (miles).
const ENTRY_LAKES: Record<string, [number, number, number, number]> = {
  "lake-evendim": [-7.1, 98.8, 17.3, 17],
};
// Names of areas that are entries: their kind and tier in their view.
const ENTRY_NAMES: Record<string, { kind: string; tier: number }> = {
  "the-shire": { kind: "land", tier: 1 },
  "lake-evendim": { kind: "water", tier: 2 },
};

// Their coast runs on beyond the frame, where ours stops; it is pushed out by this much, so the frame's
// edges don't become shores (their view fades the land out toward the frame instead).
const BEYOND = 400;

// With `extra`, the extended map: the base map's features and extra's together, in the larger frame, extra's land
// joined to ours. With `age` as well, the earlier ages' map: extra's features of that age (those with no `age` stand
// in both), and of ours only the lie of the land, with no roads or borders, and only extra's places and journeys.
export function buildWorld(data: Dataset, basemap: BaseMap, date: ArdaDate, extra?: BaseMap, age?: "first" | "second"): World {
  const frame = age ? AGES_FRAME : extra ? EXTENDED_FRAME : FRAME;
  const gone = (id: unknown) => (age === "first" && FIRST_AGE_GONE.has(String(id))) || (!!age && AGES_GONE.has(String(id)));
  const kept = (f: BaseMapFeature) => (!age || !f.properties["age"] || f.properties["age"] === age) && !gone(f.properties["id"]);
  const features = (extra ? [...basemap.features, ...extra.features] : basemap.features).filter(kept);
  const inForce = (versions: Version[]) => versions.find((v) => isWithin(date, v.period))?.geometry;
  const entries = (kind: string) =>
    data.features.flatMap((f) => {
      const geometry = f.kind === kind && !gone(f.id) ? inForce(f.versions) : undefined;
      return geometry ? [{ id: f.id, name: f.name, geometry }] : [];
    });
  const base = (kind: string) => features.filter((f) => f.properties.kind === kind);
  const str = (f: BaseMapFeature, key: string) => (typeof f.properties[key] === "string" ? (f.properties[key] as string) : undefined);
  const num = (f: BaseMapFeature, key: string) => (typeof f.properties[key] === "number" ? (f.properties[key] as number) : undefined);
  const id = (f: BaseMapFeature) => str(f, "id") ?? "";
  const point = (f: BaseMapFeature): XY => (f.geometry.type === "Point" ? f.geometry.coordinates : [0, 0]);

  // ---- land ----
  const land = entries("land").flatMap(({ geometry }) => polygons(geometry).map((p) => open(p[0] ?? [])));
  land.sort((a, b) => area(b) - area(a));
  // (our land is cut at LotR Project's frame, so on the earlier ages' map, whose frame runs further north, its north
  //    edge is pushed out past that frame's)
  const B = age ? { ...frame.BOUNDS, y1: FRAME.BOUNDS.y1 } : frame.BOUNDS, north = BEYOND + frame.BOUNDS.y1 - B.y1;
  const COAST = (land[0] ?? []).map(([x, y]): XY => [
    x <= B.x0 + 0.05 ? x - BEYOND : x >= B.x1 - 0.05 ? x + BEYOND : x,
    y <= B.y0 + 0.05 ? y - BEYOND : y >= B.y1 - 0.05 ? y + north : y,
  ]);

  // ---- relief ----
  const RANGES: World["RANGES"] = {};
  const HILLS: World["HILLS"] = [];
  let EREBOR: World["EREBOR"], DOOM: World["DOOM"];
  for (const f of base("height")) {
    const [x, y] = point(f), h = num(f, "h") ?? 0, rough = num(f, "rough") ?? 1;
    const range = str(f, "range"), lone = str(f, "lone");
    if (range) (RANGES[range] ??= { rough, pts: [] }).pts.push([x, y, num(f, "w") ?? 10, h]);
    else if (lone === "doom") DOOM = [x, y, num(f, "r") ?? 10, h];
    else if (lone) EREBOR = [x, y, num(f, "r") ?? 10, h];
    else HILLS.push([x, y, num(f, "rx") ?? 10, num(f, "ry") ?? 10, h, rough]);
  }
  const PEAKS = base("peak").map((f): World["PEAKS"][number] => [...point(f), num(f, "r") ?? 5, num(f, "h") ?? 4]);
  const VALES = base("vale").map((f) => lines(f.geometry)[0]?.map(([x, y]): [number, number, number] => [x, y, num(f, "w") ?? 10]) ?? []);

  // ---- water ----
  const RIVERS: River[] = [
    ...entries("river").map(({ id, geometry }) => ({ id, ...(ENTRY_RIVERS[id] ?? { w: 1, into: "sea" }), pts: lines(geometry)[0] ?? [] })),
    ...base("river").map((f) => {
      const r: River = { id: id(f), w: num(f, "w") ?? 1, into: str(f, "into") ?? "sea", pts: lines(f.geometry)[0] ?? [] };
      const from = str(f, "from"), meander = num(f, "meander"), valley = num(f, "valley");
      if (from) r.from = from;
      if (meander !== undefined) r.meander = meander;
      if (valley !== undefined) r.valley = valley;
      return r;
    }),
  ];
  // A lake with a middle point keeps its shore, measured from that point; one without is an ellipse, to
  // which their view gives a wavering shore.
  const LAKES: World["LAKES"] = {};
  for (const { id, geometry } of entries("lake")) {
    const ring = open(polygons(geometry)[0]?.[0] ?? []), [x, y, rx, ry] = ENTRY_LAKES[id] ?? box(ring);
    LAKES[id] = [x, y, rx, ry, 0, ring];
  }
  for (const f of base("lake")) {
    const ring = open(polygons(f.geometry)[0]?.[0] ?? []), [cx, cy] = box(ring);
    const x = num(f, "x"), y = num(f, "y"), rx = num(f, "rx") ?? 10, ry = num(f, "ry") ?? 10;
    LAKES[id(f)] = x !== undefined && y !== undefined ? [x, y, rx, ry, 0, ring] : [cx, cy, rx, ry, num(f, "turn") ?? 0];
  }

  // ---- ground ----
  const FORESTS = base("forest").map((f) => ({ poly: open(polygons(f.geometry)[0]?.[0] ?? []), d: num(f, "d") ?? 0.8, kind: str(f, "forest") ?? "broad" }));
  const ellipse = (f: BaseMapFeature) => box(open(polygons(f.geometry)[0]?.[0] ?? []));
  const terrain = (kind: string) => base("terrain").filter((f) => str(f, "terrain") === kind);
  const ARID = terrain("arid").map((f): World["ARID"][number] => [...ellipse(f), num(f, "strength") ?? 0.5]);
  const ASH = terrain("ash").map((f): World["ASH"][number] => [...ellipse(f), num(f, "strength") ?? 0.5]);
  const plain = terrain("plain")[0];
  const MARSH = base("marsh").map(ellipse);

  // ---- lines ----
  const lineOf = (f: BaseMapFeature): Line => ({ id: id(f), pts: lines(f.geometry)[0] ?? [] });
  const ROADS: Line[] = [
    ...entries("road").map(({ id, geometry }) => ({ id, pts: lines(geometry)[0] ?? [] })),
    ...base("road").map((f) => (num(f, "minor") ? { ...lineOf(f), minor: true as const } : lineOf(f))),
  ];
  // Region borders are drawn like the Shire's farthing lines.
  const regionBorders = data.regions.flatMap((r) => {
    const geometry = inForce(r.versions);
    return geometry ? polygons(geometry).map((p, i) => ({ id: i ? `${r.id}-${i + 1}` : r.id, pts: p[0] ?? [] })) : [];
  });

  // ---- names ----
  // Where two names of one size would overlap, their view shows the one that comes first. So the entries with a
  // size of their own come first (in ENTRY_PLACES's order), then the base map's places, then the minor places added
  // from the texts, and last the guessed ones.
  const rank = (p: World["PLACES"][number]) => (p.guess ? 2 : 1);
  const order = Object.keys(ENTRY_PLACES);
  const first = data.places.filter((p) => p.id in ENTRY_PLACES).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const added = data.places.filter((p) => !(p.id in ENTRY_PLACES));
  const fromEntries = (places: typeof data.places) =>
    places.map((p): World["PLACES"][number] => {
      const place: World["PLACES"][number] = { name: p.name, x: p.position.x, y: p.position.y, size: ENTRY_PLACES[p.id] ?? "site", id: p.id };
      const alt = !ENTRY_NO_ALT.has(p.id) && p.names?.[0]?.name, river = ENTRY_ON_RIVER[p.id];
      if (alt) place.alt = alt;
      const also = [...new Set((p.names ?? []).map((n) => n.name))].filter((n) => n !== alt && n !== p.name);
      if (also.length) place.also = also;
      if (river) place.river = river;
      if (p.position.confidence === "guess") place.guess = true;
      const label = ENTRY_LABELS[p.id];
      if (label) place.label = label;
      if (p.existed?.from) place.from = dayNumber(p.existed.from);
      if (p.existed?.to) place.to = dayNumber(p.existed.to);
      return place;
    });
  const fromBase = (f: BaseMapFeature): World["PLACES"][number] => {
    const [x, y] = point(f), place: World["PLACES"][number] = { name: str(f, "name") ?? "", x, y, size: str(f, "size") ?? "site" };
    const alt = str(f, "alt"), river = str(f, "river"), label = str(f, "label");
    if (alt) place.alt = alt;
    if (river) place.river = river;
    if (label) place.label = label;
    if (str(f, "confidence") === "guess") place.guess = true;
    return place;
  };
  const PLACES: World["PLACES"] = [
    ...fromEntries(first),
    ...base("place").map(fromBase),
    ...fromEntries(added).sort((a, b) => rank(a) - rank(b)),
  ];
  const NAMES: World["NAMES"] = [];
  const PATH_NAMES: World["PATH_NAMES"] = [];
  // The extended map's own names may stand in for one of the base map's (`replaces`: its name), drawn elsewhere.
  // On the earlier ages' map, extra's names are the age's own (OWN_NAMES, OWN_PATH_NAMES), kept whole.
  const OWN_NAMES: World["NAMES"] = [];
  const OWN_PATH_NAMES: World["PATH_NAMES"] = [];
  const fromExtra = new Set(age ? extra?.features : []);
  const replaced = new Set(base("name").map((f) => str(f, "replaces")));
  for (const f of base("name")) {
    const name = str(f, "name") ?? "", kind = str(f, "class") ?? "land", tier = num(f, "tier") ?? 4, path = str(f, "path"), alt = str(f, "alt");
    if (replaced.has(name) && !str(f, "replaces")) continue;
    const own = fromExtra.has(f);
    if (path) (own ? OWN_PATH_NAMES : PATH_NAMES).push([name, kind, path, num(f, "t") ?? 0.5, tier]);
    else (own ? OWN_NAMES : NAMES).push(alt ? [name, ...point(f), kind, tier, alt] : [name, ...point(f), kind, tier]);
  }
  for (const e of [...data.regions, ...data.features]) {
    const look = ENTRY_NAMES[e.id], geometry = look && inForce(e.versions), at = geometry && labelPoint(geometry);
    if (look && at) NAMES.push([e.name, at[0], at[1], look.kind, look.tier]);
  }

  // The journeys: the entries' on the main and extended maps; on the earlier ages' map its own (extra's), a line for each
  // through its stops, which may bend between them, and a point for each stop (scripts/ages/journeys.mjs: `n`, the stop's
  // place in the order; `year`, its date in that age; `route: "land"`, the leg to it goes the directions' way over the
  // land). `days`: whether its dates give the day, and not only the year.
  const positions = new Map(data.places.map((p) => [p.id, [p.position.x, p.position.y] as XY]));
  type Stop = { pt: XY; along?: string | undefined; route?: boolean; date?: ArdaDate | undefined };
  const trips: { id: string; name: string; who: string; line?: XY[]; stops: Stop[] }[] = age
    ? base("journey").map((j) => ({
        id: id(j),
        name: str(j, "name") ?? "",
        who: str(j, "travellers") ?? "",
        line: j.geometry.type === "LineString" ? j.geometry.coordinates : [],
        stops: base("stop")
          .filter((s) => str(s, "journey") === id(j))
          .sort((a, b) => (num(a, "n") ?? 0) - (num(b, "n") ?? 0))
          .map((s) => {
            const year = num(s, "year");
            return { pt: point(s), along: str(s, "along"), route: str(s, "route") === "land", date: year === undefined ? undefined : { age, year } };
          }),
      }))
    : data.journeys.map((j) => ({
        id: j.id,
        name: j.name,
        who: j.travellers.join(", "),
        // The validator guarantees every stop has a known place or an `at` position.
        stops: j.stops.map((s) => ({ pt: (s.at ? [s.at.x, s.at.y] : positions.get(s.place ?? "")) as XY, along: s.along, date: s.date })),
      }));
  const JOURNEYS = trips.map((j) => {
    // where each stop is on the line, if it has one (its points in their order; -1 for none)
    const way = j.line ?? [];
    let at = 0;
    const on = j.stops.map((s) => (at = way.findIndex((p, k) => k >= at && p[0] === s.pt[0] && p[1] === s.pt[1])));
    const legs = j.stops.slice(1).map((s, i) => {
      const a = (j.stops[i] as Stop).pt, b = s.pt, p = on[i] ?? -1, q = on[i + 1] ?? -1;
      if (s.route) return { pts: [a, b], route: true as const };
      if (!s.along) return { pts: p >= 0 && q > p ? way.slice(p, q + 1) : [a, b] };
      const river = RIVERS.find((r) => r.id === s.along), line = river ?? ROADS.find((r) => r.id === s.along);
      if (!line) throw new Error(`journey "${j.id}", stop ${i + 2}: no river or road "${s.along}" on the map`);
      return river ? { pts: follow(line.pts, a, b), river: river.id } : { pts: follow(line.pts, a, b) };
    });
    const dates = j.stops.map((s) => (s.date ? dayNumber(s.date) : null));
    return { id: j.id, name: j.name, who: j.who, legs, dates, days: j.stops.some((s) => s.date?.month !== undefined) };
  });

  const world: World = {
    ...frame,
    COAST,
    ISLANDS: [...land.slice(1), ...base("land").map((f) => open(polygons(f.geometry)[0]?.[0] ?? []))],
    RANGES,
    HILLS,
    PEAKS,
    VALES,
    RIVERS: inOrder(RIVERS),
    ROADS,
    BORDERS: [...base("border").map(lineOf), ...regionBorders],
    HEDGES: base("hedge").map(lineOf),
    WALLS: base("wall").map(lineOf),
    LAKES,
    FORESTS,
    ARID,
    ASH,
    MARSH,
    PLACES,
    NAMES,
    PATH_NAMES,
    JOURNEYS,
    EVENTS: [],
  };
  if (age) {
    // of the places, only the age's own (extra's), none of the Third Age's
    const own = (extra?.features ?? []).filter((f) => f.properties.kind === "place" && kept(f)).map(fromBase);
    Object.assign(world, { PLACES: own, ROADS: [], BORDERS: [], HEDGES: [], WALLS: [] });
    world.NAMES = [...NAMES.filter(([name, x, , kind]) => AGES_NAMES.has(kind) && !AGES_UNNAMED.has(name) && !(age === "first" && x < FIRST_AGE_WEST)), ...OWN_NAMES];
    world.PATH_NAMES = [...PATH_NAMES.filter(([, kind, path]) => AGES_NAMES.has(kind) && !gone(path)), ...OWN_PATH_NAMES];
    // a narrow screen opens on the age's own land: Beleriand, or Númenor and Tol Eressëa
    world.OPEN_NARROW = age === "first" ? [[-1020, 320], [-280, -270]] : [[-1470, -200], [-640, -700]];
    world.AGE = age;
  }
  const here = new Set(world.PLACES.map((p) => p.id));
  world.EVENTS = data.events
    .filter((e) => e.date.month !== undefined && e.date.day !== undefined && e.places.some((id) => here.has(id)))
    .map((e) => ({ id: e.id, name: e.name, kind: e.kind, from: dayNumber(e.date), to: dayNumber(e.end ?? e.date), places: e.places.filter((id) => here.has(id)) }));
  if (EREBOR) world.EREBOR = EREBOR;
  if (DOOM) world.DOOM = DOOM;
  if (DOOM && age === "first") world.DOOM_QUIET = true;
  if (plain) world.MORDOR = open(polygons(plain.geometry)[0]?.[0] ?? []);
  return world;
}

// Their view cuts a river's valley into the river it flows into, or out of the one it leaves, so those
// come first.
export function inOrder(rivers: River[]): River[] {
  const byId = new Map(rivers.map((r) => [r.id, r]));
  const done = new Set<string>(), busy = new Set<string>(), result: River[] = [];
  const visit = (r: River) => {
    if (done.has(r.id) || busy.has(r.id)) return;
    busy.add(r.id);
    for (const dep of [r.into, r.from]) {
      const parent = dep === undefined ? undefined : byId.get(dep);
      if (parent) visit(parent);
    }
    busy.delete(r.id);
    done.add(r.id);
    result.push(r);
  };
  rivers.forEach(visit);
  return result;
}

function polygons(g: Geometry | BaseMapFeature["geometry"]): XY[][][] {
  return g.type === "Polygon" ? [g.coordinates as XY[][]] : g.type === "MultiPolygon" ? (g.coordinates as XY[][][]) : [];
}

// A leg that follows a line from a to b: from a to the point of the line nearest it, along the line to the point
// nearest b, and on to b.
export function follow(line: XY[], a: XY, b: XY): XY[] {
  const p = nearestOn(line, a), q = nearestOn(line, b), forward = p.at <= q.at, [lo, hi] = forward ? [p, q] : [q, p];
  const stretch = [lo.pt, ...line.slice(Math.floor(lo.at) + 1, Math.ceil(hi.at)), hi.pt];
  const pts = [a, ...(forward ? stretch : stretch.reverse()), b];
  return pts.filter((pt, i) => i === 0 || Math.hypot(pt[0] - (pts[i - 1] as XY)[0], pt[1] - (pts[i - 1] as XY)[1]) > 1e-6);
}

// The point of a line nearest another, and where it is along the line: the segment it is on, plus how far along it.
function nearestOn(line: XY[], [x, y]: XY): { pt: XY; at: number } {
  let best = { pt: line[0] as XY, at: 0 }, bestD = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i] as XY, [bx, by] = line[i + 1] as XY, dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len)) : 0, px = ax + dx * t, py = ay + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < bestD) [best, bestD] = [{ pt: [px, py], at: i + t }, d];
  }
  return best;
}

function lines(g: Geometry | BaseMapFeature["geometry"]): XY[][] {
  return g.type === "LineString" ? [g.coordinates as XY[]] : g.type === "MultiLineString" ? (g.coordinates as XY[][]) : [];
}

// A ring without its closing point, which their code doesn't repeat.
function open(ring: XY[]): XY[] {
  const first = ring[0], last = ring[ring.length - 1];
  return first && last && ring.length > 1 && first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring;
}

// Middle and half sizes of the box around a ring: an ellipse's centre and radii, for the shapes their data
// gives as ellipses (marshes, dry lands, ash), which the base map keeps as outlines.
function box(ring: XY[]): [number, number, number, number] {
  const xs = ring.map(([x]) => x), ys = ring.map(([, y]) => y);
  const [w, e, s, n] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const r = (v: number) => Math.round(v * 10) / 10;
  return [r((w + e) / 2), r((s + n) / 2), r((e - w) / 2), r((n - s) / 2)];
}

function area(ring: XY[]): number {
  let sum = 0;
  ring.forEach(([x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length] ?? [x1, y1];
    sum += x1 * y2 - x2 * y1;
  });
  return Math.abs(sum / 2);
}
