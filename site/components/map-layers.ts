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
// MapLibre doesn't export its filter type.
type Filter = Extract<AddLayerObject, { type: "circle" }>["filter"];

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

// Places from the base map (`kind: place`), sized city, town or site.
function placeLayers(size: "city" | "town" | "site", minzoom: number): AddLayerObject[] {
  const filter: Filter = ["all", ["==", ["get", "kind"], "place"], ["==", ["get", "size"], size]];
  return [
    {
      id: `places-${size}-dot`,
      type: "circle",
      source: "basemap",
      minzoom,
      filter,
      paint: { "circle-radius": size === "city" ? 3.5 : size === "town" ? 2.8 : 2.2, "circle-color": "#2b2620", "circle-stroke-color": "#f3ecdc", "circle-stroke-width": 1.2 },
    },
    {
      id: `places-${size}`,
      type: "symbol",
      source: "basemap",
      minzoom,
      filter,
      layout: {
        "text-field": ["get", "name"],
        "text-font": REGULAR,
        "text-size": size === "city" ? 13 : size === "town" ? 12 : 11,
        "text-anchor": "left",
        "text-offset": [0.6, 0],
        "text-max-width": 8,
      },
      paint: { "text-color": "#2b2620", ...HALO },
    },
  ];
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
  ...placeLayers("site", 9.5),
  nameLayer(2),
  ...placeLayers("town", 8.5),
  ...placeLayers("city", 7),
  nameLayer(1),
  {
    id: "regions-names",
    type: "symbol",
    source: "regions",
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
    id: "places-entries-dot",
    type: "circle",
    source: "places",
    paint: { "circle-radius": 4, "circle-color": "#2b2620", "circle-stroke-color": "#f3ecdc", "circle-stroke-width": 1.5 },
  },
  {
    id: "places-entries",
    type: "symbol",
    source: "places",
    layout: {
      "text-field": ["get", "name"],
      "text-font": BOLD,
      "text-size": 12.5,
      "text-anchor": "left",
      "text-offset": [0.6, 0],
      "text-max-width": 8,
    },
    paint: { "text-color": "#2b2620", ...HALO },
  },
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
