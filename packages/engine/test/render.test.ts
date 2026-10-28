import { describe, expect, test } from "vitest";
import { CELL_FLAG_TRANSPARENT, type CellBuffer, render } from "../src/index.ts";
import { frame, rgbAt } from "./helpers.ts";

const gray = frame(16, 16, (x, y) => [(x * 16 + y * 7) % 256, (x * 9) % 256, y * 15, 255]);
const half = frame(4, 4, (x) => (x < 2 ? [255, 255, 255, 0] : [255, 255, 255, 255]));

describe("render", () => {
  test("reuses out with matching dims and clears stale flags", () => {
    const a = render(gray, { cols: 4, cellAspect: 1 });
    a.flags.fill(1);
    const b = render(gray, { cols: 4, cellAspect: 1 }, a);
    expect(b).toBe(a);
    expect(b.flags.every((f) => f === 0)).toBe(true);
  });

  test("allocates when out dims differ", () => {
    const a = render(gray, { cols: 4, cellAspect: 1 });
    expect(render(gray, { cols: 5, cellAspect: 1 }, a)).not.toBe(a);
  });

  test("rejects malformed frames", () => {
    expect(() => render({ width: 2, height: 2, data: new Uint8ClampedArray(15) }, {})).toThrow(
      /^frame/,
    );
    expect(() => render({ width: 0, height: 2, data: new Uint8ClampedArray(0) }, {})).toThrow(
      RangeError,
    );
    expect(() => render({ width: 2, height: 2, data: new Uint8ClampedArray(15) }, {})).toThrow(
      RangeError,
    );
  });

  test("transparent background blanks and flags low-alpha cells", () => {
    const c = render(half, { cols: 2, cellAspect: 1, background: "transparent", colorMode: "fg" });
    expect(c.rows).toBe(2);
    for (let y = 0; y < 2; y++) {
      expect(c.glyphs[y * 2]).toBe(32);
      expect(c.flags[y * 2]).toBe(CELL_FLAG_TRANSPARENT);
      expect(Array.from(c.fg.subarray(y * 6, y * 6 + 3))).toEqual([0, 0, 0]);
      expect(c.flags[y * 2 + 1]).toBe(0);
      expect(c.glyphs[y * 2 + 1]).toBe("@".codePointAt(0));
    }
    const opaque = render(half, { cols: 2, cellAspect: 1 }, c);
    expect(opaque).toBe(c);
    expect(opaque.flags.every((f) => f === 0)).toBe(true);
  });

  test("rows follow rowsFor", () => {
    expect(
      render(
        frame(100, 50, () => [0, 0, 0, 255]),
        { cols: 8, cellAspect: 0.5 },
      ).rows,
    ).toBe(2);
  });

  test.each(["noise", "floyd-steinberg"] as const)("deterministic with dither %s", (dither) => {
    const opts = { cols: 12, dither, colorMode: "fg", colorDepth: 256, seed: 7 } as const;
    const snap = (c: CellBuffer): number[][] => [c.glyphs, c.fg, c.bg, c.flags].map((a) => [...a]);
    expect(snap(render(gray, opts))).toEqual(snap(render(gray, opts)));
  });

  test("transparent cells zero fg and bg", () => {
    const f = frame(2, 2, () => [255, 255, 255, 100]);
    const c = render(f, { cols: 1, cellAspect: 1, background: "transparent", colorMode: "fg" });
    expect(c.flags[0]! & CELL_FLAG_TRANSPARENT).toBe(CELL_FLAG_TRANSPARENT);
    expect(rgbAt(c.fg, 0)).toEqual([0, 0, 0]);
    expect(rgbAt(c.bg, 0)).toEqual([0, 0, 0]);
  });
});
