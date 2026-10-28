import { nearestIndex } from "../color.ts";
import type { CellBuffer } from "../types.ts";

/** `#rrggbb`, lowercase. */
export function hex(r: number, g: number, b: number): string {
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/** `#rrggbb` from a packed `r<<16|g<<8|b` value. */
export function hexPacked(c: number): string {
  return hex(c >> 16, (c >> 8) & 255, c & 255);
}

function packed(buf: Uint8Array, i: number): number {
  const o = i * 3;
  return (buf[o]! << 16) | (buf[o + 1]! << 8) | buf[o + 2]!;
}

/** Foreground of cell i as packed `r<<16|g<<8|b`. */
export function cellFg(cells: CellBuffer, i: number): number {
  return packed(cells.fg, i);
}

/** Background of cell i as packed `r<<16|g<<8|b`. */
export function cellBg(cells: CellBuffer, i: number): number {
  return packed(cells.bg, i);
}

/** Exact palette entry if present, else the nearest one. */
export function paletteIndex(palette: Uint8Array, r: number, g: number, b: number): number {
  for (let i = 0; i < palette.length / 3; i++) {
    if (palette[i * 3] === r && palette[i * 3 + 1] === g && palette[i * 3 + 2] === b) return i;
  }
  return nearestIndex(palette, r, g, b);
}

/** Codepoint of cell i as a string. */
export function glyph(cells: CellBuffer, i: number): string {
  return String.fromCodePoint(cells.glyphs[i]!);
}
