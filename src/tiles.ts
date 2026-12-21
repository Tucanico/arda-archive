import { MILES_PER_DEGREE } from "./geo.ts";

// The tiles the relief and the painting are served in, shared by the site, which makes them, and the
// map page, which draws them. Tiles are those of a Web Mercator world, with the map's miles as degrees
// (MILES_PER_DEGREE to one): the map lies within two degrees of 0,0, where the projection is all but
// flat, so a tile's rows are evenly spaced to well under a pixel.

/** The deepest zoom with tiles of its own; the map stretches them past it. */
export const RELIEF_MAXZOOM = 11;
export const TILE_SIZE = 256;

export type Tile = { z: number; x: number; y: number };

// Heights are in metres of a Web Mercator globe on which a degree is MILES_PER_DEGREE miles. The height
// tiles store them in Mapbox's terrain-RGB encoding (tenths of a metre above -10,000), whose range and
// precision suit that scale.
export const METRES_PER_MILE = (2 * Math.PI * 6378137) / 360 / MILES_PER_DEGREE;

/** A height in metres as the red, green and blue of a height tile's point. */
export function encodeHeight(metres: number): [number, number, number] {
  const value = Math.round((metres + 10000) * 10);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function decodeHeight(red: number, green: number, blue: number): number {
  return -10000 + (red * 65536 + green * 256 + blue) * 0.1;
}

/** Where each column and row of a tile is, in miles, and how many miles one of its points spans. */
export function tileGeometry({ z, x, y }: Tile) {
  const scale = TILE_SIZE * 2 ** z;
  return {
    pixel: (360 / scale) * MILES_PER_DEGREE,
    mileX: (col: number) => (((x * TILE_SIZE + col + 0.5) / scale) * 360 - 180) * MILES_PER_DEGREE,
    mileY: (row: number) => latitude((y * TILE_SIZE + row + 0.5) / scale) * MILES_PER_DEGREE,
  };
}

/** Every tile from zoom 0 to RELIEF_MAXZOOM that covers `bounds` (west, south, east, north in degrees). */
export function reliefTiles([west, south, east, north]: [number, number, number, number]): Tile[] {
  const tiles: Tile[] = [];
  for (let z = 0; z <= RELIEF_MAXZOOM; z++) {
    const n = 2 ** z;
    const [x0, x1] = [column(west, z), column(east, z)].map((c) => Math.min(n - 1, Math.floor(c))) as [number, number];
    const [y0, y1] = [row(north, z), row(south, z)].map((r) => Math.min(n - 1, Math.floor(r))) as [number, number];
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) tiles.push({ z, x, y });
    }
  }
  return tiles;
}

/** How many tiles across the world, at zoom z, a longitude lies: a column and the fraction past it. */
export function column(lng: number, z: number): number {
  return ((lng + 180) / 360) * 2 ** z;
}

/** How many tiles down the world, at zoom z, a latitude lies: a row and the fraction past it. */
export function row(lat: number, z: number): number {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
}

/** Latitude in degrees of a point `t` of the way down a Web Mercator world. */
export function latitude(t: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * t))) * 180) / Math.PI;
}
