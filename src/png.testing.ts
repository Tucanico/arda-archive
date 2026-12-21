import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";

// For tests: reads back the PNGs that relief.ts makes, square, RGB and Paeth-filtered, and checks their
// signature and header on the way.
export function decodePng(png: Uint8Array): { size: number; rgb: Uint8Array } {
  // Signature, then the IHDR, IDAT and IEND chunks.
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(png.buffer, png.byteOffset);
  const chunks = new Map<string, Uint8Array>();
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    chunks.set(new TextDecoder().decode(png.subarray(at + 4, at + 8)), png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const header = chunks.get("IHDR") ?? new Uint8Array(13);
  const size = new DataView(header.buffer, header.byteOffset).getUint32(0);
  assert.deepEqual([...header.subarray(8)], [8, 2, 0, 0, 0]);

  // Undo the Paeth filter.
  const raw = inflateSync(chunks.get("IDAT") ?? new Uint8Array(0));
  const stride = size * 3;
  const rgb = new Uint8Array(stride * size);
  for (let r = 0; r < size; r++) {
    assert.equal(raw[r * (stride + 1)], 4);
    for (let i = 0; i < stride; i++) {
      const at = r * stride + i;
      const left = i >= 3 ? (rgb[at - 3] ?? 0) : 0;
      const up = r > 0 ? (rgb[at - stride] ?? 0) : 0;
      const corner = i >= 3 && r > 0 ? (rgb[at - stride - 3] ?? 0) : 0;
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      rgb[at] = ((raw[r * (stride + 1) + 1 + i] ?? 0) + (pa <= pb && pa <= pc ? left : pb <= pc ? up : corner)) & 255;
    }
  }
  return { size, rgb };
}
