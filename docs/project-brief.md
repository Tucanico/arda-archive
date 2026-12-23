# Project brief

What this project is for, what has been decided and why, as of 2026-12-21. This file holds the
background from the conversation that started the project. The details live elsewhere, so they
aren't kept twice:

- Data format: [data-model.md](data-model.md)
- Content rules and checks: [CLAUDE.md](../CLAUDE.md)
- Open work: [TODO.md](../TODO.md)
- Current thread and next step: `SESSION.md` (local only, not in git)

## Goal

An interactive, zoomable map of Tolkien's world, in the spirit of the LotR Project's map, but
covering all of Arda (every age, plus The Silmarillion, Unfinished Tales and The History of
Middle-earth) rather than mainly The Lord of the Rings. It will be published and grown slowly, and it
may well stop being only a map: timelines, family trees, people and events are all possible. That is
why the data is the core of the project and the map is just one way to show it.

Planned in levels, each building on the one before:

1. A zoomable map with clickable places, search and a few routes.
2. A real "Google Maps": a self-drawn vector map with labels that appear as you zoom, every named
   place, dated journeys with a timeline slider, a layer per era (Beleriand in the First Age, Númenor
   in the Second, the Third Age borders), inset maps where the books give detail (the Shire, Minas
   Tirith, Moria, Helm's Deep, Erebor), and distances worked out from the books.
3. Open-ended: 3D terrain, artwork per place. Below regional zoom the books give almost no detail,
   so anything finer is invention and must be marked as such.

The approach agreed: build level 1 in a way that lets its data grow into level 2.

## Who draws the map

The base map is LotR Project's. On 2026-12-21 the user asked LotR Project for permission to use
their map data as our starting point, and they agreed, on condition that we change it afterwards.
Their geography (coast, rivers, lakes, mountains, hills, forests, marshes, roads) was copied the same
day: the features we have entries for took their shapes, and the rest is in `data/basemap/`, drawn
under the entries. Their map measures miles east and north of Hobbiton, like ours, so nothing was
converted. From here on Claude changes it as the user decides, checks changes against the books'
distances and travel times where they give any, and checks the result itself (an overlay on LotR
Project's drawn map and a render of the page) before reporting. Their text (place descriptions) was
not copied: summaries stay our own.

## Legal position

This is a summary of the reasoning given to the user, not legal advice.

- Tolkien's works are still under copyright: in the EU until 2044, and Christopher Tolkien's maps and
  edited books (The Silmarillion, Unfinished Tales) for much longer. The site is an unofficial fan
  reference that exists because it is tolerated.
- Fan reference sites (LotR Project, Tolkien Gateway, the Encyclopedia of Arda) have run openly for
  years. The rights holders go after money and copied material: a self-published Lord of the Rings
  sequel was ordered destroyed a few years ago.
- The closest precedent is the Harry Potter Lexicon case (Warner Bros. v. RDR Books, US, 2008): a
  reference guide to a fictional world can be fair use, but the Lexicon's book lost because it copied
  too much text word for word. Its free website was never stopped.
- The EU has no broad fair use, only narrower rights such as quotation, so the rules below matter
  even more there.

Rules on top of the content rules in CLAUDE.md:

- Don't look official: an original name, no logos or film fonts, and a disclaimer on every page:
  "Unofficial fan project, not affiliated with the Tolkien Estate, Middle-earth Enterprises, Warner
  Bros. or Amazon."
- Keep it free: no merchandise, prints or paid tiers. Ads or donations to cover hosting are common
  on fan sites, but each step toward income raises the risk. Talk to an IP lawyer before any income.
- Reuse wiki text only when its license allows it (Wikipedia and Fandom are CC BY-SA: credit, and
  share under the same license).
- No AI images made to imitate a particular artist.
- If a takedown notice arrives, comply first and ask questions later.
- The extended map (`/extended`) shows lands traced from Iron Crown Enterprises' map for Middle-earth Role
  Playing (1982), which is their copyrighted work. On 2026-12-22 the user chose to publish it with a credit,
  knowing that a credit does not give permission. It is the first thing to take down if anyone objects.
- The earlier ages' map (`/ages/first`, `/ages/second`) shows Beleriand traced from Christopher Tolkien's map in The
  Silmarillion, Númenor from his map in Unfinished Tales, and Aman placed after J.R.R. Tolkien's Map V of the
  Ambarkanta, all the Tolkien Estate's copyrighted work, changed a little to follow the texts. On 2026-12-23 the user
  chose to publish it with a credit, knowing that a credit does not give permission. It goes down with the extended
  map if anyone objects.

## Name

"Arda Archive", chosen on 2026-12-21 because it leaves room beyond a map.

- A single word like "Arda" isn't protected by copyright. Whether it is a registered trademark for
  websites is unknown: check EUIPO and USPTO before buying a domain (in TODO.md).
- Search clash: ARDA is also the Association of Religion Data Archives (thearda.com).
- Considered and dropped: Mathom House (too nerdy for the user), The Red Book (too much search
  noise), Eä (hard to type and search), Hall of Fire (widely used), Arda Compendium, Arda Codex.
- Avoid: Middle-earth, Tolkien and Lord of the Rings (trademarks, and they look official), Palantír
  (a large company's trademark), Ardapedia (believed to be a German Tolkien wiki), Encyclopedia of
  Arda (an existing site).

## Publishing plan

The site runs locally for now; the host isn't chosen. GitHub Pages was ruled out on 2026-12-21 as too
limited (it only serves files: no server code or database, so never accounts or an API). Cloudflare
was proposed: static pages free, and server code, a database and storage on the same account when
needed. The project's own code goes under an open license (not chosen yet), and data that grows one era, region or journey at a time. Nothing gets published, and no
remote repository is created, without the user's explicit go.

## Decisions so far

- Data first, as one JSON file per entry: small diffs and slow growth, and every later view (map,
  timeline, family tree) reads the same entries.
- Miles on a flat plane with Hobbiton as the origin, so the books' distances can be checked directly.
- The folder for kingdoms and lands is `regions` (first proposed as `realms`), because it holds both
  realms and geographic lands such as Eriador.
- Which region a place is in isn't stored: it follows from the place's position and the region's
  borders at a given date.
- Ages are named in words. The First Age gets no last year, because Tolkien's chronologies disagree.
- TypeScript run directly by Node 24 (no build step), zod for the schema, `node --test` for tests.
- The site is Astro, in `site/`, chosen on 2026-12-21 over Next.js. It builds static pages, and any
  page can later run on a server, so it can grow (accounts, an API) without a rewrite. `src/` stays
  plain Node code, shared by the validator, the tests and the site.
- The map was MapLibre at first, chosen over Leaflet for level 2 (labels by zoom, a layer per era).
  On 2026-12-21 the user switched it to three.js, for a map more 3D, like LotR Project's, and then
  to LotR Project's own 3D view: their code, which they allowed us to use on condition that the map's
  final look is changed. It works in miles from Hobbiton, like the data.
- The Prologue gives the Shire 40 leagues (120 miles) from the Far Downs to the Brandywine Bridge; on
  LotR Project's map their Far Downs are 119 miles from the Bridge, so the two agree, and the Shire
  region is drawn from the Prologue's measures. The Grey Havens agree with the books too (about 160
  miles from Hobbiton by Sam's seven-day ride, 169 on their map).

## Projects worth knowing

- LotR Project (lotrproject.com): interactive map with character journeys. The model to go beyond, and
  since 2026-12-21 our base map, copied with their permission (see "Who draws the map").
- Middle-earth DEM Project: a fan-made elevation model, a possible source for 3D terrain later
  (check its license first).
- Tolkien Gateway and the Encyclopedia of Arda: fan reference sites, useful for checking facts. Don't
  copy their text.
