import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { checkDataset } from "../../src/check.ts";
import { baseMapToDegrees, buildMapData, type BaseMap } from "../../src/geo.ts";
import { loadDataset } from "../../src/load.ts";
import { Relief } from "../../src/relief.ts";
import { geometrySchema, type ArdaDate, type Dataset } from "../../src/schema.ts";

// Until the map gets a timeline, it shows the world at the War of the Ring.
export const MAP_DATE: ArdaDate = { age: "third", year: 3018 };

// Read on every request in dev, so an edit in data/ shows on the next reload. The build stops on any
// problem the validator would report, so a broken entry is never published.
export async function loadData(): Promise<Dataset> {
  // From the project root: once Astro bundles this file, its own location says nothing about data/.
  const { data, issues } = await loadDataset(path.join(process.cwd(), "data"));
  issues.push(...checkDataset(data));
  if (issues.length > 0) {
    const list = issues.map((i) => `data/${i.where}: ${i.message}`).join("\n");
    throw new Error(`data/ has problems (npm run validate lists them):\n${list}`);
  }
  return data;
}

const baseMapSchema = z.strictObject({
  type: z.literal("FeatureCollection"),
  source: z.string(),
  features: z.array(
    z.strictObject({
      type: z.literal("Feature"),
      properties: z.record(z.string(), z.union([z.string(), z.number()])),
      // Points are names and places.
      geometry: z.union([geometrySchema, z.strictObject({ type: z.literal("Point"), coordinates: z.tuple([z.number(), z.number()]) })]),
    }),
  ),
});

// The geography copied from LotR Project's map, with their permission (see data/basemap/README.md).
// It isn't made of entries, so the validator doesn't read it; the build stops here if it is malformed.
export async function loadBaseMap(): Promise<BaseMap> {
  const file = path.join(process.cwd(), "data", "basemap", "lotrproject.json");
  return baseMapSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

// The relief takes a couple of seconds to make, so it is made again only when what it is made from
// changes, not for each of its tiles.
let relief: { from: string; relief: Relief } | undefined;

export async function loadRelief(): Promise<Relief> {
  const [data, basemap] = await Promise.all([loadData(), loadBaseMap()]);
  const collections = [buildMapData(data, MAP_DATE).features, baseMapToDegrees(basemap)];
  const from = JSON.stringify(collections);
  if (relief?.from !== from) relief = { from, relief: new Relief(collections) };
  return relief.relief;
}
