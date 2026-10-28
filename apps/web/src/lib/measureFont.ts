import type { FontChoice } from "../state/store.ts";

export interface CellMetrics {
  w: number;
  h: number;
  aspect: number;
}

export const FONT_STACKS: Readonly<Record<FontChoice, string>> = {
  jetbrains: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace',
  system: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  courier: '"Courier New", Courier, monospace',
};

export const LINE_HEIGHT = 1.2;

export interface MeasureCtx {
  font: string;
  measureText(s: string): { width: number };
}

export interface DrawCtx extends MeasureCtx {
  canvas: { width: number; height: number };
  fillStyle: unknown;
  textBaseline: string;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillText(s: string, x: number, y: number): void;
  getImageData(x: number, y: number, w: number, h: number): { data: ArrayLike<number> };
}

export function measureCell(ctx: MeasureCtx, family: string, px: number): CellMetrics {
  ctx.font = `${px}px ${family}`;
  const w = ctx.measureText("M".repeat(100)).width / 100;
  const h = px * LINE_HEIGHT;
  return { w, h, aspect: w / h };
}

/** Columns of `cellWidth`-px cells that fit in `paneWidth` px, clamped to the engine's 8–400. */
export function fitColumns(paneWidth: number, cellWidth: number): number {
  return Math.min(400, Math.max(8, Math.floor(paneWidth / cellWidth)));
}

/**
 * Largest px size ≤ `max` (and ≥ 12) at which art `emsWide` ems wide fits `avail` px:
 * `emsWide` = columns × cell-width ratio (cell width / font size).
 */
export function fitFontSize(avail: number, emsWide: number, max: number): number {
  return Math.min(max, Math.max(12, Math.floor(avail / emsWide)));
}

/** Ink fraction (alpha > 127) of each glyph drawn in a px × 1.2px cell, keyed by code point. */
export function measureCoverage(
  ctx: DrawCtx,
  glyphs: string,
  family: string,
  px = 32,
): Record<number, number> {
  const w = Math.max(1, Math.ceil(px));
  const h = Math.max(1, Math.ceil(px * LINE_HEIGHT));
  ctx.canvas.width = w;
  ctx.canvas.height = h;
  ctx.font = `${px}px ${family}`;
  ctx.fillStyle = "#000";
  ctx.textBaseline = "top";
  const out: Record<number, number> = {};
  for (const g of glyphs) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillText(g, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);
    let ink = 0;
    for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 127) ink++;
    out[g.codePointAt(0) ?? 0] = ink / (w * h);
  }
  return out;
}

export function getMeasureCtx(): DrawCtx | null {
  if (typeof OffscreenCanvas === "undefined") return null;
  return new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
}
