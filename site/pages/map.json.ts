import type { APIRoute } from "astro";
import { buildMapData } from "../../src/geo.ts";
import { MAP_DATE, loadData } from "../lib/dataset.ts";

export const GET: APIRoute = async () => Response.json(buildMapData(await loadData(), MAP_DATE));
