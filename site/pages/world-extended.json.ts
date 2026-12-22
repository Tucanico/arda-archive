import type { APIRoute } from "astro";
import { buildWorld } from "../../src/world.ts";
import { MAP_DATE, loadBaseMap, loadData } from "../lib/dataset.ts";

// The extended map's world: the main map's, with the lands traced from Iron Crown Enterprises' map (src/world.ts).
export const GET: APIRoute = async () =>
  Response.json(buildWorld(await loadData(), await loadBaseMap(), MAP_DATE, await loadBaseMap("merp")));
