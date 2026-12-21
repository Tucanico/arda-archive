import path from "node:path";
import { checkDataset } from "../src/check.ts";
import { loadDataset } from "../src/load.ts";

const dir = path.resolve(import.meta.dirname, "../data");
const { data, issues } = await loadDataset(dir);
issues.push(...checkDataset(data));

if (issues.length > 0) {
  for (const issue of issues) console.error(`data/${issue.where}: ${issue.message}`);
  console.error(`\n${issues.length} problem${issues.length === 1 ? "" : "s"} found.`);
  process.exit(1);
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
console.log(
  `data/ is valid: ${count(data.works.length, "work")}, ${count(data.places.length, "place")}, ` +
    `${count(data.features.length, "feature")}, ${count(data.regions.length, "region")}, ` +
    `${count(data.events.length, "event")}, ${count(data.journeys.length, "journey")}.`,
);
