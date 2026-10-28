import type { Frame } from "../src/index.ts";

export type Rgba = readonly [number, number, number, number];

/** Synthetic RGBA frame from a per-pixel generator. */
export function frame(w: number, h: number, fill: (x: number, y: number) => Rgba): Frame {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) data.set(fill(x, y), (y * w + x) * 4);
  }
  return { width: w, height: h, data };
}

export function rgbAt(buf: Uint8Array, i: number): number[] {
  return [buf[i * 3]!, buf[i * 3 + 1]!, buf[i * 3 + 2]!];
}
