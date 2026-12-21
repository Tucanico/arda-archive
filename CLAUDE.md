# Arda Archive

An unofficial fan reference for Tolkien's world (Arda): maps first, later timelines, people and more.
It is a data set in `data/` with a validator, and an Astro site in `site/` (one map page so far). Setup and commands are in
[README.md](README.md), the data format in [docs/data-model.md](docs/data-model.md).

## Checks before calling a change done

- `npm run check`: type check, unit tests (`node --test`) and data validation. No lint is configured.

## Content rules (the project must stay publishable)

- Summaries are written in our own words. Short quotes only, always cited.
- Never trace or copy an existing map (Christopher Tolkien's, Karen Wynn Fonstad's or anyone else's).
  Place things from the books' distances, directions, travel times and descriptions.
- No images from the films, games or illustrated editions.
- Cite by book and chapter (or appendix and year), never by page.
- `confidence` must be honest: `conjecture` for anything placed by eye.

## Contract

Entry ids are file names, other entries link to them, and they will become page addresses. Don't
rename one without updating every link, and once the site is public, keep a redirect.

@SESSION.md
