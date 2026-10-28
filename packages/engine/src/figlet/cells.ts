import { createCellBuffer } from "../cellbuffer.ts";
import type { CellBuffer } from "../types.ts";

/**
 * Lines → CellBuffer: cols = longest line in code points (min 1), rows = lines.length (min 1),
 * short lines space-padded on the right; fg/bg/flags zero. `[]` → a 1×1 buffer holding a space.
 */
export function figletToCells(lines: readonly string[]): CellBuffer {
  const grid = lines.map((line) => Array.from(line));
  const cols = Math.max(1, ...grid.map((cps) => cps.length));
  const buf = createCellBuffer(cols, Math.max(1, grid.length));
  buf.glyphs.fill(32);
  grid.forEach((cps, row) => {
    cps.forEach((ch, col) => {
      buf.glyphs[row * cols + col] = ch.codePointAt(0) ?? 32;
    });
  });
  return buf;
}
