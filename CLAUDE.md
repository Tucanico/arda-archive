# Arda Archive

An unofficial fan reference for Tolkien's world (Arda): maps first, later timelines, people and more.
It is a data set in `data/` with a validator, and an Astro site in `site/` (the map pages, and a page for each place entry). Setup and commands are in
[README.md](README.md), the data format in [docs/data-model.md](docs/data-model.md).

## Checks before calling a change done

- `npm run check`: type check, unit tests (`node --test`) and data validation. No lint is configured.

## Content rules (the project must stay publishable)

- Summaries are written in our own words. Short quotes only, always cited.
- The base map is LotR Project's (lotrproject.com/map). Its geography was copied into `data/` with
  LotR Project's permission, which the user obtained on 2026-12-21, on condition that we change it
  afterwards (details in [data/basemap/README.md](data/basemap/README.md)). The map page runs their own
  3D view (`site/map/lotrproject.js`), with their permission for their code, on condition that the map's
  final look is changed. The README credits them; the credit on the map was removed at the user's choice
  on 2026-12-22, the look being different enough by then.
  Copy nothing from any other map, and none of LotR Project's text. Check changes against the books'
  distances, directions and travel times where they give any.
- One exception, the extended map (`/extended`): beyond LotR Project's frame it also shows lands traced
  from Iron Crown Enterprises' map for Middle-earth Role Playing (`data/basemap/merp.json`, record in
  [data/basemap/README.md](data/basemap/README.md)), credited on that page. The user chose this on
  2026-12-22, knowing that a credit does not give permission. The same day the user chose to add cities
  from ICE's MERP modules too, read from the modules' maps found online and credited the same way. Nothing
  from either goes into the main map or the entries, and the extended map may stray from the books.
- A second exception, the earlier ages' map (`/ages/first`, `/ages/second`): Beleriand traced from Christopher
  Tolkien's map in *The Silmarillion*, Númenor from his map in *Unfinished Tales*, and Aman placed after J.R.R.
  Tolkien's Map V of the Ambarkanta (`data/basemap/ages.json`, record in [data/basemap/README.md](data/basemap/README.md)),
  each changed a little to follow the texts. The user chose this on 2026-12-23, knowing that a credit does not give
  permission; the credit on those pages was removed at the user's choice on 2026-12-24, the record staying in
  data/basemap/README.md. For now nothing from them goes into the main map or the entries.
- No images from the films, games or illustrated editions.
- The 3D place models ([site/map/places3d.js](site/map/places3d.js)) may take ideas from the films and from Tolkien's
  own drawings, as the user chose on 2026-12-23: they are modelled by us and copy nothing, and each model's comment
  says what comes from the books and what is ours or after the films. The same holds for the travellers
  ([site/map/characters.js](site/map/characters.js)), as the user chose on 2026-12-24.
- Cite by book and chapter (or appendix and year), never by page.
- `confidence` must be honest: `conjecture` for anything placed by eye or taken from the base map, `guess`
  for a place the sources only put in a land or area.

## Contract

Entry ids are file names, other entries link to them, and they will become page addresses. Don't
rename one without updating every link, and once the site is public, keep a redirect.

@SESSION.md
