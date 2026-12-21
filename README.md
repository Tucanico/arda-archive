# Arda Archive

An unofficial, non-commercial fan reference for Tolkien's world: maps first, then timelines and more.
Not affiliated with the Tolkien Estate, Middle-earth Enterprises, Warner Bros. or Amazon.

It is a data set in `data/` with a validator, and an [Astro](https://astro.build) site in `site/` that
shows it (one map page so far). The data format is described in
[docs/data-model.md](docs/data-model.md). The map's 3D relief is made from the outlines in `data/`
by [src/relief.ts](src/relief.ts), when the site is built or, in dev, on the first request after a change.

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
| `python3 scripts/glyphs.py` | Remakes the label fonts in `public/fonts/` (needs Pillow and the Noto Serif fonts) |
# arda-archive
