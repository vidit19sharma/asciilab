import { describe, expect, test } from "vitest";
import { RAMP_STANDARD, type RenderOptions, render, rowsFor } from "../../src/index.ts";
import { frame, rgbAt } from "../helpers.ts";

const RAMP = Array.from(RAMP_STANDARD);
const gradient = frame(256, 64, (x) => [x, x, x, 255]);
const base: Partial<RenderOptions> = { mode: "tone", cols: 40, cellAspect: 0.5, dither: "none" };
const rampIdx = (cp: number): number => RAMP.indexOf(String.fromCodePoint(cp));
const red = frame(8, 8, () => [255, 0, 0, 255]);

describe("tone mode", () => {
  test("gradient maps dark→space, bright→@, monotonic per row", () => {
    const c = render(gradient, base);
    expect(c.rows).toBe(rowsFor(256, 64, 40, 0.5));
    expect(c.rows).toBe(5);
    for (let y = 0; y < c.rows; y++) {
      expect(c.glyphs[y * 40]).toBe(32);
      expect(c.glyphs[y * 40 + 39]).toBe("@".codePointAt(0));
      for (let x = 1; x < 40; x++) {
        expect(rampIdx(c.glyphs[y * 40 + x]!)).toBeGreaterThanOrEqual(
          rampIdx(c.glyphs[y * 40 + x - 1]!),
        );
      }
    }
  });

  test("invert is an exact involution of ramp indices", () => {
    const a = render(gradient, base);
    const b = render(gradient, { ...base, invert: true });
    const n = RAMP.length;
    for (let i = 0; i < a.glyphs.length; i++) {
      expect(rampIdx(b.glyphs[i]!)).toBe(n - 1 - rampIdx(a.glyphs[i]!));
    }
  });

  test("light background on an opaque frame equals dark + invert", () => {
    const light = render(gradient, { ...base, background: "light" });
    const inv = render(gradient, { ...base, invert: true });
    expect(Array.from(light.glyphs)).toEqual(Array.from(inv.glyphs));
  });

  test("colorMode fg: cell mean colour, bg = background", () => {
    const dark = render(red, { ...base, cols: 4, colorMode: "fg" });
    for (let i = 0; i < dark.cols * dark.rows; i++) {
      const [r, g, b] = rgbAt(dark.fg, i);
      expect(Math.abs(r! - 255)).toBeLessThanOrEqual(1);
      expect(g).toBeLessThanOrEqual(1);
      expect(b).toBeLessThanOrEqual(1);
      expect(rgbAt(dark.bg, i)).toEqual([0, 0, 0]);
    }
    const light = render(red, { ...base, cols: 4, colorMode: "fg", background: "light" });
    expect(rgbAt(light.bg, 0)).toEqual([255, 255, 255]);
  });

  test("colour depth quantizes to palette entries", () => {
    const c16 = render(red, { ...base, cols: 4, colorMode: "fg", colorDepth: 16 });
    expect(rgbAt(c16.fg, 0)).toEqual([255, 85, 85]);
    const c256 = render(red, { ...base, cols: 4, colorMode: "fg", colorDepth: 256 });
    expect(rgbAt(c256.fg, 0)).toEqual([255, 0, 0]);
  });

  test("fg+bg behaves as fg in 1×1 modes", () => {
    const a = render(red, { ...base, cols: 4, colorMode: "fg" });
    const b = render(red, { ...base, cols: 4, colorMode: "fg+bg" });
    expect(Array.from(b.fg)).toEqual(Array.from(a.fg));
    expect(Array.from(b.bg)).toEqual(Array.from(a.bg));
  });

  test("colorMode none leaves colours zero", () => {
    const c = render(red, { ...base, cols: 4 });
    expect(c.fg.every((v) => v === 0)).toBe(true);
  });
});
