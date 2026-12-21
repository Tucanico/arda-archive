# Map label fonts

The glyph files MapLibre draws the map's labels with, from IM Fell English (regular and italic) and
IM Fell English SC (small capitals), the fonts LotR Project's map uses, for Latin-1, Latin Extended-A
and the common punctuation (dashes, quotes, the ellipsis). Each `.pbf` file holds the signed distance
fields of 256 code points. Characters the fonts lack (39 rare letters of Latin Extended-A, such as
Ĉ and Ŋ, and the hyphen U+2010) are left out.

They are made by [scripts/glyphs.py](../../scripts/glyphs.py) from the font files in
[scripts/fonts/](../../scripts/fonts/). To remake them, from the project root:

```bash
python3 scripts/glyphs.py
```

The IM Fell fonts are © 2010 Igino Marini, under the SIL Open Font License 1.1, which these files,
made from them, keep: see [OFL.txt](OFL.txt). The license reserves the name "IM FELL" for the fonts
themselves, so the folders made from them are named `old-style-regular`, `old-style-italic` and
`old-style-caps`.
