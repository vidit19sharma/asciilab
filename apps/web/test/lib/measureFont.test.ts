import { expect, test } from "vitest";
import {
  type DrawCtx,
  fitColumns,
  fitFontSize,
  type MeasureCtx,
  measureCell,
  measureCoverage,
} from "../../src/lib/measureFont.ts";

function measureCtx(): MeasureCtx {
  const ctx = {
    font: "",
    measureText: (s: string) => ({ width: 0.6 * Number.parseFloat(ctx.font) * s.length }),
  };
  return ctx;
}

function drawCtx(alpha: number): DrawCtx {
  return {
    ...measureCtx(),
    canvas: { width: 0, height: 0 },
    fillStyle: "",
    textBaseline: "",
    clearRect: () => {},
    fillText: () => {},
    getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(alpha) }),
  };
}

test("measureCell: 0.6em advance at 1.2 line height is aspect 0.5", () => {
  const m = measureCell(measureCtx(), "monospace", 20);
  expect(m.w).toBeCloseTo(12);
  expect(m.h).toBeCloseTo(24);
  expect(m.aspect).toBeCloseTo(0.5);
});

test("measureCoverage: opaque ink is full coverage", () => {
  expect(measureCoverage(drawCtx(255), "A█", "monospace", 10)).toEqual({ 65: 1, 9608: 1 });
});

test("measureCoverage: transparent is zero coverage", () => {
  expect(measureCoverage(drawCtx(0), "A ", "monospace", 10)).toEqual({ 65: 0, 32: 0 });
});

test("measureCell: measures a run of 100 M glyphs", () => {
  const seen: string[] = [];
  const ctx: MeasureCtx = {
    font: "",
    measureText: (s: string) => {
      seen.push(s);
      return { width: 6 * s.length };
    },
  };
  measureCell(ctx, "monospace", 10);
  expect(seen).toEqual(["M".repeat(100)]);
});

test("fitColumns: whole cells that fit the pane", () => {
  expect(fitColumns(551, 7.2)).toBe(76);
});

test("fitColumns: clamps to the engine's 8–400 column range", () => {
  expect(fitColumns(20, 7.2)).toBe(8);
  expect(fitColumns(10_000, 7.2)).toBe(400);
});

test("fitFontSize: shrinks to fit, never above the current size nor below 12", () => {
  // 72 cols × 0.6 = 43.2 ems in 358 px → 8.28 → clamped up to 12.
  expect(fitFontSize(358, 43.2, 20)).toBe(12);
  // 30 cols × 0.6 = 18 ems in 358 px → 19.9 → 19.
  expect(fitFontSize(358, 18, 20)).toBe(19);
  // Fits at the current size already: unchanged.
  expect(fitFontSize(1000, 18, 20)).toBe(20);
});
