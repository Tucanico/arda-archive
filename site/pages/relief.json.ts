import type { APIRoute } from "astro";
import { RELIEF_MAXZOOM } from "../../src/tiles.ts";
import { loadRelief } from "../lib/dataset.ts";

// Where the relief's and the painting's tiles are, and what they cover (TileJSON), for the map page.
export const GET: APIRoute = async () =>
  Response.json({
    tilejson: "3.0.0",
    tiles: ["/relief/{z}/{x}/{y}.png"],
    minzoom: 0,
    maxzoom: RELIEF_MAXZOOM,
    bounds: (await loadRelief()).bounds,
  });
