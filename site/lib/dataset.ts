import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { checkDataset } from "../../src/check.ts";
import type { BaseMap } from "../../src/geo.ts";
import { loadDataset } from "../../src/load.ts";
import { geometrySchema, type ArdaDate, type Dataset } from "../../src/schema.ts";

// The map's geography (the versions of features and regions) is that of the War of the Ring; its date
// control moves only the journeys and the places.
export const MAP_DATE: ArdaDate = { age: "third", year: 3018 };
// The earlier ages' map takes Middle-earth east of the Blue Mountains as the entries have it at the start of the Second
// Age, in both ages: no entry has a shape for the First Age yet.
export const AGES_DATE: ArdaDate = { age: "second", year: 1 };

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

// The geography copied from LotR Project's map, with their permission; for the extended map the lands traced from
// Iron Crown Enterprises' and for the earlier ages' map those traced from Christopher Tolkien's (see
// data/basemap/README.md). It isn't made of entries, so the validator doesn't
// read it; the build stops here if it is malformed.
export async function loadBaseMap(name: "lotrproject" | "merp" | "ages" = "lotrproject"): Promise<BaseMap> {
  const file = path.join(process.cwd(), "data", "basemap", `${name}.json`);
  return baseMapSchema.parse(JSON.parse(await readFile(file, "utf8")));
}
