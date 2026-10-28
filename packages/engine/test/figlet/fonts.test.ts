import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { FONT_NAMES, FONTS, parseFlf } from "../../src/index.ts";

test("ten bundled fonts", () => {
  expect(FONT_NAMES).toEqual([
    "standard",
    "slant",
    "small",
    "big",
    "banner",
    "block",
    "shadow",
    "script",
    "mini",
    "digital",
  ]);
  expect(Object.keys(FONTS).sort()).toEqual([...FONT_NAMES].sort());
});

test.each(FONT_NAMES)("%s round-trips byte-exact and parses", (name) => {
  const raw = readFileSync(new URL(`../../data/fonts/${name}.flf`, import.meta.url));
  expect(FONTS[name].startsWith("flf2a")).toBe(true);
  expect(Buffer.from(FONTS[name], "latin1").equals(raw)).toBe(true);
  expect(parseFlf(FONTS[name]).chars.size).toBeGreaterThanOrEqual(102);
});
