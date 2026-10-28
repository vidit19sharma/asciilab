import { createCellBuffer } from "../../src/cellbuffer.ts";
import { CELL_FLAG_TRANSPARENT, type CellBuffer } from "../../src/types.ts";

export type Rgb = readonly [number, number, number];

export interface CellSpec {
  ch: string;
  fg?: Rgb;
  bg?: Rgb;
  transparent?: boolean;
}

/** Build a CellBuffer from rows of cell specs (all rows must have equal length). */
export function buffer(rows: readonly (readonly CellSpec[])[]): CellBuffer {
  const cols = rows[0]!.length;
  const cells = createCellBuffer(cols, rows.length);
  rows.forEach((row, y) => {
    row.forEach((c, x) => {
      const i = y * cols + x;
      cells.glyphs[i] = c.transparent === true ? 32 : c.ch.codePointAt(0)!;
      cells.fg.set(c.fg ?? [255, 255, 255], i * 3);
      cells.bg.set(c.bg ?? [0, 0, 0], i * 3);
      cells.flags[i] = c.transparent === true ? CELL_FLAG_TRANSPARENT : 0;
    });
  });
  return cells;
}

/** Plain text rows → buffer with default white-on-black colours. */
export function textBuffer(lines: readonly string[]): CellBuffer {
  return buffer(lines.map((l) => [...l].map((ch) => ({ ch }))));
}

export const RED: Rgb = [255, 0, 0];
export const BLUE: Rgb = [0, 0, 255];
