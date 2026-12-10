import { expect, test } from "vitest";
import { defaultCols, FIT_MAX, FIT_MIN, fitFontSize, zoomStep } from "../../src/lib/fit.ts";

const box = { advance: 0.6, lineHeight: 1.2, min: FIT_MIN, max: FIT_MAX };

test("fitFontSize: width-bound art takes the width ratio", () => {
  // 100 cols × 0.6 em = 60 em in 600 px → 10 px; 10 rows × 1.2 em in 600 px would allow 50.
  expect(fitFontSize({ ...box, availW: 600, availH: 600, cols: 100, rows: 10 })).toBe(10);
});

test("fitFontSize: height-bound art (portrait) takes the height ratio", () => {
  // 40 cols allow 25 px by width; 100 rows × 1.2 em in 600 px → 5 px.
  expect(fitFontSize({ ...box, availW: 600, availH: 600, cols: 40, rows: 100 })).toBe(5);
});

test("fitFontSize: clamps to [min, max]", () => {
  expect(fitFontSize({ ...box, availW: 2000, availH: 2000, cols: 8, rows: 4 })).toBe(FIT_MAX);
  expect(fitFontSize({ ...box, availW: 310, availH: 400, cols: 400, rows: 200 })).toBe(FIT_MIN);
});

test("fitFontSize: rounds down to a quarter pixel so the art never exceeds the box", () => {
  const px = fitFontSize({ ...box, availW: 310, availH: 900, cols: 96, rows: 10 });
  expect(px * 96 * 0.6).toBeLessThanOrEqual(310);
  expect(px * 4).toBe(Math.floor(px * 4));
});

test("fitFontSize: empty art gets the max size", () => {
  expect(fitFontSize({ ...box, availW: 600, availH: 600, cols: 0, rows: 0 })).toBe(FIT_MAX);
});

test("zoomStep: moves to the next preset strictly beyond the current percentage", () => {
  expect(zoomStep(100, 1)).toBe(110);
  expect(zoomStep(100, -1)).toBe(90);
  // From a fitted 83 %, + goes to 90 and − to 75.
  expect(zoomStep(83, 1)).toBe(90);
  expect(zoomStep(83, -1)).toBe(75);
});

test("zoomStep: stays inside 25–400 %", () => {
  expect(zoomStep(400, 1)).toBe(400);
  expect(zoomStep(25, -1)).toBe(25);
  expect(zoomStep(10, -1)).toBe(25);
  expect(zoomStep(900, 1)).toBe(400);
});

test("defaultCols: a short wide stage is limited by its height (square art fits both axes)", () => {
  // 1000 px wide, 500 px tall, 12 px × 0.6 = 7.2 px cells: width alone would give 136 cols.
  expect(defaultCols({ w: 1016, h: 500, advance: 0.6 }, 12)).toBe(69);
});

test("defaultCols: a narrow tall stage is limited by its width, minus scrollbar room", () => {
  expect(defaultCols({ w: 376, h: 800, advance: 0.6 }, 12)).toBe(50);
});
