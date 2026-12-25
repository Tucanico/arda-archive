import type { APIRoute } from "astro";
import { placeInfo } from "../../src/places.ts";
import { loadData } from "../lib/dataset.ts";

// The place entries as their cards on the map tell them (site/map/card.js), by id: fetched when the first card opens,
// so the map's own data stays as it is.
export const GET: APIRoute = async () => {
  const data = await loadData();
  return Response.json(Object.fromEntries(data.places.map((p) => [p.id, placeInfo(p, data)])));
};
