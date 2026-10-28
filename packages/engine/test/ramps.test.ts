import { describe, expect, test } from "vitest";
import { calibrateRamp, RAMP_STANDARD, RAMPS } from "../src/index.ts";

const BOURKE = "$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,\"^`'. ";

describe("RAMPS", () => {
  test("is frozen and standard reuses RAMP_STANDARD", () => {
    expect(Object.isFrozen(RAMPS)).toBe(true);
    expect(RAMPS.standard).toBe(RAMP_STANDARD);
  });

  test("long70 is Bourke reversed, 70 distinct chars", () => {
    expect([...BOURKE]).toHaveLength(70);
    expect(RAMPS.long70).toBe([...BOURKE].reverse().join(""));
    expect(new Set(RAMPS.long70).size).toBe(70);
    expect(RAMPS.long70[0]).toBe(" ");
  });

  test("fixed presets", () => {
    expect(RAMPS.blocks).toBe(" ░▒▓█");
    expect(RAMPS.minimal).toBe(" .oO@");
    expect(RAMPS.binary).toBe(" #");
  });

  test.each(Object.entries(RAMPS))("%s has >= 2 distinct code points", (_, ramp) => {
    expect(new Set([...ramp]).size).toBeGreaterThanOrEqual(2);
  });
});

describe("calibrateRamp", () => {
  test.each<[string, Record<number, number>, string]>([
    [" @.", { 32: 0, 64: 1, 46: 0.1 }, " .@"],
    ["a b", { 97: 0.5, 32: 0 }, " a"],
    ["ba", { 97: 0.5, 98: 0.5 }, "ab"],
    ["xyz", { 120: 0.3 }, "xyz"],
    ["..@", { 46: 0.1, 64: 1 }, ".@"],
    ["😀 ", { 128512: 0.9, 32: 0 }, " 😀"],
    ["😀x", { 128512: 0.1, 120: 0.5 }, "😀x"],
  ])("calibrateRamp(%j) -> %j", (glyphs, coverage, expected) => {
    expect(calibrateRamp(glyphs, coverage)).toBe(expected);
  });
});
