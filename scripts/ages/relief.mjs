// The earlier ages' relief and water, as base-map features in miles: ranges (a line of height points each), hills,
// peaks, rivers and lakes, and the ash of Morgoth's land. Beleriand's are read off Christopher Tolkien's map (scan pixels), Númenor's off his map of
// Númenor, Aman's placed by hand after the texts. Rivers of Beleriand come traced from belrivers.mjs.
import fs from "node:fs";

const S = 0.2847, NS = 0.515 * 1.025;
const bel = ([px, py]) => [-399.5 + (px - 2150) * S, 252.5 - (py - 495) * S];
const num = ([px, py]) => [-978 + (px - 1018) * NS, -480 - (py - 718) * NS];
const r1 = (v) => Math.round(v * 10) / 10;
const xy = ([x, y]) => [r1(x), r1(y)];
const lerp = (a, b, t) => a + (b - a) * t;
// w and h along a range: one value, a list as long as the points, or [start, end]
const along = (v, n, i) => (!Array.isArray(v) ? v : v.length === n ? v[i] : v.length === 2 ? lerp(v[0], v[1], n > 1 ? i / (n - 1) : 0) : NaN);

const out = [];
let n = 0;
const range = (id, age, pts, w, h, rough = 1) =>
  pts.forEach((p, i) => out.push({ type: "Feature", properties: { id: `ages-h${++n}`, kind: "height", range: id, w: r1(along(w, pts.length, i)), h: r1(along(h, pts.length, i)), rough, ...(age ? { age } : {}) }, geometry: { type: "Point", coordinates: xy(p) } }));
const hill = (age, p, rx, ry, h, rough) => out.push({ type: "Feature", properties: { id: `ages-h${++n}`, kind: "height", h, rough, rx, ry, ...(age ? { age } : {}) }, geometry: { type: "Point", coordinates: xy(p) } });
const peak = (age, p, r, h) => out.push({ type: "Feature", properties: { id: `ages-p${++n}`, kind: "peak", r, h, ...(age ? { age } : {}) }, geometry: { type: "Point", coordinates: xy(p) } });
const river = (id, name, age, pts, w, into) => out.push({ type: "Feature", properties: { id, kind: "river", name, w, into, ...(age ? { age } : {}) }, geometry: { type: "LineString", coordinates: pts.map(xy) } });
const lake = (id, age, [x, y], rx, ry, turn) => {
  const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180), ring = [];
  for (let k = 0; k < 36; k++) { const a = (k / 36) * 2 * Math.PI, ax = Math.cos(a) * rx, ay = Math.sin(a) * ry; ring.push(xy([x + ax * c - ay * s, y + ax * s + ay * c])); }
  out.push({ type: "Feature", properties: { id, kind: "lake", rx, ry, turn, ...(age ? { age } : {}) }, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } });
};
// ash or dry ground: an ellipse, which the map reads by its box (ash of strength 1 the darkest, as on Gorgoroth; ash
// with dry ground over it is dust, hatched, as on Dagorlad)
const ground = (terrain) => (age, id, [x, y], rx, ry, strength) => {
  const ring = [];
  for (let k = 0; k < 48; k++) { const a = (k / 48) * 2 * Math.PI; ring.push(xy([x + rx * Math.cos(a), y + ry * Math.sin(a)])); }
  out.push({ type: "Feature", properties: { id, kind: "terrain", terrain, strength, ...(age ? { age } : {}) }, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } });
};
const ash = ground("ash"), arid = ground("arid");
const B = (pts) => pts.map(bel), Nm = (pts) => pts.map(num);
const north = (p, y) => [bel(p)[0], y]; // north of the scan's top, up to the Iron Mountains

// ---- Beleriand (First Age) ----
// Ered Lómin, the west wall of Hithlum, from the Iron Mountains down to the Firth of Drengist and along its north shore
range("bel-lomin", "first", [north([517, 0], 640), north([517, 0], 520), ...B([[517, 0], [514, 67], [517, 144], [526, 222], [538, 280], [570, 300], [620, 305], [675, 315]])],
  [14, 14, 14, 14, 14, 13, 12, 9, 8, 7], [22, 20, 20, 21, 21, 20, 18, 15, 13, 11]);
// Ered Wethrin: from Drengist's south shore round the south of Dor-lómin, then north up the east of Hithlum to the Iron
// Mountains
range("bel-wethrin", "first", [...B([[578, 367], [600, 406], [622, 444], [650, 472], [694, 489], [750, 505], [806, 520], [861, 525], [917, 517], [972, 494], [1028, 444], [1083, 411], [1150, 394], [1192, 385], [1192, 330], [1188, 220], [1190, 110], [1188, 0]]), north([1188, 0], 520), north([1188, 0], 632)],
  [9, 10, 11, 13, 14, 15, 16, 16, 15, 14, 13, 12, 12, 12, 12, 12, 12, 12, 12, 13], [16, 18, 20, 22, 23, 24, 25, 25, 25, 24, 24, 24, 25, 26, 26, 26, 26, 26, 26, 27]);
// its western tail along the south of Nevrast to Mount Taras, and the lower ridge on Nevrast's coast back to Drengist
range("bel-wethrin-w", "first", B([[806, 530], [750, 575], [683, 612], [626, 621], [567, 627], [508, 633], [449, 633], [379, 645], [300, 650], [255, 648]]), [10, 6], [18, 11]);
range("bel-nevrast", "first", B([[255, 640], [308, 592], [355, 556], [402, 515], [449, 486], [508, 445], [567, 410], [578, 375]]), 5, [10, 8, 8, 8, 8, 9, 10, 12], 0.9);
range("bel-mithrim", "first", B([[883, 256], [906, 311], [939, 367], [972, 422], [1010, 462]]), 8, [12, 14, 15, 16, 18]);
// the Echoriath, the Encircling Mountains about the plain of Tumladen (The Silmarillion, ch. 15): a closed ring, Gondolin
// within it, entered by the Hidden Way (Unfinished Tales, 'Of Tuor and his Coming to Gondolin') and left at its fall by
// Cirith Thoronath (The Silmarillion, ch. 23), both run in site/map/directions.js.
// It stands where Christopher Tolkien's map draws the mountains, the plain where it leaves a white gap about Gondolin
// (the plain's size ours). Higher than the ranges about it, so that no saddle of it falls below a mountain's height
{
  const ring = [];
  for (let k = 0; k <= 28; k++) { const a = (k / 28) * 2 * Math.PI; ring.push([1330 + 76 * Math.cos(a), 480 + 82 * Math.sin(a)]); }
  range("bel-echoriath", "first", B(ring), 9.5, 40);
  // and peaks on it, so that it reads as mountains and not as one even rim (ours); none in the south, where the
  // Crissaegrim stand and the Hidden Way comes in
  for (const d of [0, 40, 145, 185, 225, 265, 305, 340]) { const a = (d * Math.PI) / 180; peak("first", bel([1330 + 76 * Math.cos(a), 480 + 82 * Math.sin(a)]), 6, 9); }
}
// Dorthonion: a highland, the Ered Gorgoroth its southern cliffs, a lower rim to the north, Ladros in the east
range("bel-gorgoroth", "first", B([[1433, 500], [1522, 472], [1611, 467], [1700, 467], [1789, 461], [1878, 467], [1967, 478], [2044, 489]]), 9, [14, 17, 18, 18, 17, 17, 16, 14]);
range("bel-dorthonion", "first", B([[1400, 333], [1467, 317], [1578, 300], [1689, 283], [1800, 278], [1911, 283], [1989, 294]]), 9, 11, 0.8);
hill("first", bel([1725, 390]), 92, 32, 7, 0.6);
hill("first", bel([1983, 380]), 17, 25, 7, 0.9);
// the Andram, the Long Wall, from Nargothrond to Ramdal; the hills of the Falas; Taur-en-Faroth; Himring
range("bel-andram", "first", B([[1060, 1060], [1186, 1098], [1290, 1110], [1400, 1145], [1500, 1165], [1600, 1190], [1714, 1212], [1800, 1235], [1895, 1265], [1970, 1290], [2030, 1300]]), 4, 4.5, 0.7);
range("bel-falas-1", "first", B([[420, 820], [490, 812], [560, 822]]), 5, 6, 0.8);
range("bel-falas-2", "first", B([[410, 1060], [480, 1050], [555, 1062]]), 5, 5, 0.8);
range("bel-falas-3", "first", B([[520, 730], [575, 720], [630, 728]]), 5, 6, 0.8);
hill("first", bel([945, 1070]), 20, 8, 6, 0.6);
hill("first", bel([2150, 495]), 9, 9, 7, 0.3);
// Ered Luin unbroken in the First Age: across the gap where the Gulf of Lhûn later broke through
range("bel-luin", "first", [[-216.4, 32], [-212, 5], [-200, -20], [-178, -38], [-152.8, -48.1]], [18, 20, 20, 16, 13], [17, 17, 16, 14, 13]);
// The Iron Mountains, Ered Engrin, which Morgoth reared in a long curve on the borders of the northern cold (The
// Silmarillion, ch. 14), with Angband beneath them and the smoking towers of Thangorodrim raised over its doors (ch. 9),
// drawn here as three peaks. None of this is on Christopher Tolkien's map, whose top edge runs through Ard-galen: the
// line is ours, from the coast north of Lammoth, closing Hithlum's north, dipping behind Angband, and rising north-east
// past the frame; Ered Lómin and Ered Wethrin are run north to meet it.
range("engrin", "first", [[-955, 652], [-864, 640], [-770, 632], [-673, 632], [-600, 650], [-520, 664], [-420, 680], [-320, 698], [-220, 722], [-120, 755], [-30, 795], [60, 845], [150, 900]],
  [16, 22, 22, 22, 24, 22, 22, 22, 22, 22, 22, 22, 22], [24, 30, 30, 30, 32, 30, 30, 29, 29, 28, 28, 28, 28]);
// (standing out from the wall's foot, a little lower than Taniquetil)
peak("first", [-624, 624], 11, 36);
peak("first", [-600, 630], 11, 40);
peak("first", [-576, 634], 11, 36);
// Dor Daedeloth, Morgoth's land in the north (ch. 13): ash, darkest under Thangorodrim; and south of it Ard-galen as it
// was after the Dagor Bragollach burned it, Anfauglith, the Gasping Dust (ch. 18): dust from Ered Wethrin's east face
// to the west of Himring, thinning out on Dorthonion's northern slopes (its extent is ours; five ellipses, as one that
// covered the plain would spill far past it before its fading edge reached the corners)
ash("first", "ages-ash-1", [-598, 628], 95, 58, 0.9);
ash("first", "ages-ash-2", [-560, 605], 220, 95, 0.45);
for (const [k, [c, rx]] of [[[-600, 365], 95], [[-490, 365], 110], [[-600, 485], 95], [[-490, 485], 110], [[-548, 425], 100]].entries()) {
  ash("first", `ages-ash-${k + 3}`, c, rx, 100, 0.5);
  arid("first", `ages-arid-${k + 1}`, c, rx, 100, 0.7);
}
// lone heights: Mount Taras, the Crissaegrim, Amon Rûdh, Amon Obel, Amon Ereb, Mount Rerir, Mount Dolmed
peak("first", bel([255, 648]), 9, 9);
peak("first", bel([1300, 530]), 8, 7);
peak("first", bel([1360, 542]), 8, 7);
peak("first", bel([1230, 870]), 7, 6);
peak("first", bel([1260, 690]), 6, 4);
peak("first", bel([2142, 1333]), 7, 5);
peak("first", bel([2635, 530]), 10, 9);
peak("first", [-222, 110], 12, 8);
// rivers and lakes
const names = { sirion: "Sirion", teiglin: "Teiglin", malduin: "Malduin", mindeb: "Mindeb", narog: "Narog", ginglith: "Ginglith", esgalduin: "Esgalduin", aros: "Aros", celon: "Celon", gelion: "Gelion", "little-gelion": "Little Gelion", ascar: "Ascar", thalos: "Thalos", legolin: "Legolin", brilthor: "Brilthor", duilwen: "Duilwen", adurant: "Adurant", nenning: "Nenning", brithon: "Brithon" };
export function relief(belRiversFile) {
  // Ered Luin stand further east here than on the scan, so Ossiriand's six rivers, which rise in them, are run on
  // east to the mountains' feet
  const feet = { ascar: [[-231, 96], [-238, 95.5]], thalos: [[-234, 49], [-246, 48.5]], legolin: [[-224, 17], [-233, 16.8]], brilthor: [[-206, -21], [-222, -21]], duilwen: [[-180, -61], [-207, -60.5]], adurant: [[-209, -102], [-221, -102]] };
  for (const r of JSON.parse(fs.readFileSync(belRiversFile, "utf8"))) river(r.id, names[r.id], "first", feet[r.id] ? [...feet[r.id], ...r.pts] : r.pts, r.w, r.into);
  lake("mithrim", "first", bel([1036, 265]), 11.5, 3.5, 15);
  lake("ivrin", "first", bel([909, 576]), 3.2, 1.8, 0);
  lake("helevorn", "first", bel([2591, 592]), 8.4, 2.8, 45);
  return out;
}

// ---- Númenor (Second Age) ----
range("num-forostar", "second", Nm([[840, 478], [900, 450], [950, 415], [1000, 385], [1050, 345], [1100, 310], [1150, 272]]), 8, [9, 11, 12, 13, 14, 13, 11]);
peak("second", num([1070, 330]), 9, 8); // Sorontil
range("num-orrostar", "second", Nm([[1240, 580], [1320, 575], [1400, 570], [1480, 575], [1520, 582]]), 6, 10);
range("num-hyarnustar", "second", Nm([[510, 960], [470, 1010], [440, 1060], [420, 1110]]), 9, [11, 13, 13, 11]);
hill("second", num([545, 505]), 18, 8, 6, 0.6);
hill("second", num([720, 520]), 20, 10, 5, 0.5);
// the Meneltarma, and the Tarmasundar, its five long ridges running out toward the five promontories
range("num-meneltarma", "second", [[-978, -479], [-978, -481]], 9, 18, 0.6);
peak("second", [-978, -480], 14, 14);
for (const [k, deg] of [105, 165, 220, 300, 15].entries()) {
  const a = (deg * Math.PI) / 180;
  range(`num-tarmasundar-${k + 1}`, "second", [8, 20, 32].map((d) => [-978 + d * Math.cos(a), -480 + d * Math.sin(a)]), 4, [6, 4.5, 3], 0.5);
}
river("siril", "Siril", "second", Nm([[1015, 760], [1007, 776], [994, 799], [980, 849], [994, 881], [998, 904], [987, 931], [980, 954], [989, 994], [998, 1040], [998, 1062]]), 1.2, "sea");
river("nunduine", "Nunduinë", "second", Nm([[925, 726], [889, 735], [835, 745], [789, 758], [757, 772], [737, 778], [716, 781], [703, 781], [690, 784]]), 0.9, "sea");
lake("nisinen", "second", num([737, 778]), 8, 2.5, 18);

// ---- Aman (both ages) ----
// the Pelóri, highest of all mountains, on the eastern shore: far inland in the north (Araman wide), close to the sea in
// the south (Avathar narrow), broken by the Calacirya west of the Bay of Eldamar, Taniquetil just south of the pass
range("aman-pelori-n", undefined, [[-1450, 880], [-1465, 700], [-1480, 446], [-1540, 200], [-1590, 0], [-1640, -250], [-1700, -350], [-1760, -410], [-1790, -440]], [32, 32, 32, 32, 32, 30, 26, 19, 14], [42, 42, 44, 44, 44, 44, 42, 37, 30]);
range("aman-pelori-s", undefined, [[-1800, -497], [-1790, -535], [-1760, -585], [-1730, -630], [-1690, -720], [-1660, -850], [-1660, -1000], [-1675, -1226], [-1690, -1400]], [14, 21, 27, 30, 32, 32, 30, 28, 28], [32, 42, 46, 46, 44, 44, 42, 40, 40]);
peak(undefined, [-1795, -522], 14, 16); // Taniquetil
hill(undefined, [-1795, -468], 7, 6, 6, 0.3); // Túna, in the Calacirya
