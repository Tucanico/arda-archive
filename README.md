# Arda Archive

An unofficial, non-commercial fan reference for Tolkien's world: maps first, then timelines and more.
Not affiliated with the Tolkien Estate, Middle-earth Enterprises, Warner Bros. or Amazon.

So far it is a data set in `data/` with a validator. The format is described in
[docs/data-model.md](docs/data-model.md).

## Setup

Needs Node.js 24 (it runs the TypeScript files directly).

```bash
npm install
```

## Commands

| Command | What it does |
|---|---|
| `npm run validate` | Checks everything in `data/` |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript type check |
| `npm run check` | All three, in that order |
# arda-archive
