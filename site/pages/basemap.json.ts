import type { APIRoute } from "astro";
import { baseMapToDegrees } from "../../src/geo.ts";
import { loadBaseMap } from "../lib/dataset.ts";

export const GET: APIRoute = async () => Response.json(baseMapToDegrees(await loadBaseMap()));
