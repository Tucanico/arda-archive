import type { AddLayerObject } from "maplibre-gl";

// The background is the Sea; land features are drawn over it.
export const SEA = "#bfd3dc";
const LAND = "#efe6d2";
const SHORE = "#6d8a99";

// Areas of one source. Lakes go on top, then mountains, hills, marshes and forests.
function areaLayers(source: string): AddLayerObject[] {
  return [
    {
      id: `${source}-areas`,
      type: "fill",
      source,
      // Multi-shapes count as their simple type here.
      filter: ["all", ["==", ["geometry-type"], "Polygon"], ["!=", ["get", "kind"], "land"]],
      layout: {
        "fill-sort-key": ["match", ["get", "kind"], "lake", 5, "mountains", 4, "hills", 3, "marsh", 2, "forest", 1, 0],
      },
      paint: {
        "fill-color": [
          "match",
          ["get", "kind"],
          "lake", SEA,
          "mountains", "#c2b296",
          "hills", "#ddd1b2",
          "marsh", "#c6cda8",
          "desert", "#e6d3a3",
          "forest",
          [
            "match",
            ["get", "forest"],
            "pine", "#8ea582",
            "dark", "#72886b",
            "old", "#879e78",
            "gold", "#c8bb72",
            "dry", "#b3b585",
            "shrub", "#bac399",
            "#9fb487",
          ],
          "#cccccc",
        ],
      },
    },
    {
      id: `${source}-edges`,
      type: "line",
      source,
      filter: ["all", ["==", ["geometry-type"], "Polygon"], ["in", ["get", "kind"], ["literal", ["lake", "mountains"]]]],
      paint: {
        "line-color": ["match", ["get", "kind"], "lake", SHORE, "#a6937499"],
        "line-width": ["match", ["get", "kind"], "lake", 0.8, 0.6],
      },
    },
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
        "line-color": "#4a7fb5",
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
        "line-color": "#8a6a45",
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

// In drawing order: land first, so everything else sits on it; the base map under the entries; labels last.
export const LAYERS: AddLayerObject[] = [
  {
    id: "land",
    type: "fill",
    source: "features",
    filter: ["==", ["get", "kind"], "land"],
    paint: { "fill-color": LAND },
  },
  ...areaLayers("basemap"),
  ...areaLayers("features"),
  {
    id: "coast",
    type: "line",
    source: "features",
    filter: ["==", ["get", "kind"], "land"],
    paint: { "line-color": SHORE, "line-width": 1.2 },
  },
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
  ...LABELS,
];
