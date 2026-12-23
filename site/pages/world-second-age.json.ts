import type { APIRoute } from "astro";
import { buildWorld } from "../../src/world.ts";
import { AGES_DATE, loadBaseMap, loadData } from "../lib/dataset.ts";

// The earlier ages' world in the Second Age: the lie of Middle-earth's land, with the lands traced from Christopher
// Tolkien's maps that stood then (src/world.ts).
export const GET: APIRoute = async () =>
  Response.json(buildWorld(await loadData(), await loadBaseMap(), AGES_DATE, await loadBaseMap("ages"), "second"));
