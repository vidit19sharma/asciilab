import { CELL_FLAG_TRANSPARENT, type CellBuffer, type ColorMode } from "../types.ts";
import { cellBg, cellFg, glyph, hexPacked } from "./color.ts";

export interface HtmlOptions {
  inline?: boolean;
  colorMode?: ColorMode;
}

const NO_BG = -1;

/** Escape `&`, `<`, `>`. */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function css(fg: number, bg: number): string {
  return bg === NO_BG
    ? `color:${hexPacked(fg)}`
    : `color:${hexPacked(fg)};background:${hexPacked(bg)}`;
}

/** `<pre class="asciilab">` with one span per run of identical (fg, bg); optional class mode. */
export function toHtml(cells: CellBuffer, options: HtmlOptions = {}): string {
  const colorMode = options.colorMode ?? "fg+bg";
  const inline = options.inline ?? true;
  const classes = new Map<string, number>();
  const lines: string[] = [];
  for (let y = 0; y < cells.rows; y++) {
    const row: string[] = [];
    let x = 0;
    while (x < cells.cols) {
      const start = y * cells.cols + x;
      if (colorMode === "none") {
        row.push(escapeHtml(glyph(cells, start)));
        x++;
        continue;
      }
      const key = (i: number): [number, number] => [
        cellFg(cells, i),
        colorMode === "fg" || (cells.flags[i]! & CELL_FLAG_TRANSPARENT) !== 0
          ? NO_BG
          : cellBg(cells, i),
      ];
      const [fg, bg] = key(start);
      const text: string[] = [];
      while (x < cells.cols) {
        const [f, b] = key(y * cells.cols + x);
        if (f !== fg || b !== bg) break;
        text.push(glyph(cells, y * cells.cols + x));
        x++;
      }
      const style = css(fg, bg);
      let attr: string;
      if (inline) {
        attr = `style="${style}"`;
      } else {
        const id = classes.get(style) ?? classes.size;
        classes.set(style, id);
        attr = `class="c${id}"`;
      }
      row.push(`<span ${attr}>${escapeHtml(text.join(""))}</span>`);
    }
    lines.push(row.join(""));
  }
  const pre = `<pre class="asciilab">${lines.join("\n")}</pre>`;
  if (inline || colorMode === "none") return pre;
  const rules = [...classes].map(([style, id]) => `.asciilab .c${id}{${style}}`);
  return `<style>${rules.join("")}</style>${pre}`;
}
