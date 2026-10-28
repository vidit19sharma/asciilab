import { expect, test } from "vitest";
import { createCellBuffer } from "../src/index.ts";

test("allocates zero-filled arrays sized to cols*rows", () => {
  const buf = createCellBuffer(3, 2);
  expect(buf.cols).toBe(3);
  expect(buf.rows).toBe(2);
  expect(buf.glyphs).toHaveLength(6);
  expect(buf.fg).toHaveLength(18);
  expect(buf.bg).toHaveLength(18);
  expect(buf.flags).toHaveLength(6);
  for (const arr of [buf.glyphs, buf.fg, buf.bg, buf.flags]) {
    expect(arr.every((v) => v === 0)).toBe(true);
  }
});

test.each([
  [0, 1, "cols"],
  [1.5, 1, "cols"],
  [1, 0, "rows"],
  [1, Number.NaN, "rows"],
])("createCellBuffer(%s, %s) throws RangeError for %s", (cols, rows, field) => {
  expect(() => createCellBuffer(cols, rows)).toThrow(
    new RangeError(`${field} must be a positive integer`),
  );
});
