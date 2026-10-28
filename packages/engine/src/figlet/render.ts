import type { FigFont } from "./parse.ts";
import { SM_KERN, SM_SMUSH, smushPair } from "./smush.ts";

export type FigletLayout = "full" | "fitted" | "smushed" | "controlled";

export interface FigletOptions {
  layout?: FigletLayout;
  width?: number;
  align?: "left" | "center" | "right";
}

const QUESTION = 63;

function layoutMode(layout: FigletLayout, font: FigFont): number {
  switch (layout) {
    case "full":
      return 0;
    case "fitted":
      return SM_KERN;
    case "smushed":
      return SM_SMUSH | (font.fullLayout & 63);
    case "controlled":
      return font.fullLayout & 255;
    default: {
      const unreachable: never = layout;
      throw new Error(`unknown layout ${String(unreachable)}`);
    }
  }
}

interface Ctx {
  readonly font: FigFont;
  readonly mode: number;
}

/** Renders one line of text (no wrapping) as rows of code points, per figlet 2.2.5 addchar. */
function renderRow(text: string, ctx: Ctx): string[][] {
  const { font, mode } = ctx;
  const rows: string[][] = Array.from({ length: font.height }, () => []);
  let prevWidth = 0;
  for (const ch of text) {
    const glyph = font.chars.get(ch.codePointAt(0) ?? QUESTION) ?? font.chars.get(QUESTION);
    if (!glyph) continue;
    const cur = glyph.map((line) => Array.from(line));
    const curWidth = cur[0]?.length ?? 0;
    const smushem = (l: string | undefined, r: string): string | undefined => {
      if (l === undefined) return r;
      if (l !== " " && r !== " " && (prevWidth < 2 || curWidth < 2)) return undefined;
      return smushPair(l, r, mode, font.hardblank);
    };
    const outLen = rows[0]?.length ?? 0;
    let amount = 0;
    if (mode & (SM_SMUSH | SM_KERN)) {
      amount = curWidth;
      for (let row = 0; row < font.height; row++) {
        const line = rows[row] ?? [];
        const right = cur[row] ?? [];
        let lineBd = line.length;
        while (lineBd > 0 && (line[lineBd] === undefined || line[lineBd] === " ")) lineBd--;
        const ch1 = line[lineBd];
        let charBd = 0;
        while (right[charBd] === " ") charBd++;
        const ch2 = right[charBd];
        let amt = charBd + outLen - 1 - lineBd;
        if (ch1 === undefined || ch1 === " ") amt++;
        else if (ch2 !== undefined && smushem(ch1, ch2) !== undefined) amt++;
        amount = Math.min(amount, amt);
      }
    }
    for (let row = 0; row < font.height; row++) {
      const line = rows[row] ?? [];
      const right = cur[row] ?? [];
      for (let k = 0; k < amount; k++) {
        const idx = outLen - amount + k;
        const r = right[k] ?? " ";
        if (idx >= 0) line[idx] = smushem(line[idx], r) ?? r;
      }
      line.push(...right.slice(amount));
    }
    prevWidth = curWidth;
  }
  return rows;
}

function rowWidth(text: string, ctx: Ctx): number {
  return renderRow(text, ctx)[0]?.length ?? 0;
}

/** Greedy word wrap at spaces; an over-long word stays whole on its own line. */
function wrap(line: string, width: number, ctx: Ctx): string[] {
  if (width <= 0) return [line];
  const out: string[] = [];
  let current: string | undefined;
  // ponytail: re-renders each candidate (O(n^2) in words); fine for banner-length text.
  for (const word of line.split(" ")) {
    if (current === undefined) {
      current = word;
      continue;
    }
    const candidate = `${current} ${word}`;
    if (rowWidth(candidate, ctx) > width) {
      out.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  out.push(current ?? "");
  return out;
}

function leftPad(align: NonNullable<FigletOptions["align"]>, slack: number): number {
  switch (align) {
    case "left":
      return 0;
    case "center":
      return Math.floor(slack / 2);
    case "right":
      return slack;
    default: {
      const unreachable: never = align;
      throw new Error(`unknown align ${String(unreachable)}`);
    }
  }
}

export function renderFiglet(text: string, font: FigFont, opts: FigletOptions = {}): string[] {
  if (text === "") return [];
  const width = opts.width ?? 80;
  const align = opts.align ?? "left";
  const ctx: Ctx = { font, mode: layoutMode(opts.layout ?? "controlled", font) };
  const out: string[] = [];
  for (const line of text.split("\n").flatMap((l) => wrap(l, width, ctx))) {
    const rows = renderRow(line, ctx);
    const len = rows[0]?.length ?? 0;
    const pad = " ".repeat(leftPad(align, width > 0 ? Math.max(0, width - len) : 0));
    for (const row of rows) out.push(pad + row.join("").replaceAll(font.hardblank, " "));
  }
  return out;
}
