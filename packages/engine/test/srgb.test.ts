import { expect, test } from "vitest";
import { linearToSrgb, SRGB_TO_LINEAR } from "../src/index.ts";

test("LUT endpoints and length", () => {
  expect(SRGB_TO_LINEAR).toHaveLength(256);
  expect(SRGB_TO_LINEAR[0]).toBe(0);
  expect(SRGB_TO_LINEAR[255]).toBe(1);
});

test("LUT is strictly increasing", () => {
  for (let i = 1; i < 256; i++) {
    expect(SRGB_TO_LINEAR[i]).toBeGreaterThan(SRGB_TO_LINEAR[i - 1] ?? 1);
  }
});

test("LUT mid value matches the sRGB EOTF", () => {
  expect(SRGB_TO_LINEAR[128]).toBeCloseTo(0.2158605, 6);
});

test("linearToSrgb inverts the LUT for every byte", () => {
  for (let i = 0; i < 256; i++) {
    expect(linearToSrgb(SRGB_TO_LINEAR[i] ?? Number.NaN)).toBe(i);
  }
});

test("linearToSrgb clamps out-of-range input", () => {
  expect(linearToSrgb(-1)).toBe(0);
  expect(linearToSrgb(2)).toBe(255);
});
