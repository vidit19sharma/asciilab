import { describe, expect, test } from "vitest";
import {
  DEFAULT_GLYPH_SET,
  DEFAULT_OPTIONS,
  RAMP_STANDARD,
  type RenderOptions,
  resolveOptions,
} from "../src/index.ts";

const ASCII_PRINTABLE = Array.from({ length: 95 }, (_, i) => String.fromCodePoint(32 + i)).join("");
const BLOCKS = "▀▄█▌▐░▒▓";
const BOX = "─│┌┐└┘├┤┬┴┼╱╲╳";

/** Simulates a plain-JS caller: sets a key the type system would reject. */
function untypedPartial(field: string, value: unknown): Partial<RenderOptions> {
  const partial: Partial<RenderOptions> = {};
  Reflect.set(partial, field, value);
  return partial;
}

describe("DEFAULT_OPTIONS", () => {
  test("is frozen with exactly the documented values", () => {
    expect(Object.isFrozen(DEFAULT_OPTIONS)).toBe(true);
    expect(DEFAULT_OPTIONS).toEqual({
      mode: "tone",
      cols: 120,
      cellAspect: 0.5,
      ramp: " .:-=+*#%@",
      invert: false,
      brightness: 0,
      contrast: 0,
      gamma: 1,
      luma: "rec709",
      dither: "none",
      ditherStrength: 1,
      colorMode: "none",
      colorDepth: "truecolor",
      background: "dark",
      blockSet: "quadrant",
      edgeThreshold: 0.25,
      edgeBlend: 0.6,
      glyphSet: ASCII_PRINTABLE + BLOCKS + BOX,
      workFactor: 0.5,
      seed: 0,
    });
    expect(Object.keys(DEFAULT_OPTIONS)).toHaveLength(20);
    expect(DEFAULT_OPTIONS.ramp).toBe(RAMP_STANDARD);
  });
});

describe("DEFAULT_GLYPH_SET", () => {
  const cps = Array.from(DEFAULT_GLYPH_SET);
  test("is ASCII printable, then blocks, then box drawing", () => {
    expect(DEFAULT_GLYPH_SET.startsWith(" !")).toBe(true);
    expect(DEFAULT_GLYPH_SET.endsWith("╳")).toBe(true);
    expect(cps).toHaveLength(95 + Array.from(BLOCKS).length + Array.from(BOX).length);
  });
  test("has no duplicate code points", () => {
    expect(new Set(cps).size).toBe(cps.length);
  });
});

describe("resolveOptions", () => {
  test("undefined input yields defaults", () => {
    expect(resolveOptions(undefined)).toEqual(DEFAULT_OPTIONS);
  });
  test("undefined values do not override defaults", () => {
    expect(resolveOptions(untypedPartial("cols", undefined))).toEqual(DEFAULT_OPTIONS);
  });
  test("present values override defaults", () => {
    expect(resolveOptions({ cols: 40, mode: "braille" })).toEqual({
      ...DEFAULT_OPTIONS,
      cols: 40,
      mode: "braille",
    });
  });
  test("ramp is counted by code points (two astral chars accepted)", () => {
    expect(resolveOptions({ ramp: "𝕒𝕓" }).ramp).toBe("𝕒𝕓");
  });
  test("returns a fresh object, not the frozen defaults", () => {
    expect(Object.isFrozen(resolveOptions(undefined))).toBe(false);
  });

  const invalid: ReadonlyArray<readonly [keyof RenderOptions, unknown]> = [
    ["mode", "nope"],
    ["cols", 0],
    ["cols", 1.5],
    ["cols", 10001],
    ["cellAspect", 0],
    ["cellAspect", 2.5],
    ["ramp", "x"],
    ["ramp", "𝕒"],
    ["invert", 1],
    ["brightness", 2],
    ["contrast", -1.5],
    ["gamma", 0.1],
    ["gamma", Number.POSITIVE_INFINITY],
    ["luma", "rec2020"],
    ["dither", "bayer16"],
    ["ditherStrength", 1.1],
    ["colorMode", "bg"],
    ["colorDepth", 8],
    ["background", "grey"],
    ["blockSet", "full"],
    ["edgeThreshold", Number.NaN],
    ["edgeBlend", -0.1],
    ["glyphSet", ""],
    ["workFactor", 2],
    ["seed", 0.5],
    ["seed", 2 ** 60],
    ["cols", null],
    ["mode", null],
    ["invert", null],
    ["ramp", null],
    ["cellAspect", 0.0999],
    ["cellAspect", 2.0001],
    ["gamma", 0.1999],
    ["gamma", 5.0001],
  ];
  const inclusiveBounds: ReadonlyArray<readonly [keyof RenderOptions, number]> = [
    ["cols", 1],
    ["cols", 10000],
    ["cellAspect", 0.1],
    ["cellAspect", 2],
    ["brightness", -1],
    ["brightness", 1],
    ["contrast", -1],
    ["contrast", 1],
    ["gamma", 0.2],
    ["gamma", 5],
    ["ditherStrength", 0],
    ["ditherStrength", 1],
    ["edgeThreshold", 0],
    ["edgeThreshold", 1],
    ["edgeBlend", 0],
    ["edgeBlend", 1],
    ["workFactor", 0],
    ["workFactor", 1],
    ["seed", Number.MIN_SAFE_INTEGER],
    ["seed", Number.MAX_SAFE_INTEGER],
  ];
  test.each(inclusiveBounds)("accepts inclusive bound %s = %s", (field, value) => {
    expect(resolveOptions(untypedPartial(field, value))[field]).toBe(value);
  });

  test.each(invalid)("rejects %s = %s with a RangeError naming the field", (field, value) => {
    const partial = untypedPartial(field, value);
    let caught: unknown;
    try {
      resolveOptions(partial);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(RangeError);
    expect(caught instanceof RangeError && caught.message.startsWith(`${field} `)).toBe(true);
  });
});
