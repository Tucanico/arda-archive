# Arda Archive

An unofficial, non-commercial fan reference for Tolkien's world: maps first, then timelines and more.
Not affiliated with the Tolkien Estate, Middle-earth Enterprises, Warner Bros. or Amazon.

It is a data set in `data/` with a validator, and an [Astro](https://astro.build) site in `site/` that
shows it (a map page; an extended map at `/extended` that adds lands from Iron Crown Enterprises'
map for Middle-earth Role Playing and cities from its modules; and a map of the earlier ages at `/ages/first` and
`/ages/second`, with Beleriand, Númenor and Aman traced from Christopher Tolkien's maps and J.R.R. Tolkien's sketch;
see [data/basemap/README.md](data/basemap/README.md)); and a page for each place entry at `/places/<id>`, listed at
`/places`, where a box finds them by any of their names; and a page for each event, battles and others, at
`/events/<id>`, listed earliest first at `/events`; and a page for each person at `/people/<id>`, with their journeys
and events, listed by name at `/people`; and a timeline of every event and journey, age by age, at `/timeline`, where a
day opens the map on that day with `/?date=TA3019-03-15`). The data format is described in
[docs/data-model.md](docs/data-model.md). The map is LotR Project's 3D view, their code used with their
permission ([site/map/lotrproject.js](site/map/lotrproject.js)), drawn with
[three.js](https://threejs.org) from `data/`, which [src/world.ts](src/world.ts) turns into the shape their
code reads (served as `/world.json`). The browser builds the land from it when the page opens. Its look (names, markers, colours, sea,
journeys) is our own, as their permission asks.

The great places have small 3D models of ours in place of their markers ([site/map/places3d.js](site/map/places3d.js)),
a click on a place, or choosing it in the search, opens its card, which for a place entry tells what the entry has and
links to its page, and asks the directions the way to it, as the page does with `/?to=<id>`
([site/map/card.js](site/map/card.js), from `/places.json`, made by [src/places.ts](src/places.ts)),
a search bar finds the places on each map by their names and all their other names, and the names of its lands, seas, rivers and
ranges, and the people and events by theirs: a person opens their page, an event the map marks on its day sets the
map to that day, and an event with only a year opens the card of its place on the map ([site/map/search.js](site/map/search.js), [src/search.ts](src/search.ts), `/search.json` from
[src/search-index.ts](src/search-index.ts)), directions on every map find the way
between two places across the land, on foot or by horse, or by ship between havens where no way over the land joins
them, with the miles, the days and the stages (Gondolin reached by the Hidden Way or Cirith Thoronath), and a traveller
chosen there (of that age, on the earlier ages' maps) walks the route or rides it on a horse of ours, in a ship at sea
([site/map/directions.js](site/map/directions.js), [src/route.ts](src/route.ts), [site/map/horses.js](site/map/horses.js)),
and a traveller walks or rides at the head of each journey that is drawn, on every map, as `/?journey=<id>` starts one
from a person's or a place's page ([site/map/characters.js](site/map/characters.js)). The
travellers are built on [Quaternius](https://quaternius.com)'s CC0 kits (Universal Base Characters, Modular Character
Outfits - Fantasy, Universal Animation Library), in [public/models/people/](public/models/people/), with their record
in its [LICENSE.txt](public/models/people/LICENSE.txt). Each traveller has a build, face, outfit and gear of its own made
there, some changing along the way (Frodo after Lórien, Bilbo after the trolls and the goblins, Aragorn after Lórien).

## Setup

Needs Node.js 24 (it runs the TypeScript files directly).

```bash
npm install
```

## Commands

The npm scripts switch off Astro's anonymous usage data (`ASTRO_TELEMETRY_DISABLED=1`), so run Astro
through them.

| Command | What it does |
|---|---|
| `npm run dev` | The site at http://localhost:4321; edits in `data/` show on reload |
| `npm run build` | Builds the static site into `dist/` (stops on invalid data) |
| `npm run preview` | Serves the built site |
| `npm run validate` | Checks everything in `data/` |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript type check of the data code and the site |
| `npm run check` | All three, in that order |
# arda-archive
