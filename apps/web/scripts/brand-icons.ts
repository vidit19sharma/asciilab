// Brand icons (home spec §14.5): the [a.] outlines from brand-glyphs.ts, laid out like the live
// mark. No side effects: gen-icons.ts, gen-og.ts and the tests import it.
import { GLYPHS } from "./brand-glyphs.ts";

export type Ch = keyof typeof GLYPHS;
type Box = [number, number, number, number];

/** Dark-theme tokens (src/index.css); icons and the OG image are always dark. TILE = theme-color. */
export const TILE = "#0b0b0c";
export const INK = "#ededf0";
export const ACCENT = "#7ade52";
/** Equal 0.125em ink gaps, as `.brand-mark` spaces the live text (§14.1). */
const GAP = 125;

const num = (v: number): string => String(Math.round(v * 10) / 10);

/** Glyph origins along the baseline: each glyph's ink starts GAP after its neighbour's ends. */
export function layout(chars: readonly Ch[]): { ch: Ch; x: number }[] {
  let right = Number.NaN;
  return chars.map((ch) => {
    const [x0, , x1] = GLYPHS[ch].box;
    const x = Number.isNaN(right) ? 0 : right + GAP - x0;
    right = x + x1;
    return { ch, x };
  });
}

/** `<path>`s for `chars` and their ink box; `dot` scales the period about its own centre. */
export function markPaths(chars: readonly Ch[], dot = 1): { body: string; box: Box } {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const body = layout(chars)
    .map(({ ch, x }) => {
      const [x0, y0, x1, y1] = GLYPHS[ch].box;
      const s = ch === "." ? dot : 1;
      const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
      const [tx, ty] = [x + cx * (1 - s), cy * (1 - s)];
      box[0] = Math.min(box[0], tx + x0 * s);
      box[1] = Math.min(box[1], ty + y0 * s);
      box[2] = Math.max(box[2], tx + x1 * s);
      box[3] = Math.max(box[3], ty + y1 * s);
      const scale = s === 1 ? "" : ` scale(${s})`;
      const fill = ch === "." ? ACCENT : INK;
      return `<path transform="translate(${num(tx)} ${num(ty)})${scale}" d="${GLYPHS[ch].d}" fill="${fill}"/>`;
    })
    .join("");
  return { body, box };
}

/**
 * The mark centred on the dark rounded tile, fitted to a pixel grid: drawn `grid` px wide, its ink
 * is exactly `ink` px wide with whole-pixel margins and a top edge on a pixel row, so the stems
 * land on the same sub-pixel phase left and right (crisp, symmetric antialiasing).
 */
function tileSvg(chars: readonly Ch[], opts: { grid: number; ink: number; dot: number }): string {
  const { body, box } = markPaths(chars, opts.dot);
  const [w, h] = [box[2] - box[0], box[3] - box[1]];
  const px = w / opts.ink;
  const side = opts.grid * px;
  const [tx, ty] = [
    ((opts.grid - opts.ink) / 2) * px - box[0],
    Math.round((opts.grid - h / px) / 2) * px - box[1],
  ];
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 ${num(side)} ${num(side)}">`,
    "<title>asciilab</title>",
    `<rect width="${num(side)}" height="${num(side)}" rx="${num(side * 0.22)}" fill="${TILE}"/>`,
    `<g transform="translate(${num(tx)} ${num(ty)})">${body}</g>`,
    "</svg>",
  ].join("");
}

/** favicon.svg, drawn at 16–32 px: `[.]`, because at 16 px the `a` is a grey blob (§14.5). */
export const faviconSvg = (): string => tileSvg(["[", ".", "]"], { grid: 16, ink: 12, dot: 1.25 });

/** The full mark for favicon-32.png and apple-touch-icon.png (180 px = 5.625 × the 32 grid). */
export const iconSvg = (): string => tileSvg(["[", "a", ".", "]"], { grid: 32, ink: 22, dot: 1 });
