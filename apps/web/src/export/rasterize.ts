import {
  type Background,
  CELL_FLAG_TRANSPARENT,
  type CellBuffer,
  type ColorMode,
} from "@asciilab/engine";
import type { ResolvedTheme } from "../app/theme.ts";
import { measureCell } from "../lib/measureFont.ts";
import { previewColors } from "./html.ts";

export type PngScale = 1 | 2 | 4;

export interface RasterPlan {
  width: number;
  height: number;
  scale: PngScale;
  cellW: number;
  cellH: number;
  clamped: boolean;
  /** Even scale 1 exceeds the canvas limits: the browser cannot encode it. */
  tooLarge: boolean;
}

export type PngDecision =
  | { kind: "ok" }
  | { kind: "clamped"; scale: PngScale }
  | { kind: "tooLarge" };

export function decidePngExport(plan: RasterPlan): PngDecision {
  if (plan.tooLarge) return { kind: "tooLarge" };
  return plan.clamped ? { kind: "clamped", scale: plan.scale } : { kind: "ok" };
}

/** Browser canvas limits (Chromium/WebKit lowest common denominator). */
const MAX_SIDE = 16_384;
const MAX_AREA = 16_700_000;
const SMALLER: Record<PngScale, PngScale | null> = { 4: 2, 2: 1, 1: null };

/** `ceil` that ignores float noise (`120 * 28.8` is 3456.0000000000005). */
const px = (n: number): number => Math.ceil(n - 1e-6);

export function planRaster(
  cols: number,
  rows: number,
  metrics: { cellW: number; cellH: number },
  scale: PngScale,
): RasterPlan {
  let s = scale;
  for (;;) {
    const cellW = metrics.cellW * s;
    const cellH = metrics.cellH * s;
    // Integer multiples of the 1× size, so an N× export is exactly N times as wide.
    const width = px(cols * metrics.cellW) * s;
    const height = px(rows * metrics.cellH) * s;
    const fits = width <= MAX_SIDE && height <= MAX_SIDE && width * height <= MAX_AREA;
    const next = SMALLER[s];
    if (fits || next === null)
      return {
        width,
        height,
        scale: s,
        cellW,
        cellH,
        clamped: !fits || s !== scale,
        tooLarge: !fits,
      };
    s = next;
  }
}

export interface RasterOptions {
  fontFamily: string;
  fontSize: number;
  scale: PngScale;
  background: Background;
  transparent: boolean;
  colorMode: ColorMode;
  /** UI theme: picks the ink for a transparent render (default light = dark ink). */
  theme?: ResolvedTheme;
  measure?: typeof measureCell;
}

export interface RasterResult {
  blob: Blob;
  plan: RasterPlan;
}

const rgb = (a: Uint8Array, i: number): string =>
  `rgb(${a[i * 3] ?? 0},${a[i * 3 + 1] ?? 0},${a[i * 3 + 2] ?? 0})`;

export async function rasterizePng(cells: CellBuffer, opts: RasterOptions): Promise<RasterResult> {
  const measure = opts.measure ?? measureCell;
  const probe = new OffscreenCanvas(1, 1).getContext("2d");
  if (probe === null) throw new Error("2D canvas unavailable");
  const m = measure(probe, opts.fontFamily, opts.fontSize);
  const plan = planRaster(cells.cols, cells.rows, { cellW: m.w, cellH: m.h }, opts.scale);
  if (plan.tooLarge) throw new Error(`PNG ${plan.width}×${plan.height} exceeds canvas limits`);
  const canvas = new OffscreenCanvas(plan.width, plan.height);
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("2D canvas unavailable");

  const colors = previewColors(opts.background, opts.theme);
  const page = opts.transparent ? null : colors.page;
  if (page !== null) {
    ctx.fillStyle = page;
    ctx.fillRect(0, 0, plan.width, plan.height);
  }
  const { cols, rows, glyphs, fg, bg, flags } = cells;
  const { cellW, cellH } = plan;
  const opaque = (i: number): boolean => ((flags[i] ?? 0) & CELL_FLAG_TRANSPARENT) === 0;

  if (opts.colorMode === "fg+bg") {
    for (let r = 0; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        const i = r * cols + c;
        if (!opaque(i)) {
          c++;
          continue;
        }
        const color = rgb(bg, i);
        let end = c + 1;
        while (end < cols && opaque(r * cols + end) && rgb(bg, r * cols + end) === color) end++;
        ctx.fillStyle = color;
        // Snap edges to whole pixels so adjacent runs leave no hairline seams.
        const x0 = Math.round(c * cellW);
        const y0 = Math.round(r * cellH);
        ctx.fillRect(x0, y0, Math.round(end * cellW) - x0, Math.round((r + 1) * cellH) - y0);
        c = end;
      }
    }
  }

  ctx.font = `${opts.fontSize * plan.scale}px ${opts.fontFamily}`;
  ctx.textBaseline = "top";
  const plain = colors.text;
  const colorOf = (i: number): string => (opts.colorMode === "none" ? plain : rgb(fg, i));
  const isSpace = (i: number): boolean => glyphs[i] === 0x20;
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      const i = r * cols + c;
      if (isSpace(i)) {
        c++;
        continue;
      }
      const color = colorOf(i);
      let text = String.fromCodePoint(glyphs[i] ?? 0x20);
      let end = c + 1;
      while (end < cols && !isSpace(r * cols + end) && colorOf(r * cols + end) === color) {
        text += String.fromCodePoint(glyphs[r * cols + end] ?? 0x20);
        end++;
      }
      ctx.fillStyle = color;
      ctx.fillText(text, c * cellW, r * cellH, (end - c) * cellW);
      c = end;
    }
  }
  return { blob: await canvas.convertToBlob({ type: "image/png" }), plan };
}
