import { meanColor, setCellColor } from "../color.ts";
import { quantize } from "../dither.ts";
import type { RenderContext } from "../render.ts";

/** Ramp glyph per cell from a tone field; flip mirrors the index after quantization. */
export function rampGlyphs(ctx: RenderContext, values: Float32Array): void {
  const { opts, ramp, flip, cols, rows } = ctx;
  const last = ramp.length - 1;
  const idx = quantize(
    values,
    cols,
    rows,
    ramp.length,
    opts.dither,
    opts.ditherStrength,
    opts.seed,
  );
  for (let i = 0; i < idx.length; i++) {
    ctx.cells.glyphs[i] = ramp[flip ? last - idx[i]! : idx[i]!]!;
  }
}

/** fg = mean linear colour of each cell's sx*sy subcells (any grid), bg = background. */
export function cellMeanColors(ctx: RenderContext): void {
  if (ctx.opts.colorMode === "none") return;
  const mean = new Float32Array(3);
  for (let cy = 0; cy < ctx.rows; cy++) {
    for (let cx = 0; cx < ctx.cols; cx++) {
      meanColor(ctx.field, ctx.grid, ctx.cols, cx, cy, mean);
      setCellColor(ctx.cells, cy * ctx.cols + cx, mean, null, ctx.opts.background);
    }
  }
}

export function renderTone(ctx: RenderContext): void {
  rampGlyphs(ctx, ctx.tone);
  cellMeanColors(ctx);
}
