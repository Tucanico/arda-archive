import type { APIRoute } from "astro";
import { buildWorld } from "../../src/world.ts";
import { MAP_DATE, loadBaseMap, loadData } from "../lib/dataset.ts";

// What the map page's 3D view is drawn from, in the shape LotR Project's code reads (src/world.ts).
export const GET: APIRoute = async () => Response.json(buildWorld(await loadData(), await loadBaseMap(), MAP_DATE));
