import path from "node:path";
import { checkDataset } from "../../src/check.ts";
import { loadDataset } from "../../src/load.ts";
import type { Dataset } from "../../src/schema.ts";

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
