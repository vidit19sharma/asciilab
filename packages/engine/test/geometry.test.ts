import { expect, test } from "vitest";
import { type BlockSet, type Mode, rowsFor, subcellGrid } from "../src/index.ts";

test.each<[Mode, BlockSet, number, number]>([
  ["tone", "quadrant", 1, 1],
  ["edge", "quadrant", 1, 1],
  ["braille", "quadrant", 2, 4],
  ["blocks", "half", 1, 2],
  ["blocks", "quadrant", 2, 2],
  ["blocks", "sextant", 2, 3],
  ["glyph", "quadrant", 4, 8],
])("subcellGrid(%s, %s) = %ix%i", (mode, blockSet, sx, sy) => {
  expect(subcellGrid(mode, blockSet)).toEqual({ sx, sy });
});

test("rowsFor scales by aspect and cellAspect", () => {
  expect(rowsFor(256, 64, 120, 0.5)).toBe(15);
});

test("rowsFor never returns less than 1", () => {
  expect(rowsFor(100, 1, 8, 0.5)).toBe(1);
});

test.each([
  [0, 10],
  [10, 0],
])("rowsFor(%i, %i, ...) throws RangeError", (w, h) => {
  expect(() => rowsFor(w, h, 10, 0.5)).toThrow(RangeError);
});
