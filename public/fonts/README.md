# Map label fonts

The glyph files MapLibre draws the map's labels with: Noto Serif in regular, italic and bold, for
Latin-1, Latin Extended-A and the common punctuation (dashes, quotes, the ellipsis). Each `.pbf` file
holds the signed distance fields of 256 code points.

They are made by [scripts/glyphs.py](../../scripts/glyphs.py) from the Noto Serif font files
installed on the machine (`/usr/share/fonts/truetype/noto/`, Debian and Ubuntu package
`fonts-noto-core`). To remake them, from the project root:

```bash
python3 scripts/glyphs.py
```

Noto Serif is © Google Inc. and Google LLC, under the SIL Open Font License 1.1, which these files,
made from it, keep: see [OFL.txt](OFL.txt).
