// The earlier ages' names, as base-map features in miles: lands and realms, seas, and the names along the rivers and
// ranges that relief.mjs and belrivers.mjs trace (by their ids). Beleriand's are set where Christopher Tolkien's map writes them
// (scan pixels), Númenor's where his map of Númenor does; Aman's are set by eye after the texts, and the Second Age's
// realms in Middle-earth about where the main map writes its own. A name's `age` says in which age's map it stands
// (none: both). class and tier are the main map's: realm 1 the largest, land 2 to 4, and so on.
const S = 0.2847, NS = 0.515 * 1.025;
const bel = ([px, py]) => [-399.5 + (px - 2150) * S, 252.5 - (py - 495) * S];
const num = ([px, py]) => [-978 + (px - 1018) * NS, -480 - (py - 718) * NS];
const r1 = (v) => Math.round(v * 10) / 10;

const CT = "ours, written where Christopher Tolkien's map of Beleriand has it";
const CTN = "ours, written where Christopher Tolkien's map of Númenor in Unfinished Tales has it";
const SIL = "The Silmarillion";
const list = [
  // ---- Beleriand and the lands to the north (First Age) ----
  ["first", "Beleriand", bel([1350, 1250]), "realm", 1, `ours, from ${SIL}, ch. 14; set by eye in its middle`],
  ["first", "Doriath", bel([1790, 690]), "realm", 1, CT],
  ["first", "Hithlum", bel([780, 180]), "realm", 1, CT],
  ["first", "Dorthonion", bel([1530, 440]), "land", 2, CT, "Taur-nu-Fuin"],
  ["first", "Dor Daedeloth", [-500, 575], "land", 3, `ours, from ${SIL}, ch. 13 (Morgoth's land in the north); set by eye over its ash`],
  ["first", "Anfauglith", bel([1680, 135]), "land", 2, `${CT}, which also writes its name before the Dagor Bragollach burned it, Ard-galen (${SIL}, ch. 18)`, "Ard-galen"],
  ["first", "West Beleriand", bel([790, 900]), "land", 2, CT],
  ["first", "East Beleriand", bel([1900, 1130]), "land", 2, CT],
  ["first", "Ossiriand", bel([2560, 1450]), "land", 2, CT, "Lindon"],
  ["first", "Thargelion", bel([2500, 820]), "land", 2, CT],
  ["first", "Lothlann", bel([2445, 330]), "land", 2, CT],
  ["first", "Nevrast", bel([475, 525]), "land", 2, CT],
  ["first", "Falas", bel([520, 1080]), "land", 2, CT],
  ["first", "Dor-lómin", bel([835, 425]), "land", 3, CT],
  ["first", "Mithrim", bel([1065, 328]), "land", 3, CT],
  ["first", "Lammoth", bel([355, 250]), "land", 3, CT],
  ["first", "Talath Dirnen", bel([1040, 875]), "land", 3, CT],
  ["first", "Dimbar", bel([1368, 650]), "land", 3, CT],
  ["first", "Dry River", bel([1245, 535]), "water", 4, `${CT}: the bed of the river that once ran out of the Encircling Mountains, by which the Hidden Way goes (Unfinished Tales, 'Of Tuor and his Coming to Gondolin')`],
  ["first", "Nan Dungortheb", bel([1560, 573]), "land", 3, CT],
  ["first", "Himlad", bel([1970, 590]), "land", 3, CT],
  ["first", "Estolad", bel([2000, 885]), "land", 3, CT],
  ["first", "Arvernien", bel([1000, 1545]), "land", 3, CT],
  ["first", "Nan-tathren", bel([1245, 1320]), "land", 4, CT],
  ["first", "Brethil", bel([1285, 790]), "forest", 3, CT],
  ["first", "Neldoreth", bel([1610, 710]), "forest", 3, CT],
  ["first", "Region", bel([1745, 880]), "forest", 3, CT],
  ["first", "Nan Elmoth", bel([2010, 790]), "forest", 4, CT],
  ["first", "Taur-im-Duinath", bel([1770, 1580]), "forest", 2, CT],
  ["first", "Taur-en-Faroth", bel([936, 1100]), "hills", 3, CT],
  ["first", "Bay of Balar", bel([1020, 1800]), "sea", 2, CT],
  ["first", "Belegaer", [-1180, -300], "sea", 1, `ours, from ${SIL}, ch. 14 (the Great Sea west of Beleriand); set by eye between Beleriand and Aman`],
  // ---- Aman and Tol Eressëa (both ages) ----
  [undefined, "Valinor", [-2020, -250], "realm", 1, `ours, from ${SIL}, ch. 1 (the land of the Valar west of the Pelóri); set by eye`],
  [undefined, "Eldamar", [-1650, -345], "land", 2, `ours, from ${SIL}, ch. 5 (Elvenhome, the coastlands about the bay); set by eye`],
  [undefined, "Araman", [-1450, 320], "land", 2, `ours, from ${SIL}, ch. 9 (the barren coastlands north of the Pelóri); set by eye`],
  [undefined, "Avathar", [-1625, -950], "land", 2, `ours, from ${SIL}, ch. 8 (the narrow dark land south of the Pelóri by the sea); set by eye`],
  [undefined, "Tol Eressëa", [-1625, -470], "land", 2, `ours, from ${SIL}, ch. 5 (the Lonely Isle in the Bay of Eldamar); set in its middle`],
  // ---- Númenor (Second Age) ----
  ["second", "Númenor", num([1020, 900]), "realm", 1, `ours, from ${SIL}, Akallabêth, and Unfinished Tales, 'A Description of Númenor'; set by eye`, "Westernesse"],
  ["second", "Forostar", num([990, 540]), "land", 2, CTN],
  ["second", "Andustar", num([630, 630]), "land", 2, CTN],
  ["second", "Mittalmar", num([900, 780]), "land", 2, CTN],
  ["second", "Hyarnustar", num([750, 1030]), "land", 2, CTN],
  ["second", "Hyarrostar", num([1380, 970]), "land", 2, CTN],
  ["second", "Orrostar", num([1290, 645]), "land", 2, CTN],
  ["second", "Arandor", num([1140, 705]), "land", 3, CTN],
  ["second", "Emerië", num([900, 822]), "land", 4, CTN],
  ["second", "Nísimaldar", num([690, 700]), "land", 4, CTN],
  ["second", "Bay of Andúnië", num([390, 525]), "sea", 3, CTN],
  ["second", "Bay of Eldanna", num([540, 850]), "sea", 3, CTN],
  // ---- the Second Age's realms in Middle-earth ----
  ["second", "Lindon", [-290, -40], "realm", 1, `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (Gil-galad's realm); set by eye about the Gulf of Lhûn`],
  ["second", "Eregion", [286.8, -137.1], "land", 3, `ours, from ${SIL}, 'Of the Rings of Power and the Third Age'; where the main map writes it`],
  ["second", "Arnor", [100, 60], "realm", 1, `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (Elendil's realm in the north); set by eye about Annúminas and Amon Sûl`],
  ["second", "Gondor", [340.3, -579.4], "realm", 1, `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (Isildur's and Anárion's realm in the south); where the main map writes it`],
  ["second", "Mordor", [920.9, -636.0], "realm", 1, `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (Sauron's land); where the main map writes it`],
];
// names along the rivers: [id, tier, t (how far along it, 0.5 by default)]
const rivers = [
  ["sirion", 1, 0.55], ["gelion", 1, 0.4], ["narog", 2], ["teiglin", 3], ["esgalduin", 3], ["aros", 3], ["celon", 3, 0.75], ["ascar", 3],
  ["adurant", 3], ["nenning", 3], ["brithon", 3], ["malduin", 4], ["mindeb", 4], ["ginglith", 4], ["little-gelion", 4],
  ["thalos", 4], ["legolin", 4], ["brilthor", 4], ["duilwen", 4], ["siril", 3], ["nunduine", 4],
];

// names along the ranges: [id, name, tier, t (how far along it), source]
const CTR = "ours, written where Christopher Tolkien's map of Beleriand has it, along our line of the range";
const ranges = [
  ["bel-wethrin", "Ered Wethrin", 1, 0.72, CTR],
  ["bel-lomin", "Ered Lómin", 2, 0.5, CTR],
  ["bel-mithrim", "Mountains of Mithrim", 3, 0.5, CTR],
  ["bel-gorgoroth", "Ered Gorgoroth", 2, 0.72, CTR],
  ["bel-andram", "Andram", 3, 0.55, CTR],
  ["bel-echoriath", "Echoriath", 3, 0.7, `ours, from ${SIL}, ch. 15 (the Encircling Mountains about Tumladen), which Christopher Tolkien's map leaves unnamed`],
  ["engrin", "Iron Mountains", 1, 0.5, `ours, from ${SIL}, ch. 14; along our line of the range`],
  ["engrin", "Ered Engrin", 2, 0.17, `ours, from ${SIL}, ch. 14; along our line of the range`],
  ["aman-pelori-n", "Pelóri", 1, 0.6, `ours, from ${SIL}, ch. 1 (the Pelóri, the Mountains of Aman); along our line of the range`],
  ["aman-pelori-s", "Mountains of Aman", 2, 0.3, `ours, from ${SIL}, ch. 1; along our line of the range`],
];
// the point a fraction t along a line
const at = (pts, t) => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const s = cum.at(-1) * t;
  let i = 0;
  while (i < pts.length - 2 && cum[i + 1] < s) i++;
  const u = (s - cum[i]) / (cum[i + 1] - cum[i] || 1);
  return [r1(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u), r1(pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u)];
};

// relief: relief.mjs's features (rivers and the ranges' height points)
export const names = (relief) => {
  const byId = new Map(relief.filter((f) => f.properties.kind === "river").map((f) => [f.properties.id, f]));
  const range = (id) => relief.filter((f) => f.properties.kind === "height" && f.properties.range === id);
  return [
    ...list.map(([age, name, [x, y], cls, tier, source, alt]) => ({
      type: "Feature",
      properties: { kind: "name", name, class: cls, tier, ...(alt ? { alt } : {}), source, ...(age ? { age } : {}) },
      geometry: { type: "Point", coordinates: [r1(x), r1(y)] },
    })),
    ...rivers.map(([id, tier, t = 0.5]) => {
      const r = byId.get(id), pts = r.geometry.coordinates;
      return {
        type: "Feature",
        properties: { kind: "name", name: r.properties.name, class: "river", tier, path: id, t, source: "ours, along our tracing of the river", ...(r.properties.age ? { age: r.properties.age } : {}) },
        geometry: { type: "Point", coordinates: pts[Math.floor((pts.length - 1) * t)] },
      };
    }),
    ...ranges.map(([id, name, tier, t, source]) => {
      const hs = range(id), age = hs[0].properties.age;
      return {
        type: "Feature",
        properties: { kind: "name", name, class: "range", tier, path: id, t, source, ...(age ? { age } : {}) },
        geometry: { type: "Point", coordinates: at(hs.map((f) => f.geometry.coordinates), t) },
      };
    }),
  ];
};
