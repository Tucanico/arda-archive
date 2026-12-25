// The earlier ages' journeys, as base-map features in miles: a line through each journey's stops (`kind: "journey"`,
// with its name and travellers), bending where a stop's `by` points say (as at sea, to keep off the land), and a point
// for each stop (`kind: "stop"`: `journey`, its id; `n`, its place in the order; `year`, its date in that age where the
// sources give one; `along`, a river the leg to it follows; `route: "land"`, the leg to it goes the way the map's
// directions find on foot over the land, where the sources tell no road and a straight line would cross mountains or
// rivers; `note`). They
// stop at the ages' places (places.mjs), by name, or at points of ours. They stand on this map and not among the entries,
// as the ages' places do (data/basemap/README.md). The sources give only years for these ages, so the stops carry no
// month or day, and a stop whose year isn't told has none.
import { places } from "./places.mjs";

const S = 0.2847;
const bel = ([px, py]) => [-399.5 + (px - 2150) * S, 252.5 - (py - 495) * S];
const r1 = (v) => Math.round(v * 10) / 10;

const SIL = "The Silmarillion";
const UT = "Unfinished Tales, 'Of Tuor and his Coming to Gondolin'";
const APPB = "The Lord of the Rings, Appendix B";
// the end of Cirith Thoronath in the vale of Sirion, where site/map/directions.js has it (THORONATH)
const THORONATH = [-620.7, 298];
// the dell on Doriath's northern border where Beren left Lúthien sleeping, and where the eagles set them down (by eye)
const DELL = bel([1590, 640]);

const list = [
  {
    id: "tuor-to-gondolin", age: "first", name: "Tuor and Voronwë from Vinyamar to Gondolin", travellers: "Tuor, Voronwë",
    source: `${UT}; the year from the Encyclopedia of Arda's summary of the Grey Annals (The War of the Jewels); the way between the stops is ours`,
    stops: [
      { place: "Vinyamar", year: 495, note: "In Turgon's old house Tuor takes up the arms left there for Ulmo's messenger, and Voronwë, cast ashore from the last ship sent west, becomes his guide." },
      { place: "Eithel Ivrin", route: "land", note: "To the Pools of Ivrin under the Mountains of Shadow, fouled by the dragon, where Tuor sees Túrin pass northward without knowing him." },
      { place: "Brithiach", route: "land", note: "Through the Fell Winter to the Sirion, crossed at the Ford of Brithiach into Dimbar." },
      { at: [-638, 227.5], route: "land", note: "At dawn, in Dimbar's mists, they creep into the bed of the Dry River and follow it east to the mountains' wall." },
      { place: "Orfalch Echor", note: "Up the ravine of Orfalch Echor and through its seven gates, from the gate of wood to the gate of steel." },
      { place: "Gondolin", note: "Out onto the plain of Tumladen, with the white city on Amon Gwareth before them." },
    ],
  },
  {
    id: "flight-from-gondolin", age: "first", name: "Tuor and Idril from Gondolin to the Havens of Sirion", travellers: "Tuor, Idril, Eärendil",
    source: `${SIL}, ch. 23; the year from the Encyclopedia of Arda; the way between the stops is ours`,
    stops: [
      { place: "Gondolin", year: 510, note: "The city falls. Tuor and Idril lead those who can follow out by Idril's secret way, north under the plain." },
      { at: THORONATH, note: "Over the high, perilous cleft of Cirith Thoronath, where Glorfindel falls with a Balrog and the eagles drive off the Orcs, and down into the vale of Sirion." },
      { at: [-657.6, 297.2], route: "land", note: "To the Sirion, and south along it by weary marches." },
      { at: bel([1245, 1320]), along: "sirion", note: "They come at length to Nan-tathren, the Land of Willows, and rest there." },
      { place: "Havens of Sirion", along: "sirion", note: "Down to the mouths of Sirion, where they dwell by the sea with the survivors of Doriath." },
    ],
  },
  {
    id: "quest-of-the-silmaril", age: "first", name: "Beren's quest of the Silmaril", travellers: "Beren, Lúthien",
    source: `${SIL}, ch. 19; the years from the Encyclopedia of Arda and other summaries of the Grey Annals (The War of the Jewels); the dell is placed by eye, and the way between the stops is ours`,
    stops: [
      { place: "Menegroth", year: 465, note: "Thingol sets the price of Lúthien's hand: a Silmaril from Morgoth's crown." },
      { place: "Nargothrond", route: "land", note: "Finrod keeps his oath to Beren's father and sets out with him and ten companions." },
      { place: "Tol Sirion", route: "land", note: "Taken by Sauron in Tol-in-Gaurhoth, where Finrod dies; Lúthien and Huan overthrow Sauron and free Beren." },
      { at: DELL, route: "land", note: "Beren leaves Lúthien sleeping on the borders of Doriath and rides north alone; she follows with Huan." },
      // back by the Brithiach and north through the Pass of Sirion, then over Anfauglith, as the chapter tells it
      { place: "Angband", year: 466, by: [[-642, 219], [-662, 236], [-668, 300]], note: "Lúthien sings Morgoth to sleep and Beren cuts a Silmaril from his crown; at the gate the wolf Carcharoth bites off his hand." },
      { at: DELL, note: "Thorondor's eagles carry them south over Doriath and set them down in the dell where they parted." },
      { place: "Menegroth", route: "land", note: "Beren comes before Thingol with the Silmaril in his lost hand; then the hunting of the wolf." },
    ],
  },
  {
    id: "elendil-from-numenor", age: "second", name: "Elendil from Númenor to Middle-earth", travellers: "Elendil",
    source: `${SIL}, 'Akallabêth' and 'Of the Rings of Power and the Third Age'; ${APPB}, SA 3319 and 3320; the way between the stops is ours`,
    stops: [
      { place: "Rómenna", year: 3319, note: "Elendil's ships wait off the east of the isle; at the Downfall the storm drives them away east." },
      // out of the bay of Rómenna, over the sea and into the Gulf of Lhûn, south of the headland at its mouth
      { place: "Mithlond", by: [[-866, -500], [-852, -508], [-770, -520], [-350, -36], [-260, -30], [-200, -20]], note: "Cast up on the coasts of Lindon, the ships come up the Gulf of Lhûn, and Gil-galad befriends them." },
      { place: "Annúminas", year: 3320, route: "land", note: "Up the Lhûn into Eriador, beyond the Blue Mountains, Elendil founds the North-kingdom, Arnor, and dwells at Annúminas beside Lake Evendim." },
    ],
  },
  {
    id: "last-alliance", age: "second", name: "Gil-galad and Elendil against Sauron", travellers: "Gil-galad, Elendil",
    source: `${APPB}, SA 3430 to 3441, and ${SIL}, 'Of the Rings of Power and the Third Age'; Dagorlad where the main map writes it; the way between the stops is ours`,
    stops: [
      { place: "Mithlond", year: 3431, note: "The Last Alliance of Elves and Men made, Gil-galad and Elendil march east." },
      { place: "Imladris", year: 3431, route: "land", note: "The host gathers at Imladris." },
      { place: "High Pass", year: 3434, route: "land", note: "The host crosses the Misty Mountains." },
      { at: [774.6, -418.1], year: 3434, route: "land", note: "The Battle of Dagorlad, before the gates of Mordor: Sauron's army is overthrown." },
      // into Mordor by its gates, Cirith Gorgor and the Isenmouthe where the main map has them (this map's routes, on cells
      // ten miles wide, find that pass shut and go round by Minas Ithil)
      { place: "Barad-dûr", year: 3434, by: [[735.6, -519.3], [775, -519.8]], note: "The siege of the Dark Tower begins, and lasts seven years." },
      { place: "Orodruin", year: 3441, route: "land", note: "Sauron himself comes out and fights Gil-galad and Elendil on the mountain's slopes; both are slain, and Isildur cuts the Ring from Sauron's hand." },
    ],
  },
];

export const journeys = () => {
  const at = new Map(places().map((f) => [`${f.properties.age ?? ""} ${f.properties.name}`, f.geometry.coordinates]));
  const spot = (age, s) => {
    if (s.at) return [r1(s.at[0]), r1(s.at[1])];
    const p = at.get(`${age} ${s.place}`) ?? at.get(` ${s.place}`);
    if (!p) throw new Error(`journeys.mjs: no place "${s.place}" in the ${age} age`);
    return p;
  };
  return list.flatMap(({ id, age, name, travellers, source, stops }) => {
    const pts = stops.map((s) => spot(age, s)), line = stops.flatMap((s, n) => [...(s.by ?? []), pts[n]]);
    return [
      { type: "Feature", properties: { kind: "journey", id, name, travellers, source, age }, geometry: { type: "LineString", coordinates: line } },
      ...stops.map((s, n) => ({
        type: "Feature",
        properties: { kind: "stop", journey: id, n, ...(s.place ? { place: s.place } : {}), ...(s.year ? { year: s.year } : {}), ...(s.along ? { along: s.along } : {}), ...(s.route ? { route: s.route } : {}), note: s.note, age },
        geometry: { type: "Point", coordinates: pts[n] },
      })),
    ];
  });
};
