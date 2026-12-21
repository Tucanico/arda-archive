import type { AddLayerObject, ImageSourceSpecification, SkySpecification, SourceSpecification } from "maplibre-gl";
import { MILES_PER_DEGREE } from "../../src/geo.ts";

// After LotR Project's 3D map. The ground is a painting (src/painting.ts) laid over 3D relief
// (src/relief.ts), both served as tiles by the site; rivers, roads and names are drawn over it here.
// The background is haze, which the map's edges fade into.
export const HAZE = "#d4cdb2";
const SHORE = "#4f5d56";

// ---- Ground ----
export const GROUND_SOURCES: Record<string, SourceSpecification> = {
  relief: { type: "raster-dem", url: "/relief.json", tileSize: 256, encoding: "mapbox" },
  painting: { type: "raster", url: "/painting.json", tileSize: 256 },
};
// The heights are drawn as they are: src/relief.ts already makes them tall.
export const TERRAIN = { source: "relief", exaggeration: 1 };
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

// ---- Haze ----
// The copied map stops in straight lines on three sides. As on LotR Project's map, its edges fade into
// haze: an image over the frame, clear in the middle and the colour of the haze within FADE miles of
// its edges, where the background takes over. It reaches BEYOND miles past them, to cover the edges'
// own lines.
const FADE = 110;
const BEYOND = 30;

type Position = [number, number];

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

// Lines of one source.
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
    // Rivers are grey-blue with a pale edge.
    // Thin rivers in a darker edge, as on LotR Project's map.
    riverLayer(`${source}-river-edges`, source, "#4f636b", 0.85, 1.6),
    riverLayer(`${source}-rivers`, source, "#8299a0", 1, 0),
    {
      id: `${source}-roads`,
      type: "line",
      source,
      filter: ["==", ["get", "kind"], "road"],
      // Dots: dashes of no length with round ends.
      layout: { "line-cap": "round" },
      paint: {
        "line-color": "#4a3b28",
        "line-opacity": 0.8,
        "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.8, 12, 2.2],
        "line-dasharray": [0, 2.2],
      },
    },
  ];
}

// A river line `more` pixels wider than the river: its `w` in miles (1.5 when missing) at every zoom.
function riverLayer(id: string, source: string, colour: string, opacity: number, more: number): AddLayerObject {
  return {
    id,
    type: "line",
    source,
    filter: ["==", ["get", "kind"], "river"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": colour,
      "line-opacity": opacity,
      "line-width": [
        "interpolate", ["exponential", 2], ["zoom"],
        6, ["+", more, ["max", 0.3, ["*", ["to-number", ["coalesce", ["get", "w"], 1.5]], 0.05]]],
        14, ["+", more, ["max", 0.6, ["*", ["to-number", ["coalesce", ["get", "w"], 1.5]], 13]]],
      ],
    },
  };
}

// ---- Labels ----
// Fonts are glyph files in public/fonts/ (scripts/glyphs.py): IM Fell English, as on LotR Project's map,
// with its small capitals for realms, lands and ranges. Where labels collide MapLibre keeps the one
// in the higher layer, so LABELS runs from the least important to the most. A tier of names starts
// showing at its own zoom: the whole of Middle-earth fits at about 8 on a desktop and 6.6 on a phone.
const REGULAR = ["old-style-regular"];
const ITALIC = ["old-style-italic"];
const CAPS = ["old-style-caps"];
// A soft pale glow, not a hard outline.
const HALO = { "text-halo-color": "#ece4cdb3", "text-halo-width": 1.6, "text-halo-blur": 1.2 };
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
      "text-font": ["match", ["get", "class"], ["realm", "land", "range"], ["literal", CAPS], ["literal", ITALIC]],
      "text-letter-spacing": ["match", ["get", "class"], "realm", 0.35, "land", 0.2, "range", 0.15, ["water", "sea"], 0.08, 0.04],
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
        ["water", "sea"], "#40596a",
        "forest", "#3e4a2e",
        ["hills", "range", "peak"], "#4e3f2e",
        "#3a3022",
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
      "text-size": size === "city" ? 14 : size === "town" ? 13 : 12,
      "text-max-width": 8,
      ...AROUND_DOT,
    },
    paint: { "text-color": "#2a2419", ...HALO },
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
      "text-size": kind === "river" ? 12.5 : 11.5,
      "text-letter-spacing": 0.05,
      "text-max-angle": 30,
      "text-offset": kind === "river" ? [0, -0.6] : [0, 0],
    },
    paint: { "text-color": kind === "river" ? "#40596a" : "#5a4630", ...HALO },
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
      "text-font": CAPS,
      "text-letter-spacing": 0.15,
      "text-size": ["interpolate", ["linear"], ["zoom"], 9.5, 11, 12, 14],
    },
    paint: { "text-color": "#5a4b37", ...HALO },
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
      "text-font": CAPS,
      "text-letter-spacing": 0.2,
      "text-size": ["interpolate", ["linear"], ["zoom"], 6, 11, 10, 16],
      // Region middles are crowded with place names: move the name off them rather than hide it.
      "text-variable-anchor": ["center", "top", "bottom"],
      "text-radial-offset": 2.5,
    },
    paint: { "text-color": "#3a3022", ...HALO },
  },
  {
    // Lakes, forests and hills that are entries. Ranges are named along their line from the base map.
    id: "features-area-names",
    type: "symbol",
    source: "features",
    minzoom: TIER_ZOOM[2],
    filter: ["all", ["==", ["geometry-type"], "Polygon"], ["in", ["get", "kind"], ["literal", ["lake", "forest", "hills", "marsh"]]]],
    layout: { "text-field": ["get", "name"], "text-font": ITALIC, "text-size": 13, "text-max-width": 7 },
    paint: { "text-color": ["match", ["get", "kind"], "lake", "#40596a", "forest", "#3e4a2e", "#4e3f2e"], ...HALO },
  },
  {
    id: "places-entries",
    type: "symbol",
    source: "places",
    layout: { "text-field": ["get", "name"], "text-font": REGULAR, "text-size": 15, "text-max-width": 8, ...AROUND_DOT },
    paint: { "text-color": "#1f1a12", ...HALO },
  },
  // Dots last: MapLibre places the top layers first, so every label below keeps off them.
  dotLayer("places-site-dot", "basemap", "site", PLACE_ZOOM.site, placeFilter("site")),
  dotLayer("places-town-dot", "basemap", "town", PLACE_ZOOM.town, placeFilter("town")),
  dotLayer("places-city-dot", "basemap", "city", PLACE_ZOOM.city, placeFilter("city")),
  dotLayer("places-entries-dot", "places", "entry", 0),
];

// In drawing order: the painted ground, the coast's line, the base map's lines under the entries',
// the haze over the frame's edges, and labels last.
export const LAYERS: AddLayerObject[] = [
  { id: "painting", type: "raster", source: "painting", paint: { "raster-fade-duration": 150 } },
  { id: "coast", type: "line", source: "coast", paint: { "line-color": SHORE, "line-width": 0.9, "line-opacity": 0.8 } },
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
