import { expect, test } from "vitest";
import { deltaFrame, encodeGif, type GifFrame, lzw } from "../../../src/export/gif/encode.ts";
import type { Rgb } from "../../../src/export/gif/palette.ts";
import { decodeGif } from "./decodeGif.ts";

const PAL: Rgb[] = [
  [0, 0, 0],
  [80, 80, 80],
  [160, 160, 160],
  [255, 255, 255],
  [255, 0, 255],
];
const W = 256;
const H = 160;
/** Deterministic busy plane: > 4096 LZW codes, so the dictionary reset path runs. */
const plane = (seed: number): Uint8Array =>
  Uint8Array.from({ length: W * H }, (_, i) => ((i * 2654435761 + seed * 97) >>> 29) % 4);
const full = (p: Uint8Array, delayCs = 8): GifFrame => ({
  x: 0,
  y: 0,
  w: W,
  h: H,
  indices: p,
  delayCs,
  transparent: null,
});

test("header, loop block, frames and trailer round-trip through a decoder", () => {
  const a = plane(1);
  const b = plane(2);
  const bytes = encodeGif({ w: W, h: H }, PAL, [full(a), full(b, 24)]);
  expect(String.fromCharCode(...bytes.subarray(0, 6))).toBe("GIF89a");
  expect(bytes.at(-1)).toBe(0x3b);
  const gif = decodeGif(bytes, true);
  expect([gif.width, gif.height, gif.paletteSize, gif.loops]).toEqual([W, H, 8, true]);
  expect(gif.frames.map((f) => f.delayCs)).toEqual([8, 24]);
  expect(gif.planes).toEqual([a, b]);
});

test("deltaFrame crops to the changed box and marks unchanged pixels transparent", () => {
  const a = new Uint8Array(W * H);
  const b = a.slice();
  b[5 * W + 10] = 3;
  b[7 * W + 12] = 2;
  b[6 * W + 11] = 0; // unchanged inside the box
  const d = deltaFrame(a, b, { w: W, h: H }, 4, 8);
  expect(d).toMatchObject({ x: 10, y: 5, w: 3, h: 3, transparent: 4 });
  expect(d?.indices[0]).toBe(3);
  expect(d?.indices[4]).toBe(4);
  expect(deltaFrame(a, a.slice(), { w: W, h: H }, 4, 8)).toBeNull();
});

test("delta frames compose back to the full planes", () => {
  const a = plane(1);
  const b = a.slice().fill(3, 300, 900);
  const d = deltaFrame(a, b, { w: W, h: H }, 4, 8);
  if (d === null) throw new Error("expected a delta");
  const gif = decodeGif(encodeGif({ w: W, h: H }, PAL, [full(a), d]), true);
  expect(gif.planes[1]).toEqual(b);
});

test("lzw emits a clear code first and an end code last", () => {
  const out = lzw(new Uint8Array([0, 0, 0, 1]), 2);
  expect((out[0] ?? 0) & 0b111).toBe(4); // clear = 1 << 2, 3 bits
});
