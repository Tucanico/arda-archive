import type { APIRoute } from "astro";
import { searchIndex } from "../../src/search-index.ts";
import { loadData } from "../lib/dataset.ts";

// The people and events the map's search bar finds (site/map/search.js): fetched when the bar is first used, so the
// map's own data stays as it is.
export const GET: APIRoute = async () => Response.json(searchIndex(await loadData()));
