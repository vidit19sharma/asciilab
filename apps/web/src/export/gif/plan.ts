import type { Grid } from "./animations.ts";

/** 8 cs per frame: GIF delays are centiseconds, so "12 fps" plays at 12.5 fps. */
export const GIF_DELAY_CS = 8;
export const GIF_MAX_SIDE = 1600;

export interface GifPlan {
  readonly cellW: number;
  readonly cellH: number;
  readonly fontPx: number;
  readonly width: number;
  readonly height: number;
}

/** Integer cells (floor keeps both sides ≤ the cap); the scale shrinks until both sides fit. */
export function planGif(
  grid: Grid,
  metrics: { readonly cellW: number; readonly cellH: number },
  opts: { readonly fontSize: number; readonly scale: 1 | 2 },
): GifPlan {
  const k = Math.min(
    opts.scale,
    GIF_MAX_SIDE / (grid.cols * metrics.cellW),
    GIF_MAX_SIDE / (grid.rows * metrics.cellH),
  );
  const cellW = Math.max(2, Math.floor(metrics.cellW * k + 1e-6));
  const cellH = Math.max(3, Math.floor(metrics.cellH * k + 1e-6));
  return {
    cellW,
    cellH,
    fontPx: opts.fontSize * k,
    width: grid.cols * cellW,
    height: grid.rows * cellH,
  };
}
