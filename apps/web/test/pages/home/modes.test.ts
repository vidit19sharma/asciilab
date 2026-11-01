import { DEFAULT_OPTIONS } from "@asciilab/engine";
import { expect, test } from "vitest";
import { colsOf, HOME_MODES, heroOptions, STRIP_COLS } from "../../../src/pages/home/modes.ts";

test("the five strip tiles render their own engine mode, in strip order, at 48 cols with the hero look", () => {
  expect(STRIP_COLS).toBe(48);
  expect(HOME_MODES.map((m) => m.id)).toEqual(["tone", "edge", "braille", "blocks", "glyph"]);
  for (const { id, options } of HOME_MODES) {
    expect(options.mode).toBe(id);
    expect(options).toMatchObject({
      cols: STRIP_COLS,
      cellAspect: 0.5,
      background: "transparent",
      invert: true,
      colorMode: "none",
    });
  }
});

test("tile styles come from the converter presets", () => {
  const by = Object.fromEntries(HOME_MODES.map((m) => [m.id, m.options]));
  expect(by.braille?.dither).toBe("atkinson");
  expect(by.blocks).toMatchObject({ dither: "floyd-steinberg", blockSet: "quadrant" });
  expect(by.tone?.dither).toBe("none");
});

test("the hero is the engine defaults plus cols and the look, nothing else (D11)", () => {
  expect(heroOptions(48)).toEqual({
    ...DEFAULT_OPTIONS,
    cols: 48,
    cellAspect: 0.5,
    background: "transparent",
    invert: true,
  });
});

test("colsOf counts code points in the first row", () => {
  expect(colsOf("ab \nc")).toBe(3);
  expect(colsOf("⣿⣿\n⣿")).toBe(2);
  expect(colsOf("")).toBe(0);
});
