import { expect, test } from "vitest";
import { figletToCells } from "../../src/index.ts";

test("cols = longest line, short lines space-padded, colours/flags zero", () => {
  const buf = figletToCells(["ab", "c"]);
  expect(buf.cols).toBe(2);
  expect(buf.rows).toBe(2);
  expect([...buf.glyphs]).toEqual([97, 98, 99, 32]);
  for (const arr of [buf.fg, buf.bg, buf.flags]) expect(arr.every((v) => v === 0)).toBe(true);
});

test("counts code points, not UTF-16 units", () => {
  const buf = figletToCells(["\u{1F600}x"]);
  expect(buf.cols).toBe(2);
  expect([...buf.glyphs]).toEqual([0x1f600, 120]);
});

test("empty input yields a 1x1 buffer holding a space", () => {
  const buf = figletToCells([]);
  expect(buf.cols).toBe(1);
  expect(buf.rows).toBe(1);
  expect([...buf.glyphs]).toEqual([32]);
});

test("all-empty lines keep row count with width 1", () => {
  const buf = figletToCells(["", ""]);
  expect(buf.cols).toBe(1);
  expect(buf.rows).toBe(2);
  expect([...buf.glyphs]).toEqual([32, 32]);
});
