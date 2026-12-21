# Makes the font glyph files MapLibre needs for map labels (public/fonts/), from IM Fell English and
# IM Fell English SC by Igino Marini (scripts/fonts/, SIL Open Font License 1.1). The license keeps the
# name "IM FELL" for the fonts themselves, so the glyph files, a changed form of them, are named
# "old-style". Run from the project root: python3 scripts/glyphs.py. Needs Python 3 and Pillow.
#
# Each file holds signed distance fields for 256 code points, in the format MapLibre reads (glyphs.proto):
# 24 px glyphs with a 3 px border, radius 8 and cutoff 0.25. The fields are worked out as TinySDF does
# (the method MapLibre uses for glyphs it draws itself), from Pillow's anti-aliased rendering.
import os
import sys
from PIL import Image, ImageDraw, ImageFont

FONTS = {
    "old-style-regular": "IMFeENrm28P.ttf",
    "old-style-italic": "IMFeENit28P.ttf",
    "old-style-caps": "IMFeENsc28P.ttf",
}
FONT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")
SIZE, BUFFER, RADIUS, CUTOFF = 24, 3, 8, 0.25
# Latin-1, Latin Extended-A, and the dashes, quotes and ellipsis of General Punctuation.
RANGES = {
    0: [c for c in range(32, 256) if not 127 <= c < 160],
    256: list(range(256, 384)),
    8192: [0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2015, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2020,
           0x2021, 0x2022, 0x2026, 0x2030, 0x2032, 0x2033, 0x2039, 0x203A],
}
# MapLibre's own offset between a glyph's height above the baseline and the "top" it expects in these files.
TOP_ADJUSTMENT = 27
INF = 1e20


def edt1d(f, n):
    # Felzenszwalb and Huttenlocher's squared distance transform, as in TinySDF.
    v, z, d = [0] * n, [0.0] * (n + 1), [0.0] * n
    k, z[0], z[1] = 0, -INF, INF
    for q in range(1, n):
        while True:
            r = v[k]
            s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r)
            if s <= z[k] and k > 0:
                k -= 1
                continue
            break
        k += 1
        v[k], z[k], z[k + 1] = q, s, INF
    k = 0
    for q in range(n):
        while z[k + 1] < q:
            k += 1
        d[q] = (q - v[k]) ** 2 + f[v[k]]
    return d


def edt(grid, w, h):
    for x in range(w):
        col = edt1d([grid[y * w + x] for y in range(h)], h)
        for y in range(h):
            grid[y * w + x] = col[y]
    for y in range(h):
        grid[y * w:(y + 1) * w] = edt1d(grid[y * w:(y + 1) * w], w)


def glyph(font, code):
    ch = chr(code)
    advance = round(font.getlength(ch))
    x0, y0, x1, y1 = font.getbbox(ch, anchor="ls")
    if x1 <= x0 or y1 <= y0:
        return {"id": code, "width": 0, "height": 0, "left": 0, "top": -TOP_ADJUSTMENT, "advance": advance, "bitmap": b""}
    left, top = int(x0 // 1), -int(y0 // 1)
    gw, gh = int(-(-x1 // 1)) - left, top + int(-(-y1 // 1))
    w, h = gw + 2 * BUFFER, gh + 2 * BUFFER
    img = Image.new("L", (w, h), 0)
    ImageDraw.Draw(img).text((BUFFER - left, BUFFER + top), ch, font=font, fill=255, anchor="ls")
    alpha = img.tobytes()
    outer, inner = [INF] * (w * h), [0.0] * (w * h)
    for i, a in enumerate(alpha):
        a /= 255
        if a == 0:
            continue
        if a == 1:
            outer[i], inner[i] = 0.0, INF
        else:
            d = 0.5 - a
            outer[i], inner[i] = (d * d if d > 0 else 0.0), (d * d if d < 0 else 0.0)
    edt(outer, w, h)
    edt(inner, w, h)
    data = bytes(max(0, min(255, round(255 - 255 * ((o ** 0.5 - n ** 0.5) / RADIUS + CUTOFF)))) for o, n in zip(outer, inner))
    return {"id": code, "width": gw, "height": gh, "left": left, "top": top - TOP_ADJUSTMENT, "advance": advance, "bitmap": data}


def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        out.append(b | (0x80 if n else 0))
        if not n:
            return bytes(out)


def field(num, wire, payload):
    key = varint((num << 3) | wire)
    if wire == 0:
        return key + varint(payload)
    return key + varint(len(payload)) + payload


def zigzag(n):
    return (n << 1) ^ (n >> 31)


def encode(name, start, glyphs):
    stack = field(1, 2, name.encode()) + field(2, 2, f"{start}-{start + 255}".encode())
    for g in glyphs:
        body = field(1, 0, g["id"])
        if g["bitmap"]:
            body += field(2, 2, g["bitmap"])
        body += field(3, 0, g["width"]) + field(4, 0, g["height"])
        body += field(5, 0, zigzag(g["left"])) + field(6, 0, zigzag(g["top"])) + field(7, 0, g["advance"])
        stack += field(3, 2, body)
    return field(1, 2, stack)


def main():
    out_dir = os.path.join("public", "fonts")
    for name, file in FONTS.items():
        font = ImageFont.truetype(os.path.join(FONT_DIR, file), SIZE)
        os.makedirs(os.path.join(out_dir, name), exist_ok=True)
        # A character the font lacks is drawn as its "missing" box: leave those out.
        missing = bytes(font.getmask(chr(0x0400)))
        for start, codes in RANGES.items():
            data = encode(name, start, [glyph(font, c) for c in codes if bytes(font.getmask(chr(c))) != missing])
            with open(os.path.join(out_dir, name, f"{start}-{start + 255}.pbf"), "wb") as f:
                f.write(data)
        print(name, file=sys.stderr)


if __name__ == "__main__":
    main()
