import { describe, expect, test } from "vitest";
import {
  BLOCK_SETS,
  HALF_BLOCKS,
  QUADRANT_BLOCKS,
  type RenderOptions,
  render,
  sextantGlyph,
} from "../../src/index.ts";
import { frame, rgbAt } from "../helpers.ts";

const W = [255, 255, 255, 255] as const;
const K = [0, 0, 0, 255] as const;
const base: Partial<RenderOptions> = { mode: "blocks", cols: 1, cellAspect: 0.5, dither: "none" };

describe("block tables", () => {
  test("quadrant spot checks", () => {
    expect(QUADRANT_BLOCKS[1]).toBe(0x2598);
    expect(QUADRANT_BLOCKS[2]).toBe(0x259d);
    expect(QUADRANT_BLOCKS[4]).toBe(0x2596);
    expect(QUADRANT_BLOCKS[8]).toBe(0x2597);
    expect(QUADRANT_BLOCKS[5]).toBe(0x258c);
    expect(QUADRANT_BLOCKS[10]).toBe(0x2590);
    expect(QUADRANT_BLOCKS[6]).toBe(0x259e);
    expect(QUADRANT_BLOCKS[9]).toBe(0x259a);
    expect(QUADRANT_BLOCKS[15]).toBe(0x2588);
    expect(QUADRANT_BLOCKS).toHaveLength(16);
    expect(HALF_BLOCKS).toEqual([32, 0x2580, 0x2584, 0x2588]);
  });

  test("sextant mapping", () => {
    expect(sextantGlyph(0)).toBe(32);
    expect(sextantGlyph(1)).toBe(0x1fb00);
    expect(sextantGlyph(20)).toBe(0x1fb13);
    expect(sextantGlyph(21)).toBe(0x258c);
    expect(sextantGlyph(22)).toBe(0x1fb14);
    expect(sextantGlyph(42)).toBe(0x2590);
    expect(sextantGlyph(43)).toBe(0x1fb28);
    expect(sextantGlyph(62)).toBe(0x1fb3b);
    expect(sextantGlyph(63)).toBe(0x2588);
    expect(new Set(Array.from({ length: 64 }, (_, m) => sextantGlyph(m))).size).toBe(64);
  });
});

describe("blocks mode", () => {
  const two = frame(16, 8, (x, y) => ((x + y) % 3 === 0 ? W : K));
  const sets = {
    half: new Set(HALF_BLOCKS),
    quadrant: new Set(QUADRANT_BLOCKS),
    sextant: new Set(Array.from({ length: 64 }, (_, m) => sextantGlyph(m))),
  } as const;

  test.each(BLOCK_SETS)("%s: dims and glyph set", (blockSet) => {
    const c = render(two, { ...base, cols: 2, cellAspect: 1, blockSet });
    expect([c.cols, c.rows]).toEqual([2, 1]);
    for (const g of c.glyphs) expect(sets[blockSet].has(g)).toBe(true);
  });

  const topWhite = frame(4, 8, (_, y) => (y < 4 ? W : K));

  test("half: top white → ▀, flip → ▄", () => {
    const opts = { ...base, blockSet: "half" } as const;
    expect(render(topWhite, opts).glyphs[0]).toBe(0x2580);
    expect(render(topWhite, { ...opts, invert: true }).glyphs[0]).toBe(0x2584);
  });

  test("quadrant: TL+BR white → ▚", () => {
    const f = frame(4, 4, (x, y) => (x < 2 === y < 2 ? W : K));
    expect(render(f, { ...base, cellAspect: 1, blockSet: "quadrant" }).glyphs[0]).toBe(0x259a);
  });

  test("fg+bg: fg = on mean, bg = off mean", () => {
    const f = frame(4, 8, (_, y) => (y < 4 ? [255, 0, 0, 255] : [0, 0, 64, 255]));
    const c = render(f, { ...base, blockSet: "half", colorMode: "fg+bg" });
    expect(c.glyphs[0]).toBe(0x2580);
    expect(rgbAt(c.fg, 0)[0]).toBeGreaterThanOrEqual(254);
    const [r, g, b] = rgbAt(c.bg, 0);
    expect(r! + g!).toBeLessThanOrEqual(2);
    expect(Math.abs(b! - 64)).toBeLessThanOrEqual(1);
  });
});
