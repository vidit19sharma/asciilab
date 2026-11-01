import { DEFAULT_OPTIONS } from "@asciilab/engine";
import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "../../src/state/store.ts";
import { isSimple, parseSettings, serializeSettings } from "../../src/state/urlState.ts";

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

test("aa is not a URL key", () => {
  expect(parseSettings("?a=0.6&aa=1").aspectAuto).toBe(false);
});

test("a below 0.3 is ignored and aspect stays auto", () => {
  const s = parseSettings("?a=0.2");
  expect([s.aspectAuto, s.options.cellAspect]).toEqual([true, DEFAULT_SETTINGS.options.cellAspect]);
});

test("a at 0.8 is accepted as manual aspect", () => {
  const s = parseSettings("?a=0.8");
  expect([s.aspectAuto, s.options.cellAspect]).toEqual([false, 0.8]);
});

test("a above 0.8 is ignored", () => {
  expect(parseSettings("?a=0.81").aspectAuto).toBe(true);
});

test("out-of-range columns fall back", () => {
  expect(parseSettings("?c=99999").options.cols).toBe(DEFAULT_OPTIONS.cols);
});

test("c outside the web cap 8..400 falls back to the default", () => {
  expect(parseSettings("?c=401").options.cols).toBe(120);
  expect(parseSettings("?c=7").options.cols).toBe(120);
});

test("c at the web cap bounds is accepted", () => {
  expect(parseSettings("?c=400").options.cols).toBe(400);
  expect(parseSettings("?c=8").options.cols).toBe(8);
});

test("r with fewer than 2 unique code points is ignored", () => {
  expect(parseSettings("?r=aa").options.ramp).toBe(DEFAULT_OPTIONS.ramp);
});

test("ramp over 256 chars is ignored", () => {
  expect(parseSettings(`?r=${"x".repeat(257)}`).options.ramp).toBe(DEFAULT_OPTIONS.ramp);
});

test("rc preset overrides r", () => {
  const s = parseSettings("?r=abc&rc=blocks");
  expect([s.rampPreset, s.options.ramp]).toEqual(["blocks", " ░▒▓█"]);
});

const COLS = DEFAULT_OPTIONS.cols;
const simple = (qs: string): boolean => isSimple(parseSettings(qs), COLS);

test("isSimple: defaults and Simple-expressible links", () => {
  expect(isSimple(DEFAULT_SETTINGS, COLS)).toBe(true);
  expect(simple("?m=braille&d=atkinson&c=90&i=1")).toBe(true);
  expect(simple("?m=blocks&col=fg%2Bbg&bs=half")).toBe(true);
  expect(simple("?b=0")).toBe(true); // default value: not serialised
});

test("isSimple: Pro-only values or a style that is no preset", () => {
  for (const qs of ["?b=0.3", "?r=ab", "?m=edge&rc=long70", "?bg=light", "?fs=14"]) {
    expect(simple(qs), qs).toBe(false);
  }
});

test("?demo is not a setting: parse ignores it and serialize drops it", () => {
  expect(parseSettings("?demo=2")).toEqual(DEFAULT_SETTINGS);
  expect(serializeSettings(parseSettings("?demo=2&m=braille"))).toBe("?m=braille");
});
