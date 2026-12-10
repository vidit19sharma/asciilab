import { fitColumns, getMeasureCtx, measureCell } from "./measureFont.ts";

/** Preview px bounds at Fit: below 4 px the art is noise (the stage scrolls instead), above 32 a few cols balloon. */
export const FIT_MIN = 4;
export const FIT_MAX = 32;

export interface FitInput {
  /** Content box the plate's text may fill, in px. */
  availW: number;
  availH: number;
  cols: number;
  rows: number;
  /** Monospace advance / font size (≈ 0.6). */
  advance: number;
  /** Line height / font size (1.2). */
  lineHeight: number;
  min: number;
  max: number;
}

/** Largest px size (quarter-px steps, clamped to [min, max]) at which cols × rows fits the box. */
export function fitFontSize(f: FitInput): number {
  const byW = f.cols > 0 ? f.availW / (f.cols * f.advance) : f.max;
  const byH = f.rows > 0 ? f.availH / (f.rows * f.lineHeight) : f.max;
  const px = Math.floor(Math.min(byW, byH) * 4) / 4;
  return Math.min(f.max, Math.max(f.min, px));
}

/** Zoom presets in percent of the 100 % (export) size. */
export const ZOOM_STEPS: readonly number[] = [
  25, 33, 50, 67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400,
];

/** The preset strictly beyond `pct` in `dir`, clamped to the first/last preset. */
export function zoomStep(pct: number, dir: 1 | -1): number {
  const first = ZOOM_STEPS[0] ?? 25;
  const last = ZOOM_STEPS[ZOOM_STEPS.length - 1] ?? 400;
  if (dir === 1) return ZOOM_STEPS.find((s) => s > pct) ?? last;
  return ZOOM_STEPS.findLast((s) => s < pct) ?? first;
}

export interface StageBox {
  /** Room for the text inside the scroller and plate padding, px. */
  w: number;
  h: number;
  /** Monospace advance / font size of the preview font. */
  advance: number;
}

const pad = (el: Element, a: "Left" | "Top", b: "Right" | "Bottom"): number => {
  const cs = getComputedStyle(el);
  return (Number.parseFloat(cs[`padding${a}`]) || 0) + (Number.parseFloat(cs[`padding${b}`]) || 0);
};

/** The text box of `plate` inside `scroller`, and the measured advance of `family`. */
export function measureStage(scroller: HTMLElement, plate: HTMLElement, family: string): StageBox {
  const ctx = getMeasureCtx();
  // Every supported monospace face advances ~0.6em, so the fallback is the measured value too.
  const advance = ctx === null ? 0.6 : measureCell(ctx, family, 100).w / 100;
  return {
    w: scroller.clientWidth - pad(scroller, "Left", "Right") - pad(plate, "Left", "Right"),
    h: scroller.clientHeight - pad(scroller, "Top", "Bottom") - pad(plate, "Top", "Bottom"),
    advance,
  };
}

/** Room for a classic (non-overlay) vertical scrollbar in the output scroller. */
const SCROLLBAR_PX = 16;

/**
 * Default column count at which a square image (the demo) fits `box` at 100 % zoom on both axes:
 * its art is as tall as it is wide (rows × cell height = cols × cell width), so the smaller side
 * of the stage is the limit.
 */
export function defaultCols(box: StageBox, fontSize: number): number {
  return fitColumns(Math.min(box.w - SCROLLBAR_PX, box.h), box.advance * fontSize);
}
