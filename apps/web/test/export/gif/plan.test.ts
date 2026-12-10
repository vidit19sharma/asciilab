import { expect, test } from "vitest";
import { GIF_MAX_SIDE, planGif } from "../../../src/export/gif/plan.ts";

const M = { cellW: 7.2, cellH: 14.4 };

test("1× and 2× use integer cells", () => {
  expect(planGif({ cols: 120, rows: 60 }, M, { fontSize: 12, scale: 1 })).toEqual({
    cellW: 7,
    cellH: 14,
    fontPx: 12,
    width: 840,
    height: 840,
  });
  expect(planGif({ cols: 100, rows: 50 }, M, { fontSize: 12, scale: 2 })).toMatchObject({
    cellW: 14,
    cellH: 28,
    width: 1400,
    height: 1400,
  });
});

test("a plan over the cap shrinks until both sides fit", () => {
  const p = planGif({ cols: 120, rows: 60 }, M, { fontSize: 12, scale: 2 });
  expect(p.width).toBeLessThanOrEqual(GIF_MAX_SIDE);
  expect(p.height).toBeLessThanOrEqual(GIF_MAX_SIDE);
  expect(p.cellW).toBeGreaterThanOrEqual(7);
});
