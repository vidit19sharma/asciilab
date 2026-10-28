import type { CellBuffer } from "../types.ts";
import { glyph } from "./color.ts";

export interface TextOptions {
  keepTrailing?: boolean;
}

/** Plain text: rows joined by "\n"; trailing U+0020 trimmed per row unless keepTrailing. */
export function toText(cells: CellBuffer, options: TextOptions = {}): string {
  const lines: string[] = [];
  for (let y = 0; y < cells.rows; y++) {
    const row: string[] = [];
    for (let x = 0; x < cells.cols; x++) row.push(glyph(cells, y * cells.cols + x));
    const line = row.join("");
    lines.push(options.keepTrailing === true ? line : line.replace(/ +$/, ""));
  }
  return lines.join("\n");
}
