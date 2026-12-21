import { METRES_PER_MILE, Relief, TILE_SIZE, fbm, hash, kept, png, smoothstep, tileGeometry, type Tile } from "./relief.ts";

// The land as LotR Project's 3D map paints it, done our own way: olive ground, mottled and streaked,
// with shrubs; their dry lands, ash and plain of Mordor; woods as single trees; rock on the mountains,
// lit from the west-north-west with shadows cast eastward; pale shallows and ripples by the coast.
// Served as colour tiles under /painting/, which MapLibre lays over the 3D ground (relief.ts).

type Colour = [number, number, number];
const hex = (c: string): Colour => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as Colour;

const COLOURS = {
  land: hex("#a49b72"),
  greener: hex("#959667"),
  yellower: hex("#ada06e"),
  streak: hex("#cac29f"),
  cold: hex("#bdbaab"),
  dry: hex("#b5a57a"),
  arid: hex("#a6865f"),
  ash: hex("#8d7458"),
  plain: hex("#857661"),
  marsh: hex("#89906f"),
  rock: hex("#93856f"),
  snow: hex("#d9d1c2"),
  shrub: hex("#68724a"),
  sea: hex("#929c93"),
  shallows: hex("#aab0a2"),
  // Beyond the frame: the colour of the haze the map fades into (map-layers.ts).
  haze: hex("#d4cdb2"),
  lake: hex("#8f9b93"),
  shore: hex("#56665f"),
  rim: hex("#cbc19b"),
};
const WOODS = {
  green: { ground: hex("#8e8b66"), crown: hex("#737c50") },
  dark: { ground: hex("#7e7e5a"), crown: hex("#626c45") },
  gold: { ground: hex("#959060"), crown: hex("#b39d55") },
} as const;

// LotR Project's latitudes (their climate data) where the land turns cold toward the north and dry
// toward the south, from where the change starts to where it is complete, in miles north of Hobbiton.
const COLD: [number, number] = [118.2, 311.1];
const DRY_SOUTH: [number, number] = [-750.4, -963.7];

// The sun in the west-north-west, 28 degrees up, as a unit vector east, north and up. Shadows are cast
// due east, along the rows of a tile.
const SUN_AZIMUTH = (285 * Math.PI) / 180;
const SUN_ELEVATION = (28 * Math.PI) / 180;
const TO_SUN = [Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION), Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION), Math.sin(SUN_ELEVATION)] as const;
const AMBIENT = 0.62;
const DIRECT = 0.7;
// Light on flat ground, which keeps its colour.
const FLAT = AMBIENT + DIRECT * TO_SUN[2];
// Light on a slope as a factor of the light on flat ground. Slopes facing the sun brighten only a
// little, as on LotR Project's map; slopes facing away darken fully.
function lightOn(facing: number): number {
  const light = (AMBIENT + DIRECT * Math.max(0, facing)) / FLAT;
  return light > 1 ? 1 + 0.4 * (light - 1) : light;
}
// Miles of ground west of a tile that can cast a shadow into it.
const SHADOW_REACH = 30;
// Slopes are lit as if this much steeper, for the strong light and shade of LotR Project's mountains.
const RELIEF_LIGHT = 1.4;

// Tiles already painted, for each relief. Kept here, not on the relief, so that a change to this file
// paints them again in the dev server.
const painted = new WeakMap<Relief, Map<string, Uint8Array<ArrayBuffer>>>();

/** One tile of the painting as a PNG. */
export function paintTile(relief: Relief, tile: Tile): Uint8Array<ArrayBuffer> {
  let tiles = painted.get(relief);
  if (!tiles) painted.set(relief, (tiles = new Map()));
  return kept(tiles, `${tile.z}/${tile.x}/${tile.y}`, () => paint(relief, tile));
}

function paint(relief: Relief, tile: Tile): Uint8Array<ArrayBuffer> {
  const size = TILE_SIZE;
  const { pixel, mileX, mileY } = tileGeometry(tile);
  const metres = pixel * METRES_PER_MILE;

  // Heights from `margin` points west of the tile, for shadows, to one past each edge, for slopes.
  const margin = Math.min(200, Math.ceil(SHADOW_REACH / pixel)) + 1;
  const width = size + margin + 1;
  const heights = new Float32Array(width * (size + 2));
  const at = (col: number, row: number) => (row + 1) * width + col + margin;
  for (let row = -1; row <= size; row++) {
    const y = mileY(row);
    for (let col = -margin; col <= size; col++) heights[at(col, row)] = relief.height(mileX(col), y, pixel);
  }
  const h = (col: number, row: number) => heights[at(col, row)] ?? 0;

  // How far each point lies under the shadow of ground to its west, in metres.
  const shadows = new Float32Array(size * size);
  const drop = metres * Math.tan(SUN_ELEVATION);
  for (let row = 0; row < size; row++) {
    let horizon = -Infinity;
    for (let col = -margin; col < size; col++) {
      horizon = Math.max(horizon - drop, h(col, row));
      if (col >= 0) shadows[row * size + col] = horizon - h(col, row);
    }
  }

  const rgb = new Uint8Array(size * size * 3);
  for (let row = 0; row < size; row++) {
    const y = mileY(row);
    for (let col = 0; col < size; col++) {
      const x = mileX(col);
      if (!relief.covers(x, y)) {
        rgb.set(COLOURS.haze, (row * size + col) * 3);
        continue;
      }
      const east = (h(col + 1, row) - h(col - 1, row)) / (2 * metres);
      const north = (h(col, row - 1) - h(col, row + 1)) / (2 * metres);
      const [litEast, litNorth] = [east * RELIEF_LIGHT, north * RELIEF_LIGHT];
      const facing = (-litEast * TO_SUN[0] - litNorth * TO_SUN[1] + TO_SUN[2]) / Math.hypot(litEast, litNorth, 1);
      const shade = 1 - 0.3 * smoothstep(0, 40, shadows[row * size + col] ?? 0);
      const light = lightOn(facing) * shade;

      let colour = ground(relief, x, y, pixel);
      // Rock over the high ranges from their lower slopes up, and on steep ground lower down; pale on
      // the highest peaks.
      const miles = h(col, row) / METRES_PER_MILE;
      const rock = Math.max(smoothstep(1.5, 4.5, miles), smoothstep(0.3, 0.8, Math.hypot(east, north)) * smoothstep(0.8, 2.2, miles));
      colour = mix(colour, mix(rockAt(x, y, miles, pixel), COLOURS.snow, smoothstep(9, 14, miles)), rock * 0.9);
      colour = plants(relief, x, y, pixel, colour, rock);
      colour = colour.map((c) => c * light) as Colour;
      colour = water(relief, x, y, pixel, colour);
      rgb.set(colour.map((c) => Math.max(0, Math.min(255, Math.round(c)))), (row * size + col) * 3);
    }
  }
  return png(size, size, rgb);
}

// Rock, grainy and in faint terraces of two miles' height that waver; the terraces fade out where they
// would be closer than a few points.
function rockAt(x: number, y: number, miles: number, pixel: number): Colour {
  const level = (miles + 0.5 * fbm(x / 12, y / 12, octaves(12, pixel, 2))) / 2;
  const terraces = 1 - 0.1 * (1 - smoothstep(1, 3, pixel)) * smoothstep(0.6, 1, level - Math.floor(level));
  const grain = 1 + 0.08 * fbm(x / 2.5 + 7, y / 2.5, octaves(2.5, pixel, 2));
  return COLOURS.rock.map((c) => c * terraces * grain) as Colour;
}

// Octaves of noise of this wavelength worth drawing at this pixel size: none finer than two pixels.
function octaves(wavelength: number, pixel: number, most: number): number {
  return Math.max(0, Math.min(most, Math.floor(Math.log2(wavelength / (2 * pixel))) + 1));
}

// The bare ground: olive, in broad greener and yellower patches, mottled and streaked by the wind,
// colder in the north and drier in the south, and LotR Project's terrain over it.
function ground(relief: Relief, x: number, y: number, pixel: number): Colour {
  let c = COLOURS.land;
  c = mix(c, COLOURS.greener, 0.8 * smoothstep(-0.2, 0.6, fbm(x / 260 + 11, y / 260 - 7, octaves(260, pixel, 3))));
  c = mix(c, COLOURS.yellower, 0.6 * smoothstep(-0.2, 0.6, fbm(x / 180 - 31, y / 180 + 5, octaves(180, pixel, 3))));
  // Mottled, and grainy down to the finest detail the tile can show.
  const mottle = 1 + 0.07 * fbm(x / 50, y / 50, octaves(50, pixel, 4)) + 0.09 * fbm(x / 4 + 13, y / 4 - 2, octaves(4, pixel, 3));
  c = c.map((v) => v * mottle) as Colour;
  // Pale streaks blown east-north-east, in broad bands: noise stretched along them, stronger in some
  // regions than others.
  const [along, across] = [0.98 * x + 0.21 * y, -0.21 * x + 0.98 * y];
  // Within them, fine strands along their length.
  // MapLibre shows tiles at up to about half their size in a tilted view, so where the streaks would be
  // only a few points wide they fade to their average, not to pin-stripes.
  const sharp = smoothstep(4, 8, 30 / pixel);
  const bands = 0.35 + sharp * (smoothstep(-0.1, 0.45, fbm(along / 250, across / 30, octaves(30, 2 * pixel, 3))) - 0.35);
  const patches = 0.45 + 0.55 * smoothstep(-0.35, 0.25, fbm(x / 320 - 17, y / 320 + 4, octaves(320, pixel, 2)));
  const strands = 0.45 + 0.55 * smoothstep(-0.4, 0.4, fbm(along / 40 + 3, across / 2, octaves(2, 2 * pixel, 2)));
  c = mix(c, COLOURS.streak, 0.8 * bands * patches * strands);
  c = mix(c, COLOURS.cold, 0.7 * smoothstep(COLD[0], COLD[1], y));
  c = mix(c, COLOURS.dry, 0.6 * smoothstep(-DRY_SOUTH[0], -DRY_SOUTH[1], -y));
  c = mix(c, COLOURS.arid, 0.85 * Math.min(1, relief.arid.at(x, y)));
  c = mix(c, COLOURS.ash, Math.min(1, relief.ash.at(x, y)));
  c = mix(c, COLOURS.plain, Math.min(1, relief.plain.at(x, y)));
  const marsh = relief.marsh.at(x, y);
  if (marsh > 0.01) c = mix(c, COLOURS.marsh, Math.min(1, marsh) * (0.8 + 0.2 * fbm(x / 3, y / 0.8, octaves(0.8, pixel, 2))));
  return c;
}

// Woods as single trees, and shrubs scattered over the open land. Both are spaced by the pixel size,
// so each zoom's tiles show them at about the same size on screen. Woods thin out at ragged edges, with
// a few trees beyond them: each tree looks for its wood a few miles off its own spot.
function plants(relief: Relief, x: number, y: number, pixel: number, colour: Colour, rock: number): Colour {
  const { green, dark, gold } = relief.woods;
  const weights = { green: green.at(x, y), dark: dark.at(x, y), gold: gold.at(x, y) };
  const kind = (Object.keys(weights) as (keyof typeof WOODS)[]).reduce((a, b) => (weights[b] > weights[a] ? b : a));
  const wood = Math.min(1, weights.green + weights.dark + weights.gold);
  const woodsAt = (wx: number, wy: number) => green.at(wx, wy) + dark.at(wx, wy) + gold.at(wx, wy);
  const near = wood > 0.02 || [[6, 0], [-6, 0], [0, 6], [0, -6]].some(([dx = 0, dy = 0]) => woodsAt(x + dx, y + dy) > 0.02);
  if (near) {
    colour = mix(colour, WOODS[kind].ground, 0.75 * wood);
    const trees = canopy(x, y, Math.max(1.2, 4.2 * pixel), 0.5, (cx, cy) =>
      0.85 * Math.min(1, 1.2 * woodsAt(cx + 5 * fbm(cx / 4, cy / 4, 1), cy + 5 * fbm(cx / 4 + 9, cy / 4 - 9, 1))),
    );
    if (trees.shadow) colour = colour.map((c) => c * 0.62) as Colour;
    if (trees.cover > 0) colour = mix(colour, WOODS[kind].crown.map((c) => c * trees.light) as Colour, trees.cover);
    if (wood > 0.02 || trees.cover > 0) return colour;
  }
  // Shrubs and copses in clusters, none on rock or bare plains, and few in the cold north.
  const bare = Math.min(1, relief.plain.at(x, y) + relief.ash.at(x, y) + relief.arid.at(x, y));
  const open = (1 - rock) * (1 - bare) * (1 - 0.9 * smoothstep(COLD[0], COLD[1], y));
  if (open < 0.1) return colour;
  const thickness = 0.7 * smoothstep(0.2, 0.7, fbm(x / 22 + 3, y / 22 + 9, octaves(22, pixel, 3)));
  if (thickness <= 0) return colour;
  const shrub = canopy(x, y, Math.max(1.2, 4.2 * pixel), 0.45, () => thickness * open);
  if (shrub.shadow) colour = colour.map((c) => c * 0.85) as Colour;
  if (shrub.cover > 0) colour = mix(colour, COLOURS.shrub.map((c) => c * shrub.light) as Colour, shrub.cover);
  return colour;
}

// The crowns of plants on a jittered grid of `cell` miles, each of radius about `size` cells, where
// `density` (0 to 1) says how likely one is. How much of this point a crown covers, the light on it,
// and whether the point lies in a crown's shadow.
function canopy(x: number, y: number, cell: number, size: number, density: (x: number, y: number) => number) {
  const [i, j] = [Math.floor(x / cell), Math.floor(y / cell)];
  let best = { cover: 0, light: 1, shadow: false };
  let southmost = Infinity;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const seed = hash(i + di, j + dj);
      const [cx, cy] = [(i + di + 0.2 + 0.6 * ((seed & 255) / 255)) * cell, (j + dj + 0.2 + 0.6 * (((seed >>> 8) & 255) / 255)) * cell];
      if (((seed >>> 16) & 255) / 255 >= density(cx, cy)) continue;
      const r = cell * size * (0.8 + 0.4 * (((seed >>> 24) & 255) / 255));
      const [u, v] = [(x - cx) / r, (y - cy) / r];
      const d2 = u * u + v * v;
      // The shadow falls east and a little south, away from the sun.
      if ((u - 0.9) ** 2 + (v + 0.25) ** 2 < 1) best.shadow = true;
      if (d2 >= 1 || cy >= southmost) continue;
      southmost = cy;
      const up = Math.sqrt(1 - d2);
      const facing = (u * TO_SUN[0] + v * TO_SUN[1] + up * TO_SUN[2]);
      // Crowns are lit more strongly than the ground, so each tree stands out.
      best = { cover: Math.min(1, (1 - d2) * 4), light: 0.62 + 0.7 * Math.max(0, facing), shadow: best.shadow };
    }
  }
  return best;
}

// The sea and lakes over the land: pale shallows and ripples by the coast, a light rim on the shore.
function water(relief: Relief, x: number, y: number, pixel: number, land: Colour): Colour {
  const coast = relief.coast.at(x, y);
  const lake = relief.lakes.at(x, y);
  if (coast > 2 * pixel + 2 && lake < -pixel) return land;
  const rim = Math.exp(-(((coast / pixel - 1.2) / 0.8) ** 2));
  land = mix(land, COLOURS.rim, 0.35 * rim);
  const depth = Math.max(0, -coast);
  let sea = mix(COLOURS.shallows, COLOURS.sea, smoothstep(0, 30, depth));
  for (const [out, strength] of [[4, 0.25], [8, 0.15], [13, 0.08]] as const) {
    sea = mix(sea, COLOURS.shore, strength * Math.exp(-(((depth / pixel - out) / 0.7) ** 2)));
  }
  const onLand = Math.max(0, Math.min(1, 0.5 + coast / pixel));
  const inLake = Math.max(0, Math.min(1, 0.5 + lake / pixel));
  return mix(mix(sea, land, onLand), COLOURS.lake, inLake * onLand);
}

function mix(a: Colour, b: Colour, t: number): Colour {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
