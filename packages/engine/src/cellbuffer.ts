import type { CellBuffer } from "./types.ts";

function assertPositiveInteger(name: string, value: number): void {
  if (!(Number.isInteger(value) && value >= 1)) {
    throw new RangeError(`${name} must be a positive integer`);
  }
}

export function createCellBuffer(cols: number, rows: number): CellBuffer {
  assertPositiveInteger("cols", cols);
  assertPositiveInteger("rows", rows);
  const n = cols * rows;
  return {
    cols,
    rows,
    glyphs: new Uint32Array(n),
    fg: new Uint8Array(n * 3),
    bg: new Uint8Array(n * 3),
    flags: new Uint8Array(n),
  };
}
