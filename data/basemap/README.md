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
- Place and region names with their positions: places as points with a `size` (`city`, `town` or
  `site`), and names (`kind: "name"`) as points with a `class` (`region`, `district`, `range` and
  others) and a `tier` from 1 to 4 that sets the zoom they appear at. Range names have a `rotate`
  angle. Rivers and roads are named along their line, from their `name` property.
- Not copied: their place descriptions and any other text, the terrain shading (dry lands, ash, the
  plain of Mordor) and the picture of their drawn map.

The copy was made by a one-off script that isn't kept: from now on the file is edited directly.

## Changed since the copy

- Markers moved onto the crossings they name, where theirs stood off the line: the Brandywine Bridge,
  the Last Bridge (16 miles, onto the East Road where it crosses the Hoarwell), the Ford of Bruinen,
  Sarn Ford (onto the Brandywine), the Fords of Isen (17 miles, onto the Isen where the road crosses
  it) and the Old Ford (14 miles, onto the Old Forest Road's crossing of the Anduin).
- Markers moved onto the water the books put them in: Cair Andros, an island, onto the Anduin (13
  miles); the Carrock, a rock in the river (*The Hobbit*, ch. 7), onto the Anduin (18 miles), with
  Beorn's house moved alongside, as it stood on the river's west side and the Hobbit puts it east of
  it; Lake-town into the Long Lake by the Forest River's mouth (*The Hobbit*, ch. 10): theirs stood on
  the shore.
- The Tower Hills entry is at the middle of their hills, not at their marker for the towers, 29
  miles further south: the road to the Havens passes the Towers (Book VI, ch. 9).
- The East Road west of the Shire is ours (see its entry): theirs stopped at the Far Downs.
- Buckland is shorter. The High Hay is "well over twenty miles from end to end" (Book I, ch. 5); theirs
  was 37. Haysend moved 11 miles north along the Brandywine, so the hedge is now 25 miles long, and
  the Withywindle now joins the Brandywine there instead of running beside the hedge for 20 miles.
  South of Haysend the Old Forest now reaches the river.
- The Gap of Rohan is redrawn to the books' distances. Gandalf gives five leagues from the mouth of
  the Deeping-coomb to the Fords of Isen and ten more to Isengard (Book III, ch. 8), and Edoras is
  "forty leagues and more, as a bird flies" from the Fords (Book III, ch. 7). Theirs had 49, 52 and 110
  miles; now Helm's Deep is 17 miles from the Fords, Isengard 30 and Edoras 122. Everything within
  about 120 miles moved with them in one smooth stretch that leaves Edoras and Dunharrow in place: the
  ends of the Misty Mountains and of the White Mountains, the Isen, the Adorn, the edge of Fangorn and
  the road. Their Thrihyrne ran 39 miles from Helm's Deep toward the Fords; it now ends 2.5 miles
  past Helm's Deep, which stands at the head of the coomb.

## Taken over by entries

A feature that gets an entry in `data/features/` leaves this file. So far: the coast
(`middle-earth`), the Lune, the Brandywine, the Hoarwell (split at Tharbad into `hoarwell` and
`greyflood`), the Loudwater, the Glanduin, Lake Evendim, the Ered Luin, the Misty Mountains and the
East Road. Bree, Weathertop, Rivendell, the Grey Havens and the Tower Hills took their positions, and
their names left the file with them, as did "The Shire" and "Lake Evendim", which the entries name.
