import { BackSide, Color, Fog, Mesh, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, Spherical, Vector3, WebGLRenderer } from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { MILES_PER_DEGREE, type BaseMap, type MapData } from "../../src/geo.ts";
import { HAZE, drapeFor } from "./drape.ts";
import { Ground } from "./ground.ts";
import { Labels, labelSpecs } from "./labels.ts";

// The 3D map, after LotR Project's: the ground (ground.ts) seen tilted, fading into haze toward the
// horizon, with names over it (labels.ts). Drag to move, right-drag or two fingers to turn and tilt.

// MapLibre's field of view, which the map was first tuned with.
const FOV = 36.87;
// The tilt the map starts at and returns to, from looking straight down, and the most it can tilt.
const PITCH = (55 * Math.PI) / 180;
const MOST_PITCH = (80 * Math.PI) / 180;
const SKY = "#c3cbc4";
// Haze starts and thickens at these multiples of the distance to the middle of the view.
const FOG_NEAR = 1.1;
const FOG_FAR = 4.5;
// Closest the camera gets to the ground, and to the middle of the view, in miles. Closer than CLOSEST
// the finest tiles (RELIEF_MAXZOOM) are stretched so far that the ground blurs and lines turn fat.
const CLEARANCE = 0.5;
const CLOSEST = 100;

type Corners = [[number, number], [number, number]];

export async function startMap(element: HTMLElement): Promise<void> {
  const [data, basemap, relief]: [MapData, BaseMap, { bounds: [number, number, number, number] }] = await Promise.all([
    fetch("/map.json").then((r) => r.json()),
    fetch("/basemap.json").then((r) => r.json()),
    fetch("/relief.json").then((r) => r.json()),
  ]);
  const layer = element.querySelector<HTMLElement>(".labels");
  const compass = element.querySelector<HTMLElement>(".compass");

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.setClearColor(HAZE);
  const canvas = renderer.domElement;
  canvas.className = "ground";
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "Map of Arda in 3D: drag to move, right-drag to turn and tilt, scroll to zoom");
  element.prepend(canvas);

  const scene = new Scene();
  const fog = new Fog(HAZE, 1, 2);
  scene.fog = fog;
  const sky = skyDome();
  scene.add(sky);
  const camera = new PerspectiveCamera(FOV, 1, 1, 10);
  const controls = new MapControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.15;
  controls.zoomToCursor = true;
  controls.maxPolarAngle = MOST_PITCH;
  controls.minDistance = CLOSEST;
  controls.listenToKeyEvents(canvas);

  let labels: Labels | undefined;
  let pending = false;
  const request = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(frame);
  };
  const ground = new Ground(relief.bounds, HAZE, drapeFor(data, basemap), renderer.capabilities.getMaxAnisotropy(), request);
  scene.add(ground.group);

  // The middle of the view stays over the map.
  const [[west, south], [east, north]] = cornersInMiles([[relief.bounds[0], relief.bounds[1]], [relief.bounds[2], relief.bounds[3]]]);
  const keepInside = () => {
    const { target } = controls;
    const shift = new Vector3(Math.min(east, Math.max(west, target.x)) - target.x, 0, Math.min(-south, Math.max(-north, target.z)) - target.z);
    target.add(shift);
    camera.position.add(shift);
  };

  function frame() {
    pending = false;
    controls.update();
    keepInside();
    const lowest = ground.heightAt(camera.position.x, -camera.position.z) + CLEARANCE;
    if (camera.position.y < lowest) camera.position.y = lowest;
    const distance = camera.position.distanceTo(controls.target);
    camera.near = distance / 100;
    camera.far = distance * 40;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    [fog.near, fog.far] = [distance * FOG_NEAR, distance * FOG_FAR];
    sky.position.copy(camera.position);
    sky.scale.setScalar(camera.far * 0.9);
    ground.update(camera, renderer.domElement.clientHeight);
    renderer.render(scene, camera);
    labels?.update(camera, controls.target, fog, (x, y) => ground.heightAt(x, y), ground.version);
    if (compass) compass.style.transform = `rotate(${controls.getAzimuthalAngle()}rad)`;
  }
  controls.addEventListener("change", request);

  new ResizeObserver(() => {
    const [width, height] = [element.clientWidth, element.clientHeight];
    renderer.setSize(width, height);
    camera.aspect = width / height;
    request();
  }).observe(element);
  camera.aspect = element.clientWidth / element.clientHeight;

  // Start over everything drawn, tilted, and close enough that the land fills the screen. Narrow
  // screens can't show all of it across without leaving most of the screen to haze: there the sides
  // are cut off.
  const [[w, s], [e, n]] = data.bounds ? cornersInMiles(data.bounds) : [[west, south], [east, north]];
  controls.target.set((w + e) / 2, 0, -(s + n) / 2);
  const tan = Math.tan((FOV * Math.PI) / 360);
  const across = (e - w) / (2 * tan * camera.aspect);
  const deep = ((n - s) * Math.cos(PITCH)) / (2 * tan);
  const start = Math.min(0.8 * across, Math.max(deep, 0.45 * across));
  controls.maxDistance = 2.5 * start;
  const look = (distance: number, pitch: number, turn: number) => {
    camera.position.setFromSpherical(new Spherical(distance, pitch, turn)).add(controls.target);
    controls.update();
    request();
  };
  look(start, PITCH, 0);

  element.querySelector(".zoom-in")?.addEventListener("click", () => look(camera.position.distanceTo(controls.target) / 1.6, controls.getPolarAngle(), controls.getAzimuthalAngle()));
  element.querySelector(".zoom-out")?.addEventListener("click", () => look(camera.position.distanceTo(controls.target) * 1.6, controls.getPolarAngle(), controls.getAzimuthalAngle()));
  element.querySelector(".north")?.addEventListener("click", () => look(camera.position.distanceTo(controls.target), PITCH, 0));

  if (layer) {
    labels = await Labels.create(layer, labelSpecs(data, basemap));
    request();
  }
}

function cornersInMiles([[w, s], [e, n]]: Corners): Corners {
  return [[w * MILES_PER_DEGREE, s * MILES_PER_DEGREE], [e * MILES_PER_DEGREE, n * MILES_PER_DEGREE]];
}

// A sphere round the camera, the haze's colour at the horizon and below, clearing to the sky above.
function skyDome(): Mesh {
  const material = new ShaderMaterial({
    uniforms: { haze: { value: new Color(HAZE) }, sky: { value: new Color(SKY) } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 haze;
      uniform vec3 sky;
      varying vec3 direction;
      void main() {
        gl_FragColor = vec4(mix(haze, sky, smoothstep(0.0, 0.35, direction.y)), 1.0);
        #include <colorspace_fragment>
      }`,
    side: BackSide,
    depthWrite: false,
  });
  const dome = new Mesh(new SphereGeometry(1, 32, 16), material);
  dome.renderOrder = -1;
  return dome;
}
