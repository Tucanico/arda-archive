import type { APIRoute } from "astro";
import { RELIEF_MAXZOOM } from "../../src/relief.ts";
import { loadRelief } from "../lib/dataset.ts";

// The painting's tiles, described for MapLibre (TileJSON).
export const GET: APIRoute = async () =>
  Response.json({
    tilejson: "3.0.0",
    tiles: ["/painting/{z}/{x}/{y}.png"],
    minzoom: 0,
    maxzoom: RELIEF_MAXZOOM,
    bounds: (await loadRelief()).bounds,
  });
