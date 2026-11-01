import { expect, test } from "vitest";
import { heroProgress } from "../../../src/pages/home/progress.ts";

const INSET = 64;
const VIEW = 800;
const H = 1600; // span = 1600 - (800 - 64) = 864

test("0 when the track top reaches the inset, 1 when its bottom reaches the viewport bottom", () => {
  expect(heroProgress(INSET, H, VIEW, INSET)).toBe(0);
  expect(heroProgress(VIEW - H, H, VIEW, INSET)).toBe(1);
});

test("linear in between", () => {
  expect(heroProgress(INSET - 432, H, VIEW, INSET)).toBe(0.5);
});

test("clamps outside the range", () => {
  expect(heroProgress(300, H, VIEW, INSET)).toBe(0);
  expect(heroProgress(-5000, H, VIEW, INSET)).toBe(1);
});

test("a track no taller than the visible area is fully developed", () => {
  expect(heroProgress(100, VIEW - INSET, VIEW, INSET)).toBe(1);
  expect(heroProgress(100, 300, VIEW, INSET)).toBe(1);
});
