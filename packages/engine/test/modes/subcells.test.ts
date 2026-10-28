import { describe, expect, test } from "vitest";
import {
  createCellBuffer,
  type Frame,
  popcount32,
  type RenderContext,
  type RenderOptions,
  resolveOptions,
  rowsFor,
  sampleFrame,
  subcellColors,
  subcellGrid,
  subcellMasks,
  toneField,
} from "../../src/index.ts";
import { frame, rgbAt } from "../helpers.ts";

function makeCtx(f: Frame, options: Partial<RenderOptions>): RenderContext {
  const opts = resolveOptions(options);
  const rows = rowsFor(f.width, f.height, opts.cols, opts.cellAspect);
  const grid = subcellGrid(opts.mode, opts.blockSet);
  const field = sampleFrame(f, opts.cols, rows, grid.sx, grid.sy, opts.background);
  return {
    opts,
    cols: opts.cols,
    rows,
    grid,
    field,
    tone: toneField(field, opts),
    flip: opts.invert !== (opts.background === "light"),
    ramp: [],
    cells: createCellBuffer(opts.cols, rows),
  };
}

const quad: Partial<RenderOptions> = {
  mode: "blocks",
  blockSet: "quadrant",
  cols: 1,
  cellAspect: 1,
  dither: "none",
};
const tlWhite = frame(4, 4, (x, y) => (x < 2 && y < 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
const gray = (v: number): [number, number, number, number] => [v, v, v, 255];

describe("popcount32", () => {
  test("counts bits", () => {
    expect(popcount32(0)).toBe(0);
    expect(popcount32(1)).toBe(1);
    expect(popcount32(0xffffffff)).toBe(32);
    expect(popcount32(0x80000000)).toBe(1);
  });
});

describe("subcellMasks", () => {
  test("absolute threshold: TL white → bit 0", () => {
    expect(Array.from(subcellMasks(makeCtx(tlWhite, quad), false))).toEqual([0b0001]);
  });

  test("flip XORs the full mask", () => {
    const ctx = makeCtx(tlWhite, { ...quad, invert: true });
    expect(Array.from(subcellMasks(ctx, false))).toEqual([0b1110]);
  });

  test("relative: on = above cell mean", () => {
    // linear tone values; gamma 1 tone is luminance of linear rgb — use explicit tone field.
    const ctx = makeCtx(tlWhite, quad);
    ctx.tone.set([0.2, 0.4, 0.6, 0.8]);
    expect(Array.from(subcellMasks(ctx, true))).toEqual([0b1100]);
  });

  test("relative: all equal → 0", () => {
    const ctx = makeCtx(
      frame(4, 4, () => gray(128)),
      quad,
    );
    expect(Array.from(subcellMasks(ctx, true))).toEqual([0]);
  });
});

describe("subcellColors", () => {
  const redBlue = frame(4, 4, (x) => (x < 2 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
  const leftOn = Uint32Array.of(0b0101);

  test("fg+bg: fg = mean of on, bg = mean of off", () => {
    const ctx = makeCtx(redBlue, { ...quad, colorMode: "fg+bg" });
    subcellColors(ctx, leftOn);
    const [r, g, b] = rgbAt(ctx.cells.fg, 0);
    expect(r).toBeGreaterThanOrEqual(254);
    expect(g! + b!).toBeLessThanOrEqual(2);
    const [r2, g2, b2] = rgbAt(ctx.cells.bg, 0);
    expect(b2).toBeGreaterThanOrEqual(254);
    expect(r2! + g2!).toBeLessThanOrEqual(2);
  });

  test("fg: bg = background colour", () => {
    const ctx = makeCtx(redBlue, { ...quad, colorMode: "fg", background: "light" });
    subcellColors(ctx, leftOn);
    expect(rgbAt(ctx.cells.fg, 0)[0]).toBeGreaterThanOrEqual(254);
    expect(rgbAt(ctx.cells.bg, 0)).toEqual([255, 255, 255]);
  });

  test("none: no-op", () => {
    const ctx = makeCtx(redBlue, { ...quad, colorMode: "none" });
    subcellColors(ctx, leftOn);
    expect(ctx.cells.fg.every((v) => v === 0)).toBe(true);
    expect(ctx.cells.bg.every((v) => v === 0)).toBe(true);
  });

  test("empty side falls back to cell mean", () => {
    const ctx = makeCtx(redBlue, { ...quad, colorMode: "fg+bg" });
    subcellColors(ctx, Uint32Array.of(0b1111));
    const mean = rgbAt(ctx.cells.fg, 0);
    expect(mean[0]).toBeGreaterThan(100);
    expect(mean[2]).toBeGreaterThan(100);
    expect(rgbAt(ctx.cells.bg, 0)).toEqual(mean);
  });

  test("empty ON side falls back to cell mean", () => {
    const ctx = makeCtx(redBlue, { ...quad, colorMode: "fg+bg" });
    subcellColors(ctx, Uint32Array.of(0));
    const mean = rgbAt(ctx.cells.bg, 0);
    expect(mean[0]).toBeGreaterThan(100);
    expect(mean[2]).toBeGreaterThan(100);
    expect(rgbAt(ctx.cells.fg, 0)).toEqual(mean);
  });
});
