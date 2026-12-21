import type { AddLayerObject } from "maplibre-gl";

// The background is the Sea; land features are drawn over it.
export const SEA = "#bfd3dc";
const LAND = "#efe6d2";

// In drawing order: land first, so everything else sits on it.
export const LAYERS: AddLayerObject[] = [
  {
    id: "land",
    type: "fill",
    source: "features",
    filter: ["==", ["get", "kind"], "land"],
    paint: { "fill-color": LAND },
  },
  {
    id: "coast",
    type: "line",
    source: "features",
    filter: ["==", ["get", "kind"], "land"],
    paint: { "line-color": "#6d8a99", "line-width": 1.2 },
  },
  {
    id: "features-fill",
    type: "fill",
    source: "features",
    // Multi-shapes count as their simple type here.
    filter: ["all", ["==", ["geometry-type"], "Polygon"], ["!=", ["get", "kind"], "land"]],
    paint: {
      "fill-color": [
        "match",
        ["get", "kind"],
        "lake", SEA,
        "forest", "#9fb487",
        "marsh", "#b8c4a0",
        "desert", "#e6d3a3",
        "mountains", "#b5a690",
        "hills", "#cdbf9f",
        "#cccccc",
      ],
    },
  },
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
    id: "features-line",
    type: "line",
    source: "features",
    filter: ["==", ["geometry-type"], "LineString"],
    paint: {
      "line-color": ["match", ["get", "kind"], "river", "#4a7fb5", "road", "#8a6a45", "#6b6155"],
      "line-width": ["match", ["get", "kind"], "river", 2.5, 1.5],
    },
  },
  {
    id: "journeys",
    type: "line",
    source: "journeys",
    paint: { "line-color": "#a33a2a", "line-width": 2.5, "line-dasharray": [2, 1.5] },
  },
];
