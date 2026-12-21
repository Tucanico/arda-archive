import {
  BufferAttribute,
  BufferGeometry,
  Box3,
  CanvasTexture,
  Color,
  DoubleSide,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  SRGBColorSpace,
  Vector3,
} from "three";
import { MILES_PER_DEGREE } from "../../src/geo.ts";
import { METRES_PER_MILE, RELIEF_MAXZOOM, TILE_SIZE, column, decodeHeight, latitude, reliefTiles, row, type Tile } from "../../src/tiles.ts";

// The 3D ground: the relief's heights (/relief/) as meshes, coloured by the painting (/painting/) with
// rivers, roads and borders drawn over it (drape.ts). Tiles near the camera are finer than those far
// off: a tile gives way to its four children when its points would cover more than SPLIT pixels on
// screen. The world is in miles: x east, y up, z south.

/** Heights are drawn this many times higher than the relief makes them, as LotR Project's are. */
export const EXAGGERATION = 1.5;
// Squares across a tile's mesh: one for every two points of its heights.
const SEGMENTS = 128;
// The size of a tile's texture: twice the painting's, so the lines drawn on it stay sharp.
export const TEXTURE_SIZE = 512;
const SPLIT = 1.5;
// Loaded tiles kept for when the camera comes back (each texture takes about 1.4 MB of the graphics
// card's memory, which phones have little of), and tiles loaded at once.
const KEEP = 60;
const LOADING = 6;
// The heights of the relief stay under this, in miles, before exaggeration.
const HIGHEST = 25;

type Node = {
  tile: Tile;
  key: string;
  state: "idle" | "loading" | "ready";
  box: Box3;
  mesh?: Mesh;
  // Heights in miles as drawn (exaggerated), TILE_SIZE by TILE_SIZE.
  heights?: Float32Array;
  used: number;
};

export type Drape = (context: CanvasRenderingContext2D, tile: Tile) => void;

export class Ground {
  readonly group = new Group();
  // Bumped whenever a tile is loaded, so labels know to look up their heights again.
  version = 0;
  private readonly nodes = new Map<string, Node>();
  private readonly available: Set<string>;
  private readonly roots: Tile[];
  private readonly haze: MeshBasicMaterial;
  private readonly frustum = new Frustum();
  private wanted: Node[] = [];
  private loading = 0;
  private frame = 0;
  private readonly drape: Drape;
  private readonly anisotropy: number;
  private readonly changed: () => void;

  constructor(bounds: [number, number, number, number], haze: string, drape: Drape, anisotropy: number, changed: () => void) {
    const tiles = reliefTiles(bounds);
    this.available = new Set(tiles.map(keyOf));
    // The deepest zoom at which four tiles or fewer cover the map.
    const rootZoom = Math.max(...[...Array(RELIEF_MAXZOOM + 1).keys()].filter((z) => tiles.filter((t) => t.z === z).length <= 4));
    this.roots = tiles.filter((t) => t.z === rootZoom);
    this.haze = new MeshBasicMaterial({ color: new Color(haze) });
    this.drape = drape;
    this.anisotropy = anisotropy;
    this.changed = changed;
  }

  /** Shows the tiles fit for this view, and starts loading those it lacks. */
  update(camera: PerspectiveCamera, viewportHeight: number): void {
    this.frame++;
    this.frustum.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const pixelsPerMile = viewportHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.wanted = [];
    const shown = this.roots.flatMap((tile) => this.choose(tile, camera.position, pixelsPerMile).tiles);
    for (const child of this.group.children) child.visible = false;
    for (const node of shown) {
      if (node.mesh) node.mesh.visible = true;
      node.used = this.frame;
    }
    this.load(camera.position);
    this.forget();
  }

  /** The height of the ground as drawn at x miles east and y miles north, from the finest tile loaded. */
  heightAt(x: number, y: number): number {
    const [lng, lat] = [x / MILES_PER_DEGREE, y / MILES_PER_DEGREE];
    for (let z = RELIEF_MAXZOOM; z >= 0; z--) {
      const [c, r] = [column(lng, z), row(lat, z)];
      const node = this.nodes.get(`${z}/${Math.floor(c)}/${Math.floor(r)}`);
      if (node?.heights) return sample(node.heights, (c % 1) * TILE_SIZE - 0.5, (r % 1) * TILE_SIZE - 0.5);
    }
    return 0;
  }

  // The tiles to draw for this tile's part of the map, and whether they are all loaded. A tile whose
  // children aren't all loaded is drawn in their place.
  private choose(tile: Tile, eye: Vector3, pixelsPerMile: number): { ready: boolean; tiles: Node[] } {
    const node = this.node(tile);
    if (!this.frustum.intersectsBox(node.box)) return { ready: true, tiles: [] };
    if (!this.available.has(node.key)) {
      // Beyond the map's frame there are no tiles: only haze, at sea level.
      node.mesh ??= this.add(new Mesh(flat(tile), this.haze));
      node.state = "ready";
      return { ready: true, tiles: [node] };
    }
    const miles = ((360 / 2 ** tile.z) * MILES_PER_DEGREE) / TILE_SIZE;
    const pixels = (miles * pixelsPerMile) / Math.max(1e-6, node.box.distanceToPoint(eye));
    if (tile.z < RELIEF_MAXZOOM && pixels > SPLIT) {
      const children = [0, 1, 2, 3].map((i) => this.choose({ z: tile.z + 1, x: 2 * tile.x + (i % 2), y: 2 * tile.y + (i >> 1) }, eye, pixelsPerMile));
      if (children.every((c) => c.ready)) return { ready: true, tiles: children.flatMap((c) => c.tiles) };
    }
    if (node.state === "idle") this.wanted.push(node);
    return node.state === "ready" ? { ready: true, tiles: [node] } : { ready: false, tiles: [] };
  }

  private node(tile: Tile): Node {
    const key = keyOf(tile);
    let node = this.nodes.get(key);
    if (!node) {
      const [west, east] = [tile.x, tile.x + 1].map((x) => ((x / 2 ** tile.z) * 360 - 180) * MILES_PER_DEGREE) as [number, number];
      const [north, south] = [tile.y, tile.y + 1].map((y) => latitude(y / 2 ** tile.z) * MILES_PER_DEGREE) as [number, number];
      const box = new Box3(new Vector3(west, 0, -north), new Vector3(east, HIGHEST * EXAGGERATION, -south));
      node = { tile, key, state: "idle", box, used: 0 };
      this.nodes.set(key, node);
    }
    return node;
  }

  // Coarse tiles first, as finer ones are drawn in their place until they arrive; then the nearest.
  private load(eye: Vector3): void {
    this.wanted.sort((a, b) => a.tile.z - b.tile.z || a.box.distanceToPoint(eye) - b.box.distanceToPoint(eye));
    for (const node of this.wanted) {
      if (this.loading >= LOADING) break;
      this.loading++;
      node.state = "loading";
      this.fetch(node)
        .catch((error: unknown) => {
          console.warn(`Tile ${node.key} could not be loaded, so haze stands in for it.`, error);
          node.mesh = this.add(new Mesh(flat(node.tile), this.haze));
        })
        .finally(() => {
          node.state = "ready";
          this.loading--;
          this.version++;
          this.changed();
        });
    }
  }

  private async fetch(node: Node): Promise<void> {
    const { z, x, y } = node.tile;
    const [relief, painting] = await Promise.all([image(`/relief/${z}/${x}/${y}.png`), image(`/painting/${z}/${x}/${y}.png`)]);

    const pixels = canvas(TILE_SIZE).getContext("2d", { willReadFrequently: true });
    if (!pixels) throw new Error("No 2D canvas");
    pixels.drawImage(relief, 0, 0);
    const rgb = pixels.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
    const heights = new Float32Array(TILE_SIZE * TILE_SIZE);
    let highest = 0;
    for (let i = 0; i < heights.length; i++) {
      const h = (decodeHeight(rgb[i * 4] ?? 0, rgb[i * 4 + 1] ?? 0, rgb[i * 4 + 2] ?? 0) / METRES_PER_MILE) * EXAGGERATION;
      heights[i] = h;
      highest = Math.max(highest, h);
    }

    const texture = canvas(TEXTURE_SIZE);
    const context = texture.getContext("2d");
    if (!context) throw new Error("No 2D canvas");
    context.imageSmoothingQuality = "high";
    context.drawImage(painting, 0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    this.drape(context, node.tile);
    relief.close();
    painting.close();

    const map = new CanvasTexture(texture);
    map.colorSpace = SRGBColorSpace;
    // Seen from low down the ground is steeply foreshortened: without this it blurs a few miles off.
    map.anisotropy = this.anisotropy;
    node.heights = heights;
    node.box.max.y = highest + 0.1;
    // Both sides, for the skirts, which face out or in depending on the edge.
    node.mesh = this.add(new Mesh(surface(node.tile, heights), new MeshBasicMaterial({ map, side: DoubleSide })));
  }

  private add(mesh: Mesh): Mesh {
    mesh.visible = false;
    this.group.add(mesh);
    return mesh;
  }

  // Lets go of the tiles shown longest ago, beyond KEEP of them.
  private forget(): void {
    const loaded = [...this.nodes.values()].filter((n) => n.mesh && this.available.has(n.key) && n.used < this.frame);
    loaded.sort((a, b) => a.used - b.used);
    for (const node of loaded.slice(0, Math.max(0, loaded.length - KEEP))) {
      const mesh = node.mesh;
      if (!mesh) continue;
      this.group.remove(mesh);
      mesh.geometry.dispose();
      const material = mesh.material as MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
      this.nodes.delete(node.key);
    }
  }
}

function keyOf({ z, x, y }: Tile): string {
  return `${z}/${x}/${y}`;
}

async function image(url: string): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  // No colour management: the heights are numbers, not colours.
  return createImageBitmap(await response.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
}

function canvas(size: number): HTMLCanvasElement {
  const element = document.createElement("canvas");
  [element.width, element.height] = [size, size];
  return element;
}

// A height between the points of the heights, which stand at the middle of each.
function sample(heights: Float32Array, col: number, row: number): number {
  const last = TILE_SIZE - 1;
  const [c, r] = [Math.max(0, Math.min(last, col)), Math.max(0, Math.min(last, row))];
  const [c0, r0] = [Math.min(last - 1, Math.floor(c)), Math.min(last - 1, Math.floor(r))];
  const [fc, fr] = [c - c0, r - r0];
  const at = (cc: number, rr: number) => heights[rr * TILE_SIZE + cc] ?? 0;
  const top = at(c0, r0) * (1 - fc) + at(c0 + 1, r0) * fc;
  const bottom = at(c0, r0 + 1) * (1 - fc) + at(c0 + 1, r0 + 1) * fc;
  return top * (1 - fr) + bottom * fr;
}

// A tile's mesh: its heights on a grid, ringed by a skirt hanging below its edges, which hides the
// cracks where it meets a coarser or finer neighbour whose edge is a little higher or lower.
function surface(tile: Tile, heights: Float32Array): BufferGeometry {
  const side = SEGMENTS + 3;
  const skirt = ((360 / 2 ** tile.z) * MILES_PER_DEGREE) / 15;
  return grid(tile, side, (i, j) => {
    const [u, v] = [Math.max(0, Math.min(SEGMENTS, i - 1)) / SEGMENTS, Math.max(0, Math.min(SEGMENTS, j - 1)) / SEGMENTS];
    const edge = i === 0 || j === 0 || i === side - 1 || j === side - 1;
    return [u, v, sample(heights, u * TILE_SIZE - 0.5, v * TILE_SIZE - 0.5) - (edge ? skirt : 0)];
  });
}

function flat(tile: Tile): BufferGeometry {
  return grid(tile, 2, (i, j) => [i, j, 0]);
}

// A grid of side by side points, each at a fraction u across the tile and v down it, at a height.
function grid(tile: Tile, side: number, point: (i: number, j: number) => [number, number, number]): BufferGeometry {
  const n = 2 ** tile.z;
  const positions = new Float32Array(side * side * 3);
  const uvs = new Float32Array(side * side * 2);
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const [u, v, height] = point(i, j);
      const k = j * side + i;
      positions[k * 3] = (((tile.x + u) / n) * 360 - 180) * MILES_PER_DEGREE;
      positions[k * 3 + 1] = height;
      positions[k * 3 + 2] = -latitude((tile.y + v) / n) * MILES_PER_DEGREE;
      [uvs[k * 2], uvs[k * 2 + 1]] = [u, 1 - v];
    }
  }
  const indices: number[] = [];
  for (let j = 0; j < side - 1; j++) {
    for (let i = 0; i < side - 1; i++) {
      const k = j * side + i;
      indices.push(k, k + side, k + 1, k + 1, k + side, k + side + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}
