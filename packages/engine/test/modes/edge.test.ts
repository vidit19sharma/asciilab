import { describe, expect, test } from "vitest";
import { type RenderOptions, render, sobel } from "../../src/index.ts";
import { frame, type Rgba } from "../helpers.ts";

const BLACK: Rgba = [0, 0, 0, 255];
const WHITE: Rgba = [255, 255, 255, 255];
const base: Partial<RenderOptions> = { mode: "edge", cols: 32, cellAspect: 1, dither: "none" };
const cp = (s: string): number => s.codePointAt(0)!;
const step = (white: (x: number, y: number) => boolean) =>
  render(
    frame(64, 64, (x, y) => (white(x, y) ? WHITE : BLACK)),
    base,
  );
const count = (glyphs: Uint32Array, g: string): number => glyphs.filter((v) => v === cp(g)).length;

describe("sobel", () => {
  test("vertical step gives gx = 4 at the centre", () => {
    const gx = new Float32Array(9);
    const gy = new Float32Array(9);
    sobel(Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1), 3, 3, gx, gy);
    expect(gx[4]).toBe(4);
    expect(gy[4]).toBe(0);
  });
  test("1×1 field is clamped to zero gradient", () => {
    const gx = Float32Array.of(7);
    const gy = Float32Array.of(7);
    sobel(Float32Array.of(0.5), 1, 1, gx, gy);
    expect([gx[0], gy[0]]).toEqual([0, 0]);
  });
});

describe("edge mode", () => {
  test("vertical step → | on exactly the two boundary columns", () => {
    const c = step((x) => x >= 32);
    expect(c.rows).toBe(32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        expect(c.glyphs[y * 32 + x] === cp("|")).toBe(x === 15 || x === 16);
      }
    }
  });

  test("horizontal step brighter below → _ ; with invert → -", () => {
    const f = frame(64, 64, (_x, y) => (y >= 32 ? WHITE : BLACK));
    const dark = render(f, base);
    const inv = render(f, { ...base, invert: true });
    for (const row of [15, 16]) {
      for (let x = 0; x < 32; x++) {
        expect(dark.glyphs[row * 32 + x]).toBe(cp("_"));
        expect(inv.glyphs[row * 32 + x]).toBe(cp("-"));
      }
    }
    expect(count(dark.glyphs, "_")).toBe(64);
  });

  test("horizontal step brighter above → -", () => {
    const c = step((_x, y) => y < 32);
    for (let x = 0; x < 32; x++) expect(c.glyphs[15 * 32 + x]).toBe(cp("-"));
    expect(count(c.glyphs, "_")).toBe(0);
  });

  test("anti-diagonal split → /", () => {
    const c = step((x, y) => x + y >= 64);
    let hits = 0;
    for (let x = 0; x < 32; x++) if (c.glyphs[(31 - x) * 32 + x] === cp("/")) hits++;
    expect(hits).toBeGreaterThanOrEqual(24);
    expect(count(c.glyphs, "\\")).toBe(0);
  });

  test("main-diagonal split → \\", () => {
    const c = step((x, y) => x >= y);
    let hits = 0;
    for (let x = 0; x < 32; x++) if (c.glyphs[x * 32 + x] === cp("\\")) hits++;
    expect(hits).toBeGreaterThanOrEqual(24);
    expect(count(c.glyphs, "/")).toBe(0);
  });

  test("solid frame: no edges; edgeBlend 0 → blank, 1 → tone mode", () => {
    const solid = frame(64, 64, () => [128, 128, 128, 255]);
    const zero = render(solid, { ...base, edgeBlend: 0 });
    expect(zero.glyphs.every((g) => g === 32)).toBe(true);
    const one = render(solid, { ...base, edgeBlend: 1 });
    const tone = render(solid, { ...base, mode: "tone" });
    expect(Array.from(one.glyphs)).toEqual(Array.from(tone.glyphs));
    expect(tone.glyphs[0]).not.toBe(32);
  });

  test("full-contrast step at edgeThreshold 1 still edges (pins /4 scale and >=)", () => {
    const c = render(
      frame(64, 64, (x) => (x >= 32 ? WHITE : BLACK)),
      { mode: "edge", cols: 32, cellAspect: 1, edgeThreshold: 1, edgeBlend: 0 },
    );
    for (let y = 0; y < c.rows; y++) {
      expect(c.glyphs[y * 32 + 15]).toBe(cp("|"));
      expect(c.glyphs[y * 32 + 16]).toBe(cp("|"));
      expect(c.glyphs[y * 32]).not.toBe(cp("|"));
    }
  });

  describe("edgeBlend fades toward paper under flip", () => {
    const solid = frame(64, 64, () => [128, 128, 128, 255]);
    test("light background, edgeBlend 0 → blank", () => {
      const c = render(solid, { ...base, background: "light", edgeBlend: 0 });
      expect(c.glyphs.every((g) => g === 32)).toBe(true);
    });
    test("invert, edgeBlend 0 → blank", () => {
      const c = render(solid, { ...base, invert: true, edgeBlend: 0 });
      expect(c.glyphs.every((g) => g === 32)).toBe(true);
    });
    test("light background, edgeBlend 1 → tone mode", () => {
      const e = render(solid, { ...base, background: "light", edgeBlend: 1 });
      const t = render(solid, { mode: "tone", cols: 32, cellAspect: 1, background: "light" });
      expect(Array.from(e.glyphs)).toEqual(Array.from(t.glyphs));
    });
  });
});
