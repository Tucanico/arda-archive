import { Matrix4, PerspectiveCamera, Vector3 } from "three";
import { MILES_PER_DEGREE, labelPoint, type BaseMap, type MapData } from "../../src/geo.ts";
import type { Geometry } from "../../src/schema.ts";

// Names over the 3D view, as HTML text in IM Fell English, LotR Project's font. Each label has a
// zoom from which it shows, as on the old flat map, worked out at its own distance: names near the
// camera show from further out than names on the horizon. Where labels collide the one placed first
// stays, so SPECS run from the most important to the least.

type Font = "regular" | "italic" | "caps";
type Dot = keyof typeof DOTS;
type Spec = {
  text: string;
  // Miles east and north.
  x: number;
  y: number;
  font: Font;
  // Size in pixels at the zoom of the middle of the view.
  size: (zoom: number) => number;
  spacing?: number;
  colour: string;
  minZoom: number;
  // Widest line, in ems, before the name wraps.
  wrap?: number;
  dot?: Dot;
  // Beside its dot, off its middle when that is crowded, or along a line or range.
  placement: "point" | "dot" | "off-middle" | "along";
  // East and north: the direction the text runs, for names along a line or range.
  direction?: [number, number];
  // Ems above its line.
  above?: number;
};

const TIER_ZOOM = { 1: 0, 2: 7.8, 3: 8.8, 4: 9.8 } as const;
const PLACE_ZOOM = { city: 7, town: 8.5, site: 9.5 } as const;
// [fill radius, ring width] in pixels.
const DOTS = { entry: [4, 1.5], city: [3.5, 1.2], town: [2.8, 1.2], site: [2.2, 1.2] } as const;
// A place's name goes right of its dot, else upper or lower right, above, below, then on the left:
// [fraction of the label's width and height its anchor sits at, offset in ems].
const AROUND_DOT: [number, number, number, number][] = [
  [0, 0.5, 0.75, 0], [0, 1, 0.7, -0.7], [0, 0, 0.7, 0.7], [0.5, 1, 0, -0.7], [0.5, 0, 0, 0.7],
  [1, 0.5, -0.75, 0], [1, 1, -0.7, -0.7], [1, 0, -0.7, 0.7],
];
const OFF_MIDDLE: [number, number, number, number][] = [[0.5, 0.5, 0, 0], [0.5, 0, 0, 2.5], [0.5, 1, 0, -2.5]];
// MapLibre's scale: miles per pixel at zoom 0.
const ZOOM_0 = (360 * MILES_PER_DEGREE) / 512;
// A line gets a name every this many miles.
const NAME_EVERY = 350;

const between = (zoom: number, z0: number, a: number, z1: number, b: number) =>
  a + ((b - a) * Math.max(0, Math.min(1, (zoom - z0) / (z1 - z0))));

export function labelSpecs(data: MapData, basemap: BaseMap): Spec[] {
  const miles = ([lng, lat]: number[]): [number, number] => [(lng ?? 0) * MILES_PER_DEGREE, (lat ?? 0) * MILES_PER_DEGREE];
  const points = (features: { geometry: { type: string; coordinates: unknown } }[]) =>
    features.flatMap((f) => (f.geometry.type === "Point" ? [miles(f.geometry.coordinates as number[])] : []));
  const base = (test: (p: Record<string, string | number>) => boolean) => basemap.features.filter((f) => test(f.properties));

  const entries = data.places.features.flatMap((f): Spec[] => {
    const [at] = points([f]);
    return at ? [{ text: String(f.properties.name), x: at[0], y: at[1], font: "regular", size: () => 15, colour: "#1f1a12", minZoom: 0, wrap: 8, dot: "entry", placement: "dot" }] : [];
  });
  const areas = data.features.features.flatMap((f): Spec[] => {
    if (!["lake", "forest", "hills", "marsh"].includes(String(f.properties.kind))) return [];
    const at = f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon" ? labelPoint(f.geometry as Geometry) : undefined;
    if (!at) return [];
    const colour = { lake: "#40596a", forest: "#3e4a2e" }[String(f.properties.kind)] ?? "#4e3f2e";
    const [x, y] = miles(at);
    return [{ text: String(f.properties.name), x, y, font: "italic", size: () => 13, colour, minZoom: TIER_ZOOM[2], wrap: 7, placement: "point" }];
  });
  const regions = data.regionNames.features.flatMap((f): Spec[] => {
    const [at] = points([f]);
    return at
      ? [{ text: String(f.properties.name), x: at[0], y: at[1], font: "caps", spacing: 0.2, size: (z) => between(z, 6, 11, 10, 16), colour: "#3a3022", minZoom: 0, placement: "off-middle" }]
      : [];
  });
  const names = (tier: 1 | 2 | 3 | 4) =>
    base((p) => p.kind === "name" && p.tier === tier && p.class !== "district").flatMap((f): Spec[] => {
      const [at] = points([f]);
      if (!at) return [];
      const kind = String(f.properties.class);
      const rotate = Number(f.properties.rotate ?? 0);
      const radians = (rotate * Math.PI) / 180;
      return [{
        text: String(f.properties.name),
        x: at[0],
        y: at[1],
        font: ["realm", "land", "range"].includes(kind) ? "caps" : "italic",
        spacing: ({ realm: 0.35, land: 0.2, range: 0.15, water: 0.08, sea: 0.08 } as Record<string, number>)[kind] ?? 0.04,
        size: (z) => between(z, 6, kind === "realm" || kind === "sea" ? 12 : 10, 10, ({ realm: 21, sea: 18, land: 15 } as Record<string, number>)[kind] ?? 14),
        colour: kind === "water" || kind === "sea" ? "#40596a" : kind === "forest" ? "#3e4a2e" : ["hills", "range", "peak"].includes(kind) ? "#4e3f2e" : "#3a3022",
        minZoom: TIER_ZOOM[tier],
        wrap: 7,
        // Turned clockwise by `rotate` degrees, as MapLibre did, but with the map, not the screen.
        ...(rotate ? { placement: "along" as const, direction: [Math.cos(radians), -Math.sin(radians)] as [number, number] } : { placement: "point" as const }),
      }];
    });
  const places = (size: keyof typeof PLACE_ZOOM) =>
    base((p) => p.kind === "place" && p.size === size).flatMap((f): Spec[] => {
      const [at] = points([f]);
      const px = { city: 14, town: 13, site: 12 }[size];
      return at ? [{ text: String(f.properties.name), x: at[0], y: at[1], font: "regular", size: () => px, colour: "#2a2419", minZoom: PLACE_ZOOM[size], wrap: 8, dot: size, placement: "dot" }] : [];
    });
  const districts = base((p) => p.kind === "name" && p.class === "district").flatMap((f): Spec[] => {
    const [at] = points([f]);
    return at ? [{ text: String(f.properties.name), x: at[0], y: at[1], font: "caps", spacing: 0.15, size: (z) => between(z, 9.5, 11, 12, 14), colour: "#5a4b37", minZoom: 9.5, placement: "point" }] : [];
  });
  const alongLines = (kind: "river" | "road") =>
    [...basemap.features, ...data.features.features].flatMap((f): Spec[] => {
      if (f.properties.kind !== kind || !f.properties.name) return [];
      const lines = f.geometry.type === "LineString" ? [f.geometry.coordinates as number[][]] : f.geometry.type === "MultiLineString" ? (f.geometry.coordinates as number[][][]) : [];
      return lines.flatMap((line) => namesAlong(line.map(miles), NAME_EVERY)).map(([x, y, direction]) => ({
        text: String(f.properties.name),
        x,
        y,
        direction,
        font: kind === "river" ? ("italic" as const) : ("regular" as const),
        size: () => (kind === "river" ? 12.5 : 11.5),
        spacing: 0.05,
        colour: kind === "river" ? "#40596a" : "#5a4630",
        minZoom: kind === "river" ? 8.5 : 9.5,
        placement: "along" as const,
        ...(kind === "river" && { above: 0.6 }),
      }));
    });

  return [
    ...entries, ...areas, ...regions, ...names(1), ...places("city"), ...places("town"), ...names(2), ...places("site"),
    ...names(3), ...names(4), ...districts, ...alongLines("river"), ...alongLines("road"),
  ];
}

// Points every `every` miles along a line (one at least, in its middle), with the line's direction there.
function namesAlong(line: [number, number][], every: number): [number, number, [number, number]][] {
  const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - (line[i]?.[0] ?? 0), p[1] - (line[i]?.[1] ?? 0)));
  const total = lengths.reduce((a, b) => a + b, 0);
  if (total === 0) return [];
  const count = Math.max(1, Math.floor(total / every));
  const result: [number, number, [number, number]][] = [];
  for (let k = 0; k < count; k++) {
    let left = ((k + 0.5) / count) * total;
    for (let i = 0; i < lengths.length; i++) {
      const length = lengths[i] ?? 0;
      if (left > length && i < lengths.length - 1) {
        left -= length;
        continue;
      }
      const [[ax, ay], [bx, by]] = [line[i] ?? [0, 0], line[i + 1] ?? [0, 0]];
      const t = length ? left / length : 0;
      result.push([ax + (bx - ax) * t, ay + (by - ay) * t, [(bx - ax) / (length || 1), (by - ay) / (length || 1)]]);
      break;
    }
  }
  return result;
}

type Label = { spec: Spec; text: HTMLElement; dot?: HTMLElement; base: number; width: number; height: number; ground: number };
type Box = [number, number, number, number];

export class Labels {
  private readonly layer: HTMLElement;
  private readonly labels: Label[];
  private shown = new Set<HTMLElement>();
  private version = -1;

  private constructor(layer: HTMLElement, labels: Label[]) {
    this.layer = layer;
    this.labels = labels;
  }

  /** Makes the labels in `layer`, once their fonts have loaded so they can be measured. */
  static async create(layer: HTMLElement, specs: Spec[]): Promise<Labels> {
    await Promise.all(['1em "IM Fell English"', 'italic 1em "IM Fell English"', '1em "IM Fell English SC"'].map((f) => document.fonts.load(f)));
    const made = specs.map((spec) => {
      const text = document.createElement("div");
      text.className = `label ${spec.font}`;
      text.textContent = spec.text;
      // The size at zoom 10, the largest any label gets: scaled down from there, it stays sharp.
      const base = spec.size(10);
      text.style.fontSize = `${base}px`;
      text.style.color = spec.colour;
      if (spec.spacing) text.style.letterSpacing = text.style.paddingLeft = `${spec.spacing}em`;
      if (spec.wrap && spec.placement !== "along") text.style.maxWidth = `${spec.wrap}em`;
      else text.style.whiteSpace = "nowrap";
      layer.append(text);
      let dot: HTMLElement | undefined;
      if (spec.dot) {
        const [radius, ring] = DOTS[spec.dot];
        dot = document.createElement("div");
        dot.className = "dot";
        dot.style.width = dot.style.height = `${2 * (radius + ring)}px`;
        dot.style.borderWidth = `${ring}px`;
        layer.append(dot);
      }
      return { spec, text, dot, base };
    });
    // Measured all together, then hidden, so the page lays out once.
    const labels = made.map((m) => ({ ...m, width: m.text.offsetWidth, height: m.text.offsetHeight, ground: 0 }));
    for (const l of labels) {
      l.text.style.display = "none";
      if (l.dot) l.dot.style.display = "none";
    }
    return new Labels(layer, labels);
  }

  /** Places the labels for this view. `heightAt` gives the ground's height; `version` changes with it. */
  update(camera: PerspectiveCamera, target: Vector3, fog: { near: number; far: number }, heightAt: (x: number, y: number) => number, version: number): void {
    const [width, height] = [this.layer.clientWidth, this.layer.clientHeight];
    if (version !== this.version) {
      this.version = version;
      for (const l of this.labels) l.ground = heightAt(l.spec.x, l.spec.y);
    }
    const toView = camera.matrixWorldInverse;
    const project = new Matrix4().multiplyMatrices(camera.projectionMatrix, toView);
    const perMile = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
    const zoomAt = (distance: number) => Math.log2(ZOOM_0 / (distance * perMile));
    const middle = camera.position.distanceTo(target);
    const zoom = zoomAt(middle);
    const point = new Vector3();
    const screen = (x: number, y: number, up: number): [number, number] | undefined => {
      point.set(x, up, -y).applyMatrix4(project);
      return [((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height];
    };

    type Candidate = { label: Label; at: [number, number]; scale: number; opacity: number };
    const candidates: Candidate[] = [];
    for (const label of this.labels) {
      const { x, y } = label.spec;
      const up = label.ground + 0.3;
      point.set(x, up, -y).applyMatrix4(toView);
      if (point.z > -camera.near) continue;
      const distance = point.length();
      if (zoomAt(distance) < label.spec.minZoom) continue;
      const haze = (distance - fog.near) / (fog.far - fog.near);
      if (haze > 0.6) continue;
      const at = screen(x, y, up);
      if (!at || at[0] < -100 || at[0] > width + 100 || at[1] < -100 || at[1] > height + 100) continue;
      // Nearer labels a little larger, as MapLibre drew them in a tilted view.
      const scale = Math.max(0.6, Math.min(1.4, 0.5 + (0.5 * middle) / distance));
      candidates.push({ label, at, scale, opacity: Math.min(1, (0.6 - haze) / 0.3) });
    }

    const boxes: Box[] = [];
    const free = (box: Box) => !boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
    const shown = new Set<HTMLElement>();
    const show = (element: HTMLElement, transform: string, opacity: number) => {
      element.style.transform = transform;
      element.style.opacity = String(opacity);
      if (!this.shown.has(element)) element.style.display = "";
      shown.add(element);
    };

    // Dots first, always shown: names keep off them.
    for (const { label, at, scale, opacity } of candidates) {
      if (!label.dot || !label.spec.dot) continue;
      const [radius, ring] = DOTS[label.spec.dot];
      const half = (radius + ring) * scale;
      boxes.push([at[0] - half, at[1] - half, at[0] + half, at[1] + half]);
      show(label.dot, `translate(${at[0] - half}px, ${at[1] - half}px) scale(${scale})`, opacity);
    }

    for (const { label, at, scale, opacity } of candidates) {
      const { spec } = label;
      const s = (spec.size(zoom) / label.base) * scale;
      const [w, h, em] = [label.width * s, label.height * s, label.base * s];
      if (spec.placement === "along" && spec.direction) {
        const [dx, dy] = spec.direction;
        const ahead = screen(spec.x + dx * 5, spec.y + dy * 5, label.ground + 0.3);
        if (!ahead) continue;
        let angle = Math.atan2(ahead[1] - at[1], ahead[0] - at[0]);
        if (angle > Math.PI / 2) angle -= Math.PI;
        if (angle < -Math.PI / 2) angle += Math.PI;
        const shift = (spec.above ?? 0) * em;
        const [cx, cy] = [at[0] + shift * Math.sin(angle), at[1] - shift * Math.cos(angle)];
        const [hw, hh] = [Math.abs((w / 2) * Math.cos(angle)) + Math.abs((h / 2) * Math.sin(angle)), Math.abs((w / 2) * Math.sin(angle)) + Math.abs((h / 2) * Math.cos(angle))];
        const box: Box = [cx - hw, cy - hh, cx + hw, cy + hh];
        if (!free(box)) continue;
        boxes.push(box);
        show(label.text, `translate(${cx}px, ${cy}px) rotate(${angle}rad) scale(${s}) translate(-50%, -50%)`, opacity);
        continue;
      }
      const anchors = spec.placement === "dot" ? AROUND_DOT : spec.placement === "off-middle" ? OFF_MIDDLE : [[0.5, 0.5, 0, 0] as [number, number, number, number]];
      for (const [ax, ay, ox, oy] of anchors) {
        const [left, top] = [at[0] + ox * em - ax * w, at[1] + oy * em - ay * h];
        const box: Box = [left, top, left + w, top + h];
        if (!free(box)) continue;
        boxes.push(box);
        show(label.text, `translate(${left}px, ${top}px) scale(${s})`, opacity);
        break;
      }
    }

    for (const element of this.shown) if (!shown.has(element)) element.style.display = "none";
    this.shown = shown;
  }
}
