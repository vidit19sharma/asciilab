import {
  type Background,
  CELL_FLAG_TRANSPARENT,
  type CellBuffer,
  type ColorMode,
} from "../types.ts";
import { cellBg, cellFg, glyph, hexPacked } from "./color.ts";

export interface SvgOptions {
  fontFamily: string;
  fontSize: number;
  cellW: number;
  cellH: number;
  background: Background;
  colorMode?: ColorMode;
}

/** Baseline offset within a cell, as a fraction of cellH. */
const BASELINE = 0.8;

/** Up to 3 decimals, no trailing zeros. */
export function fmt(n: number): string {
  return String(Number(n.toFixed(3)));
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Length of the run starting at x within row y where key(i) stays equal. */
function runLength(cells: CellBuffer, y: number, x: number, key: (i: number) => number): number {
  const k = key(y * cells.cols + x);
  let n = 1;
  while (x + n < cells.cols && key(y * cells.cols + x + n) === k) n++;
  return n;
}

/** SVG: page rect, bg rect per bg run, `<text>` per fg run with textLength for column alignment. */
export function toSvg(cells: CellBuffer, options: SvgOptions): string {
  const { cellW, cellH, background } = options;
  const colorMode = options.colorMode ?? "fg+bg";
  const w = fmt(cells.cols * cellW);
  const h = fmt(cells.rows * cellH);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">`,
  ];
  if (background !== "transparent") {
    out.push(
      `<rect width="100%" height="100%" fill="${background === "dark" ? "#000000" : "#ffffff"}"/>`,
    );
  }
  const monoFg = background === "light" ? 0x000000 : 0xffffff;
  const isTransparent = (i: number): boolean => (cells.flags[i]! & CELL_FLAG_TRANSPARENT) !== 0;
  const bgKey = (i: number): number => (isTransparent(i) ? -1 : cellBg(cells, i));
  const fgKey = (i: number): number => (colorMode === "none" ? monoFg : cellFg(cells, i));
  const font = `font-family="${esc(options.fontFamily)}" font-size="${fmt(options.fontSize)}"`;
  for (let y = 0; y < cells.rows; y++) {
    const top = fmt(y * cellH);
    if (colorMode === "fg+bg") {
      for (let x = 0, n = 0; x < cells.cols; x += n) {
        n = runLength(cells, y, x, bgKey);
        const bg = bgKey(y * cells.cols + x);
        if (bg >= 0) {
          out.push(
            `<rect x="${fmt(x * cellW)}" y="${top}" width="${fmt(n * cellW)}" height="${fmt(cellH)}" fill="${hexPacked(bg)}"/>`,
          );
        }
      }
    }
    const base = fmt(y * cellH + cellH * BASELINE);
    for (let x = 0, n = 0; x < cells.cols; x += n) {
      n = runLength(cells, y, x, fgKey);
      const text: string[] = [];
      for (let k = 0; k < n; k++) text.push(glyph(cells, y * cells.cols + x + k));
      const s = text.join("");
      if (/^ *$/.test(s)) continue;
      out.push(
        `<text x="${fmt(x * cellW)}" y="${base}" fill="${hexPacked(fgKey(y * cells.cols + x))}" ${font} textLength="${fmt(n * cellW)}" lengthAdjust="spacingAndGlyphs" xml:space="preserve">${esc(s)}</text>`,
      );
    }
  }
  out.push("</svg>");
  return out.join("");
}
