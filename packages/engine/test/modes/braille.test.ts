import { describe, expect, test } from "vitest";
import {
  BRAILLE_BASE,
  brailleBits,
  popcount32,
  type RenderOptions,
  render,
} from "../../src/index.ts";
import { frame } from "../helpers.ts";

const base: Partial<RenderOptions> = { mode: "braille", cols: 1, cellAspect: 0.5, dither: "none" };
const white = frame(8, 16, () => [255, 255, 255, 255]);
const black = frame(8, 16, () => [0, 0, 0, 255]);

describe("brailleBits", () => {
  test("maps row-major 2×4 mask to braille dot bits", () => {
    expect(brailleBits(1 << 0)).toBe(1 << 0); // (0,0) dot1
    expect(brailleBits(1 << 1)).toBe(1 << 3); // (1,0) dot4
    expect(brailleBits(1 << 2)).toBe(1 << 1); // (0,1) dot2
    expect(brailleBits(1 << 3)).toBe(1 << 4); // (1,1) dot5
    expect(brailleBits(1 << 4)).toBe(1 << 2); // (0,2) dot3
    expect(brailleBits(1 << 5)).toBe(1 << 5); // (1,2) dot6
    expect(brailleBits(1 << 6)).toBe(1 << 6); // (0,3) dot7
    expect(brailleBits(1 << 7)).toBe(1 << 7); // (1,3) dot8
    expect(brailleBits(0xff)).toBe(0xff);
  });
});

describe("braille mode", () => {
  test("all white → ⣿, single cell", () => {
    const c = render(white, base);
    expect([c.cols, c.rows]).toEqual([1, 1]);
    expect(c.glyphs[0]).toBe(0x28ff);
  });

  test("all black → blank braille (not space)", () => {
    expect(render(black, base).glyphs[0]).toBe(BRAILLE_BASE);
  });

  test("top-left subcell only → ⠁", () => {
    const f = frame(8, 16, (x, y) => (x < 4 && y < 4 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
    expect(render(f, base).glyphs[0]).toBe(0x2801);
  });

  test("invert on black → ⣿", () => {
    expect(render(black, { ...base, invert: true }).glyphs[0]).toBe(0x28ff);
  });

  test("light background on white → blank", () => {
    expect(render(white, { ...base, background: "light" }).glyphs[0]).toBe(0x2800);
  });

  test("bayer2 on 50% gray dithers to a partial pattern", () => {
    const g = frame(8, 16, () => [188, 188, 188, 255]);
    const c = render(g, { ...base, dither: "bayer2" });
    expect(popcount32(c.glyphs[0]! - BRAILLE_BASE)).toBe(4);
  });

  test("fg+bg uses relative threshold", () => {
    // One cell of 2×4 subcells (4×4 px); only top-left subcell is dim gray.
    const f = frame(8, 16, (x, y) => (x < 4 && y < 4 ? [64, 64, 64, 255] : [0, 0, 0, 255]));
    expect(render(f, base).glyphs[0]).toBe(0x2800); // absolute: dim → off
    expect(render(f, { ...base, colorMode: "fg+bg" }).glyphs[0]).toBe(0x2801); // relative: TL > mean
  });
});
