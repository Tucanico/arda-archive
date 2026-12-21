# Arda Archive

An unofficial fan reference for Tolkien's world (Arda): maps first, later timelines, people and more.
It is a data set in `data/` with a validator, and an Astro site in `site/` (one map page so far). Setup and commands are in
[README.md](README.md), the data format in [docs/data-model.md](docs/data-model.md).

## Checks before calling a change done

- `npm run check`: type check, unit tests (`node --test`) and data validation. No lint is configured.

## Content rules (the project must stay publishable)

- Summaries are written in our own words. Short quotes only, always cited.
- LotR Project's drawn map (lotrproject.com/map) is the reference for where things lie (the user's
  decision, 2026-12-21). Read landmarks off it, convert them to miles with its place positions, and draw
  our own coarse lines through them. Never copy another map's drawn lines or data wholesale. Check the
  result against the books' distances, directions and travel times where they give any.
- No images from the films, games or illustrated editions.
- Cite by book and chapter (or appendix and year), never by page.
- `confidence` must be honest: `conjecture` for anything placed by eye or read off the reference map.

## Contract

Entry ids are file names, other entries link to them, and they will become page addresses. Don't
rename one without updating every link, and once the site is public, keep a redirect.

@SESSION.md
