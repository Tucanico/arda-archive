import { z } from "zod";

// In order. The Years of the Lamps and of the Trees are counted in Valian Years, which Tolkien's
// drafts convert to solar years in different ways, so dates are only ever compared age first.
export const AGES = ["lamps", "trees", "first", "second", "third", "fourth"] as const;
export type Age = (typeof AGES)[number];

export const LANGUAGES = [
  "english",
  "westron",
  "quenya",
  "sindarin",
  "telerin",
  "nandorin",
  "khuzdul",
  "adunaic",
  "black-speech",
  "other",
] as const;

export const PLACE_TYPES = [
  "settlement",
  "city",
  "fortress",
  "tower",
  "dwelling",
  "inn",
  "bridge",
  "ford",
  "pass",
  "peak",
  "hill",
  "island",
  "haven",
  "cave",
  "gate",
  "landmark",
] as const;

export const FEATURE_KINDS = [
  "land",
  "river",
  "lake",
  "mountains",
  "hills",
  "forest",
  "marsh",
  "desert",
  "road",
  "wall",
] as const;
export type FeatureKind = (typeof FEATURE_KINDS)[number];

export const REGION_KINDS = ["realm", "land"] as const;
export const EVENT_KINDS = ["battle", "founding", "destruction", "gathering", "other"] as const;
// What a person is: wizards apart from the other Maiar (Sauron, the Balrog), as the books name them.
export const PERSON_KINDS = ["hobbit", "man", "elf", "dwarf", "wizard", "maia", "ent", "dragon"] as const;
// From surest to least sure. `guess`: the sources only say which land or area it is in.
export const CONFIDENCE = ["stated", "inferred", "conjecture", "guess"] as const;

// Ids are file names and will be URLs, so they stay plain ASCII.
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use lowercase letters, digits and hyphens");
const text = z.string().trim().min(1);

export const dateSchema = z
  .strictObject({
    age: z.enum(AGES),
    year: z.int().min(1),
    // Shire calendar months as the Tale of Years gives them; every Shire month has 30 days.
    month: z.int().min(1).max(12).optional(),
    day: z.int().min(1).max(30).optional(),
    approx: z.boolean().optional(),
  })
  .refine((d) => d.day === undefined || d.month !== undefined, "a day needs a month");
export type ArdaDate = z.infer<typeof dateSchema>;

// A missing end means unknown, or beyond what the archive covers.
export const spanSchema = z.strictObject({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});
export type Span = z.infer<typeof spanSchema>;

const confidence = z.enum(CONFIDENCE);

const citationSchema = z.strictObject({
  work: id,
  ref: text,
  note: text.optional(),
});

const nameSchema = z.strictObject({
  name: text,
  lang: z.enum(LANGUAGES),
  meaning: text.optional(),
  period: spanSchema.optional(),
});

const coord = z.tuple([z.number(), z.number()]);
const ring = z.array(coord).min(4, "a ring needs at least 4 points (the last repeats the first)");

export const geometrySchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("LineString"), coordinates: z.array(coord).min(2) }),
  z.strictObject({
    type: z.literal("MultiLineString"),
    coordinates: z.array(z.array(coord).min(2)).min(1),
  }),
  z.strictObject({ type: z.literal("Polygon"), coordinates: z.array(ring).min(1) }),
  z.strictObject({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(ring).min(1)).min(1) }),
]);
export type Geometry = z.infer<typeof geometrySchema>;

const versionSchema = z.strictObject({
  period: spanSchema.optional(),
  geometry: geometrySchema,
  confidence,
  note: text.optional(),
});
export type Version = z.infer<typeof versionSchema>;

const base = {
  id,
  name: text,
  names: z.array(nameSchema).optional(),
  summary: text,
  sources: z.array(citationSchema).min(1, "every entry needs at least one source"),
};

const position = z.strictObject({
  x: z.number(),
  y: z.number(),
  confidence,
  note: text.optional(),
});

export const placeSchema = z.strictObject({
  ...base,
  type: z.enum(PLACE_TYPES),
  position,
  existed: spanSchema.optional(),
});

export const featureSchema = z.strictObject({
  ...base,
  kind: z.enum(FEATURE_KINDS),
  versions: z.array(versionSchema).min(1),
});

export const regionSchema = z.strictObject({
  ...base,
  kind: z.enum(REGION_KINDS),
  versions: z.array(versionSchema).min(1),
});

export const eventSchema = z.strictObject({
  ...base,
  kind: z.enum(EVENT_KINDS),
  date: dateSchema,
  end: dateSchema.optional(),
  // where events share a date (two known only by the same year), the order the sources tell them in: 1 first
  order: z.number().int().positive().optional(),
  places: z.array(id),
  // who took part, of those with an entry in people/
  people: z.array(id).optional(),
});

const stopSchema = z
  .strictObject({
    place: id.optional(),
    at: z.strictObject({ x: z.number(), y: z.number() }).optional(),
    // the river or road the leg from the stop before follows (an id of the base map's, or of a feature entry)
    along: id.optional(),
    date: dateSchema.optional(),
    note: text.optional(),
  })
  .refine((s) => (s.place === undefined) !== (s.at === undefined), "a stop needs a place or an 'at' position, not both");

export const journeySchema = z.strictObject({
  ...base,
  travellers: z.array(text).min(1),
  // of the travellers, those with an entry in people/
  people: z.array(id).optional(),
  stops: z.array(stopSchema).min(2),
});

// A person: what they are, and the years they were born and died, where the sources give them.
export const personSchema = z.strictObject({
  ...base,
  kind: z.enum(PERSON_KINDS),
  born: dateSchema.optional(),
  died: dateSchema.optional(),
});

export const workSchema = z.strictObject({
  id,
  title: text,
  author: text,
  editor: text.optional(),
  published: z.int(),
});

export type Place = z.infer<typeof placeSchema>;
export type Feature = z.infer<typeof featureSchema>;
export type Region = z.infer<typeof regionSchema>;
export type ArdaEvent = z.infer<typeof eventSchema>;
export type Journey = z.infer<typeof journeySchema>;
export type Person = z.infer<typeof personSchema>;
export type Work = z.infer<typeof workSchema>;

export type Dataset = {
  works: Work[];
  places: Place[];
  features: Feature[];
  regions: Region[];
  events: ArdaEvent[];
  journeys: Journey[];
  people: Person[];
};

export type Issue = { where: string; message: string };
