// The earlier ages' places, as base-map features in miles. Beleriand's are read off Christopher Tolkien's map (scan
// pixels), Númenor's off his map of Númenor; Aman's are set by eye after the texts, and the Second Age's in Middle-earth
// stand where the main map has them. A place's `age` says in which age's map it stands (none: both).
const S = 0.2847, NS = 0.515 * 1.025;
const bel = ([px, py]) => [-399.5 + (px - 2150) * S, 252.5 - (py - 495) * S];
const num = ([px, py]) => [-978 + (px - 1018) * NS, -480 - (py - 718) * NS];
const r1 = (v) => Math.round(v * 10) / 10;

const SIL = "The Silmarillion";
const CT = "placed from Christopher Tolkien's map of Beleriand";
const CTN = "placed from Christopher Tolkien's map of Númenor in Unfinished Tales";
const MAIN = "where the main map has it";
const list = [
  // ---- the First Age: Beleriand and the lands about it ----
  ["first", "Angband", [-600, 612], "city", `ours, from ${SIL}, ch. 9 (Thangorodrim raised over its gates) and ch. 14 (150 leagues from the bridge of Menegroth); set by eye north of Anfauglith, at that distance from Menegroth`, { alt: "Thangorodrim" }],
  ["first", "Eithel Sirion", bel([1200, 198]), "town", `ours, from ${SIL}, ch. 13 (Fingolfin's chief fortress, at the Sirion's spring on the east of Ered Wethrin); ${CT}`, { alt: "Barad Eithel" }],
  ["first", "Tol Sirion", bel([1190, 470]), "site", `ours, from ${SIL}, ch. 13 (Finrod's watch-tower on the isle in the Pass of Sirion) and ch. 19; ${CT}`, { alt: "Minas Tirith" }],
  ["first", "Himring", bel([2145, 480]), "town", `ours, from ${SIL}, ch. 14 (Maedhros's fortress on the bare hill of Himring); ${CT}`],
  ["first", "Gondolin", bel([1318, 492]), "city", `ours, from ${SIL}, ch. 15 (Turgon's hidden city on Amon Gwareth in Tumladen, ringed by the Encircling Mountains); ${CT}`],
  ["first", "Nargothrond", bel([995, 1008]), "city", `ours, from ${SIL}, ch. 13 (Finrod's halls delved by the Narog) and ch. 21 (the bridge before its doors); ${CT}`],
  ["first", "Menegroth", bel([1650, 800]), "city", `ours, from ${SIL}, ch. 10 (Thingol's Thousand Caves on the Esgalduin, reached only by a bridge); ${CT}`],
  ["first", "Vinyamar", bel([235, 625]), "town", `ours, from ${SIL}, ch. 15 and ch. 23 (Turgon's house below Mount Taras in Nevrast); ${CT}`],
  ["first", "Brithombar", bel([335, 1035]), "town", `ours, from ${SIL}, ch. 10 and ch. 20 (a walled haven of Círdan on the Falas); ${CT}`],
  ["first", "Eglarest", bel([617, 1108]), "town", `ours, from ${SIL}, ch. 10 and ch. 20 (a walled haven of Círdan on the Falas); ${CT}`],
  ["first", "Barad Nimras", bel([352, 1203]), "site", `ours, from ${SIL}, ch. 20 (the tower cast down after the Nirnaeth); ${CT}`],
  ["first", "Eithel Ivrin", bel([905, 600]), "site", `ours, from ${SIL}, ch. 21 (the lake and falls under Ered Wethrin where the Narog rises); ${CT}`],
  ["first", "Amon Obel", bel([1215, 655]), "site", `ours, from ${SIL}, ch. 21 (Ephel Brandir on the hill in the Forest of Brethil); ${CT}`, { alt: "Ephel Brandir" }],
  ["first", "Amon Rûdh", bel([1243, 852]), "site", `ours, from ${SIL}, ch. 21 (Mîm's hill, Bar-en-Danwedh); ${CT}`],
  ["first", "Havens of Sirion", bel([1285, 1665]), "town", `ours, from ${SIL}, ch. 22 and ch. 24 (the refugees' havens at the Sirion's mouths); ${CT}`],
  ["first", "Balar", [-766.1, -167.6], "town", `ours, from ${SIL}, ch. 20 (Círdan's and Gil-galad's haven on the Isle of Balar after the Nirnaeth); set by eye in the isle's middle`],
  ["first", "Belegost", bel([2740, 965]), "town", `ours, from ${SIL}, ch. 10 (a city of the Dwarves in Ered Luin); ${CT}`],
  ["first", "Nogrod", bel([2750, 1050]), "town", `ours, from ${SIL}, ch. 10 (a city of the Dwarves in Ered Luin); ${CT}`],
  ["first", "Sarn Athrad", bel([2398, 1095]), "site", `ours, from ${SIL}, ch. 22 (the Stony Ford, where the Dwarves' road crossed the Gelion); ${CT}`],
  ["first", "Orfalch Echor", [-637.4, 237], "site", `ours, from Unfinished Tales, 'Of Tuor and his Coming to Gondolin' (the ravine of the Hidden Way through the Encircling Mountains, with its seven gates); placed by eye where our Hidden Way (site/map/directions.js) climbs through the mountains' southern wall`],
  ["first", "Pass of Anach", bel([1442, 502]), "site", `ours, from ${SIL}, ch. 21 (the Orcs' way down from Taur-nu-Fuin into Dimbar: "Through Anach they came, and Dimbar was taken"); ${CT}, the middle of its name`],
  ["first", "Brithiach", bel([1287, 595]), "site", `ours, from ${SIL}, ch. 18 (the ford of Sirion where Húrin and Huor, pursued by Orcs, were hidden by Ulmo's mist); ${CT}, where the road from Iant Iaur meets the Sirion`],
  ["first", "Crossings of Teiglin", bel([1122, 708]), "site", `ours, from ${SIL}, ch. 21 (where the road from the Pass of Sirion to Nargothrond crossed the Teiglin, by Finduilas's mound); ${CT}`],
  ["first", "Iant Iaur", bel([1700, 645]), "site", `ours, from Unfinished Tales, 'Narn i Hîn Húrin' (the Old Bridge over the Esgalduin on the northern border of Doriath); ${CT}`, { alt: "the Old Bridge" }],
  ["first", "Arossiach", bel([1842, 597]), "site", `ours, from ${SIL}, ch. 16 (the Fords of Aros, by which Aredhel crossed into Himlad); ${CT}`, { alt: "Fords of Aros" }],
  ["first", "Amon Ereb", bel([2118, 1335]), "site", `ours, from ${SIL}, ch. 10 (the lone hill where Denethor fell); ${CT}`],
  ["first", "Tol Galen", bel([2610, 1858]), "site", `ours, from ${SIL}, ch. 22 (the green isle in the Adurant where Beren and Lúthien dwelt); ${CT}`],
  [undefined, "Khazad-dûm", [421.5, -153], "town", `ours, from ${SIL}, ch. 10 (Durin's mansions in the Misty Mountains); at its eastern gates, ${MAIN}`],
  // ---- Aman, in both ages ----
  [undefined, "Tirion", [-1795, -468], "city", `ours, from ${SIL}, ch. 5 (the Elves' city on the green hill of Túna in the Calacirya, its white tower Mindon Eldaliéva); set on our Túna`],
  [undefined, "Alqualondë", [-1702, -398], "city", `ours, from ${SIL}, ch. 5 (the Haven of the Swans of the Teleri on the shore of Eldamar, its arch of living rock); set by eye on the shore of the bay north of the Calacirya`],
  [undefined, "Valmar", [-1960, -480], "city", `ours, from ${SIL}, ch. 1 (the city of the Valar in the midst of Valinor, Ezellohar before its western gate) and ch. 5 (the Trees' light flowing out through the Calacirya); set by eye west of the pass, beyond the Pelóri`],
  [undefined, "Taniquetil", [-1795, -522], "site", `ours, from ${SIL}, ch. 1 (Manwë's halls on the highest of the Pelóri); on our peak`, { alt: "Oiolossë" }],
  [undefined, "Formenos", [-1720, -20], "site", `ours, from ${SIL}, ch. 7 (Fëanor's stronghold in the north of Valinor); placed by eye`, { confidence: "guess" }],
  [undefined, "Avallónë", [-1547, -466], "town", `ours, from ${SIL}, Akallabêth (the Eldar's haven on Tol Eressëa, nearest to Númenor); set by eye on the isle's eastern shore`],
  // ---- the Second Age: Númenor ----
  ["second", "Armenelos", num([1077, 748]), "city", `ours, from Unfinished Tales, 'A Description of Númenor' (the King's city in Arandor) and ${SIL}, Akallabêth (the White Tree in the King's court); ${CTN}`],
  ["second", "Rómenna", num([1192, 754]), "town", `ours, from Unfinished Tales, 'A Description of Númenor' (the great haven at the head of the eastern firth); ${CTN}, at the head of the firth as our map draws it`],
  ["second", "Andúnië", num([505, 520]), "town", `ours, from Unfinished Tales, 'A Description of Númenor', and ${SIL}, Akallabêth (the western haven of the Lords of Andúnië); ${CTN}`],
  ["second", "Eldalondë", num([683, 788]), "town", `ours, from Unfinished Tales, 'A Description of Númenor' (the green haven on the Bay of Eldanna); ${CTN}`],
  ["second", "Nindamos", num([958, 1048]), "site", `ours, from Unfinished Tales, 'A Description of Númenor' (the fishermen's chief village at the Siril's mouth); ${CTN}`],
  ["second", "Meneltarma", num([1018, 718]), "site", `ours, from ${SIL}, Akallabêth, and Unfinished Tales, 'A Description of Númenor' (the Pillar of Heaven, the road winding up to the Hallow on its top); ${CTN}`],
  // ---- the Second Age: Middle-earth ----
  ["second", "Mithlond", [-168.6, -10.4], "city", `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (Círdan's havens in the Gulf of Lhûn); ${MAIN}`, { alt: "the Grey Havens" }],
  ["second", "Ost-in-Edhil", [263.3, -176.3], "city", `ours, from ${SIL}, 'Of the Rings of Power and the Third Age', and Appendix B, SA c. 750 (the city of the Elven-smiths of Eregion); ${MAIN}`],
  ["second", "West-gate", [355.4, -152.8], "site", `ours, from The Lord of the Rings, Book II, ch. 4 (the doors that Narvi made, Celebrimbor drawing their signs); ${MAIN}`],
  ["second", "High Pass", [434.3, 24.6], "site", `ours, from The Hobbit, ch. 4, and Unfinished Tales, 'The Disaster of the Gladden Fields' (Cirith Forn en Andrath, the pass over the Misty Mountains to Imladris); ${MAIN}`],
  ["second", "Redhorn Gate", [413.5, -131.3], "site", `ours, from The Lord of the Rings, Book II, ch. 3 (the pass under Caradhras, from Eregion down to the Dimrill Dale); ${MAIN}`],
  ["second", "Imladris", [402, 5.3], "town", `ours, from Appendix B, SA 1697 (founded by Elrond); ${MAIN}`, { alt: "Rivendell" }],
  ["second", "Amon Sûl", [209.1, 6.5], "site", `ours, from The Lord of the Rings, Book I, ch. 11 (Elendil's watch-tower on Weathertop); ${MAIN}`],
  ["second", "Annúminas", [-27.7, 76.2], "city", `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (Elendil's city by Lake Nenuial); ${MAIN}`],
  ["second", "Lond Daer", [26.2, -370.2], "town", `ours, from Unfinished Tales, 'Aldarion and Erendis' (Aldarion's haven at the mouth of the Gwathló); ${MAIN}`, { alt: "Vinyalondë" }],
  ["second", "Erech", [432.4, -552.5], "site", `ours, from The Lord of the Rings, Book V, ch. 2 (the black stone that Isildur brought from Númenor); ${MAIN}`],
  ["second", "Minas Anor", [686.9, -595.4], "town", `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (Anárion's tower of the setting sun); ${MAIN}`],
  ["second", "Osgiliath", [711.1, -593.3], "city", `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (the Citadel of the Stars, on both banks of the Anduin); ${MAIN}`, { river: "anduin" }],
  ["second", "Minas Ithil", [747.7, -591.0], "town", `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (Isildur's tower of the rising moon); ${MAIN}`],
  ["second", "Pelargir", [645.3, -721.9], "town", `ours, from Appendix B, SA 2350 (built as the chief haven of the Faithful); ${MAIN}`],
  ["second", "Umbar", [452.4, -1060.6], "city", `ours, from Appendix B, SA 2280 (made a great fortress of Númenor); ${MAIN}`],
  ["second", "Barad-dûr", [870.5, -535.5], "city", `ours, from Appendix B, SA c. 1000 (Sauron begins building it); ${MAIN}`],
  ["second", "Orodruin", [817.4, -550.2], "site", `ours, from ${SIL}, 'Of the Rings of Power and the Third Age' (the Mountain of Fire where the One Ring was forged); ${MAIN}`, { alt: "Mount Doom" }],
];

export const places = () =>
  list.map(([age, name, [x, y], size, source, more = {}]) => ({
    type: "Feature",
    properties: { kind: "place", name, size, confidence: "conjecture", ...more, source, ...(age ? { age } : {}) },
    geometry: { type: "Point", coordinates: [r1(x), r1(y)] },
  }));
