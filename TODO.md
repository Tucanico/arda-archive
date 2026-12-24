# TODO

Open work only. When something is done, delete it here; [CHANGELOG.md](CHANGELOG.md) is the record of what's done.

- Change the base map copied from LotR Project: the condition of their permission. Done so far: the East Road west of the Shire, the Shire, Buckland, the Gap of Rohan, the Morannon, and markers moved onto the crossings, rivers and lake the books put them on.
- Check Mordor against the text of *The Return of the King* (Book VI, ch. 2-3) when it can be read: so far only summaries were found, and they fit the map (see the base map README).
- Choose the host (Cloudflare proposed, see the brief's publishing plan) and deploy: only with the user's go.
- Change the map's final look: the condition of LotR Project's permission to use their code (the map page runs their 3D view). Done so far: names, markers, light and colours, sea and coast, journeys, no clouds and no opening animation, tree shapes, mountains (slate stone, snow on the highest summits), land cover, roads and borders, no contour lines, a parchment sky, other names on hover. The opening view stays as theirs (the user's choice).
- Extended map: it draws about 8.8 million tree vertices, twice the main map; check it on a slower computer and a phone.
- Check the name "Arda Archive" in the EU (EUIPO) and US (USPTO) trademark databases and find a free domain.
- Add a `people` collection and link journey travellers to it.
- Directions ([site/map/directions.js](site/map/directions.js)), next: a traveller chosen to walk the route (Frodo by
  default), then by horse, the rider on a horse of ours (a pony for a hobbit); then directions on the other maps.
- On the map, Rivendell stands on the Shire's side of the Loudwater as drawn, so a route there doesn't cross the Ford of
  Bruinen as in the book (The Fellowship of the Ring, Book I ch. 12): move the river or Rivendell, on the user's go.
- Dates can't express the Shire calendar's special days yet (Yule, Lithe, Midyear's Day).
- Add later versions of the Shire's border, with Buckland and the Westmarch.
- Make the travellers better ([site/map/characters.js](site/map/characters.js)): faces of their own rather than
  Quaternius's one base head reshaped and repainted, finer hobbit curls, the Fellowship in boats on the Anduin (Strider
  walks on the water from Lórien to Parth Galen), and the companions who walk beside the one shown.
- Make the place models better ([site/map/places3d.js](site/map/places3d.js)): more of what the books describe in each,
  textures, and models for more places.
- Earlier ages' map: decide whether entries may take positions from Christopher Tolkien's maps (for now nothing from
  them goes into the entries; the map's own places and names are in [scripts/ages/](scripts/ages/)).
