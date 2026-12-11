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

/** The smallest legible cell; a grid that overflows the cap even at this size is rejected. */
export const MIN_CELL = { cellW: 2, cellH: 3 } as const;

export type GifPlanResult =
  | ({ readonly ok: true } & GifPlan)
  | { readonly ok: false; readonly reason: "size" };

/** Integer cells (floor keeps both sides ≤ the cap); the scale shrinks until both sides fit. */
export function planGif(
  grid: Grid,
  metrics: { readonly cellW: number; readonly cellH: number },
  opts: { readonly fontSize: number; readonly scale: 1 | 2 },
): GifPlanResult {
  const k = Math.min(
    opts.scale,
    GIF_MAX_SIDE / (grid.cols * metrics.cellW),
    GIF_MAX_SIDE / (grid.rows * metrics.cellH),
  );
  const cellW = Math.max(MIN_CELL.cellW, Math.floor(metrics.cellW * k + 1e-6));
  const cellH = Math.max(MIN_CELL.cellH, Math.floor(metrics.cellH * k + 1e-6));
  const width = grid.cols * cellW;
  const height = grid.rows * cellH;
  // The minimum cells can push a long side back over the cap: reject rather than overflow.
  if (width > GIF_MAX_SIDE || height > GIF_MAX_SIDE) return { ok: false, reason: "size" };
  return {
    ok: true,
    cellW,
    cellH,
    fontPx: opts.fontSize * k,
    width,
    height,
  };
}

/** Fits at all: the plan at the smallest cells (the size is independent of font metrics there). */
export const gifGridFits = (grid: Grid): boolean =>
  planGif(grid, MIN_CELL, { fontSize: 1, scale: 1 }).ok;
