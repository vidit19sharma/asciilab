import { PALETTE16, PALETTE256 } from "../color.ts";
import {
  CELL_FLAG_TRANSPARENT,
  type CellBuffer,
  type ColorDepth,
  type ColorMode,
} from "../types.ts";
import { cellBg, cellFg, glyph, paletteIndex } from "./color.ts";
import { toText } from "./text.ts";

export interface AnsiOptions {
  depth: ColorDepth;
  colorMode?: ColorMode;
}

const UNSET = -1;
const DEFAULT_BG = -2;

/** SGR parameter for a packed colour; base is 30 (fg) or 40 (bg). */
function sgr(depth: ColorDepth, c: number, base: 30 | 40): string {
  const r = c >> 16;
  const g = (c >> 8) & 255;
  const b = c & 255;
  switch (depth) {
    case 16: {
      const n = paletteIndex(PALETTE16, r, g, b);
      return String(n < 8 ? base + n : base + 60 + n - 8);
    }
    case 256:
      return `${base + 8};5;${paletteIndex(PALETTE256, r, g, b)}`;
    case "truecolor":
      return `${base + 8};2;${r};${g};${b}`;
    default: {
      const unreachable: never = depth;
      throw new Error(`unreachable: ${String(unreachable)}`);
    }
  }
}

/** ANSI SGR-coloured text; stripping SGR yields toText(cells, { keepTrailing: true }). */
export function toAnsi(cells: CellBuffer, options: AnsiOptions): string {
  const colorMode = options.colorMode ?? "fg+bg";
  if (colorMode === "none") return toText(cells, { keepTrailing: true });
  const withBg = colorMode === "fg+bg";
  const lines: string[] = [];
  for (let y = 0; y < cells.rows; y++) {
    const row: string[] = [];
    let curFg = UNSET;
    let curBg = UNSET;
    let emitted = false;
    for (let x = 0; x < cells.cols; x++) {
      const i = y * cells.cols + x;
      const params: string[] = [];
      if ((cells.flags[i]! & CELL_FLAG_TRANSPARENT) !== 0) {
        if (curBg >= 0) {
          params.push("49");
          curBg = DEFAULT_BG;
        }
      } else {
        const fg = cellFg(cells, i);
        if (fg !== curFg) {
          params.push(sgr(options.depth, fg, 30));
          curFg = fg;
        }
        const bg = cellBg(cells, i);
        if (withBg && bg !== curBg) {
          params.push(sgr(options.depth, bg, 40));
          curBg = bg;
        }
      }
      if (params.length > 0) {
        row.push(`\x1b[${params.join(";")}m`);
        emitted = true;
      }
      row.push(glyph(cells, i));
    }
    if (emitted) row.push("\x1b[0m");
    lines.push(row.join(""));
  }
  return lines.join("\n");
}

/** ESC[...m; built from a string so the regex literal carries no control character. */
const SGR_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** Remove CSI SGR sequences. */
export function stripAnsi(s: string): string {
  return s.replace(SGR_RE, "");
}
