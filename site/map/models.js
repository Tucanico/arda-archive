// ours: models on the map. The great places (places3d.js) stand in for their markers, and on each journey that is drawn
// one of its travellers (characters.js) walks at the head of the line, or stands at its end. Both keep about the same
// size on screen at any distance, as the names do, and have a light of their own (the land draws with its own shaders).
import * as THREE from "three";
import { MODELS, PLACE_MODELS } from "./places3d.js";
import { makeTraveller, TRAVELLER } from "./characters.js";

// a place's model in pixels, by its size (height, width: the room the names leave it)
const ICON = { city: [40, 34], town: [34, 30], site: [30, 26] };
// a traveller's height in pixels, for a figure of `norm` metres (hobbits count as a little taller than they are)
const WALKER = 36, NORM = { frodo: 1.4, hobbit: 1.4, bilbo: 1.4, gimli: 1.6 };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// as the names grow and shrink a little with distance (createLabels)
const near = (d) => Math.min(1.22, Math.max(0.8, Math.pow(700 / d, 0.2)));

export function createModels({ scene, camera, items, sun, journeys, routes, GEO, CX, CY, meshHeight }) {
  // (three's lights give a white face 1/π of their intensity, and the map does no colour management: hence the numbers)
  const hemi = new THREE.HemisphereLight(0xfff2da, 0x6e5c40, 2.0), dir = new THREE.DirectionalLight(0xfff0d6, 2.3);
  dir.position.copy(sun).multiplyScalar(1000);
  scene.add(hemi, dir, dir.target);
  const group = new THREE.Group(); scene.add(group);
  const v = new THREE.Vector3();

  // the places: a model where a name with a marker is one of PLACE_MODELS; its name keeps clear of it (item.icon)
  const places = [];
  for (const it of items) {
    const id = it.dot && PLACE_MODELS[it.text];
    if (!id) continue;
    const [h, w] = ICON[it.kind] ?? ICON.site;
    it.icon = { h, w };
    const holder = new THREE.Group(); holder.visible = false; holder.position.set(it.wx, it.baseY, it.wz); group.add(holder);
    const p = { it, holder, height: 0, model: null };
    places.push(p);
    // sized by its height, or by its width for a low, wide one (a hill, a town on its mound)
    Promise.resolve(MODELS[id]()).then((m) => { const b = new THREE.Box3().setFromObject(m); p.height = Math.max(b.max.y, 0.55 * Math.max(b.max.x - b.min.x, b.max.z - b.min.z)) || 1; holder.add(m); p.model = m; });
  }

  // the travellers, made when their journey is first drawn
  const walkers = GEO.JOURNEYS.map((j, i) => ({ id: j.id, i, plan: TRAVELLER[j.id] ?? [["frodo"]], figs: new Map() }));
  function figure(w, who) {
    let f = w.figs.get(who);
    if (!f) {
      f = { who, ready: false, holder: new THREE.Group() };
      f.holder.visible = false; group.add(f.holder); w.figs.set(who, f);
      makeTraveller(who).then((g) => {
        const P = g.userData.person;
        f.g = g; f.P = P; f.holder.add(g);
        f.mixer = new THREE.AnimationMixer(P.root);
        f.walk = f.mixer.clipAction(P.clips.Walk_Loop); f.idle = f.mixer.clipAction(P.clips.Idle_Loop);
        f.idle.play(); f.moving = false; f.ready = true;
      });
    }
    return f;
  }

  function update(now, dt, pixelK) {
    for (const p of places) {
      const L = p.it;
      if (!p.model) continue;
      const d = camera.position.distanceTo(p.holder.position), grow = sstep(0.04, 0.45, L.vis ?? 0);
      p.holder.visible = grow > 0.02;
      if (!p.holder.visible) continue;
      p.holder.scale.setScalar(((L.icon.h * near(d) * pixelK * d) / p.height) * grow);
      // turned to the camera, three-quarters on
      p.holder.rotation.y = Math.atan2(camera.position.x - p.holder.position.x, camera.position.z - p.holder.position.z) + 0.45;
      if (p.model.userData.turning) p.model.userData.turning.rotation.y = 0.7 * Math.sin(now / 4200);
    }
    for (const w of walkers) {
      const it = journeys.items.get(w.id), reveal = it.uniforms.uReveal.value, on = it.mesh.visible && reveal > 0;
      // who walks now: the last of the plan whose stop the line has passed
      let who = w.plan[0][0];
      for (const [name, stop] of w.plan) if (stop === undefined || reveal >= routes[w.i].share[stop] - 1e-6) who = name;
      for (const f of w.figs.values()) if (f.who !== who) f.holder.visible = false;
      if (!on) { const f = w.figs.get(who); if (f) f.holder.visible = false; continue; }
      const f = figure(w, who);
      if (!f.ready) continue;
      const [x, y] = journeys.pointAt(w.id, Math.min(1, reveal));
      const [x0, y0] = journeys.pointAt(w.id, Math.max(0, reveal - 0.004)), [x1, y1] = journeys.pointAt(w.id, Math.min(1, reveal + 0.004));
      const wx = x - CX, wz = CY - y;
      f.holder.position.set(wx, meshHeight(wx, wz), wz);
      if (Math.hypot(x1 - x0, y1 - y0) > 1e-6) f.holder.rotation.y = Math.atan2(x1 - x0, -(y1 - y0));
      // brought toward the camera by a place model's size, so that it stands in front of the place it reaches (and of a
      //    hill in the way) where it is on screen
      let d = camera.position.distanceTo(f.holder.position);
      f.holder.position.lerp(camera.position, (ICON.city[0] * pixelK * d) / d);
      d = camera.position.distanceTo(f.holder.position);
      const s = (WALKER * near(d) * pixelK * d) / (NORM[who] ?? 1.85);
      f.holder.scale.setScalar(s);
      f.P.ink.value = (0.9 * pixelK * d) / s;   // an outline about a pixel wide
      f.holder.visible = true;
      // walking while the line is being drawn, standing when it stops
      const moving = it.playing;
      if (moving !== f.moving) {
        f.moving = moving;
        const [from, to] = moving ? [f.idle, f.walk] : [f.walk, f.idle];
        to.reset().play(); from.crossFadeTo(to, 0.25, false);
      }
      f.mixer.update(dt);
      f.g.userData.update();
    }
  }
  return { update };
}
