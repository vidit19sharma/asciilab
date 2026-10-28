import { setCellColor } from "../color.ts";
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

/** 1×1 colour: fg = the cell's subcell (its mean), bg = background. */
export function cellMeanColors(ctx: RenderContext): void {
  if (ctx.opts.colorMode === "none") return;
  const rgb = ctx.field.rgb;
  for (let i = 0; i < ctx.cols * ctx.rows; i++) {
    setCellColor(ctx.cells, i, rgb.subarray(i * 3, i * 3 + 3), null, ctx.opts.background);
  }
}

export function renderTone(ctx: RenderContext): void {
  rampGlyphs(ctx, ctx.tone);
  cellMeanColors(ctx);
}
