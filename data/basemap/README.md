# Base map

`lotrproject.json` is the geography of LotR Project's map of Middle-earth
([lotrproject.com/map](https://lotrproject.com/map/)), copied on 2026-12-21 from the data in their map's
script. The user asked LotR Project for permission to use their map data as this project's starting
point. They agreed, on condition that we change it afterwards. The map credits them.

## What was copied, and how

- Coast, islands, rivers, lakes, forests, roads, the Shire's farthing borders, the High Hay and the
  Rammas Echor, as they are. Their map measures miles east and north of Hobbiton like ours, so the
  numbers are theirs, rounded to a tenth of a mile, with their own later hand edits applied.
- The coast is cut off at the edges of their map.
- Mountains: their map gives each range as a line of points with a width, for its 3D view. The
  outlines here follow 85% of that width, where their relief fades out. Ranges they make low and
  smooth (the Hills of Evendim, the North Downs, the Weather Hills and others) are `hills`.
- Hills and marshes are ellipses in their data and stay ellipses (hills at 85% of their size).
- Not copied: their place descriptions and any other text, place and region names, the terrain
  shading (dry lands, ash, the plain of Mordor) and the picture of their drawn map.

The copy was made by a one-off script that isn't kept: from now on the file is edited directly.

## Taken over by entries

A feature that gets an entry in `data/features/` leaves this file. So far: the coast
(`middle-earth`), the Lune, the Brandywine, the Hoarwell (split at Tharbad into `hoarwell` and
`greyflood`), the Loudwater, the Glanduin, Lake Evendim, the Ered Luin, the Misty Mountains and the
East Road. Bree, Weathertop, Rivendell, the Grey Havens and the Tower Hills took their positions.
