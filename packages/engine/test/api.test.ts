import { expect, test } from "vitest";

const RUNTIME_EXPORTS = [
  "BACKGROUNDS",
  "BLOCK_SETS",
  "CELL_FLAG_TRANSPARENT",
  "COLOR_DEPTHS",
  "COLOR_MODES",
  "DEFAULT_GLYPH_SET",
  "DEFAULT_OPTIONS",
  "DITHERS",
  "FONTS",
  "FONT_NAMES",
  "LUMAS",
  "MODES",
  "RAMPS",
  "RAMP_STANDARD",
  "VERSION",
  "calibrateRamp",
  "createCellBuffer",
  "escapeHtml",
  "figletToCells",
  "parseFlf",
  "render",
  "renderFiglet",
  "resolveOptions",
  "rowsFor",
  "stripAnsi",
  "toAnsi",
  "toHtml",
  "toSvg",
  "toText",
];

test("public runtime exports are exactly the curated set", async () => {
  expect(Object.keys(await import("../src/index.ts")).sort()).toEqual(RUNTIME_EXPORTS);
});
