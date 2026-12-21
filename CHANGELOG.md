# Changelog: Arda Archive

All notable changes are documented here, newest first. Each entry is dated (with `HH:MM` when known) and tagged with a [Conventional Commits](https://www.conventionalcommits.org/) prefix.

**Update rule:** add an entry after every medium-to-big change. Multiple small changes that add up to a medium change get a single combined entry. Tiny isolated tweaks (typo fixes, one-line cleanups) don't need one. If in doubt, write the entry.

<!-- Template: copy and paste at the top, under the first `---`:

## YYYY-MM-DD HH:MM — type(scope): one-line summary

Body paragraph describing the change. Reference files with [path](path) links. Explain the why alongside the what: surprising constraints, races, the gotcha that prompted the change.

Conventional Commits types in use: `feat`, `fix`, `refactor`, `perf`, `build`, `ci`, `docs`, `test`, `chore`.

If the time is unknown, omit it: `## YYYY-MM-DD — type(scope): summary`.
-->

---

## 2026-12-21 16:09 — feat(data): rivers of Eriador after LotR Project's map, coast recalibrated

Six rivers are drawn as coarse lines through landmarks read off LotR Project's drawn map: the [Lune](data/features/lune.json), the [Brandywine](data/features/brandywine.json) (which replaces the placeholder that met the sea about 150 miles too far east), the [Hoarwell](data/features/hoarwell.json) and the [Loudwater](data/features/loudwater.json), the [Glanduin](data/features/glanduin.json) and the [Greyflood](data/features/greyflood.json). Each one ends on the coast or where it joins another river, so the lines meet. The summaries follow the books: Arthedain between the Brandywine and the Lune, Rhudaur's Angle between the Hoarwell and the Loudwater, Cardolan between the Brandywine and the Greyflood (Appendix A), and Tharbad and Lond Daer (*Unfinished Tales*). The pixel-to-miles conversion is redone as well: the first fit had misread Hobbiton's dot by 25 pixels, which skewed it. Pixels are now placed with the drawing's own extent in miles, given in LotR Project's map script, and one scale fitted to their places; the fit is now within about 3 miles at Hobbiton, the Grey Havens, Bree and Tharbad. With it the [coast](data/features/middle-earth.json) moved by about 10 miles (18 at most), the [Grey Havens](data/places/grey-havens.json) and the [Tower Hills](data/places/tower-hills.json) by about 8, and the [Great East Road](data/features/great-east-road.json) starts at their new positions. An overlay on the reference and screenshots at three widths show the rivers in place. Lake Evendim and the smaller streams are not drawn yet.

## 2026-12-21 15:50 — feat(data): coast redrawn after LotR Project's map, Grey Havens and Tower Hills

The first pass of the coast was mostly guesswork, so the user made LotR Project's drawn map the reference for where things lie. [data/features/middle-earth.json](data/features/middle-earth.json) is now a coarse line through about 80 landmarks read off a screenshot of that map (Forochel, Forlindon, the Gulf of Lune, Harlindon, Eryn Vorn, the mouth of the Greyflood), plus the island of Himling. Pixels were turned into miles with LotR Project's own place positions, which already measure miles east and north of Hobbiton like ours; the fit is within about 15 miles at the five places used. Their own coastline data was not copied, which keeps to the line the brief draws on copying. An overlay of the result on the reference showed no gross misreadings. New places: the [Grey Havens](data/places/grey-havens.json), at the head of the gulf (the 160 miles from Hobbiton worked out from Sam's ride home agrees with the reference's 169), and the [Tower Hills](data/places/tower-hills.json). The placeholder [Great East Road](data/features/great-east-road.json) now starts at the Havens instead of running down the gulf. [CLAUDE.md](CLAUDE.md) and the brief record the new rule on the reference map.

## 2026-12-21 15:12 — feat(data): first pass of the north-west coast

The base map starts with the coast: [data/features/middle-earth.json](data/features/middle-earth.json) is the land of Middle-earth since the drowning of Beleriand, with its north-west coast drawn from the Ice Bay of Forochel past Lindon and the Gulf of Lune to the mouth of the Greyflood. Its other edges are placeholders far out, so the map doesn't show sea where the coast isn't drawn yet. Only the Grey Havens is worked out from the books (about 160 miles west of Hobbiton, from Sam's seven-day ride home in TA 3021); the rest is placed by eye and marked `conjecture`. The map now has the Sea as its background, with land and a coastline drawn over it ([site/components/map-layers.ts](site/components/map-layers.ts)), land first so everything else sits on it.

## 2026-12-21 15:01 — feat(site): Astro site with a first MapLibre map page

The data now has a page to show it on: an [Astro](https://astro.build) site in [site/](site/) whose home page is a MapLibre map of the sample entries (places, the Brandywine, the Great East Road, the Shire, Frodo's journey). Astro was chosen over Next.js because the site is mostly pages built from the data, yet any page can later run on a server, so accounts or an API don't need a rewrite. The site lives apart from [src/](src/), which stays plain Node code for the validator and tests. MapLibre only takes longitude and latitude, so [src/geo.ts](src/geo.ts) scales miles to degrees for display (1,000 miles a degree, near 0,0, where the map's stretch stays under 0.4%) and picks what stood at the map's date, Third Age 3018 for now. The map data is built into [site/pages/map.json.ts](site/pages/map.json.ts), and the build stops on anything the validator would reject. Place labels are HTML for now, because MapLibre's own labels need font files served with the site. MapLibre loads its worker through a URL built at run time that Vite can't see, so the page hands it over with `setWorkerUrl`. `npm run typecheck` now also runs `astro check` with the site's own [tsconfig](site/tsconfig.json), so the Node code keeps its stricter module checks. The npm scripts turn off Astro's anonymous usage data.

## 2026-12-21 14:29 — feat(data): data model, validator and first sample entries

The project starts as data, not as a map page, so that the map, and later timelines or family trees, can all be built on the same entries. Each entry is one JSON file in [data/](data/), checked by [src/schema.ts](src/schema.ts) and by cross-checks in [src/check.ts](src/check.ts): links between entries, dates against the end of each age, polygon shapes and overlapping versions. Coordinates are miles on a flat plane (origin Hobbiton), so distances from the books can be checked directly. Features and regions hold versions over time, because the world changes shape between ages (Beleriand sinks, Númenor rises and drowns). Every position and shape carries a confidence level, and every entry cites at least one work by book and chapter. The sample entries (Hobbiton, Bree, Weathertop, Rivendell, the Brandywine, the Great East Road, the Shire, Bilbo's party, Frodo's journey to Rivendell) use placeholder positions marked `conjecture` until the base map is drawn. The format is described in [docs/data-model.md](docs/data-model.md).
