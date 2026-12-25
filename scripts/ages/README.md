# Tracing the earlier ages' map

These scripts rebuild [data/basemap/ages.json](../../data/basemap/ages.json) from the scans in the gitignored
`ages-maps/` folder. How each land was made, and why, is in the [base map README](../../data/basemap/README.md).
They need only Node and `sharp`, which comes with Astro.

| Script | What it does |
| --- | --- |
| `mask.mjs` | Sorts a scan into land (white) and sea (black). |
| `bel.mjs` | Turns Beleriand's mask into rings in miles, fitted to our map and carried past the scan's edges. |
| `belrivers.mjs` | Traces Beleriand's rivers along the scan's lines. |
| `relief.mjs` | Ranges, hills, peaks, rivers and lakes, set by hand on the scans, and in the north beyond them the Iron Mountains, Thangorodrim, the ash about them and the dust of Anfauglith (imported by `ages.mjs`). |
| `places.mjs` | The ages' places: read off the scans in Beleriand and Númenor, set by eye in Aman, and where the main map has them in Middle-earth (imported by `ages.mjs`). |
| `names.mjs` | The ages' names: lands, realms and seas where the scans write them (by eye in Aman), and names along the traced rivers and the ranges (imported by `ages.mjs`). |
| `journeys.mjs` | The ages' journeys: a line through each one's stops at the ages' places or at points of ours, and a point for each stop, with its year where the sources give one (imported by `ages.mjs`). |
| `ages.mjs` | Puts it all together: Beleriand, Númenor from its mask, Aman, Tol Eressëa, the relief, the places, the names and the journeys. |
| `vec.mjs` | Shared helpers: masks, outlines, simplifying. |

Run them from a scratch folder, as they write their working images there. Each `*-check.png` shows a step's result
over its scan. From the repository root:

```bash
A="$PWD"; S="$A/ages-maps"; R="$A/scripts/ages"; mkdir -p /tmp/ages && cd /tmp/ages
node "$R/mask.mjs" "$S/Christopher_Tolkien_-_Map_of_Beleriand.jpeg" bel-mask.png 9 2500 7 0.03 "20,1000"
node "$R/mask.mjs" "$S/Christopher_Tolkien_-_Numenore.png" num-mask.png 9 2000 7 0.3 "8,8;1845,8;8,1413;1845,1413;60,700"
node "$R/bel.mjs" bel-mask.png bel.json bel-check.png
node "$R/belrivers.mjs" "$S/Christopher_Tolkien_-_Map_of_Beleriand.jpeg" belrivers.json belrivers-check.png
node "$R/ages.mjs" bel.json num-mask.png belrivers.json ages.json ages-check.png
cp ages.json "$A/data/basemap/ages.json"
```
