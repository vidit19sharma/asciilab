import fc from "fast-check";
import { expect, test } from "vitest";
import {
  type Background,
  cellAlpha,
  createSubcellField,
  type Frame,
  SRGB_TO_LINEAR,
  sampleFrame,
} from "../src/index.ts";

function frame(width: number, height: number, pixels: readonly number[]): Frame {
  return { width, height, data: Uint8ClampedArray.from(pixels) };
}

const W = [255, 255, 255, 255];
const K = [0, 0, 0, 255];

test("2x2 checker averages to linear mid-grey", () => {
  const f = sampleFrame(frame(2, 2, [...W, ...K, ...K, ...W]), 1, 1, 1, 1, "dark");
  expect(f.w).toBe(1);
  expect(f.h).toBe(1);
  for (const v of f.rgb) expect(v).toBeCloseTo(0.5, 6);
  expect(f.alpha[0]).toBeCloseTo(1, 6);
});

test("1x1 red upsampled to 4x4 gives 16 identical subcells", () => {
  const f = sampleFrame(frame(1, 1, [255, 0, 0, 255]), 2, 2, 2, 2, "dark");
  expect(f.w).toBe(4);
  expect(f.h).toBe(4);
  expect(f.rgb.length).toBe(48);
  expect(f.alpha.length).toBe(16);
  for (let i = 0; i < 16; i++) {
    expect([f.rgb[i * 3], f.rgb[i * 3 + 1], f.rgb[i * 3 + 2], f.alpha[i]]).toEqual([1, 0, 0, 1]);
  }
});

test("3x3 to 2x2 uses fractional edge coverage", () => {
  // Grey levels: pixel k has byte value k*30.
  const px: number[] = [];
  for (let k = 0; k < 9; k++) px.push(k * 30, k * 30, k * 30, 255);
  const f = sampleFrame(frame(3, 3, px), 2, 2, 1, 1, "dark");
  // Subcell 0 covers px 0 fully, px 1 half; subcell 1 covers px 1 half, px 2 fully.
  const cover = [
    [1, 0.5, 0],
    [0, 0.5, 1],
  ];
  for (let Y = 0; Y < 2; Y++) {
    for (let X = 0; X < 2; X++) {
      let sum = 0;
      let area = 0;
      for (let y = 0; y < 3; y++) {
        for (let x = 0; x < 3; x++) {
          const wgt = (cover[X]?.[x] ?? 0) * (cover[Y]?.[y] ?? 0);
          sum += wgt * (SRGB_TO_LINEAR[(y * 3 + x) * 30] ?? Number.NaN);
          area += wgt;
        }
      }
      expect(area).toBe(2.25);
      const i = (Y * 2 + X) * 3;
      expect(f.rgb[i]).toBeCloseTo(sum / area, 6);
      expect(f.rgb[i + 2]).toBeCloseTo(sum / area, 6);
    }
  }
});

test.each<[Background, number, number]>([
  ["dark", 128 / 255, 0],
  ["light", 1, 1 - 128 / 255],
  ["transparent", 128 / 255, 0],
])("half-alpha red composited for %s", (bg, r, gb) => {
  const f = sampleFrame(frame(1, 1, [255, 0, 0, 128]), 1, 1, 1, 1, bg);
  expect(f.rgb[0]).toBeCloseTo(r, 6);
  expect(f.rgb[1]).toBeCloseTo(gb, 6);
  expect(f.rgb[2]).toBeCloseTo(gb, 6);
  expect(f.alpha[0]).toBeCloseTo(128 / 255, 6);
});

test("cellAlpha averages subcell alpha per cell", () => {
  const field = createSubcellField(2, 2);
  field.alpha.set([1, 1, 0, 0]);
  const a = cellAlpha(field, 2, 2);
  expect(a.length).toBe(1);
  expect(a[0]).toBeCloseTo(0.5, 6);
});

test("cellAlpha keeps cells separate", () => {
  const field = createSubcellField(4, 1);
  field.alpha.set([1, 1, 0, 0.5]);
  expect(Array.from(cellAlpha(field, 2, 1))).toEqual([1, 0.25]);
});

test("sampleFrame reuses a matching out and replaces a mismatched one", () => {
  const src = frame(1, 1, [10, 20, 30, 255]);
  const out = createSubcellField(2, 2);
  expect(sampleFrame(src, 2, 2, 1, 1, "dark", out)).toBe(out);
  const other = sampleFrame(src, 3, 2, 1, 1, "dark", out);
  expect(other).not.toBe(out);
  expect(other.w).toBe(3);
});

test.each<[string, () => unknown]>([
  ["frame.data", () => sampleFrame(frame(2, 2, [0, 0, 0, 0]), 1, 1, 1, 1, "dark")],
  ["cols", () => sampleFrame(frame(1, 1, K), 1.5, 1, 1, 1, "dark")],
  ["rows", () => sampleFrame(frame(1, 1, K), 1, 0, 1, 1, "dark")],
  ["sx", () => sampleFrame(frame(1, 1, K), 1, 1, -1, 1, "dark")],
  ["sy", () => sampleFrame(frame(1, 1, K), 1, 1, 1, Number.NaN, "dark")],
  ["frame.width", () => sampleFrame(frame(0, 1, []), 1, 1, 1, 1, "dark")],
])("invalid %s throws RangeError", (name, fn) => {
  expect(fn).toThrow(RangeError);
  expect(fn).toThrow(new RegExp(`^${name.replace(".", "\\.")}`));
});

test("property: shapes and value ranges hold for random frames and grids", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 8 }),
      fc.integer({ min: 1, max: 8 }),
      fc.integer({ min: 1, max: 6 }),
      fc.integer({ min: 1, max: 6 }),
      fc.integer({ min: 1, max: 4 }),
      fc.integer({ min: 1, max: 4 }),
      fc.constantFrom<Background>("dark", "light", "transparent"),
      fc.uint8Array({ minLength: 256, maxLength: 256 }),
      (fw, fh, cols, rows, sx, sy, bg, bytes) => {
        const data = new Uint8ClampedArray(fw * fh * 4);
        for (let i = 0; i < data.length; i++) data[i] = bytes[i % 256] ?? 0;
        const f = sampleFrame({ width: fw, height: fh, data }, cols, rows, sx, sy, bg);
        expect(f.rgb.length).toBe(f.w * f.h * 3);
        expect(f.alpha.length).toBe(cols * sx * rows * sy);
        for (const v of f.rgb) expect(v >= 0 && v <= 1).toBe(true);
        for (const v of f.alpha) expect(v >= 0 && v <= 1).toBe(true);
      },
    ),
  );
});

test("sx !== sy: 1x1 frame into 3x2 cells of 2x4 subcells", () => {
  const f = sampleFrame(frame(1, 1, K), 3, 2, 2, 4, "dark");
  expect(f.w).toBe(6);
  expect(f.h).toBe(8);
  expect(f.rgb.length).toBe(6 * 8 * 3);
  for (const v of f.rgb) expect(v).toBeCloseTo(SRGB_TO_LINEAR[0] ?? Number.NaN, 6);
});

test.each<[string, number, number]>([
  ["sx", 1.5, 1],
  ["sx", 2, 1],
  ["sy", 1, 0],
  ["sy", 1, 2],
])("cellAlpha invalid %s (%d, %d) throws RangeError", (name, sx, sy) => {
  const field3wide = createSubcellField(3, 1);
  const fn = () => cellAlpha(field3wide, sx, sy);
  expect(fn).toThrow(RangeError);
  expect(fn).toThrow(new RegExp(`^${name}`));
});

test("property: uniform frames give the composited colour in every subcell", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 6 }),
      fc.integer({ min: 1, max: 6 }),
      fc.integer({ min: 1, max: 4 }),
      fc.integer({ min: 1, max: 4 }),
      fc.constantFrom(1, 2, 4),
      fc.constantFrom(1, 2, 4),
      fc.constantFrom<Background>("dark", "light", "transparent"),
      fc.tuple(fc.nat(255), fc.nat(255), fc.nat(255), fc.nat(255)),
      (fw, fh, cols, rows, sx, sy, bg, [r, g, b, a]) => {
        const px: number[] = [];
        for (let i = 0; i < fw * fh; i++) px.push(r, g, b, a);
        const f = sampleFrame(frame(fw, fh, px), cols, rows, sx, sy, bg);
        const pa = a / 255;
        const base = bg === "light" ? 1 : 0;
        const want = [r, g, b].map((c) => (SRGB_TO_LINEAR[c] ?? Number.NaN) * pa + (1 - pa) * base);
        for (let i = 0; i < f.w * f.h; i++) {
          for (let c = 0; c < 3; c++)
            expect(f.rgb[i * 3 + c]).toBeCloseTo(want[c] ?? Number.NaN, 6);
        }
      },
    ),
  );
});
