// ours: models on the map. The great places (places3d.js) stand in for their markers, and on each journey that is drawn
// one of its travellers (characters.js) walks at the head of the line, or stands at its end; so does the traveller chosen
// to walk a route of the directions (directions.js), or rides it on a horse of horses.js, and at sea sails in a ship of
// places3d.js. Both have a size on the land, so they grow as one comes closer. The places and the ships take the land's
// own light, tint and haze (look, from lotrproject.js); the travellers have a light of their own.
import * as THREE from "three";
import { MODELS, PLACE_MODELS, AGES_MODELS, makeBoat, BOAT_DECK } from "./places3d.js";
import { makeTraveller, TRAVELLER } from "./characters.js";
import { makeHorse, seat, MOUNT } from "./horses.js";

// a place's model by its size: in miles, its height or for a low, wide one (a hill, a town on its mound) half its width;
//    and the fewest pixels it keeps when seen from far
const SIZE = { city: [10, 12], town: [8, 10], site: [7, 9] };
const FACE = 4;   // miles of the line either side of a traveller that set the way it faces
// a traveller's height for a figure of `norm` metres, in miles and the fewest pixels when seen from far (hobbits count as
//    a little taller than they are)
const WALKER = [3.5, 16], NORM = { frodo: 1.4, "frodo-lorien": 1.4, pippin: 1.4, bilbo: 1.4, "bilbo-sting": 1.4, "bilbo-late": 1.4, gimli: 1.6 };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createModels({ scene, camera, items, sun, journeys, routes, GEO, CX, CY, meshHeight, atSea, look = () => {} }) {
  // (three's lights give a white face 1/π of their intensity, and the map does no colour management: hence the numbers)
  const hemi = new THREE.HemisphereLight(0xfff2da, 0x6e5c40, 2.0), dir = new THREE.DirectionalLight(0xfff0d6, 2.3);
  dir.position.copy(sun).multiplyScalar(1000);
  scene.add(hemi, dir, dir.target);
  const group = new THREE.Group(); scene.add(group);
  const v = new THREE.Vector3();

  // the places: a model where a name with a marker is one of PLACE_MODELS (AGES_MODELS on the earlier ages' map); its name
  //    keeps clear of it (item.icon)
  const places = [], specs = GEO.AGE ? AGES_MODELS : PLACE_MODELS;
  for (const it of items) {
    const spec = it.dot && specs[it.text];
    if (!spec) continue;
    // its box on screen in pixels, the room its name keeps clear of (set each frame); iconBox keeps it while the place
    //    icons are switched off (the labels' setIcons), when icon is null and the place is a dot
    it.icon = it.iconBox = { h: 0, w: 0 };
    const holder = new THREE.Group(); holder.visible = false; group.add(holder);
    // on its point, or set forward of it on the land by `forward` miles, the way it faces
    const f = (spec.facing * Math.PI) / 180, fx = it.wx + Math.sin(f) * (spec.forward ?? 0), fz = it.wz - Math.cos(f) * (spec.forward ?? 0);
    holder.position.set(fx, spec.forward ? meshHeight(fx, fz) : it.baseY, fz);
    holder.rotation.y = Math.PI - f;   // its front (+z) the way it faces on the map
    // (spec.size scales its size on the land, not the fewest pixels it keeps, so that a small one still shows from far)
    const [miles, px] = SIZE[it.kind] ?? SIZE.site;
    const p = { it, holder, size: [miles * (spec.size ?? 1), px], height: 0, boxH: 0, boxW: 0, model: null };
    places.push(p);
    Promise.resolve(MODELS[spec.model]()).then((m) => {
      const b = new THREE.Box3().setFromObject(m);
      p.boxH = b.max.y; p.boxW = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
      p.height = Math.max(p.boxH, 0.55 * p.boxW) || 1;
      look(m);
      holder.add(m); p.model = m;
    });
  }

  // the travellers, made when their journey is first drawn, or all at once when the Journeys page first opens (preload);
  //    each walks a line of a JourneyKit (kit), the journeys' or a route's, changing at the stops of its plan (share: where
  //    the stops are along the line)
  const walkers = GEO.JOURNEYS.map((j, i) => ({ kit: journeys, id: j.id, share: routes[i].share, plan: TRAVELLER[j.id] ?? [["frodo"]], figs: new Map() }));
  // the route of the directions: its line (null for none), who goes along it and whether riding (setRoute);
  //    prepare(who, ride) makes that traveller as soon as chosen, so that it is there when the walk or ride starts
  const route = { kit: null, id: "route", share: [], plan: [["frodo"]], ride: false, figs: new Map() };
  walkers.push(route);
  const prepare = (who, ride) => figure(route, who, ride);
  const setRoute = (kit, who, ride = false) => { route.kit = kit; if (who) { route.plan = [[who]]; route.ride = ride; prepare(who, ride); } };
  // a traveller as it goes on a walker's line, on foot or (ride) seated on its horse
  function figure(w, who, ride = !!w.ride) {
    const key = ride ? `${who} riding` : who;
    let f = w.figs.get(key);
    if (!f) {
      f = { who, key, ready: false, holder: new THREE.Group() };
      f.holder.visible = false; group.add(f.holder); w.figs.set(key, f);
      makeTraveller(who).then((g) => {
        const P = g.userData.person;
        f.g = g; f.P = P;
        if (ride) { f.mount = seat(makeHorse(MOUNT[who] ?? MOUNT.aragorn), g); f.holder.add(f.mount); }
        else f.holder.add(g);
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
      if (!L.icon) { p.holder.visible = false; continue; }   // the place icons switched off (Map options)
      const d = camera.position.distanceTo(p.holder.position), grow = sstep(0.04, 0.45, L.vis ?? 0);
      p.holder.visible = grow > 0.02;
      if (!p.holder.visible) continue;
      const k = Math.max(p.size[0], p.size[1] * pixelK * d) / p.height, px = k / (pixelK * d) / (L.scale || 1);
      p.holder.scale.setScalar(k * grow);
      L.icon.h = p.boxH * px; L.icon.w = 0.8 * p.boxW * px;
      if (p.model.userData.turning) p.model.userData.turning.rotation.y = 0.7 * Math.sin(now / 4200);
    }
    for (const w of walkers) {
      const it = w.kit?.items.get(w.id), reveal = it ? it.uniforms.uReveal.value : 0, on = !!it && it.mesh.visible && reveal > 0;
      // who walks now: the last of the plan whose stop the line has passed
      let who = w.plan[0][0];
      for (const [name, stop] of w.plan) if (stop === undefined || reveal >= w.share[stop] - 1e-6) who = name;
      const key = w.ride ? `${who} riding` : who;
      for (const f of w.figs.values()) if (f.key !== key) f.holder.visible = false;
      if (!on) { const f = w.figs.get(key); if (f) f.holder.visible = false; continue; }
      const f = figure(w, who);
      if (!f.ready) continue;
      const [x, y] = w.kit.pointAt(w.id, Math.min(1, reveal));
      // facing along the line over a few miles either side, so that a short last turn at its end doesn't turn it round
      const span = Math.min(0.1, FACE / (it.total || 1));
      const [x0, y0] = w.kit.pointAt(w.id, Math.max(0, reveal - span)), [x1, y1] = w.kit.pointAt(w.id, Math.min(1, reveal + span));
      const wx = x - CX, wz = CY - y;
      f.holder.position.set(wx, meshHeight(wx, wz), wz);
      // at sea (atSea, at a point in miles), aboard a ship (places3d.js), standing on its deck, a rider's horse with them
      const afloat = atSea(x, y);
      if (afloat && !f.boat) { f.boat = makeBoat(); look(f.boat); f.holder.add(f.boat); }
      if (f.boat) f.boat.visible = afloat;
      (f.mount ?? f.g).position.y = afloat ? BOAT_DECK : 0;
      if (Math.hypot(x1 - x0, y1 - y0) > 1e-6) f.holder.rotation.y = Math.atan2(x1 - x0, -(y1 - y0));
      // brought toward the camera by a place model's size, so that it stands in front of the place it reaches (and of a
      //    hill in the way) where it is on screen
      let d = camera.position.distanceTo(f.holder.position);
      f.holder.position.lerp(camera.position, Math.max(SIZE.city[0], SIZE.city[1] * pixelK * d) / d);
      d = camera.position.distanceTo(f.holder.position);
      const s = Math.max(WALKER[0], WALKER[1] * pixelK * d) / (NORM[who] ?? 1.85);
      f.holder.scale.setScalar(s);
      f.P.ink.value = (0.9 * pixelK * d) / s;   // an outline about a pixel wide
      f.holder.visible = true;
      // walking while the line is being drawn, standing when it stops; a rider sits (the figure's own idle, its seat put
      //    back on the legs and arms) while the horse trots or stands
      const moving = it.playing && !afloat;
      if (f.mount) {
        f.mount.userData.update(dt, moving);
        f.mixer.update(dt);
        f.mount.userData.sit();
        f.mount.userData.ink(f.P.ink.value);
      } else {
        if (moving !== f.moving) {
          f.moving = moving;
          const [from, to] = moving ? [f.idle, f.walk] : [f.walk, f.idle];
          to.reset().play(); from.crossFadeTo(to, 0.25, false);
        }
        f.mixer.update(dt);
      }
      f.g.userData.update();
    }
  }
  const preload = () => { for (const w of walkers) for (const [who] of w.plan) figure(w, who); };
  return { update, preload, setRoute, prepare };
}
