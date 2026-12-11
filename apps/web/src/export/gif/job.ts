import { type CellBuffer, createCellBuffer } from "@asciilab/engine";
import { currentTheme } from "../../app/theme.ts";
import { FONT_STACKS, getMeasureCtx, measureCell } from "../../lib/measureFont.ts";
import {
  type AppState,
  activeCells,
  activeColorMode,
  effectiveOptions,
} from "../../state/store.ts";
import { ANIMATIONS, type AnimationId } from "./animations.ts";
import { buildAtlas } from "./atlas.ts";
import { inksFor } from "./palette.ts";
import { planGif } from "./plan.ts";
import type { GifJob } from "./run.ts";

export interface GifChoice {
  readonly animation: AnimationId;
  readonly scale: 1 | 2;
  /** Shimmer's seed renders; the current cells are used otherwise (or if they are missing). */
  readonly variants: readonly CellBuffer[] | null;
}

export const gifFileName = (id: AnimationId): string => `asciilab-${id}.gif`;

/** Everything the worker needs, from the store's current result; null without cells or canvas,
 * or when the grid is too large for a GIF. */
export function buildGifJob(s: AppState, choice: GifChoice): GifJob | null {
  const cells = activeCells(s);
  const ctx = getMeasureCtx();
  if (cells === null || ctx === null) return null;
  const fontFamily = FONT_STACKS[s.settings.font];
  const { fontSize } = s.settings;
  const m = measureCell(ctx, fontFamily, fontSize);
  const grid = { cols: cells.cols, rows: cells.rows };
  const planned = planGif(grid, { cellW: m.w, cellH: m.h }, { fontSize, scale: choice.scale });
  if (!planned.ok) return null;
  const { ok: _, ...plan } = planned;
  const variants =
    ANIMATIONS[choice.animation].variants > 1 && choice.variants !== null
      ? choice.variants
      : [cells];
  const glyphs = new Set<number>();
  for (const v of variants) for (const g of v.glyphs) glyphs.add(g);
  return {
    animation: choice.animation,
    colorMode: activeColorMode(s),
    grid,
    plan,
    variants,
    atlas: buildAtlas(glyphs, plan, fontFamily),
    inks: inksFor(effectiveOptions(s).background, currentTheme()),
  };
}

/** Nearest-cell downsample to ≤ `maxCols` columns (aspect kept) for the chooser's previews. */
export function sampleCells(c: CellBuffer, maxCols: number): CellBuffer {
  if (c.cols <= maxCols) return c;
  const rows = Math.max(1, Math.round((c.rows * maxCols) / c.cols));
  const out = createCellBuffer(maxCols, rows);
  for (let r = 0; r < rows; r++)
    for (let col = 0; col < maxCols; col++) {
      const src = Math.floor((r * c.rows) / rows) * c.cols + Math.floor((col * c.cols) / maxCols);
      const dst = r * maxCols + col;
      out.glyphs[dst] = c.glyphs[src] ?? 0x20;
      out.fg.set(c.fg.subarray(src * 3, src * 3 + 3), dst * 3);
      out.bg.set(c.bg.subarray(src * 3, src * 3 + 3), dst * 3);
      out.flags[dst] = c.flags[src] ?? 0;
    }
  return out;
}
