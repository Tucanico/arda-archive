import type { APIRoute, GetStaticPaths } from "astro";
import { paintTile } from "../../../../../src/painting.ts";
import { reliefTiles } from "../../../../../src/relief.ts";
import { loadRelief } from "../../../../lib/dataset.ts";

export const getStaticPaths = (async () =>
  reliefTiles((await loadRelief()).bounds).map(({ z, x, y }) => ({ params: { z: String(z), x: String(x), y: String(y) } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const tile = { z: Number(params.z), x: Number(params.x), y: Number(params.y) };
  return new Response(paintTile(await loadRelief(), tile), { headers: { "Content-Type": "image/png" } });
};
