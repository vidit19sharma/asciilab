import { DEFAULT_OPTIONS } from "@asciilab/engine";
import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "../../src/state/store.ts";
import { parseSettings, serializeSettings } from "../../src/state/urlState.ts";

test("round-trips non-default settings", () => {
  const s: Settings = {
    ...DEFAULT_SETTINGS,
    aspectAuto: false,
    rampPreset: "custom",
    font: "courier",
    fontSize: 16,
    options: {
      ...DEFAULT_OPTIONS,
      mode: "braille",
      cols: 80,
      cellAspect: 0.6,
      ramp: " .+ #",
      invert: true,
      brightness: -0.2,
      dither: "atkinson",
      colorMode: "fg+bg",
      colorDepth: 256,
      blockSet: "sextant",
    },
  };
  const qs = serializeSettings(s);
  expect(qs.startsWith("?m=braille&c=80")).toBe(true);
  expect(parseSettings(qs)).toEqual(s);
});

test("defaults serialize to an empty string", () => {
  expect(serializeSettings(DEFAULT_SETTINGS)).toBe("");
});

test("garbage falls back to defaults", () => {
  expect(parseSettings("?m=nope&c=abc&zz=1")).toEqual(DEFAULT_SETTINGS);
});

test("col=fg%2Bbg decodes", () => {
  expect(parseSettings("?col=fg%2Bbg").options.colorMode).toBe("fg+bg");
});

test("a sets manual aspect", () => {
  const s = parseSettings("?a=0.6");
  expect([s.aspectAuto, s.options.cellAspect]).toEqual([false, 0.6]);
});

test("aa=1 keeps aspect auto", () => {
  expect(parseSettings("?a=0.6&aa=1").aspectAuto).toBe(true);
});

test("out-of-range columns fall back", () => {
  expect(parseSettings("?c=99999").options.cols).toBe(DEFAULT_OPTIONS.cols);
});

test("ramp over 256 chars is ignored", () => {
  expect(parseSettings(`?r=${"x".repeat(257)}`).options.ramp).toBe(DEFAULT_OPTIONS.ramp);
});

test("rc preset overrides r", () => {
  const s = parseSettings("?r=abc&rc=blocks");
  expect([s.rampPreset, s.options.ramp]).toEqual(["blocks", " ░▒▓█"]);
});
