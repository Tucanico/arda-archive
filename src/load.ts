import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  eventSchema,
  featureSchema,
  journeySchema,
  personSchema,
  placeSchema,
  regionSchema,
  workSchema,
  type Dataset,
  type Issue,
} from "./schema.ts";

export async function loadDataset(dir: string): Promise<{ data: Dataset; issues: Issue[] }> {
  const issues: Issue[] = [];
  const raw = await readJson(path.join(dir, "sources.json"), "sources.json", issues);
  const works = raw === undefined ? [] : parse(z.array(workSchema), raw, "sources.json", issues) ?? [];

  const data: Dataset = {
    works,
    places: await loadCollection(dir, "places", placeSchema, issues),
    features: await loadCollection(dir, "features", featureSchema, issues),
    regions: await loadCollection(dir, "regions", regionSchema, issues),
    events: await loadCollection(dir, "events", eventSchema, issues),
    journeys: await loadCollection(dir, "journeys", journeySchema, issues),
    people: await loadCollection(dir, "people", personSchema, issues),
  };
  return { data, issues };
}

// One entry per file, named after its id, so each diff and each review touches one entry.
async function loadCollection<T extends { id: string }>(
  dir: string,
  name: string,
  schema: z.ZodType<T>,
  issues: Issue[],
): Promise<T[]> {
  const folder = path.join(dir, name);
  const files = await readdir(folder).catch(() => [] as string[]);
  const entries: T[] = [];
  for (const file of files.filter((f) => f.endsWith(".json")).sort()) {
    const where = `${name}/${file}`;
    const raw = await readJson(path.join(folder, file), where, issues);
    if (raw === undefined) continue;
    const entry = parse(schema, raw, where, issues);
    if (!entry) continue;
    if (entry.id !== path.basename(file, ".json")) {
      issues.push({ where, message: `id "${entry.id}" must match the file name` });
    }
    entries.push(entry);
  }
  return entries;
}

async function readJson(file: string, where: string, issues: Issue[]): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    issues.push({ where, message: error instanceof Error ? error.message : String(error) });
    return undefined;
  }
}

function parse<T>(schema: z.ZodType<T>, raw: unknown, where: string, issues: Issue[]): T | undefined {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    issues.push({ where, message: `${issue.path.join(".") || "(entry)"}: ${issue.message}` });
  }
  return undefined;
}
