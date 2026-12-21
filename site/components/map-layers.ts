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

// In drawing order: land first, so everything else sits on it; the base map under the entries.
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
];
