import { FONTS, figletToCells, parseFlf, renderFiglet } from "@asciilab/engine";
import { expect, test } from "vitest";
import { fontPreview, getFont, renderBanner } from "../../src/lib/figlet.ts";

test("getFont parses once and returns the cached font", () => {
  expect(getFont("standard")).toBe(getFont("standard"));
});

test("renderBanner matches renderFiglet → figletToCells glyph for glyph", () => {
  const opts = { layout: "smushed", width: 80, align: "left" } as const;
  const got = renderBanner({ text: "Hi", font: "standard", ...opts });
  const want = figletToCells(renderFiglet("Hi", parseFlf(FONTS.standard), opts));
  expect([got.cols, got.rows]).toEqual([want.cols, want.rows]);
  expect(Array.from(got.glyphs)).toEqual(Array.from(want.glyphs));
});

test("renderBanner passes width and align through", () => {
  const base = { text: "Hi", font: "standard", layout: "smushed", width: 80 } as const;
  const left = renderBanner({ ...base, align: "left" });
  const right = renderBanner({ ...base, align: "right" });
  expect(right.cols).toBeGreaterThan(left.cols);
});

test("renderBanner on empty text yields a single blank cell", () => {
  const cells = renderBanner({
    text: "",
    font: "standard",
    layout: "smushed",
    width: 80,
    align: "left",
  });
  expect([cells.cols, cells.rows]).toEqual([1, 1]);
});

test("fontPreview renders a non-empty sample and caches it", () => {
  const lines = fontPreview("slant");
  expect(lines.some((l) => l.trim() !== "")).toBe(true);
  expect(fontPreview("slant")).toBe(lines);
});
