import type { APIRoute } from "astro";
import { buildMapData } from "../../src/geo.ts";
import type { ArdaDate } from "../../src/schema.ts";
import { loadData } from "../lib/dataset.ts";

// Until the map gets a timeline, it shows the world at the War of the Ring.
const MAP_DATE: ArdaDate = { age: "third", year: 3018 };

export const GET: APIRoute = async () => Response.json(buildMapData(await loadData(), MAP_DATE));
