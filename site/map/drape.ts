import { MILES_PER_DEGREE, type BaseMap, type MapData } from "../../src/geo.ts";
import { column, latitude, row, type Tile } from "../../src/tiles.ts";
import { TEXTURE_SIZE } from "./ground.ts";

// Rivers, roads, borders, walls, regions, journeys and the coast, drawn onto each tile of the ground as
// it loads, so they lie on the hills and pass behind them. A tile is shown about as large as its
// texture (ground.ts), so widths are given in screen pixels and drawn PIXEL texture points wide.
const PIXEL = 1.9;

export const HAZE = "#d4cdb2";
const SHORE = "#4f5d56";

type Position = [number, number];
type Style = { colour: string; opacity?: number; width: (z: number) => number; dash?: number[]; round?: boolean };
type Shape = { lines: Position[][]; box: [number, number, number, number]; fill?: { colour: string; opacity: number }; style?: Style };

// About the zoom of the old flat map at which a tile of zoom z was shown at its own size.
const zoomOf = (z: number) => z - 0.9;
const fixed = (width: number) => () => width;

// River widths come from their `w` in miles: the line is about half as wide as the river.
const riverCore = (w: number) => (z: number) => Math.max(0.45, (0.56 * w) / milesPerPixel(z));
const riverEdge = (w: number) => (z: number) => riverCore(w)(z) + 1.6;
// Screen pixels per mile on a tile of zoom z, shown at its usual size.
const milesPerPixel = (z: number) => ((360 / 2 ** z) * MILES_PER_DEGREE) / (TEXTURE_SIZE / PIXEL);

/** What to draw on the ground, in order: the coast, the base map's lines under the entries', regions,
 * journeys, and haze over the frame's edges. */
export function drapeFor(data: MapData, basemap: BaseMap): (context: CanvasRenderingContext2D, tile: Tile) => void {
  const shapes: Shape[] = [];
  const add = (geometry: { type: string; coordinates: unknown }, extra: Omit<Shape, "lines" | "box">) => {
    const lines = linesOf(geometry);
    if (lines.length > 0) shapes.push({ lines, box: boxOf(lines), ...extra });
  };

  for (const f of data.coast.features) add(f.geometry, { style: { colour: SHORE, opacity: 0.8, width: fixed(0.9) } });
  for (const source of [basemap.features, data.features.features]) {
    const of = (...kinds: string[]) => source.filter((f) => kinds.includes(String(f.properties.kind)));
    for (const f of of("border")) add(f.geometry, { style: { colour: "#8a6a45", opacity: 0.6, width: fixed(0.8), dash: [1, 2] } });
    for (const f of of("wall", "hedge")) {
      add(f.geometry, { style: { colour: f.properties.kind === "hedge" ? "#6f8a5a" : "#5a4a3a", width: fixed(1.2) } });
    }
    const rivers = of("river").map((f) => [f, Number(f.properties.w ?? 1.5)] as const);
    // Thin rivers in a darker edge, as on LotR Project's map.
    for (const [f, w] of rivers) add(f.geometry, { style: { colour: "#4f636b", opacity: 0.85, width: riverEdge(w), round: true } });
    for (const [f, w] of rivers) add(f.geometry, { style: { colour: "#8299a0", width: riverCore(w), round: true } });
    // Dots: dashes of no length with round ends.
    const road = (z: number) => 0.8 + (1.4 * Math.max(0, Math.min(6, zoomOf(z) - 6))) / 6;
    for (const f of of("road")) add(f.geometry, { style: { colour: "#4a3b28", opacity: 0.8, width: road, dash: [0, 2.2], round: true } });
  }
  for (const f of data.regions.features) {
    add(f.geometry, { fill: { colour: "#c9a96e", opacity: 0.15 }, style: { colour: "#8a6a45", width: fixed(1.5), dash: [3, 2] } });
  }
  for (const f of data.journeys.features) add(f.geometry, { style: { colour: "#a33a2a", width: fixed(2.5), dash: [2, 1.5] } });
  const haze = data.frame && hazeOver(data.frame);

  return (context, tile) => {
    const [west, north] = [lngOf(tile.x, tile.z), latOf(tile.y, tile.z)];
    const [east, south] = [lngOf(tile.x + 1, tile.z), latOf(tile.y + 1, tile.z)];
    const at = ([lng, lat]: Position): Position => [(column(lng, tile.z) - tile.x) * TEXTURE_SIZE, (row(lat, tile.z) - tile.y) * TEXTURE_SIZE];
    for (const shape of shapes) {
      // Lines a little past the tile still reach into it with their width.
      const [w, s, e, n] = shape.box;
      const margin = (east - west) * 0.05;
      if (w > east + margin || e < west - margin || s > north + margin || n < south - margin) continue;
      // Whole lines, not just their part in the tile, so dashes line up with the neighbouring tiles'.
      context.beginPath();
      for (const line of shape.lines) {
        line.forEach((p, i) => (i === 0 ? context.moveTo(...at(p)) : context.lineTo(...at(p))));
      }
      if (shape.fill) {
        context.globalAlpha = shape.fill.opacity;
        context.fillStyle = shape.fill.colour;
        context.fill("evenodd");
      }
      const style = shape.style;
      if (style) {
        const width = style.width(tile.z) * PIXEL;
        context.globalAlpha = style.opacity ?? 1;
        context.strokeStyle = style.colour;
        context.lineWidth = width;
        context.lineCap = style.round ? "round" : "butt";
        context.lineJoin = style.round ? "round" : "miter";
        context.setLineDash((style.dash ?? []).map((d) => d * width));
        context.stroke();
      }
    }
    context.globalAlpha = 1;
    context.setLineDash([]);
    if (haze) {
      const [[hw, hs], [he, hn]] = haze.corners;
      const [x0, y0] = at([hw, hn]);
      const [x1, y1] = at([he, hs]);
      context.drawImage(haze.image, x0, y0, x1 - x0, y1 - y0);
    }
  };
}

// The copied map stops in straight lines on three sides. As on LotR Project's map, its edges fade into
// haze: clear in the middle and the colour of the haze within FADE miles of the frame's edges, reaching
// BEYOND miles past them to cover the edges' own lines.
const FADE = 110;
const BEYOND = 30;

function hazeOver([[west, south], [east, north]]: [Position, Position]): { image: HTMLCanvasElement; corners: [Position, Position] } {
  const size = 512;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [size, size];
  const beyond = BEYOND / MILES_PER_DEGREE;
  [west, south, east, north] = [west - beyond, south - beyond, east + beyond, north + beyond];
  const [width, height] = [(east - west) * MILES_PER_DEGREE, (north - south) * MILES_PER_DEGREE];
  const context = canvas.getContext("2d");
  if (context) {
    const image = context.createImageData(size, size);
    const rgb = [1, 3, 5].map((i) => parseInt(HAZE.slice(i, i + 2), 16));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [mx, my] = [((x + 0.5) / size) * width, ((y + 0.5) / size) * height];
        const t = Math.max(0, Math.min(1, (Math.min(mx, width - mx, my, height - my) - BEYOND) / FADE));
        image.data.set([...rgb, Math.round(255 * (1 - t * t * (3 - 2 * t)))], (y * size + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
  }
  return { image: canvas, corners: [[west, south], [east, north]] };
}

function lngOf(x: number, z: number): number {
  return (x / 2 ** z) * 360 - 180;
}

function latOf(y: number, z: number): number {
  return latitude(y / 2 ** z);
}

function linesOf(g: { type: string; coordinates: unknown }): Position[][] {
  switch (g.type) {
    case "LineString":
      return [g.coordinates as Position[]];
    case "MultiLineString":
    case "Polygon":
      return g.coordinates as Position[][];
    case "MultiPolygon":
      return (g.coordinates as Position[][][]).flat();
    default:
      return [];
  }
}

function boxOf(lines: Position[][]): [number, number, number, number] {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of lines.flat()) [w, s, e, n] = [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)];
  return [w, s, e, n];
}
