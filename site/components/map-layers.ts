import type { AddLayerObject, ImageSourceSpecification, SkySpecification, SourceSpecification } from "maplibre-gl";
import { MILES_PER_DEGREE } from "../../src/geo.ts";

// Colours after LotR Project's 3D map: olive land, grey-green sea, dark green woods.
// The background is haze, the colour of the fog; the sea fills the map's frame and the land sits on it.
export const HAZE = "#d4cdb2";
const SEA = "#a3b3b2";
const LAND = "#b5aa80";
const SHORE = "#56665f";
const LAKE = "#9fb3b4";

// ---- Relief ----
// Heights made from our own outlines (src/relief.ts), served as tiles by the site. MapLibre draws the
// 3D ground and the shading better from two copies of the source than from one.
const RELIEF_SOURCE: SourceSpecification = { type: "raster-dem", url: "/relief.json", tileSize: 256, encoding: "mapbox" };
export const RELIEF_SOURCES = { relief: RELIEF_SOURCE, "relief-shade": RELIEF_SOURCE };
export const TERRAIN = { source: "relief", exaggeration: 2 };
// Haze toward the horizon when the map is tilted.
export const SKY: SkySpecification = {
  "sky-color": "#c3cbc4",
  "horizon-color": "#e4ddc6",
  "fog-color": HAZE,
  "fog-ground-blend": 0.6,
  "horizon-fog-blend": 0.7,
  "sky-horizon-blend": 0.6,
  "atmosphere-blend": 0,
};

// Hills browner, high crags pale; the lowlands keep the land's colour. Heights in metres (src/relief.ts:
// peaks stand at about 500).
const RELIEF_TINT: AddLayerObject = {
  id: "relief-tint",
  type: "color-relief",
  source: "relief-shade",
  paint: {
    "color-relief-color": [
      "interpolate", ["linear"], ["elevation"],
      45, "rgba(0, 0, 0, 0)",
      110, "rgba(128, 110, 80, 0.3)",
      260, "rgba(120, 100, 76, 0.55)",
      420, "rgba(196, 186, 170, 0.7)",
      520, "rgba(232, 227, 216, 0.85)",
    ],
  },
};

// Light from the north-west, as on most maps, staying there when the map turns.
const RELIEF_SHADE: AddLayerObject = {
  id: "relief-shade",
  type: "hillshade",
  source: "relief-shade",
  paint: {
    "hillshade-illumination-anchor": "map",
    "hillshade-exaggeration": 0.75,
    "hillshade-shadow-color": "#3a2f22",
    "hillshade-highlight-color": "#fff6e0",
    "hillshade-accent-color": "#4d3f2e",
  },
};

// ---- Woods ----
// Woods are drawn as tree tops, from patterns made here: [ground, crown, light side of the crown].
const WOODS = {
  green: ["#7b7d58", "#58603f", "#7f8659"],
  dark: ["#5f634a", "#40482f", "#5e6745"],
  gold: ["#a59a5c", "#b39a45", "#d8c27a"],
} as const;
// The pattern repeats every 48 pixels; drawn at twice that, like the dots.
const WOOD_TILE = 48;
const TREES_ACROSS = 8;

/** The wood patterns, to add with map.addImage(name, image, { pixelRatio: DOT_PIXEL_RATIO }). */
export function woodImages(): [string, { width: number; height: number; data: Uint8Array }][] {
  const size = WOOD_TILE * DOT_PIXEL_RATIO;
  // Trees on a jittered grid, the same in every pattern, front ones drawn last.
  const trees: { x: number; y: number; r: number }[] = [];
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const cell = size / TREES_ACROSS;
  for (let i = 0; i < TREES_ACROSS; i++) {
    for (let j = 0; j < TREES_ACROSS; j++) {
      trees.push({ x: (i + 0.1 + 0.8 * random()) * cell, y: (j + 0.1 + 0.8 * random()) * cell, r: (1.9 + 1.1 * random()) * DOT_PIXEL_RATIO });
    }
  }
  trees.sort((a, b) => a.y - b.y);
  return Object.entries(WOODS).map(([name, [ground, crown, light]]) => {
    const data = new Uint8Array(size * size * 4);
    for (let p = 0; p < size * size; p++) data.set([...hex(ground), 255], p * 4);
    // Paint a disc over the pattern, wrapping round its edges so the tiles join.
    const disc = (cx: number, cy: number, r: number, colour: string, alpha: number) => {
      const rgb = hex(colour);
      for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
        for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
          const cover = alpha * Math.min(1, Math.max(0, r - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + 0.5));
          if (cover <= 0) continue;
          const i = ((((y % size) + size) % size) * size + (((x % size) + size) % size)) * 4;
          rgb.forEach((c, k) => (data[i + k] = Math.round((data[i + k] ?? 0) * (1 - cover) + c * cover)));
        }
      }
    };
    for (const { x, y, r } of trees) {
      disc(x + 0.35 * r, y + 0.35 * r, r, "#2a2a1c", 0.45);
      disc(x, y, r, crown, 1);
      disc(x - 0.3 * r, y - 0.3 * r, 0.55 * r, light, 0.9);
    }
    return [`wood-${name}`, { width: size, height: size, data }];
  });
}

// ---- Haze ----
// The copied map stops in straight lines on three sides. As on LotR Project's map, its edges fade into
// haze: an image over the frame, clear in the middle and the colour of the haze within FADE miles of
// its edges, where the background takes over. It reaches BEYOND miles past them, to cover the edges'
// own lines.
const FADE = 110;
const BEYOND = 30;

type Position = [number, number];

/** The sea, filling the frame (MapData.frame), as a source for the "sea" layer. */
export function seaSource([[west, south], [east, north]]: [Position, Position]): SourceSpecification {
  const ring = [[west, south], [east, south], [east, north], [west, north], [west, south]];
  return { type: "geojson", data: { type: "Polygon", coordinates: [ring] } };
}

/** The haze over the frame's edges, as a source for the "haze" layer. */
export function hazeSource([[west, south], [east, north]]: [Position, Position]): ImageSourceSpecification {
  const size = 512;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [size, size];
  const context = canvas.getContext("2d");
  const beyond = BEYOND / MILES_PER_DEGREE;
  [west, south, east, north] = [west - beyond, south - beyond, east + beyond, north + beyond];
  const [width, height] = [(east - west) * MILES_PER_DEGREE, (north - south) * MILES_PER_DEGREE];
  if (context) {
    const image = context.createImageData(size, size);
    const rgb = hex(HAZE);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [mx, my] = [((x + 0.5) / size) * width, ((y + 0.5) / size) * height];
        const t = Math.max(0, Math.min(1, (Math.min(mx, width - mx, my, height - my) - BEYOND) / FADE));
        const i = (y * size + x) * 4;
        image.data.set([...rgb, Math.round(255 * (1 - t * t * (3 - 2 * t)))], i);
      }
    }
    context.putImageData(image, 0, 0);
  }
  return { type: "image", url: canvas.toDataURL(), coordinates: [[west, north], [east, north], [east, south], [west, south]] };
}

function hex(colour: string): number[] {
  return [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
}

// Woods, marshes and other areas of one source; lakes come later, over the shading.
function areaLayers(source: string): AddLayerObject[] {
  return [
    {
      id: `${source}-woods`,
      type: "fill",
      source,
      filter: ["all", ["==", ["geometry-type"], "Polygon"], ["==", ["get", "kind"], "forest"]],
      paint: {
        "fill-pattern": ["match", ["get", "forest"], ["dark", "old", "pine"], "wood-dark", "gold", "wood-gold", "wood-green"],
      },
    },
    {
      id: `${source}-areas`,
      type: "fill",
      source,
      // Multi-shapes count as their simple type here. Mountains and hills are in the relief.
      filter: ["all", ["==", ["geometry-type"], "Polygon"], ["in", ["get", "kind"], ["literal", ["marsh", "desert"]]]],
      paint: {
        "fill-color": ["match", ["get", "kind"], "marsh", "#8f9a78", "#c4b38a"],
        "fill-opacity": 0.6,
      },
    },
  ];
}

function lakeLayers(source: string): AddLayerObject[] {
  const lakes: Filter = ["all", ["==", ["geometry-type"], "Polygon"], ["==", ["get", "kind"], "lake"]];
  return [
    { id: `${source}-lakes`, type: "fill", source, filter: lakes, paint: { "fill-color": LAKE } },
    { id: `${source}-lake-shores`, type: "line", source, filter: lakes, paint: { "line-color": SHORE, "line-width": 0.8 } },
  ];
}

// Lines of one source. A river's width in miles (`w`, 1.5 when missing) is kept at every zoom.
function lineLayers(source: string): AddLayerObject[] {
  return [
    {
      id: `${source}-borders`,
      type: "line",
      source,
      filter: ["==", ["get", "kind"], "border"],
      paint: { "line-color": "#8a6a45", "line-opacity": 0.6, "line-width": 0.8, "line-dasharray": [1, 2] },
    },
    {
      id: `${source}-walls`,
      type: "line",
      source,
      filter: ["in", ["get", "kind"], ["literal", ["wall", "hedge"]]],
      paint: { "line-color": ["match", ["get", "kind"], "hedge", "#6f8a5a", "#5a4a3a"], "line-width": 1.2 },
    },
    {
      id: `${source}-rivers`,
      type: "line",
      source,
      filter: ["==", ["get", "kind"], "river"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#5b7d89",
        "line-width": [
          "interpolate",
          ["exponential", 2],
          ["zoom"],
          6,
          ["max", 0.5, ["*", ["to-number", ["coalesce", ["get", "w"], 1.5]], 0.09]],
          14,
          ["max", 1, ["*", ["to-number", ["coalesce", ["get", "w"], 1.5]], 23]],
        ],
      },
    },
    {
      id: `${source}-roads`,
      type: "line",
      source,
      filter: ["==", ["get", "kind"], "road"],
      paint: {
        "line-color": "#5e4c34",
        "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 12, 2],
        "line-dasharray": [3, 2],
      },
    },
  ];
}

// ---- Labels ----
// Fonts are glyph files in public/fonts/ (scripts/glyphs.py). Where labels collide MapLibre keeps the one
// in the higher layer, so LABELS runs from the least important to the most. A tier of names starts
// showing at its own zoom: the whole of Middle-earth fits at about 8 on a desktop and 6.6 on a phone.
const REGULAR = ["noto-serif-regular"];
const ITALIC = ["noto-serif-italic"];
const BOLD = ["noto-serif-bold"];
const HALO = { "text-halo-color": "#f3ecdcdd", "text-halo-width": 1.4 };
const TIER_ZOOM = { 1: 6.5, 2: 7.8, 3: 8.8, 4: 9.8 } as const;
// MapLibre doesn't export these types.
type Symbol = Extract<AddLayerObject, { type: "symbol" }>;
type Filter = Symbol["filter"];

// Place dots are icons, not circles: MapLibre keeps labels off icons but not off circles.
// [fill radius, ring width] in pixels.
const DOTS = { entry: [4, 1.5], city: [3.5, 1.2], town: [2.8, 1.2], site: [2.2, 1.2] } as const;
// Red, green and blue of the ink (the dot) and the paper (its ring).
const CHANNELS = [[0x2b, 0xf3], [0x26, 0xec], [0x20, 0xdc]] as const;
// Drawn at twice their size, so they stay sharp on high-density screens.
export const DOT_PIXEL_RATIO = 2;

/** The dot images, to add with map.addImage(name, image, { pixelRatio: DOT_PIXEL_RATIO }). */
export function dotImages(): [string, { width: number; height: number; data: Uint8Array }][] {
  return Object.entries(DOTS).map(([size, [radius, ring]]) => {
    const half = Math.ceil((radius + ring) * DOT_PIXEL_RATIO);
    const width = half * 2;
    const data = new Uint8Array(width * width * 4);
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) {
        const fromMiddle = Math.hypot(x + 0.5 - half, y + 0.5 - half);
        // How much of this pixel a disc of radius r covers, with a one-pixel soft edge.
        const cover = (r: number) => Math.min(1, Math.max(0, r * DOT_PIXEL_RATIO - fromMiddle + 0.5));
        const fill = cover(radius);
        const i = (y * width + x) * 4;
        CHANNELS.forEach(([ink, paper], c) => (data[i + c] = Math.round(ink * fill + paper * (1 - fill))));
        data[i + 3] = Math.round(255 * cover(radius + ring));
      }
    }
    return [`dot-${size}`, { width, height: width, data }];
  });
}

// Above the layers they mark, so they are placed before every label, and always shown.
function dotLayer(id: string, source: string, dot: keyof typeof DOTS, minzoom: number, filter?: Filter): AddLayerObject {
  return {
    id,
    type: "symbol",
    source,
    minzoom,
    ...(filter && { filter }),
    layout: { "icon-image": `dot-${dot}`, "icon-allow-overlap": true, "icon-padding": 1 },
  };
}

// A place's name goes right of its dot, else upper or lower right, above, below, then on the left;
// it is hidden if none is free. The left comes last because MapLibre doesn't keep labels inside the
// screen, and the westernmost places sit near its edge on phones.
const AROUND_DOT: NonNullable<Symbol["layout"]> = {
  "text-variable-anchor-offset": [
    "left", [0.75, 0], "bottom-left", [0.7, -0.7], "top-left", [0.7, 0.7], "bottom", [0, -0.7], "top", [0, 0.7],
    "right", [-0.75, 0], "bottom-right", [-0.7, -0.7], "top-right", [-0.7, 0.7],
  ],
};

// Names of areas from the base map (`kind: name`): realms, lands, hills, ranges, forests, waters.
function nameLayer(tier: 1 | 2 | 3 | 4): AddLayerObject {
  return {
    id: `names-${tier}`,
    type: "symbol",
    source: "basemap",
    minzoom: tier === 1 ? 0 : TIER_ZOOM[tier],
    filter: ["all", ["==", ["get", "kind"], "name"], ["==", ["get", "tier"], tier], ["!=", ["get", "class"], "district"]],
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["match", ["get", "class"], "realm", ["literal", BOLD], ["land"], ["literal", REGULAR], ["literal", ITALIC]],
      "text-transform": ["match", ["get", "class"], ["realm", "land"], "uppercase", "none"],
      "text-letter-spacing": ["match", ["get", "class"], "realm", 0.3, "land", 0.18, ["water", "sea"], 0.08, 0.04],
      "text-size": [
        "interpolate", ["linear"], ["zoom"],
        6, ["match", ["get", "class"], "realm", 12, "sea", 12, 10],
        10, ["match", ["get", "class"], "realm", 21, "sea", 18, "land", 15, 14],
      ],
      "text-rotate": ["coalesce", ["get", "rotate"], 0],
      "text-max-width": 7,
    },
    paint: {
      "text-color": [
        "match", ["get", "class"],
        ["water", "sea"], "#3d6b92",
        "forest", "#4a6741",
        ["hills", "range", "peak"], "#6e5a42",
        "#5b4a36",
      ],
      ...HALO,
    },
  };
}

// Places from the base map (`kind: place`), sized city, town or site. Their dots are in DOT_LAYERS.
const PLACE_ZOOM = { city: 7, town: 8.5, site: 9.5 } as const;
const placeFilter = (size: keyof typeof PLACE_ZOOM): Filter => ["all", ["==", ["get", "kind"], "place"], ["==", ["get", "size"], size]];

function placeLayer(size: keyof typeof PLACE_ZOOM): AddLayerObject {
  return {
    id: `places-${size}`,
    type: "symbol",
    source: "basemap",
    minzoom: PLACE_ZOOM[size],
    filter: placeFilter(size),
    layout: {
      "text-field": ["get", "name"],
      "text-font": REGULAR,
      "text-size": size === "city" ? 13 : size === "town" ? 12 : 11,
      "text-max-width": 8,
      ...AROUND_DOT,
    },
    paint: { "text-color": "#2b2620", ...HALO },
  };
}

// Names along rivers and roads, from both sources.
function lineLabel(source: string, kind: "river" | "road", minzoom: number): AddLayerObject {
  return {
    id: `${source}-${kind}-names`,
    type: "symbol",
    source,
    minzoom,
    filter: ["all", ["==", ["get", "kind"], kind], ["has", "name"]],
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 500,
      "text-field": ["get", "name"],
      "text-font": kind === "river" ? ITALIC : REGULAR,
      "text-size": kind === "river" ? 11.5 : 10.5,
      "text-letter-spacing": 0.05,
      "text-max-angle": 30,
      "text-offset": kind === "river" ? [0, -0.6] : [0, 0],
    },
    paint: { "text-color": kind === "river" ? "#3d6b92" : "#7a5c3a", ...HALO },
  };
}

const LABELS: AddLayerObject[] = [
  lineLabel("basemap", "road", 9.5),
  lineLabel("features", "road", 9.5),
  lineLabel("basemap", "river", 8.5),
  lineLabel("features", "river", 8.5),
  {
    id: "districts",
    type: "symbol",
    source: "basemap",
    minzoom: 9.5,
    filter: ["all", ["==", ["get", "kind"], "name"], ["==", ["get", "class"], "district"]],
    layout: {
      "text-field": ["get", "name"],
      "text-font": REGULAR,
      "text-transform": "uppercase",
      "text-letter-spacing": 0.12,
      "text-size": ["interpolate", ["linear"], ["zoom"], 9.5, 9.5, 12, 13],
    },
    paint: { "text-color": "#7a6a52", ...HALO },
  },
  nameLayer(4),
  nameLayer(3),
  placeLayer("site"),
  nameLayer(2),
  placeLayer("town"),
  placeLayer("city"),
  nameLayer(1),
  {
    id: "regions-names",
    type: "symbol",
    source: "regionNames",
    layout: {
      "text-field": ["get", "name"],
      "text-font": REGULAR,
      "text-transform": "uppercase",
      "text-letter-spacing": 0.18,
      "text-size": ["interpolate", ["linear"], ["zoom"], 6, 10, 10, 15],
      // Region middles are crowded with place names: move the name off them rather than hide it.
      "text-variable-anchor": ["center", "top", "bottom"],
      "text-radial-offset": 2.5,
    },
    paint: { "text-color": "#5b4a36", ...HALO },
  },
  {
    // Lakes, forests and hills that are entries. Ranges are named along their line from the base map.
    id: "features-area-names",
    type: "symbol",
    source: "features",
    minzoom: TIER_ZOOM[2],
    filter: ["all", ["==", ["geometry-type"], "Polygon"], ["in", ["get", "kind"], ["literal", ["lake", "forest", "hills", "marsh"]]]],
    layout: { "text-field": ["get", "name"], "text-font": ITALIC, "text-size": 12, "text-max-width": 7 },
    paint: { "text-color": ["match", ["get", "kind"], "lake", "#3d6b92", "forest", "#4a6741", "#6e5a42"], ...HALO },
  },
  {
    id: "places-entries",
    type: "symbol",
    source: "places",
    layout: { "text-field": ["get", "name"], "text-font": BOLD, "text-size": 12.5, "text-max-width": 8, ...AROUND_DOT },
    paint: { "text-color": "#2b2620", ...HALO },
  },
  // Dots last: MapLibre places the top layers first, so every label below keeps off them.
  dotLayer("places-site-dot", "basemap", "site", PLACE_ZOOM.site, placeFilter("site")),
  dotLayer("places-town-dot", "basemap", "town", PLACE_ZOOM.town, placeFilter("town")),
  dotLayer("places-city-dot", "basemap", "city", PLACE_ZOOM.city, placeFilter("city")),
  dotLayer("places-entries-dot", "places", "entry", 0),
];

// The sea's ripples along the coast, fainter as they go out: [pixels out, opacity].
const RIPPLES = [[4, 0.35], [8, 0.2], [13, 0.1]] as const;

// In drawing order: land first, so everything else sits on it, then the relief's colour, the woods
// and the shading over them; the base map under the entries; labels last.
export const LAYERS: AddLayerObject[] = [
  { id: "sea", type: "fill", source: "sea", paint: { "fill-color": SEA } },
  {
    id: "land",
    type: "fill",
    source: "features",
    filter: ["==", ["get", "kind"], "land"],
    paint: { "fill-color": LAND },
  },
  RELIEF_TINT,
  ...areaLayers("basemap"),
  ...areaLayers("features"),
  RELIEF_SHADE,
  ...lakeLayers("basemap"),
  ...lakeLayers("features"),
  ...RIPPLES.map(([offset, opacity], i): AddLayerObject => ({
    id: `coast-ripple-${i + 1}`,
    type: "line",
    source: "coast",
    // The sea is on the right of the coast's lines, where a positive offset draws.
    paint: { "line-color": SHORE, "line-opacity": opacity, "line-width": 0.8, "line-offset": offset },
  })),
  { id: "coast", type: "line", source: "coast", paint: { "line-color": SHORE, "line-width": 1.2 } },
  ...lineLayers("basemap"),
  ...lineLayers("features"),
  {
    id: "regions-fill",
    type: "fill",
    source: "regions",
    paint: { "fill-color": "#c9a96e", "fill-opacity": 0.15 },
  },
  {
    id: "regions-outline",
    type: "line",
    source: "regions",
    paint: { "line-color": "#8a6a45", "line-width": 1.5, "line-dasharray": [3, 2] },
  },
  {
    id: "journeys",
    type: "line",
    source: "journeys",
    paint: { "line-color": "#a33a2a", "line-width": 2.5, "line-dasharray": [2, 1.5] },
  },
  { id: "haze", type: "raster", source: "haze", paint: { "raster-fade-duration": 0 } },
  ...LABELS,
];
