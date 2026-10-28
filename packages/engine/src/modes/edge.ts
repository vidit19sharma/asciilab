import type { RenderContext } from "../render.ts";
import { cellMeanColors, rampGlyphs } from "./tone.ts";

const PIPE = 124;
const SLASH = 47;
const BACKSLASH = 92;
const UNDERSCORE = 95;
const DASH = 45;

/** 3×3 Sobel, y increasing downward, borders replicated. */
export function sobel(
  tone: Float32Array,
  cols: number,
  rows: number,
  gx: Float32Array,
  gy: Float32Array,
): void {
  const at = (x: number, y: number): number =>
    tone[Math.min(rows - 1, Math.max(0, y)) * cols + Math.min(cols - 1, Math.max(0, x))]!;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);
      gx[y * cols + x] = tr + 2 * r + br - tl - 2 * l - bl;
      gy[y * cols + x] = bl + 2 * b + br - tl - 2 * t - tr;
    }
  }
}

/**
 * Sobel line art over a tone underlay faded by edgeBlend toward paper: pre-flip tone 0,
 * or 1 under flip (light background / invert). edgeBlend 0 = pure line art, 1 = tone mode.
 */
export function renderEdge(ctx: RenderContext): void {
  const { opts, cols, rows, tone, flip } = ctx;
  const n = cols * rows;
  // ponytail: per-call scratch; cache by dims if profiling shows churn
  const gx = new Float32Array(n);
  const gy = new Float32Array(n);
  const blended = new Float32Array(n);
  sobel(tone, cols, rows, gx, gy);
  for (let i = 0; i < n; i++) {
    blended[i] = flip ? 1 - (1 - tone[i]!) * opts.edgeBlend : tone[i]! * opts.edgeBlend;
  }
  rampGlyphs(ctx, blended);
  const glyphs = ctx.cells.glyphs;
  for (let i = 0; i < n; i++) {
    const x = gx[i]!;
    const y = gy[i]!;
    if (Math.sqrt(x * x + y * y) / 4 < opts.edgeThreshold) continue;
    const s = y < 0 ? -1 : 1;
    const theta = (Math.atan2(y * s, x * s) * 180) / Math.PI;
    if (theta < 22.5 || theta >= 157.5) glyphs[i] = PIPE;
    else if (theta < 67.5) glyphs[i] = SLASH;
    else if (theta < 112.5) glyphs[i] = y > 0 !== flip ? UNDERSCORE : DASH;
    else glyphs[i] = BACKSLASH;
  }
  cellMeanColors(ctx);
}
