// Beleriand's land in miles: the scan's land, fitted by Himring = Himling and the Sirion's 130 leagues, carried on
// past the scan's top (north) and right (east, over the Blue Mountains), and south to a coast placed from the
// Gelion's length. Usage: node bel.mjs <mask.png> <out.json> <check.png>
import fs from "node:fs";
import { readMask, components, outlines, simplify, chaikin, inPoly, round, sharp } from "./vec.mjs";

const [maskFile, out, check] = process.argv.slice(2);
const S = 0.2847, HX = 2150, HY = 495, MX = -399.5, MY = 252.5; // miles per pixel; Himring on the scan and Himling
const toMiles = (px, py) => [MX + (px - HX) * S, MY - (py - HY) * S];
const toPx = (X, Y) => [HX + (X - MX) / S, HY + (MY - Y) / S];

const { m, W, H } = await readMask(maskFile);
// sea not joined to the open sea is land (patches in forests); land smaller than 20,000 pixels is sea (whorls)
const sea = components(m, W, H, 0), seed = sea.lab[1000 * W + 20];
for (let i = 0; i < m.length; i++) if (!m[i] && sea.lab[i] !== seed) m[i] = 1;
const land = components(m, W, H, 1);
for (let i = 0; i < m.length; i++) if (m[i] && land.sizes[land.lab[i]].n < 20000) m[i] = 0;

const [sx0, sTop] = toMiles(0, 0), [sx1, sBot] = toMiles(W - 1, H - 1);
let bay = 0; while (bay < W && !m[(H - 1) * W + bay]) bay++;
const [xb] = toMiles(bay, H - 1);
const EAST = -62, NORTH = 1200;
const south = [
  [xb, sBot + 1], [xb - 6, -250], [xb + 4, -310], [-590, -380], [-545, -440], [-490, -490], [-430, -515], [-360, -505],
  [-290, -475], [-220, -440], [-160, -405], [-110, -375], [-75, -352], [EAST, -347], [EAST, sBot + 1],
];
// east of the scan: over the Blue Mountains onto Eriador, and in the north curving onto the peninsula west of the
// Ice Bay of Forochel, which stays sea (over the main map's land there, so that no strip of sea is left between them)
const ext = [
  [sx1 - 1, sBot + 0.5], [EAST, sBot + 0.5], [EAST, 250], [-80, 300], [-75, 330], [-62, 352], [-50, 372], [-45, 392],
  [-40, 404], [-60, 425], [-70, 450], [-70, NORTH], [sx1 - 1, NORTH],
];
const X0 = Math.floor(sx0) - 2, Y0 = NORTH, RW = EAST - X0 + 1, RH = NORTH + 530;
const r = new Uint8Array(RW * RH);
for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
  const X = X0 + i + 0.5, Y = Y0 - j - 0.5;
  let v = 0;
  if (X > sx1) v = Y > sBot ? (inPoly(X, Y, ext) ? 1 : 0) : inPoly(X, Y, south) ? 1 : 0;
  else if (Y > sTop) { const [px] = toPx(X, sTop); v = px >= 0 && px < W ? m[30 * W + Math.round(px)] : 0; }
  else if (Y < sBot) v = inPoly(X, Y, south) ? 1 : 0;
  else { const [px, py] = toPx(X, Y); v = px >= 0 && px < W ? m[Math.round(py) * W + Math.round(px)] : 0; }
  r[j * RW + i] = v;
}
const rings = outlines(r, RW, RH, 40).map((ring) => round(simplify(chaikin(ring, 2), 0.35).map(([i, j]) => [X0 + i, Y0 - j])));
fs.writeFileSync(out, JSON.stringify({ rings, frame: { sx0, sx1, sTop, sBot, xb } }));
console.log("rings", rings.map((q) => q.length).join(" "), "scan box", [sx0, sx1, sTop, sBot].map(Math.round), "bay", Math.round(xb));

// check: the raster in grey, the rings in red, at 1 px per mile
if (check) {
  const img = Buffer.alloc(RW * RH * 3, 255);
  for (let k = 0; k < RW * RH; k++) if (r[k]) img.fill(205, k * 3, k * 3 + 3);
  for (const ring of rings) for (let k = 0; k < ring.length; k++) {
    const [a, b] = ring[k], [c, d] = ring[(k + 1) % ring.length], n = Math.ceil(Math.hypot(c - a, d - b) * 2) + 1;
    for (let t = 0; t <= n; t++) { const i = Math.round(a + ((c - a) * t) / n - X0), j = Math.round(Y0 - (b + ((d - b) * t) / n)); if (i >= 0 && j >= 0 && i < RW && j < RH) { const o = (j * RW + i) * 3; img[o] = 200; img[o + 1] = 30; img[o + 2] = 30; } }
  }
  await sharp(img, { raw: { width: RW, height: RH, channels: 3 } }).resize(Math.round(RW / 2)).png().toFile(check);
}
