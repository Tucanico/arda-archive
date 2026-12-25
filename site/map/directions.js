// ours: directions on the map, in the search bar's place (site/components/ArdaMap.astro): from one place to another
// across the land as the map has it (src/route.ts), on foot or by horse, and by ship where no way over the land joins
// them, with the miles, the days and the stages.
import { buildGrid, findRoute, nearestOn, PACE, SEA } from "../../src/route.ts";
import { autocomplete } from "./search.js";

// The rivers the books cross only at fords, bridges and ferries, or where a road or path crosses them: the Brandywine
// (the Bridge, Bucklebury Ferry, Sarn Ford: The Fellowship of the Ring, Prologue and Book I ch. 5), the Hoarwell (the
// Last Bridge) and the Loudwater (the Ford of Bruinen, Book I ch. 12), the Greyflood (Tharbad, Book II ch. 3), the Isen
// (the Fords of Isen, The Two Towers, Book III ch. 8), and the Anduin (Osgiliath and Cair Andros, The Return of the King,
// Book V ch. 4; the Old Ford and the Ford of Carrock, The Fellowship of the Ring, Book II ch. 1). The others are waded,
// and so are these on a map that hasn't all their crossings (the earlier ages', from before most of them were made).
const BARRIERS = {
  anduin: ["Osgiliath", "Cair Andros", "Old Ford", "The Carrock"], brandywine: ["Brandywine Bridge", "Bucklebury Ferry", "Sarn Ford"],
  greyflood: ["Tharbad"], hoarwell: ["Last Bridge"], loudwater: ["Ford of Bruinen"], isen: ["Fords of Isen"],
};
// The crossings, as the stages name them: the barrier rivers', and on the First Age map Beleriand's fords and bridges.
// Its rivers are waded elsewhere (the books name no river of Beleriand as crossed only at its crossings), but at these
// they are crossed dry: the Brithiach on the Sirion (The Silmarillion, ch. 18), the Crossings of Teiglin (ch. 21), Iant
// Iaur over the Esgalduin (Unfinished Tales, 'Narn i Hîn Húrin'), the Arossiach on the Aros (ch. 16), Sarn Athrad on the
// Gelion (ch. 22), and the bridges of Menegroth over the Esgalduin (ch. 10) and of Nargothrond over the Narog (ch. 21).
const CROSSINGS = {
  "Brandywine Bridge": "the Brandywine Bridge", "Bucklebury Ferry": "Bucklebury Ferry", "Sarn Ford": "Sarn Ford", "Last Bridge": "the Last Bridge",
  "Ford of Bruinen": "the Ford of Bruinen", Tharbad: "Tharbad", "Fords of Isen": "the Fords of Isen", Osgiliath: "Osgiliath", "Cair Andros": "Cair Andros",
  "Old Ford": "the Old Ford", "The Carrock": "the Carrock",
  Brithiach: "the Brithiach", "Crossings of Teiglin": "the Crossings of Teiglin", "Iant Iaur": "Iant Iaur", Arossiach: "the Arossiach",
  "Sarn Athrad": "Sarn Athrad", Menegroth: "the bridge of Menegroth", Nargothrond: "the bridge of Nargothrond",
};

// The ways over the mountains where no road of the map goes, through the places named (or points where no place is):
// the High Pass, from Rivendell down to the Old Ford (The Hobbit, ch. 4 and 7; The Fellowship of the Ring, Book II
// ch. 1), the Redhorn Gate, up from Hollin and down the Dimrill Stair (Book II ch. 3 and 6), the Mines of Moria, from the
// West-gate to the Great Gates, on foot and at a road's pace (Book II ch. 4 and 5: the pony is let go at the West-gate,
// and the Company is through in under two days), the Paths of the
// Dead, from Dunharrow under the mountain to Erech, ridden by the Grey Company, and Tarlang's Neck, from Erech into
// Lamedon (The Return of the King, Book V ch. 2 and 9). Hollin, the climb toward the Gate and the West-gate are where
// the Fellowship's journey has its stops (data/journeys/fellowship-to-parth-galen.json).
const HOLLIN = [360, -120], CLIMB = [405, -126], WEST_GATE = [355.4, -152.8];
// On the Second Age's map (GEO.AGE), whose Middle-earth is the main map's land with places of its own, the passes of
// the Misty Mountains run too (`ages`), through its places where they have other names (a list: the first the map has)
// and, where it has none, through the main map's (the Old Ford). The Mines' West-gate was made in that age (Book II
// ch. 4).
const OLD_FORD = [536.5, 23.4];
// On the First Age's map, the ways through the Encircling Mountains, closed about Gondolin (scripts/ages/relief.mjs),
// and down from Dorthonion beside them:
//    the Hidden Way: out of the mists of Dimbar along the bed of the Dry River to the mountains' wall, and up the ravine
//    of Orfalch Echor, past its seven gates, to the plain of Tumladen (Unfinished Tales, 'Of Tuor and his Coming to
//    Gondolin'). Christopher Tolkien's map writes the Dry River at the mountains' south-west foot, where the land
//    between them and the Sirion is narrower than the route's cells: the way starts on the nearest open ground, in
//    Dimbar just south of it.
//    Cirith Thoronath, the Eagles' Cleft: the perilous path high in the northern mountains by which Tuor and Idril led
//    the survivors of Gondolin out at its fall, down into the vale of Sirion (The Silmarillion, ch. 23). No map draws
//    its course: ours runs north from the city between two of the ring's peaks, to the vale under Dorthonion.
//    the Pass of Anach, down from Dorthonion at the western end of the Ered Gorgoroth into Dimbar ("Through Anach they
//    came, and Dimbar was taken", ch. 21), where Christopher Tolkien's map writes it, between the Ered Gorgoroth and
//    the Encircling Mountains, opening by the springs of the Mindeb (its end kept off the mountains' wall).
// The first two are ways only to and from Gondolin (`only`): a route that neither starts nor ends there never passes
// through the hidden city, in by one and out by the other.
const DRY_RIVER = [-638, 227.5], THORONATH = [-620.7, 298], ANACH = [[-590, 265], [-612, 236.5]];
// The havens, where a route that must go by sea takes ship and comes ashore. In the First Age, Brithombar and
// Eglarest, the Havens of the Falas (The Silmarillion, ch. 10), Círdan's haven on Balar after the Nirnaeth (ch. 20) and
// the Havens of Sirion (ch. 24). In the Second, Rómenna and Andúnië (Akallabêth), Eldalondë (Unfinished Tales, 'A
// Description of the Island of Númenor') and Mithlond (The Silmarillion, 'Of the Rings of Power and the Third Age'). In
// the Third, the Grey Havens (The Return of the King, Book VI ch. 9), Forlond on the Gulf of Lune (The Fellowship of the
// Ring's map) and Edhellond (Unfinished Tales, 'The History of Galadriel and Celeborn'). Umbar in the Second Age and the
// Third, a haven of Númenor from of old behind its great cape (The Lord of the Rings, Appendix A, I iv; Ar-Pharazôn lands
// there, Akallabêth), and the Corsairs' after. Lond Daer, Aldarion's haven at the mouth of the Gwathló (Unfinished Tales,
// 'Aldarion and Erendis'), only in the Second Age (`second`): in the Third it lies in ruin. None in Aman or on Tol
// Eressëa, which the Ban of the Valar closed to the ships of mortals (Akallabêth); and not Pelargir, a haven on the
// Anduin and not on the sea.
const HAVENS = ["Brithombar", "Eglarest", "Balar", "Havens of Sirion", "Rómenna", "Andúnië", "Eldalondë", "Mithlond", "Grey Havens", "Forlond", "Edhellond", "Umbar", ["Lond Daer", "second"]];
// The Greenway is the map's name for the road in Eriador; beyond the Fords of Isen the map names it nothing, and so do
// the stages.
const NAMED_UNTIL = { greenway: "Fords of Isen" };

// How much each kind of wood slows the way, at its thickest, as a share of the slowest: Mirkwood (dark), and the Old
// Forest and Fangorn (old), all but pathless off their roads (The Hobbit, ch. 8; The Fellowship of the Ring, Book I ch. 6;
// The Two Towers, Book III ch. 4); the other woods; Lothlórien (gold), open beneath its trees, the Company led through it
// in two days from the Great Gates (Book II ch. 6 and Appendix B, 3019, January 15 to 17).
const WOODS = { dark: 1, old: 0.9, gold: 0.15 }, WOOD = 0.5;
const PATHS = [
  { name: "the High Pass", say: "over the High Pass", by: [["Rivendell", "Imladris"], "High Pass", ["Old Ford", OLD_FORD]], ages: ["second"] },
  { name: "the Redhorn Gate", say: "over the Redhorn Gate", by: [HOLLIN, CLIMB, "Redhorn Gate", ["Great Gates", "Khazad-dûm"]], ages: ["second"] },
  { name: "the Mines of Moria", say: "through the Mines of Moria", by: [WEST_GATE, ["Great Gates", "Khazad-dûm"]], foot: true, mines: true, ages: ["second"] },
  { name: "the Hidden Way", say: "by the Hidden Way", by: [DRY_RIVER, "Gondolin"], only: "Gondolin", ages: ["first"] },
  { name: "Cirith Thoronath", say: "over Cirith Thoronath", by: ["Gondolin", THORONATH], only: "Gondolin", ages: ["first"] },
  { name: "the Pass of Anach", say: "over the Pass of Anach", by: [ANACH[0], "Pass of Anach", ANACH[1]], ages: ["first"] },
  { name: "the Paths of the Dead", say: "under the mountains by the Paths of the Dead", by: ["Dunharrow", "Paths of the Dead", "Erech"] },
  { name: "Tarlang's Neck", say: "over Tarlang's Neck", by: ["Erech", "Tarlang's Neck", "Calembel"] },
];

// The land, ways, rivers and crossings of a map (GEO, the world; W, its terrain as the 3D view made it), as src/route.ts
// takes them. smooth: the roads' curve as the map draws them.
export function routeWorld(GEO, W, smooth = (pts) => pts) {
  const at = Object.fromEntries(GEO.PLACES.map((p) => [p.name, [p.x, p.y]]));
  // a path's point: a place, a point, or the first of a list the map has (a place, or failing that a point)
  const isPt = (n) => typeof n[0] === "number";
  const spot = (n) => (typeof n === "string" ? at[n] : isPt(n) ? n : n.map((m) => (typeof m === "string" ? at[m] : m)).find(Boolean));
  const named = (p) => p.by.flat().find((n) => typeof n === "string" && at[n] && p.name.endsWith(n));
  const names = (kind) => {
    const out = {};
    for (const [name, k, id, , tier] of GEO.PATH_NAMES) if (k === kind && (!(id in out) || tier < out[id].tier)) out[id] = { name, tier };
    return Object.fromEntries(Object.entries(out).map(([id, v]) => [id, v.name]));
  };
  const roadNames = names("road"), riverNames = names("river");
  const ways = [
    ...GEO.ROADS.flatMap((r) => {
      const pts = smooth(r.pts), name = roadNames[r.id] || "", minor = !!r.minor, until = at[NAMED_UNTIL[r.id]];
      if (!until) return [{ id: r.id, name, pts, minor }];
      const k = Math.ceil(nearestOn(pts, until).at);
      return [{ id: r.id, name, pts: pts.slice(0, k + 1), minor }, { id: r.id, name: "", pts: pts.slice(k), minor }];
    }),
    ...PATHS.filter((p) => (!GEO.AGE || p.ages?.includes(GEO.AGE)) && p.by.every(spot)).map((p) => {
      const pts = p.by.map(spot), name = named(p);
      // its pass: the place it is named for, or (the Mines) its middle
      const pass = name ? at[name] : pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]);
      return { name: p.name, say: p.say, pts, pass, path: !p.mines, foot: !!p.foot, only: p.only && at[p.only] };
    }),
  ];
  const rivers = Object.values(W.rivers).map((r) => ({ id: r.id, name: riverNames[r.id] || "", pts: r.pts, w: r.w, barrier: !!BARRIERS[r.id]?.every((n) => at[n]) }));
  const crossings = Object.keys(CROSSINGS).filter((n) => at[n]).map((name) => ({ name, x: at[name][0], y: at[name][1] }));
  const havens = HAVENS.map((h) => [h].flat()).filter(([n, age]) => at[n] && (!age || age === GEO.AGE)).map(([name]) => ({ name, x: at[name][0], y: at[name][1] }));
  const land = { n: W.N, cell: W.cell, x0: W.X0, y1: W.Y1, height: W.H, coast: W.SDF, forest: woods(GEO, W), marsh: W.MARSH, lake: W.LAKE };
  // cells about 4 miles wide, or wider on a bigger map, no more than about 520 to a side (as many as the main map has)
  const step = Math.max(1, Math.round(4 / W.cell), Math.ceil(W.N / 520));
  const forests = GEO.NAMES.filter((n) => n[3] === "forest").map(([name, x, y]) => ({ name, x, y }));
  // shut: the grid without the ways only to and from a place (their cells left out, their indices kept), for the routes
  // that neither start nor end there
  const shut = ways.some((w) => w.only) ? buildGrid(land, ways.map((w) => (w.only ? { ...w, pts: [] } : w)), rivers, crossings, step, havens) : null;
  return { grid: buildGrid(land, ways, rivers, crossings, step, havens), shut, ways, rivers, crossings, havens, forests, W };
}

// The quickest route between two points (findRoute's): over the land, or by sea (unless `sea` is false) where no way
// over the land joins them. It takes the ways only to and from a place only where it starts or ends there, or where it
// finds no way without them (to another end shut in with the place).
function routeOf(rw, p, q, horse, sea = true) {
  const by = (pt) => rw.ways.some((w) => w.only && Math.hypot(w.only[0] - pt[0], w.only[1] - pt[1]) < 1);
  const find = (ship) => (rw.shut && !by(p) && !by(q) ? findRoute(rw.shut, p, q, horse, rw.crossings, ship) : null) ?? findRoute(rw.grid, p, q, horse, rw.crossings, ship);
  return find(false) ?? (sea && rw.havens.length > 1 ? find(true) : null);
}
// A journey's leg that goes the directions' way (GEO.JOURNEYS' `route`): the points of the quickest route on foot over
// the land between its stops, or null where none joins them.
export const overland = (rw, a, b) => routeOf(rw, a, b, false, false)?.pts ?? null;
// the haven nearest a point, by name
const havenAt = (rw, [x, y]) => rw.havens.reduce((a, h) => (Math.hypot(h.x - x, h.y - y) < Math.hypot(a.x - x, a.y - y) ? h : a)).name;
// a haven's name in a sentence ("the Grey Havens", but "Mithlond")
const sayHaven = (name) => (/Havens/.test(name) ? the(name) : name);

// The terrain's woods, each weighed by its kind (WOODS), as one share for each sample.
function woods(GEO, W) {
  const { N, cell, X0, Y1 } = W, kind = new Float32Array(N * N).fill(WOOD);
  for (const f of GEO.FORESTS) {
    const k = WOODS[f.kind] ?? WOOD, P = f.poly;
    if (k === WOOD) continue;
    const ys = P.map((p) => p[1]), j0 = Math.max(0, Math.floor((Y1 - Math.max(...ys)) / cell)), j1 = Math.min(N - 1, Math.ceil((Y1 - Math.min(...ys)) / cell));
    for (let j = j0; j <= j1; j++) {
      const y = Y1 - j * cell, xs = [];
      for (let i = 0; i < P.length; i++) {
        const [a, b] = [P[i], P[(i + 1) % P.length]];
        if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) {
        for (let i = Math.max(0, Math.ceil((xs[q] - X0) / cell)); i <= Math.min(N - 1, Math.floor((xs[q + 1] - X0) / cell)); i++) kind[j * N + i] = k;
      }
    }
  }
  return kind.map((k, s) => k * W.FOR[s]);
}

// ---- the card ----------------------------------------------------------------------------------------------------

// root: the map's interface; items and shows: the labels (as the search bar takes them); world(): routeWorld's answer,
// asked for when the first route is; at(L): a label's map position; chosen(): the place last chosen in the search bar,
// which opening the card puts in its To (as does a place's card, with the place); opened(): the card opened;
// show(route, from, to): draw the route (null for none) and its ends.
//    walk(who, ride) sends the traveller chosen (an id of characters.js) along the route shown, on foot or riding, and
//    prepare(who, ride) makes that traveller ahead of it
export function createDirections({ root, items, shows, world, at, chosen, opened, show, walk, prepare }) {
  const card = root.querySelector(".directions"), bar = root.querySelector(".search"), opener = bar?.querySelector(".search-route");
  if (!card || !bar || !opener) return;
  const fields = [...card.querySelectorAll(".dir-field")], inputs = fields.map((f) => f.querySelector("input")), lists = [...card.querySelectorAll(".dir-list")];
  const result = card.querySelector(".dir-result"), none = card.querySelector(".dir-none"), seg = [...card.querySelectorAll(".dir-by button")];
  const big = card.querySelector(".dir-miles"), small = card.querySelector(".dir-days"), via = card.querySelector(".dir-via");
  const steps = card.querySelector(".dir-steps"), more = card.querySelector(".dir-more");
  const faces = [...card.querySelectorAll(".dir-who button")], go = card.querySelector(".dir-go"), lbl = card.querySelector(".dir-lbl");
  const ends = [null, null];
  let by = "foot", found = { foot: null, horse: null }, rw = null, who = faces[0].dataset.who;

  // (a route's ends are places and names on land: no sea's name)
  const onLand = items.filter((L) => L.kind !== "sea");
  fields.forEach((box, i) => {
    autocomplete({ box, input: inputs[i], list: lists[i], items: onLand, shows, id: `dir-opt-${i}`, choose: (L) => {
      ends[i] = L;
      if (!ends[1 - i]) inputs[1 - i].focus();
      update();
    } });
    // what's typed no longer names the place chosen: no route until another is
    inputs[i].addEventListener("input", () => { if (ends[i] && inputs[i].value !== ends[i].text) { ends[i] = null; update(); } });
  });
  card.querySelector(".dir-swap").addEventListener("click", () => {
    ends.reverse();
    [inputs[0].value, inputs[1].value] = [inputs[1].value, inputs[0].value];
    update();
  });
  seg.forEach((b) => b.addEventListener("click", () => { by = b.dataset.by; render(); show(found[by], ends[0], ends[1]); named(); }));
  // who goes: walks it on foot, rides it by horse
  const named = () => {
    const f = faces.find((g) => g.dataset.who === who), verb = by === "horse" ? "rides" : "walks";
    go.querySelector("span").textContent = `${f.dataset.name} ${verb} it`;
    lbl.textContent = `Who ${by === "horse" ? "rides" : "walks"} it`;
    prepare(who, by === "horse");
  };
  // who walks it: one face chosen, its name on the button
  faces.forEach((f) => f.addEventListener("click", () => {
    who = f.dataset.who;
    for (const g of faces) { g.setAttribute("aria-checked", String(g === f)); g.tabIndex = g === f ? 0 : -1; }
    named();
  }));
  card.querySelector(".dir-who").addEventListener("keydown", (e) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!k) return;
    e.preventDefault();
    const next = faces[(faces.findIndex((f) => f.dataset.who === who) + k + faces.length) % faces.length];
    next.click(); next.focus();
  });
  faces.forEach((f) => { f.tabIndex = f.dataset.who === who ? 0 : -1; });
  go.addEventListener("click", () => { if (found[by]) walk(who, by === "horse"); });
  more.addEventListener("click", () => { const open = result.dataset.open !== "1"; result.dataset.open = open ? "1" : ""; more.setAttribute("aria-expanded", String(open)); });
  // opens the card (or, open, keeps it) with `to` as its end, if there is one, and the From to fill in
  function open(to) {
    opened?.();
    bar.hidden = true;
    card.hidden = false;
    if (to) { ends[1] = to; inputs[1].value = to.text; }
    if (!ends[0]) inputs[0].focus();
    update();
    prepare(who, by === "horse");
  }
  opener.addEventListener("click", () => open(chosen()));
  const close = () => {
    card.hidden = true;
    bar.hidden = false;
    ends.fill(null);
    inputs.forEach((x) => { x.value = ""; });
    found = { foot: null, horse: null };
    show(null, null, null);
    bar.querySelector("input")?.focus();
  };
  card.querySelector(".dir-close").addEventListener("click", close);
  card.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });

  function update() {
    const [a, b] = ends;
    if (a && b && a !== b) {
      rw ??= world();
      const p = at(a), q = at(b);
      found = { foot: routeOf(rw, p, q, false), horse: routeOf(rw, p, q, true) };
    } else found = { foot: null, horse: null };
    render();
    show(found[by], a, b);
  }

  function render() {
    const r = found[by], [a, b] = ends;
    result.hidden = !r;
    none.hidden = !(a && b && a !== b && !r);
    for (const s of seg) {
      s.setAttribute("aria-checked", String(s.dataset.by === by));
      const f = found[s.dataset.by];
      s.querySelector("span").textContent = f ? days(f.time / PACE[s.dataset.by]) : "";
    }
    if (!r) return;
    big.textContent = `${Math.round(r.miles)} miles`;
    small.textContent = `${days(r.time / PACE[by])} ${by === "foot" ? "on foot" : "by horse"}`;
    via.textContent = viaOf(r, rw);
    const marks = items.filter((L) => L.dot && shows(L) && L !== a && L !== b).map((L) => ({ name: L.text, kind: L.kind, pt: at(L) }));
    const list = stagesOf(r, rw, marks, a.text, b.text);
    steps.replaceChildren(...list.map((s) => {
      const li = document.createElement("li"), text = document.createElement("div"), p = document.createElement("div"), m = document.createElement("span");
      p.className = "p"; p.textContent = s.name; text.append(p);
      if (s.say) { const d = document.createElement("div"); d.className = "d"; d.textContent = s.say; text.append(d); }
      m.className = "m"; m.textContent = `${Math.round(s.miles)} mi`;
      li.append(text, m);
      return li;
    }));
    more.textContent = `${list.length} stages`;
  }
  // to(L): a place's card's "Directions to here", L the end. pick(L): a place clicked on the map while the card is open
  // fills its first empty field (and else changes nothing); false while it is closed, when the place's own card opens
  function pick(L) {
    if (card.hidden) return false;
    const i = ends.indexOf(null);
    if (i >= 0) {
      ends[i] = L;
      inputs[i].value = L.text;
      update();
    }
    return true;
  }
  return { to: open, pick };
}

// a number of days, whole, and "under a day" below three quarters of one
const days = (d) => (d < 0.75 ? "under a day" : `${Math.max(1, Math.round(d))} ${Math.round(d) === 1 ? "day" : "days"}`);
const the = (name) => (/^the /i.test(name) ? `the ${name.slice(4)}` : `the ${name}`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const COMPASS = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"];
const compass = ([x0, y0], [x1, y1]) => COMPASS[(Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 4)) + 8) % 8];

// The paths a route takes over their passes, its own stretches along one running by the pass (a route that only runs a
// little way along one, where it ends by the path's end, or that runs into another path's cells by their shared end,
// doesn't take it): their indices in the ways.
const PASSED = new WeakMap();
function passed(r, rw) {
  if (!PASSED.has(r)) {
    const near = Math.max(3, 0.75 * rw.grid.cell), out = new Set();
    for (const run of r.runs) if (rw.ways[run.way]?.say && nearestOn(run.pts, rw.ways[run.way].pass).d <= near) out.add(run.way);
    PASSED.set(r, out);
  }
  return PASSED.get(r);
}
// a way the route really takes there: a road, or a path over its pass
const taken = (r, rw, i) => { const w = rw.ways[i]; return w && (!w.say || passed(r, rw).has(i)) ? w : null; };

// The way the route goes, in a line: the roads that carry most of it, then its passes and crossings, and its voyages.
function viaOf(r, rw) {
  const roads = new Map(), over = [];
  for (const run of r.runs) {
    if (run.way === SEA) { over.push(`by ship from ${sayHaven(havenAt(rw, run.pts[0]))} to ${sayHaven(havenAt(rw, run.pts[run.pts.length - 1]))}`); continue; }
    const w = taken(r, rw, run.way);
    if (!w) continue;
    if (w.say) { if (!over.includes(w.say)) over.push(w.say); } else roads.set(w.name, (roads.get(w.name) ?? 0) + run.to - run.from);
  }
  // (the roads the map doesn't name count together, as "the road")
  const by = [...roads].filter(([, m]) => m > r.miles * 0.12).sort((p, q) => q[1] - p[1]).slice(0, 2).map(([n]) => `the ${n || "road"}`);
  const crossed = r.rivers.filter((c) => !c.waded).map((c) => CROSSINGS[rw.crossings[c.crossing]?.name] ?? the(rw.rivers[c.river].name || "river"));
  const parts = [];
  if (by.length) parts.push(`by ${and(by)}`);
  if (crossed.length) parts.push(`over ${and(crossed.slice(0, 3))}`);
  parts.push(...over);
  return parts.join(", ") || "across country";
}

// The stages: the start, the places the route passes (where it crosses a river, where it takes a road or path, the
// cities, towns and other places close by, and the cities and towns in sight of it, with how far off they lie), and the
// end, each with how the route goes on from there.
function stagesOf(r, rw, marks, fromName, toName) {
  const cum = [0];
  for (let i = 1; i < r.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]));
  const milesAt = (pt) => { const n = nearestOn(r.pts, pt), i = Math.floor(n.at); return { d: n.d, on: n.pt, miles: cum[i] + (cum[Math.min(i + 1, cum.length - 1)] - cum[i]) * (n.at - i) }; };
  const out = [{ name: fromName, miles: 0, rank: 9 }];
  for (const c of r.rivers) if (!c.waded) out.push({ name: rw.crossings[c.crossing]?.name ?? cap(the(rw.rivers[c.river].name || "river")), miles: c.miles, rank: 8, over: rw.rivers[c.river].name });
  // where it takes ship and comes ashore, the havens (but for one that is the start or the end), which are not named
  // again as places close by or in sight
  const ports = new Set();
  for (const run of r.runs) {
    if (run.way !== SEA) continue;
    for (const [name, miles] of [[havenAt(rw, run.pts[0]), run.from], [havenAt(rw, run.pts[run.pts.length - 1]), run.to]]) {
      ports.add(name);
      if (name !== fromName && name !== toName) out.push({ name, miles, rank: 8 });
    }
  }
  // where it takes a road or path by a place, that place
  for (const run of r.runs) {
    const w = taken(r, rw, run.way);
    if (!w || (!w.name && !w.say) || run.to - run.from < 3) continue;
    const near = marks.map((m) => ({ m, d: Math.hypot(m.pt[0] - run.pts[0][0], m.pt[1] - run.pts[0][1]) })).sort((p, q) => p.d - q.d)[0];
    if (near && near.d < 6) out.push({ name: near.m.name, miles: run.from, rank: 5 });
  }
  for (const m of marks) {
    if (ports.has(m.name)) continue;
    const n = milesAt(m.pt), big = m.kind === "city" || m.kind === "town";
    if (n.d < (big ? 3 : 4)) out.push({ name: m.name, miles: n.miles, rank: { city: 4, town: 3 }[m.kind] ?? 2 });
    else if (big && n.d < 10) out.push({ name: m.name, miles: n.miles, rank: 2, aside: `${Math.round(n.d)} miles to the ${compass(n.on, m.pt)}` });
  }
  out.push({ name: toName, miles: r.miles, rank: 9 });
  out.sort((p, q) => p.miles - q.miles);
  // stages within 3 miles of each other are one, under the name of the one that counts most, and a place is named once;
  // then at most 12, leaving out first those that count least where they stand closest together
  const kept = [];
  for (const s of out) {
    const last = kept[kept.length - 1], same = kept.find((k) => k.name === s.name);
    if (same && s.rank < 9) { if (s.over && !same.over) same.over = s.over; continue; }
    if (!last || s.miles - last.miles >= 3) kept.push(s);
    else if (s.rank > last.rank || (s.rank === last.rank && s.rank === 9)) kept[kept.length - 1] = { ...s, over: s.over ?? last.over, miles: s.rank === 9 ? s.miles : last.miles };
    else if (s.over && !last.over) last.over = s.over;
  }
  kept[0].miles = 0;
  while (kept.length > 12) {
    const low = Math.min(...kept.slice(1, -1).map((s) => s.rank));
    let lo = 1, gap = Infinity;
    for (let i = 1; i < kept.length - 1; i++) if (kept[i].rank === low && kept[i + 1].miles - kept[i - 1].miles < gap) [lo, gap] = [i, kept[i + 1].miles - kept[i - 1].miles];
    kept.splice(lo, 1);
  }
  return kept.map((s, i) => ({ ...s, say: [s.aside && `${cap(s.aside)}.`, i < kept.length - 1 && legOf(r, rw, s, kept[i + 1])].filter(Boolean).join(" ") }));
}

// How the route goes from one stage to the next: the ways it takes and the country it crosses, in turn (leaving out
// what carries little of it), the way it heads, and the rivers it wades.
function legOf(r, rw, a, b) {
  const parts = [], len = b.miles - a.miles;
  for (const run of r.runs) {
    const lo = Math.max(run.from, a.miles), hi = Math.min(run.to, b.miles), w = taken(r, rw, run.way);
    if (hi - lo <= 0.01) continue;
    const key = run.way === SEA ? "sea" : w ? w.say ?? (w.name || (w.minor ? "lane" : "road")) : "land", last = parts[parts.length - 1];
    if (last && last.key === key) last.hi = hi;
    else parts.push({ key, w, lo, hi });
  }
  let kept = parts.filter((p) => p.hi - p.lo >= (p.w?.say ? 2 : Math.max(4, len * 0.15)));
  if (!kept.length) kept = parts.sort((p, q) => q.hi - q.lo - (p.hi - p.lo)).slice(0, 1);
  const said = [];
  kept.forEach((p, i) => {
    // the way it heads: over the whole leg for its first part, over its own length for the others
    const [lo, hi] = i ? [p.lo, p.hi] : [a.miles, b.miles], dir = hi - lo > 3 ? `${compass(pointAt(r.pts, lo), pointAt(r.pts, hi))} ` : "";
    const t = p.w?.say ?? `${dir}${p.key === "sea" ? "by ship" : p.w ? `along ${p.w.name ? `the ${p.w.name}` : p.w.minor ? "the lane" : "the road"}` : terrainOf(r, rw, p.lo, p.hi)}`;
    if (said[said.length - 1] !== t) said.push(t);
  });
  let how = said.join(", then ");
  const waded = r.rivers.filter((c) => c.waded && c.miles > a.miles && c.miles <= b.miles && rw.rivers[c.river].name && rw.rivers[c.river].w >= 1.2);
  if (waded.length) how += `, wading ${and([...new Set(waded.map((c) => the(rw.rivers[c.river].name)))])}`;
  if (a.over) how = `over ${the(a.over)}, then ${how}`;
  return cap(how);
}

// the point so many miles along a line
function pointAt(pts, miles) {
  let m = 0;
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (m + len >= miles) { const t = len ? (miles - m) / len : 0; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
    m += len;
  }
  return pts[pts.length - 1];
}

// The country between two points of a route, as most of it is: a wood (by its name where the map names one near),
// marshes, hills, or open country.
function terrainOf(r, rw, m0, m1) {
  const { W } = rw, count = { wood: 0, marsh: 0, hills: 0, open: 0 }, woods = [];
  for (let m = m0; m <= m1; m += 2) {
    const [x, y] = pointAt(r.pts, m), i = Math.round((x - W.X0) / W.cell), j = Math.round((W.Y1 - y) / W.cell);
    if (i < 0 || j < 0 || i >= W.N || j >= W.N) continue;
    const s = j * W.N + i, kind = W.FOR[s] > 0.45 ? "wood" : W.MARSH[s] > 0.4 ? "marsh" : W.H[s] >= 6 ? "hills" : "open";
    count[kind]++;
    if (kind === "wood") woods.push([x, y]);
  }
  const total = Object.values(count).reduce((s, n) => s + n, 0) || 1, [main, n] = Object.entries(count).sort((p, q) => q[1] - p[1])[0];
  if (n / total < 0.45 || main === "open") return "across country";
  if (main === "marsh") return "through the marshes";
  if (main === "hills") return "across the hills";
  const cx = woods.reduce((s, p) => s + p[0], 0) / woods.length, cy = woods.reduce((s, p) => s + p[1], 0) / woods.length;
  const named = rw.forests.map((f) => ({ f, d: Math.hypot(f.x - cx, f.y - cy) })).sort((p, q) => p.d - q.d)[0];
  return named && named.d < 120 ? `through ${/^(Mirkwood|Fangorn|Lothlórien|Trollshaws|Eryn Vorn|Bindbole Wood)$/.test(named.f.name) ? named.f.name : the(named.f.name)}` : "through the woods";
}
