# Data model

Everything lives in `data/` as JSON, one entry per file, named after its id (`data/places/bree.json`
holds the entry with `"id": "bree"`). `npm run validate` checks all of it. The schema is
[src/schema.ts](../src/schema.ts); the checks between entries are in [src/check.ts](../src/check.ts).

## Conventions

- **Ids**: lowercase ASCII words joined by hyphens (`great-east-road`). Other entries link to them and
  they will become page addresses, so treat a rename as a migration.
- **Coordinates**: miles on a flat plane, `x` east and `y` north, origin at Hobbiton. Distances in
  the books can be checked against the map directly.
- **Dates**: `{ "age": "third", "year": 3018, "month": 10, "day": 6 }`. Ages, in order: `lamps`,
  `trees`, `first`, `second`, `third`, `fourth`. Month and day follow the Tale of Years (Shire
  months, 30 days each) and are optional. `"approx": true` marks a date given as "about".
- **Spans**: `{ "from": date, "to": date }`. A missing end means unknown or open. Two spans that only
  touch (one ends in the year the next starts) don't overlap.
- **Confidence**: every position and shape says how it was placed. `stated`: the books give it.
  `inferred`: worked out from distances, directions or travel times in the books. `conjecture`: placed
  by eye. `guess`: the sources only say which land or area it is in, so the point is ours; the map
  shows such places only when "Guessed places" is ticked.
- **Sources**: every entry cites at least one work from `data/sources.json`, by book and chapter
  (or appendix and year), never by page, because page numbers differ between editions.
- **Text**: summaries are our own words. Short quotes only, and always cited.

## Collections

Every entry has `id`, `name`, `summary` and `sources`, and can have `names`: other names, each with
its language, an optional meaning and an optional `period` when it was used (Minas Anor became Minas
Tirith).

| Folder | What | Own fields |
|---|---|---|
| `places/` | Points: towns, fortresses, fords, hills | `type`, `position` (`x`, `y`, `confidence`, `note`), `existed` (span) |
| `features/` | Land, rivers, lakes, mountains, forests, roads | `kind`, `versions` |
| `regions/` | Realms (kingdoms) and lands (Eriador, Rhovanion) | `kind` (`realm` or `land`), `versions` |
| `events/` | Battles, foundings, destructions, gatherings | `kind`, `date`, `end`, `order` (among events of the same date), `places` (ids), `people` (ids) |
| `journeys/` | Ordered stops of a trip | `travellers` (in words), `people` (the travellers with an entry, ids), `stops` |
| `people/` | People: hobbits, Men, Elves, Dwarves, wizards and others | `kind`, `born`, `died` (where the sources give them) |

**Versions.** The world changes shape (Beleriand sinks, Númenor rises and drowns, borders move), so a
feature or region holds a list of versions: each has an optional `period`, a GeoJSON-style
`geometry` in miles, a `confidence` and a `note`. Versions of one entry must not overlap in time.
Rivers, roads and walls are lines; land, lakes, forests, marshes, deserts and regions are polygons;
mountains and hills can be either. Polygon rings end on their first point.

**The base map.** `data/basemap/lotrproject.json` is the geography copied from LotR Project's map
(see its README): GeoJSON features in miles, each with `kind` and `id` and sometimes `name`, `w` (a
river's width in miles) or `forest` (the kind of wood). Places and names are points: a place has a
`size` (`city`, `town` or `site`), if its position is a guess `confidence: "guess"` (shown only
with the "Guessed places" switch), and where markers stand close a `label` (`right`, `left` or
`below`: the side of its marker its name tries first, above when left out); a name has a `class` and a `tier` (1 to 4, the zoom it shows from).
On the extended map, a name in `merp.json` with `replaces` (the name of one in `lotrproject.json`) is
drawn instead of that one, so a name can stand elsewhere there. On the earlier ages' map, a feature in
`ages.json` with `age` (`first` or `second`) stands only in that age; one without stands in both. Its
journeys are its own, not entries: a `journey` line (`id`, `name`, `travellers` as one string, `source`)
through its stops, which may bend between them, and a `stop` point for each (`journey`, its id; `n`, its
place in the order; `place`, the name of the ages' place it stands at; `year`, in that age, where the
sources give one; `along`, a river the leg to it follows; `route: "land"`, the leg to it goes the way the
map's directions find on foot over the land, which the page works out on its terrain; `note`).
The 3D view's data are `height` points (`h` in LotR Project's units, `rough` from 0 to 1), `peak`
points (`r` miles across, `h`), a `vale` line (`w` miles wide) and `terrain` polygons (`terrain`:
`arid`, `ash` or `plain`, with a `strength`). It isn't made of entries, has no summaries or
sources; the site checks its shape when it builds, and the validator only builds the map from it. A feature that
gets an entry is taken out of it.

**Stops.** Each stop has either a `place` id or an `at` position (`x`, `y`) for somewhere unnamed,
plus an optional `date` and `note`. Dated stops must be in order. A stop's `along` is the id of a
river or road (the base map's, or a feature entry's) that the leg from the stop before follows: from
where the line comes nearest the one stop to where it comes nearest the other. On a river the map draws
the leg on the river as it generates it, meanders and all, and moves a stop within 8 miles of it onto
it. The map draws a journey only once a reader starts it from its menu. Its date control draws each
started journey as far as its travellers had come by the day chosen, at an even pace along the route
from one dated stop to the next, and hides the places that didn't stand then (`existed`). Its days are
those the journeys take and those of the events whose month and day are given: on an event's day it marks
the event's places (a battle's crossed swords, any other event's star) and lists the events with links to
their pages. An event with only a year has its page but no mark.

Which region a place belongs to isn't stored: it comes from the place's position and the region's
borders at the date you're looking at.

## What the validator rejects

Schema errors (missing fields, unknown types, misspelt keys), an id that doesn't match its file name,
a source not in `sources.json`, a link to a place that doesn't exist, an event or stop at a place
before or after it existed, a Second or Third Age year after that age ended (3441 and 3021), a span
or event that ends before it starts, journey stops out of order, a first stop with `along`, an `along`
that names no river or road of the map, open polygon rings, a geometry type that doesn't fit the kind,
and overlapping versions.
