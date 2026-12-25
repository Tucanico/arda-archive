# Base map

`lotrproject.json` is the geography of LotR Project's map of Middle-earth
([lotrproject.com/map](https://lotrproject.com/map/)), copied on 2026-12-21 from the data in their map's
script. The user asked LotR Project for permission to use their map data as this project's starting
point. They agreed, on condition that we change it afterwards. The project's README credits them; the
credit on the map itself was removed at the user's choice on 2026-12-22, the look being different
enough by then.

Later the same day the user reported that LotR Project also agreed to the use of their code, on
condition that the map's final look is changed. The map page now draws Middle-earth with their 3D view
([site/map/lotrproject.js](../../site/map/lotrproject.js), taken from their map's script), fed from
`data/` by [src/world.ts](../../src/world.ts).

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
- For the 3D view, later the same day, the data their 3D view is made from, as features of their own
  kinds: `height` points along the ranges and at the hills, Erebor and Mount Doom (`h` in their
  units, `rough` from 0 for smooth to 1 for craggy); `peak` points (`r` miles across, `h`); the vale
  of Isengard as a `vale` line (`w` miles wide); and `terrain` ellipses for the dry lands (`arid`),
  the ash about Mordor (`ash`), each with a `strength`, and the plain of Mordor (`plain`). They were
  copied after the Gap of Rohan and the Morannon were reshaped (below), so they were moved with the
  same stretches.
- For their own 3D view, once their code was allowed, the rest of what it reads, matched to the
  features already here: each `height` point along a range names its `range` and its width `w`; a
  hill's point has its radii `rx` and `ry`; Erebor and Mount Doom are `lone` with a radius `r`. Rivers
  say what they flow `into` (another river or a lake; the sea when missing) and leave (`from`), and how
  much they wind (`meander`, `valley`); minor roads are `minor`; forests have a thickness `d`; places the
  `river` one stands on. Lakes have their
  ellipse (`rx`, `ry`, `turn`), or, for a lake whose shore they traced (the Sea of Rhûn and Núrnen), the
  point `x`, `y` it is measured from. Names along rivers, ranges and roads have the line they follow
  (`path`, a feature, entry or range id) and where along it (`t`, 0 to 1). Their values for the
  features and places that are entries, their frame and their climate latitudes are in
  [src/world.ts](../../src/world.ts).
- Not copied: their place descriptions and any other text, and the picture of their drawn map.

The copies were made by one-off scripts that aren't kept: from now on the file is edited directly.

## Changed since the copy

- Markers moved onto the crossings they name, where theirs stood off the line: the Brandywine Bridge,
  the Last Bridge (16 miles, onto the East Road where it crosses the Hoarwell), the Ford of Bruinen,
  Sarn Ford (onto the Brandywine), the Fords of Isen (17 miles, onto the Isen where the road crosses
  it) and the Old Ford (14 miles, onto the Old Forest Road's crossing of the Anduin).
- Markers moved onto the water the books put them in: Cair Andros, an island, onto the Anduin (13
  miles); the Carrock, a rock in the river (*The Hobbit*, ch. 7), onto the Anduin (18 miles), with
  Beorn's house moved alongside, as it stood on the river's west side and the Hobbit puts it east of
  it; Lake-town into the Long Lake by the Forest River's mouth (*The Hobbit*, ch. 10): theirs stood on
  the shore; Dale onto the east bank of the River Running, in the valley below the Front Gate, where the
  dwarves see its ruins across the river (*The Hobbit*, ch. 11): theirs stood 9.6 miles east of it (12.5 miles
  moved, down the valley below Ravenhill, so that it hides neither the gate nor Ravenhill's marker).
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
- The Morannon is 35 miles further south, with the corner of Mordor around it: the north end of
  the Ephel Dúath, the west end of the Ered Lithui, Udûn and Durthang, and the Isenmouthe by 12
  miles. Book IV gives Frodo three nights from the Dead Marshes to the Gate (ch. 2), "almost eight
  leagues" on the first night from the Gate and one more night on the road to reach Ithilien, where
  the Rangers are "close on ten leagues" from the Anduin (ch. 4), and Gollum reckons "nearly thirty
  leagues from the Morannon to the cross-roads" (ch. 4). Theirs had the Gate 22 miles from the
  Marshes and 134 miles from the Cross-roads by road. Now it is 55 from the Marshes, the two nights
  end level with Henneth Annûn, and the road is 108 miles: 36 leagues, still above Gollum's guess,
  since moving the Gate further would put it south of the Isenmouthe. The Anduin, the Dead Marshes,
  the Nindalf, Henneth Annûn, the Cross-roads, Minas Morgul, Mount Doom and Barad-dûr stayed put.
- The Anduin bends west to the Harlond. Book V, ch. 1 puts the Rammas Echor's nearest point a little
  more than a league south-east of Minas Tirith, where the river, after a wide knee, turns sharply west
  and the wall stands on its brink above the Harlond's quays. Theirs ran south from Osgiliath and
  never came within 20 miles of the City. Now, below Osgiliath, it makes a knee east and turns west to
  6 miles from the City (its bank about 4), then runs south to rejoin their course 30 miles below the
  City; and the Rammas, which ended across the new bend, follows the river's north bank from the
  Causeway Forts to the Harlond, 3.5 miles from the City. Osgiliath, the Morgulduin's and the Erui's
  mouths and the road to Pelargir stayed put. The book's knee goes "about the hills of Emyn Arnen",
  which their map puts 45 miles further south; they weren't moved.
- The Causeway Forts and the Emyn Arnen moved to fit Book V, ch. 1. The book puts the Rammas Echor
  furthest from the City on the north-east, four leagues out, where the walled causeway from
  Osgiliath comes in through a gate; their forts stood 18 miles east. The forts are now 12 miles from
  the City at a bearing of 50°, the wall's furthest point on the plain (it leaves the mountains 11.8
  miles out; their two points up on Mindolluin stayed). The wall's east side now runs from the gate
  south to the river, so it follows the bank only from there to the Harlond, and the road to
  Osgiliath turns north-east past the City to go through the gate. The Emyn Arnen (their relief,
  outline and name, as one piece) moved 28 miles north, into the river's knee south-east of the
  Harlond, across the Anduin and 27 miles from the City. The Pelennor Fields and Rammas Echor names
  moved inside and along the new wall, where the City's and the forts' names don't hide them.
- Two names of ours, from Tolkien, added on 2026-12-22 at the user's choice, each with its `source`:
  Éothéod (Appendix A), north of Framsburg, and the Desolation of Smaug (*The Hobbit*, ch. 11), east of
  the Lonely Mountain. The map is drawn for TA 3018, when the Éothéod had long since left for Rohan and
  the Desolation had grown green again; both are shown anyway.
- Four more names of ours and a stream, from Tolkien, added on 2026-12-23 at the user's choice, each with
  its `source`: the Folde, east of Edoras; Harrowdale, west of Underharrow, as Dunharrow stands on the
  dale's eastern side (both Book V, ch. 3); the Deeping-coomb, north-east of Helm's Deep, and the
  Deeping-stream, out of the Deep and down the Coomb (Book III, ch. 7); and Cirith Gorgor, the pass behind
  the Black Gate (Book IV, ch. 3). No source says where the Deeping-stream ends, so it is drawn into the
  Isen below the Fords, about 17 miles. The four names are small (tier 2) and give way to places' names.
- The Snowbourn rerouted on 2026-12-23 at the user's choice. The books have it rise below the Starkhorn
  and come down Harrowdale past Dunharrow to Edoras, then bend east to the Entwash (Book III, ch. 6;
  Book V, ch. 3); LotR Project's ran from the west, 4 miles north of Edoras, and never entered the dale.
  Its stretch from the west is gone; it now rises below the Starkhorn, runs north just west of
  Dunharrow, Underharrow and Upbourn, passes 2 miles east of Edoras and joins its old course there. It
  winds less than before (`meander` 0.3), so that it keeps to the dale's villages.
- Dunharrow's name set below its marker (`label`) on 2026-12-23, at the user's go, so that the names of
  Upbourn, Underharrow and Dunharrow all show at mid zoom; nothing moved.
- Umbar and Lond Daer moved onto the coast on 2026-12-25, at the user's go, so that ships of the directions can
  reach them. Umbar is a haven behind "the great cape and land-locked firth of Umbar" (Appendix A, I iv); theirs
  stood 73 miles from the sea. The firth is ours, drawn into the coast (the `middle-earth` entry) where the bay under
  their cape turns south: a mouth about 10 miles wide and a basin some 25 miles long and 20 wide, reaching south-east
  into the land. Ours stands at its head, 3 miles from the water, 43 miles north-north-west of theirs. Lond Daer is Aldarion's haven at the mouth of the Gwathló (*Unfinished Tales*, "Aldarion and
  Erendis"); theirs stood some 50 miles up the river. Ours is 49 miles south-south-west of it, on the east bank where the
  river meets the sea; the books don't say which bank. The earlier ages' map has both where this one has them.

## Checked against the books and left as they are

- Moria: Gandalf says it "cannot be less than forty miles from West-door to East-gate in a direct
  line" (Book II, ch. 4); on the map it is about 70.
- Mordor: summaries of *The Return of the King* (Book VI, ch. 2-3; the text itself wasn't available)
  put Mount Doom nearly forty miles east of the Morgai and fifty to sixty from the Isenmouthe; the map
  has 47 and 52. The 30 miles from Barad-dûr to Mount Doom that some sites give is their own reckoning,
  not Tolkien's.
- *Unfinished Tales* ("The Disaster of the Gladden Fields", notes) measures 392 leagues by road from
  Osgiliath to Bree and 116 from Bree to Imladris; the map's roads are about 82% of both. Making the map
  that much bigger would break *The Lord of the Rings*' own figures (the Shire's 40 leagues, Gandalf's
  leagues at the Fords of Isen, Frodo's nights in Ithilien), so where the two disagree, *The Lord of the
  Rings* wins.

## Taken over by entries

A feature that gets an entry in `data/features/` leaves this file. So far: the coast
(`middle-earth`), the Lune, the Brandywine, the Hoarwell (split at Tharbad into `hoarwell` and
`greyflood`), the Loudwater, the Glanduin, Lake Evendim, the Ered Luin, the Misty Mountains and the
East Road. Bree, Weathertop, Rivendell, the Grey Havens and the Tower Hills took their positions, and
their names left the file with them, as did "The Shire" and "Lake Evendim", which the entries name. On
2026-12-25 the file's 13 cities and 12 towns became entries in `data/places/` and left it the same way, with
their positions as they stood, moves included, and later that day 77 of its sites. Eight places remain in it:
Sarn Ford, Lond Daer, the Old Ford, the Harlond of Lindon, Framsburg, Ost-in-Edhil, the Entwade and Ethring.

## The extended map's lands (`merp.json`)

The extended map (`/extended`) adds the lands east, south and north of LotR Project's frame, traced from
Peter C. Fenlon's *An Artist's Interpretation of Middle Earth, including the Wild Lands: East, South &
North* (Iron Crown Enterprises, 1982), the continental map for Middle-earth Role Playing. This is ICE's
work, used without their permission: the user chose on 2026-12-22 to include it with a credit on the
page, knowing that a credit does not give permission. Nothing from it goes into the main map or the
entries.

How it was made (2026-12-22): a dealer's photo of the poster (2560 pixels wide) was halved and its pixels
sorted by colour into sea, lakes, forest and mountains; the poster's frame, compass, title, key and fold
lines were left out by hand. An affine fit on four points both maps show (the middles of the Sea of Núrnen
and the Sea of Rhûn, Umbar and Erebor) turns its pixels into our miles; elsewhere the two maps differ by
up to about 50 miles, which matters only where the lands meet. Only what lies outside LotR Project's frame
was kept, with 40 miles of overlap on the east, south and north so the lands join; outlines were smoothed.
Each mountain area was thinned to its spine, which became a range of height points, its width read from
the area and its height from its width.

It holds 51 land outlines, 17 lakes, 116 forests (pine in the north, broadleaf in the far south, mixed
between), 13 ranges (289 height points), 90 names from the poster (three of them along rivers), two from
ICE's modules and Harad's, 102 rivers, five of Tolkien's own places and 62 places from ICE's modules (46 of them
guesses).

The names (2026-12-22) were read from a copy of the poster 9,644 pixels wide, which the user downloaded
from Tolkien Gateway. That copy was matched to the photo at 158 points across the poster (a quadratic
fit, within 1.6 pixels at every point), so each name lands on the lands traced from the photo. Their
spellings are read from Fenlon's lettering, whose r looks like a small capital R and whose W looks like
"Ul"; only Avikangsdar, Urd, Uab and Uax could be checked online. Each name's class (land, sea, water,
range) and size follow the lettering, except that the twelve lands in his largest lettering, and Hildórien,
are drawn as realms, at the size of Gondor and Rhûn and from any distance (the user's choice, 2026-12-22).
Names that ended up on the wrong side of a coast were moved by 5 to 25 miles. Left out: nine labels too
small or too faint to read. The lake of Helcarth, which the colour sorting of the photo missed, was
traced afterwards from the large copy, by filling its water. So, later, were three stretches of coast
the photo's tracing had cut short: the head of the gulf in Far Harad (the
arm that reaches the river, an inlet beside it and its south-east corner), the long bay south-west of it,
and the two northern arms of Koros Bay, one of them taking the river; and a small lake in the hills east
of that gulf, which the modules call Sûza-Rîy and the poster leaves unnamed. The poster marks no cities;
those on this map come from ICE's modules (below).

The rivers (2026-12-22) were traced from the same large copy. Fenlon draws them in two inks: a dark teal
for the large ones and a pale green-teal, close to his forests' colour, for many small ones. Pixels of
either colour were kept where they form thin lines on open ground: away from the sea and lakes and, for
the pale ink, outside the traced forests. The lines were thinned to their middles, gaps of up to about 20
miles were bridged where a line runs on in the same direction, and each network was split into rivers
from its mouth: the longest course is the main river, and each branch at least 35 miles long is a
tributary flowing into it. A network's mouth is its end nearest the coast, if within 40 miles, or else
its end at a traced lake. A network whose lower course is hidden in a forest is drawn on to the sea if
its end is within 90 miles of the coast; one farther inland simply ends (13 rivers). Widths follow the
size of each network (0.8 to 2.4 miles), and the view adds little winding of its own, since the traced
courses already wind. Rivers hidden under Fenlon's forests are missing, and only the parts outside LotR
Project's frame were kept, as with the lands. Three river names follow their rivers: Relmether,
Talathrant and Ralian. Five streams that run into Helcarth from the mountains at its east end, too faint
for the colour sorting, were traced afterwards by hand from the large copy (two of them branches).

Five of Tolkien's own places are on this map only, placed on Fenlon's lands, so they stray from the books
as much as his lands do; each carries its source. Cuiviénen, the Water of Awakening, a bay of the inland
sea of Helcar in the east (*The Silmarillion*, "Of the Coming of the Elves and the Captivity of Melkor",
and its index under Helcar), is a site at the east end of the lake Fenlon names Helcarth, below his
eastern range. The same chapter says that "to Cuiviénen there is no returning": it was lost long before
the Third Age, but this map shows it. Hildórien, the land in the eastward regions of Middle-earth where
Men awoke (*The Silmarillion*, "Of Men"), is a name placed by eye on Fenlon's easternmost lands. The
Orocarni, the Mountains of the East, by the shores of Helcar where the Elves awoke (*The Silmarillion*,
"Of the Coming of the Elves and the Captivity of Melkor", and its index: the name means the Red
Mountains), is the name of the range Fenlon draws east of Helcarth, set along it beside the lake, with
its English name, the Red Mountains, a little to the north and shown from farther away, as on the main
map. The Last Desert, where Bilbo offers to go "to the East of East and fight the wild Were-worms" (*The
Hobbit*, "An Unexpected Party"), is mentioned nowhere else, may be only hobbit lore, and has no place in
the book: its name stands by eye on open ground in Fenlon's far east, between Hildórien and his own Wôm
Shayac. The Mountains of the Wind, which the *Ambarkanta* maps (*The Shaping of Middle-earth*) set in the
east between the Red Mountains and the Yellow, with Hildórien east of them, name the southern part of the
same range, south of the Red Mountains; Hildórien, placed earlier, stands farther north. None is an entry,
since their places exist only on Fenlon's map.

The cities (2026-12-22) come from Iron Crown Enterprises' modules for the game, at the user's choice, and
are credited on the page like the lands. The modules' own maps could only be read where copies are
online, saved by the user: Pete Fenlon's detailed map of Far Harad on Tolkien Gateway, and, for Sîrayn in
*Greater Harad* (1990), snippets of the module's map and an unsigned map of Sîrayn, likely fan-made over
ICE's later map of the region, on the Notion Club Archives fan wiki. Neither lines up with the poster
closely enough to copy positions (the Sîrayn map is off by 35 miles and more in the west), so each city
is set by what the module maps show around it. Bozisha-Dar stands on the headland where the gulf's arm
that takes the river opens into it, Pred at the gulf's south-east corner, Tresti at the west edge of the
forest beyond. In Sîrayn each city is on the river, junction or bend where the module maps put it, Tûl
Harar at the Sîresha's mouth, Tûl Póac and Tarnet Barzain in the open land to the north-west; the wiki's
town pages confirm several (Rintark at the junction of the Sîresha and the Maudar, Rásk where the caravan
road meets the river, Akhûl on the Akhûlsu). Eleven are shown as cities and four as towns, each with its
source, and Tûr Aylra, a ruin on the Sîresha where the river turns north above Baud Selen, as a site.
The modules are set around T.A. 1640, so the map shows the cities as they stood then: Tresti, for one,
was abandoned in T.A. 2178 by ICE's account.

Nineteen more, in the far south, are rough guesses (`confidence: "guess"`), shown only with the "Guessed
places" switch. They come from ICE's detailed maps of Mirëdor and Pel and of Mûmakan (copies on Tolkien
Gateway), and Mûmakan's four, Sarûl, Kôrlan, Tauronde and Tanith, are places *The Court of Ardor*
describes. Both maps draw other coasts than Fenlon's, who makes Mirëdor and Pel about twice as large, so
each map was laid on the poster by two points it shares with it (the river through Pel and the bay east
of it; the heads of Ûsakan Bay and Koros Bay), its ports were then set 3 miles inside our shore, and its
inland places kept where that put them. Six are shown as cities, twelve as towns and one, Dabu Cûpem, a
fort in the mountains, as a site. Spellings follow Fenlon's lettering where it is clear and the Notion Club
Archives' where it is not (his r looks like a small capital R and his t like τ, so Ostelor, Orp Angwi,
Látor). Gar and Bar Anaphon, 8 and 9 miles from Malmirion and Karasalas, were set from them by the same
fit; their names give way to their neighbours', as overlapping names do, so they show only close up. Not
placed: Near Harad, which lies inside LotR Project's frame.

Twenty-seven more towns of Sîrayn, the rest of the named dots on the Notion Club Archives' map of it,
are guesses too (2026-12-22, the user's choice). That map was fitted to the thirteen places of Sîrayn
already set (an affine fit, off by 6 to 32 miles at those places, then corrected near each by its
neighbours' offsets); the six it draws on a river were then set on our nearest river, and Kenk, which
fell offshore, 3 miles inside the shore. All are shown as towns, as the map draws them alike. Spellings
follow its lettering (Bál, Kírm, Rók, Yenidréd, Bóas Isra). Two region names come from the modules as
well, drawn as realms like Fenlon's largest: Sîrayn, as that map is titled, in the middle of its
valleys, and Mirëdor, where the map of Mirëdor and Pel letters it, by the same fit as its towns.

Harad's name, which LotR Project's map sets just south of Mordor where its frame ends, stands on the
extended map in the middle of the desert that map shows whole, between Umbar, Khand, the Ered Harmal and
the gulf at Bozisha-Dar (2026-12-22, the user's choice). A name here with `replaces` is drawn on the
extended map instead of LotR Project's of that name; the main map keeps theirs.


## The earlier ages' lands (`ages.json`)

The earlier ages' map (`/ages/first` and `/ages/second`, two versions of one page) adds Beleriand, Númenor, Aman and
Tol Eressëa west of LotR Project's frame. Beleriand is traced from Christopher Tolkien's *Map of Beleriand and the
Lands to the North* in *The Silmarillion*, Númenor from his map in *Unfinished Tales*, and Aman is placed after
J.R.R. Tolkien's Map V of the Ambarkanta (*The Shaping of Middle-earth*). These are the Tolkien Estate's maps, used
without permission: the user chose on 2026-12-23 to trace them, changed a little to follow the texts, with a credit on
the page, knowing that a credit does not give permission. The credit on the page was removed at the user's choice on
2026-12-24; this record stays. For now nothing from them goes into the main map or the
entries. The scans used are kept, not published, in the gitignored `ages-maps/` folder, and the scripts that trace
them into `ages.json` in [scripts/ages/](../../scripts/ages/README.md).

A feature with `age` (`first` or `second`) stands only in that age; one without stands in both. The map shows
Middle-earth east of the Blue Mountains as the entries have it at the start of the Second Age, in both ages, since no
entry has a First Age shape yet; in the First Age the Lhûn, its two streams, the Forlond's river and two of Lindon's
woods are left out, as they lie under Beleriand. Only names of seas, lakes, ranges, rivers and peaks are kept from
LotR Project's map (in the First Age none west of the Blue Mountains, and in neither age the Ice Bay of Forochel's, a
name known only from the Third Age), and none of its places, roads, borders or journeys: the ages have places and
journeys of their own (below). Beleriand's north is green, not pale with LotR
Project's far-north cold: between Aman's coast and the Blue Mountains the map reads its cold 340 miles further south
(`CLIMATE.milder` in [src/world.ts](../../src/world.ts)), while Araman and Middle-earth's north keep it.

How it was made (2026-12-23):

- **Beleriand.** The scan (2,836 pixels wide) was sorted into sea and land by its blank gaps: the long thin gaps between
  the sea's form lines are sea, the lines between them were closed over, and the rest is land (a whorl in the open sea
  and some patches inside forests were put right). It is fitted with no turn: Himring's hill is set on LotR Project's
  Himling, the island Tolkien's later map shows where Himring's top stayed above the sea, and the scale is set by the
  Sirion, which runs 130 leagues (390 miles) from the Pass of Sirion to its mouths (*The Silmarillion*, "Of Beleriand
  and its Realms"): 1,370 pixels on the scan, so 0.285 miles a pixel. As a check, the scan's Blue Mountains then fall
  at about x -225, within LotR Project's (x -251 to -141), and the Gelion runs about where Lindon's coast is, Lindon
  being what was left of Ossiriand. Past the scan's top the land is carried north beyond the frame; past its east
  edge, over the Blue Mountains onto Eriador, curving in the north onto the peninsula west of the Ice Bay of Forochel,
  which stays sea; Lindon and the Gulf of Lhûn lie under it. Christopher Tolkien's map stops short of Beleriand's
  south coast. The Gelion is "twice the length of Sirion" (same chapter), about 780 miles, but has run only about 470
  by the scan's bottom edge; so the coast is placed by us about 300 miles further south, with the Gelion's mouth near
  (-420, -500), and runs from there east and north to meet Middle-earth's coast off Minhiriath. The Isle of Balar comes
  from the scan.
- **Númenor.** Sorted the same way from its scan (1,853 pixels wide), at 0.515 miles a pixel by its scale bar, then
  made 2.5% larger, so that the Mittalmar is about 250 miles across, as *Unfinished Tales* gives it ("A Description of
  the Island of Númenor"). Its place is ours: Meneltarma at (-978, -480), level with the land between Lindon, where
  Elendil came ashore, and the mouths of Anduin, where his sons came (*The Silmarillion*, "Akallabêth"), and near
  enough to Tol Eressëa that the far-sighted might see Avallónë from the Meneltarma or a ship off the western coast
  (same chapter).
- **Aman.** Map V is in Christopher Tolkien's words "a very rough sketch not to be interpreted too strictly" (*The
  Shaping of Middle-earth*, "The Ambarkanta"), and at its own scale it would put the Calacirya some 3,800 miles south of
  Beleriand. Its layout is kept (a long land down the west, its east coast running south-west from the far north) but
  drawn by hand and set to the texts: the Bay of Eldamar opens on the Calacirya at Tol Eressëa's latitude, the coast
  lies about 500 miles west of the Falas, wide Araman lies in the north and narrow Avathar in the south. Aman runs on
  beyond the frame's north, west and south edges; small bays and capes along it are ours.
- **Tol Eressëa** is drawn by hand in the Bay of Eldamar, about 165 miles long, its east end broken off: that eastern
  horn, grounded off the mouths of Sirion, became the Isle of Balar (*The Silmarillion*, "Of the Coming of the Elves
  and the Captivity of Melkor").
- **Beleriand's mountains, rivers and lakes** (same day) are read off the same scan. The rivers were found by eroding
  the scan's grey ink, which keeps its thick river lines and drops woods, lettering and mountain strokes; each river
  then follows the cheapest path along those lines between points set by hand, and is smoothed. Nineteen are drawn,
  from the Sirion and Gelion to Ossiriand's six; the Gelion is run on past the scan to our south coast, and Ossiriand's
  six, which rise in Ered Luin ("Of Beleriand and its Realms"), are run a little further east to the feet of our Blue
  Mountains, which stand further east than the scan's. Mithrim, Ivrin and Helevorn are ellipses measured on the scan.
  The ranges are lines set by hand along the scan's mountains (Ered Lómin, Ered Wethrin with its arms about Nevrast
  to Mount Taras, the Mountains of Mithrim, the ring of the Echoriath (closed about Gondolin, with peaks of ours on it), Dorthonion's rims with the Ered Gorgoroth to
  the south, the Andram from Nargothrond to Ramdal, the hills of the Falas), with lone heights for Taras, the
  Crissaegrim, Amon Rûdh, Amon Obel, Amon Ereb, Himring, Rerir and Dolmed; widths and heights are ours, set against
  LotR Project's ranges. Ered Luin are LotR Project's, joined across the gap where the Gulf of Lhûn later broke
  through.
- **Númenor's** ridges (the Forostar with Sorontil, the Orrostar, the Hyarnustar), hills, the Siril, the Nunduinë and
  the lake of Nísinen are read off its scan. The Meneltarma stands at the fit's point, with five low ridges running out
  toward the five promontories: the Tarmasundar ("A Description of the Island of Númenor").
- **Aman's** Pelóri are drawn by hand along its east coast, higher than any of Middle-earth's ("Of the Beginning of
  Days"): far inland in the north, leaving Araman wide, and close to the sea in the south, leaving Avathar narrow. They
  break at the Calacirya behind the Bay of Eldamar, with the green hill of Túna in the pass ("Of Eldamar and the
  Princes of the Eldalië"); Taniquetil is set just south of the pass, a side the texts do not give.
- **Places** (2026-12-24), in [scripts/ages/places.mjs](../../scripts/ages/places.mjs), each with its source: Beleriand's
  are read off Christopher Tolkien's map (Gondolin in Tumladen, Nargothrond, Menegroth, the havens of the Falas and
  others, and the crossings of the rivers, the Brithiach, the Crossings of Teiglin, Iant Iaur and the Arossiach, where
  his map's roads meet them), and the Isle of Balar's haven is set in its middle. Angband is the exception, beyond the scan's top: it is
  set by eye north of Anfauglith, 150 leagues (450 miles) from the bridge of Menegroth, as "Of Beleriand and its
  Realms" gives it, which is why the frame runs further north than LotR Project's (below). Númenor's are read off its
  map, Rómenna at the
  head of its firth as our map draws it. Aman's are set by eye after the texts: Tirion on Túna, Alqualondë on the
  shore north of the Calacirya, Valmar west of the pass beyond the Pelóri, Avallónë at Tol Eressëa's east end, and
  Formenos, which the texts put only in the north of Valinor, as a guess. The Second Age's places in Middle-earth
  (Mithlond, Ost-in-Edhil, Imladris, Annúminas, Minas Anor, Minas Ithil, Umbar, the High Pass, the Redhorn Gate and
  others) stand where the main map has them, and so does Khazad-dûm, in both ages. Added on 2026-12-25: Orfalch Echor,
  the ravine of the Hidden Way (*Unfinished Tales*, "Of Tuor and his Coming to Gondolin"), by eye where our Hidden Way
  climbs the Echoriath's southern wall, and the Pass of Anach (*The Silmarillion*, "Of Túrin Turambar"), at the middle of
  its name on Christopher Tolkien's map.
- **Names** (same day), in [scripts/ages/names.mjs](../../scripts/ages/names.mjs): Beleriand's and Númenor's realms,
  lands, forests and bays are set where Christopher Tolkien's maps write them, and every river drawn is named along
  its course. So are the ranges his map names (Ered Wethrin, Ered Lómin, the Mountains of Mithrim, Ered Gorgoroth,
  the Andram), and from the texts the Echoriath, the Iron Mountains (Ered Engrin) and the Pelóri (the Mountains of
  Aman). Aman's lands, Beleriand's own name and the Great Sea's are set by eye, and the Second Age's realms in
  Middle-earth (Lindon, Eregion, Arnor, Gondor, Mordor) about where the main map writes its own. Of the main map's
  names the ages keep only those of seas, lakes, ranges, rivers and peaks. Added on 2026-12-25: the Dry River, where
  his map writes it.
- **The north** (same day), in [scripts/ages/relief.mjs](../../scripts/ages/relief.mjs), none of it on Christopher
  Tolkien's map, whose top edge runs through Ard-galen. The Iron Mountains, which Morgoth reared on the borders of the
  northern cold (*The Silmarillion*, "Of Beleriand and its Realms"), are a line of ours from the coast north of
  Lammoth, closing Hithlum's north, dipping behind Angband and rising north-east past the frame; Ered Lómin and Ered
  Wethrin are run north to meet them. Thangorodrim, raised over Angband's doors ("Of the Flight of the Noldor"), is
  drawn as three peaks standing out from the wall's foot, a little lower than Taniquetil. Around them lies the ash of
  Dor Daedeloth, Morgoth's land ("Of the Return of the Noldor"), named there, and south of it Ard-galen is drawn and
  named as the Dagor Bragollach left it, Anfauglith, the Gasping Dust ("Of the Ruin of Beleriand"): dust, hatched like
  Dagorlad's, from Ered Wethrin to the west of Himring, its extent ours.
- **Later wastes** (same day). The main map's burnt and wasted lands are left off where they had not yet been made, in
  [src/world.ts](../../src/world.ts): off the First Age's map Mordor's burnt plain and the ash of Gorgoroth, Sauron's
  work from about the year 1000 of the Second Age (Appendix B), and the wastes of that age's last war, the Brown Lands,
  where war passed over the Entwives' gardens (*The Two Towers*, "Treebeard"), and the west of Dagorlad and the
  deadness of the Dead Marshes after the battle of 3434; off both ages' maps the Third Age's, Dol Guldur's and Angmar's
  (Appendix B), and the Withered Heath's, known only from *The Hobbit*. The marshes themselves stay. Mount Doom stands
  in the First Age without its fire and smoke, which are told of only from Sauron's time in Mordor.
- **Journeys** (2026-12-25), in [scripts/ages/journeys.mjs](../../scripts/ages/journeys.mjs), each with its sources:
  in the First Age Tuor and Voronwë from Vinyamar to Gondolin (*Unfinished Tales*, "Of Tuor and his Coming to
  Gondolin"), Tuor and Idril from Gondolin over Cirith Thoronath and down the Sirion to its havens (*The Silmarillion*,
  "Of the Fall of Gondolin") and Beren's quest of the Silmaril ("Of Beren and Lúthien"); in the Second, Elendil from
  Númenor to Middle-earth ("Akallabêth") and Gil-galad and Elendil against Sauron (Appendix B, 3430 to 3441). A
  journey is a line through its stops at the ages' places or at points of ours, bending where a stop's `by` points say
  (to keep Elendil's ships at sea, Beren in the Pass of Sirion on his way to Angband, and the Alliance in Cirith Gorgor
  and the Isenmouthe on its way into Mordor). Where the sources tell no way and a straight leg would cross mountains or
  rivers, a stop's `route: "land"` sends the leg to it the way the directions find on foot over the map's terrain,
  as the page builds it. The way between the stops is ours. The sources give only years: the First Age's years are the Grey Annals' (*The War of the Jewels*), as
  the Encyclopedia of Arda and other summaries give them, and a stop whose year isn't told has none.

The frame runs from x -2200 to LotR Project's east edge, and from their south edge to y 800, about 350 miles past
their north edge, so that Angband stands inside it. Beleriand, Aman and Middle-earth run on 400 miles past that edge,
as the main map's lands run past theirs, so that the coasts fade out before they end; past the scan's east edge
Beleriand is laid over Middle-earth's land, so that no strip of sea is left between them. The darkness over
Mirkwood, which came in the Third Age, is not drawn.
