import { describe, expect, test } from "vitest";
import {
  backgroundRgb,
  createCellBuffer,
  createSubcellField,
  finalizeColors,
  meanColor,
  nearestIndex,
  PALETTE16,
  PALETTE256,
  setCellColor,
} from "../src/index.ts";
import { rgbAt } from "./helpers.ts";

describe("palettes", () => {
  test("PALETTE16 entries", () => {
    expect(PALETTE16.length).toBe(48);
    expect(rgbAt(PALETTE16, 0)).toEqual([0, 0, 0]);
    expect(rgbAt(PALETTE16, 1)).toEqual([170, 0, 0]);
    expect(rgbAt(PALETTE16, 7)).toEqual([170, 170, 170]);
    expect(rgbAt(PALETTE16, 9)).toEqual([255, 85, 85]);
    expect(rgbAt(PALETTE16, 15)).toEqual([255, 255, 255]);
  });

  test("PALETTE256 cube and grays", () => {
    expect(PALETTE256.length).toBe(768);
    expect(Array.from(PALETTE256.subarray(0, 48))).toEqual(Array.from(PALETTE16));
    expect(rgbAt(PALETTE256, 16)).toEqual([0, 0, 0]);
    expect(rgbAt(PALETTE256, 196)).toEqual([255, 0, 0]);
    expect(rgbAt(PALETTE256, 231)).toEqual([255, 255, 255]);
    expect(rgbAt(PALETTE256, 232)).toEqual([8, 8, 8]);
    expect(rgbAt(PALETTE256, 255)).toEqual([238, 238, 238]);
  });
});

describe("nearestIndex", () => {
  test("pure red in 16 colours is bright red", () => {
    // Linear distances: d(1: 170,0,0) = (1-0.402)^2 = 0.357; d(9: 255,85,85) = 2*0.0908^2 = 0.0165.
    expect(nearestIndex(PALETTE16, 255, 0, 0)).toBe(9);
  });
  test("pure red in 256 colours is cube red", () => {
    expect(nearestIndex(PALETTE256, 255, 0, 0)).toBe(196);
  });
  test("black is index 0", () => {
    expect(nearestIndex(PALETTE16, 0, 0, 0)).toBe(0);
  });
  test("ties go to the lowest index", () => {
    expect(nearestIndex(Uint8Array.of(9, 9, 9, 9, 9, 9), 9, 9, 9)).toBe(0);
  });
});

test("backgroundRgb", () => {
  expect(backgroundRgb("dark")).toEqual([0, 0, 0]);
  expect(backgroundRgb("transparent")).toEqual([0, 0, 0]);
  expect(backgroundRgb("light")).toEqual([255, 255, 255]);
});

test("meanColor averages the subcells of one cell", () => {
  // 2 cells wide, 2×2 subcells each → field 4×2. Cell 1 holds the known colours.
  const field = createSubcellField(4, 2);
  const put = (x: number, y: number, c: number[]): void => field.rgb.set(c, (y * 4 + x) * 3);
  put(2, 0, [1, 0, 0]);
  put(3, 0, [0, 1, 0]);
  put(2, 1, [0, 0, 1]);
  put(3, 1, [1, 1, 1]);
  put(0, 0, [9, 9, 9]); // cell 0 must not leak in
  const out = new Float32Array(3);
  expect(meanColor(field, { sx: 2, sy: 2 }, 2, 1, 0, out)).toBe(out);
  expect(Array.from(out)).toEqual([0.5, 0.5, 0.5]);
});

describe("setCellColor", () => {
  test("converts linear to sRGB, null bg → background", () => {
    const cells = createCellBuffer(2, 1);
    setCellColor(cells, 1, [1, 0.2158605, 0], null, "light");
    expect(rgbAt(cells.fg, 1)).toEqual([255, 128, 0]);
    expect(rgbAt(cells.bg, 1)).toEqual([255, 255, 255]);
    expect(rgbAt(cells.fg, 0)).toEqual([0, 0, 0]);
  });
  test("explicit bg converted", () => {
    const cells = createCellBuffer(1, 1);
    setCellColor(cells, 0, [0, 0, 0], [0.2158605, 1, 0], "dark");
    expect(rgbAt(cells.bg, 0)).toEqual([128, 255, 0]);
  });
});

describe("finalizeColors", () => {
  const red = (): ReturnType<typeof createCellBuffer> => {
    const c = createCellBuffer(1, 1);
    c.fg.set([250, 10, 10]);
    c.bg.set([250, 10, 10]);
    return c;
  };
  test("none zeroes", () => {
    const c = red();
    finalizeColors(c, { colorMode: "none", colorDepth: "truecolor" });
    expect([...c.fg, ...c.bg]).toEqual([0, 0, 0, 0, 0, 0]);
  });
  test("16", () => {
    const c = red();
    finalizeColors(c, { colorMode: "fg", colorDepth: 16 });
    expect(rgbAt(c.fg, 0)).toEqual(rgbAt(PALETTE16, 9));
    expect(rgbAt(c.bg, 0)).toEqual(rgbAt(PALETTE16, 9));
  });
  test("256", () => {
    const c = red();
    finalizeColors(c, { colorMode: "fg", colorDepth: 256 });
    expect(rgbAt(c.fg, 0)).toEqual(rgbAt(PALETTE256, 196));
  });
  test("truecolor unchanged", () => {
    const c = red();
    finalizeColors(c, { colorMode: "fg+bg", colorDepth: "truecolor" });
    expect(rgbAt(c.fg, 0)).toEqual([250, 10, 10]);
  });
});
