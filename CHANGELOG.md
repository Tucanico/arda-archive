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

## 2026-12-21 14:29 — feat(data): data model, validator and first sample entries

The project starts as data, not as a map page, so that the map, and later timelines or family trees, can all be built on the same entries. Each entry is one JSON file in [data/](data/), checked by [src/schema.ts](src/schema.ts) and by cross-checks in [src/check.ts](src/check.ts): links between entries, dates against the end of each age, polygon shapes and overlapping versions. Coordinates are miles on a flat plane (origin Hobbiton), so distances from the books can be checked directly. Features and regions hold versions over time, because the world changes shape between ages (Beleriand sinks, Númenor rises and drowns). Every position and shape carries a confidence level, and every entry cites at least one work by book and chapter. The sample entries (Hobbiton, Bree, Weathertop, Rivendell, the Brandywine, the Great East Road, the Shire, Bilbo's party, Frodo's journey to Rivendell) use placeholder positions marked `conjecture` until the base map is drawn. The format is described in [docs/data-model.md](docs/data-model.md).
