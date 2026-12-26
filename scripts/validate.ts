import path from "node:path";
import { checkDataset } from "../src/check.ts";
import { loadDataset } from "../src/load.ts";
import { buildWorld } from "../src/world.ts";
import { AGES_DATE, loadBaseMap, MAP_DATE } from "../site/lib/dataset.ts";

const dir = path.resolve(import.meta.dirname, "../data");
const { data, issues } = await loadDataset(dir);
issues.push(...checkDataset(data));
// The map's worlds too: building one stops on a journey leg along a river or road the map doesn't have.
if (issues.length === 0) {
  try {
    for (const extra of [undefined, await loadBaseMap("merp")]) buildWorld(data, await loadBaseMap(), MAP_DATE, extra);
    for (const age of ["first", "second"] as const) buildWorld(data, await loadBaseMap(), AGES_DATE, await loadBaseMap("ages"), age);
  } catch (error) {
    issues.push({ where: "basemap", message: error instanceof Error ? error.message : String(error) });
  }
}

if (issues.length > 0) {
  for (const issue of issues) console.error(`data/${issue.where}: ${issue.message}`);
  console.error(`\n${issues.length} problem${issues.length === 1 ? "" : "s"} found.`);
  process.exit(1);
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
console.log(
  `data/ is valid: ${count(data.works.length, "work")}, ${count(data.places.length, "place")}, ` +
    `${count(data.features.length, "feature")}, ${count(data.regions.length, "region")}, ` +
    `${count(data.events.length, "event")}, ${count(data.journeys.length, "journey")}, ${data.people.length} ${data.people.length === 1 ? "person" : "people"}.`,
);
