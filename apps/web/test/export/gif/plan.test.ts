import { expect, test } from "vitest";
import { GIF_MAX_SIDE, planGif } from "../../../src/export/gif/plan.ts";

const M = { cellW: 7.2, cellH: 14.4 };

test("1× and 2× use integer cells", () => {
  expect(planGif({ cols: 120, rows: 60 }, M, { fontSize: 12, scale: 1 })).toEqual({
    ok: true,
    cellW: 7,
    cellH: 14,
    fontPx: 12,
    width: 840,
    height: 840,
  });
  expect(planGif({ cols: 100, rows: 50 }, M, { fontSize: 12, scale: 2 })).toMatchObject({
    ok: true,
    cellW: 14,
    cellH: 28,
    width: 1400,
    height: 1400,
  });
});

test("a plan over the cap shrinks until both sides fit", () => {
  const p = planGif({ cols: 120, rows: 60 }, M, { fontSize: 12, scale: 2 });
  if (!p.ok) throw new Error("rejected");
  expect(p.width).toBeLessThanOrEqual(GIF_MAX_SIDE);
  expect(p.height).toBeLessThanOrEqual(GIF_MAX_SIDE);
  expect(p.cellW).toBeGreaterThanOrEqual(7);
});

test("a grid whose smallest cells overflow the cap is rejected at 1× and 2×", () => {
  for (const scale of [1, 2] as const)
    expect(planGif({ cols: 320, rows: 640 }, M, { fontSize: 12, scale })).toEqual({
      ok: false,
      reason: "size",
    });
  expect(planGif({ cols: 801, rows: 10 }, M, { fontSize: 12, scale: 1 })).toMatchObject({
    ok: false,
  });
});

test("a 200×200 grid at 2× fits inside the cap", () => {
  expect(planGif({ cols: 200, rows: 200 }, M, { fontSize: 12, scale: 2 })).toMatchObject({
    ok: true,
    width: 800,
    height: 1600,
  });
});
