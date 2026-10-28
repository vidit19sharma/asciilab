import type { SubcellGrid } from "./geometry.ts";
import type { SubcellField } from "./sample.ts";
import { linearToSrgb, SRGB_TO_LINEAR } from "./srgb.ts";
import type { Background, CellBuffer, RenderOptions } from "./types.ts";

/** xterm/VGA 16-colour palette, ANSI order, sRGB bytes. */
export const PALETTE16: Uint8Array = Uint8Array.of(
  0,
  0,
  0,
  170,
  0,
  0,
  0,
  170,
  0,
  170,
  85,
  0,
  0,
  0,
  170,
  170,
  0,
  170,
  0,
  170,
  170,
  170,
  170,
  170,
  85,
  85,
  85,
  255,
  85,
  85,
  85,
  255,
  85,
  255,
  255,
  85,
  85,
  85,
  255,
  255,
  85,
  255,
  85,
  255,
  255,
  255,
  255,
  255,
);

const CUBE = [0, 95, 135, 175, 215, 255] as const;

/** xterm 256-colour palette: 16 system, 6×6×6 cube, 24 grays. */
export const PALETTE256: Uint8Array = (() => {
  const p = new Uint8Array(768);
  p.set(PALETTE16);
  for (let i = 16; i < 232; i++) {
    const c = i - 16;
    p.set([CUBE[Math.floor(c / 36)]!, CUBE[Math.floor(c / 6) % 6]!, CUBE[c % 6]!], i * 3);
  }
  for (let i = 0; i < 24; i++) p.fill(8 + 10 * i, (232 + i) * 3, (233 + i) * 3);
  return p;
})();

/** Nearest palette entry by squared distance in linear RGB; ties → lowest index. */
export function nearestIndex(palette: Uint8Array, r: number, g: number, b: number): number {
  const lr = SRGB_TO_LINEAR[r]!;
  const lg = SRGB_TO_LINEAR[g]!;
  const lb = SRGB_TO_LINEAR[b]!;
  let best = 0;
  let bestD = Number.POSITIVE_INFINITY;
  for (let i = 0; i < palette.length / 3; i++) {
    const dr = SRGB_TO_LINEAR[palette[i * 3]!]! - lr;
    const dg = SRGB_TO_LINEAR[palette[i * 3 + 1]!]! - lg;
    const db = SRGB_TO_LINEAR[palette[i * 3 + 2]!]! - lb;
    const d = dr * dr + dg * dg + db * db;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

const BLACK = [0, 0, 0] as const;
const WHITE = [255, 255, 255] as const;

export function backgroundRgb(background: Background): readonly [number, number, number] {
  return background === "light" ? WHITE : BLACK;
}

/** Mean linear RGB over the sx*sy subcells of cell (cx, cy); written to out[0..2]. */
export function meanColor(
  field: SubcellField,
  grid: SubcellGrid,
  cols: number,
  cx: number,
  cy: number,
  out: Float32Array,
): Float32Array {
  const w = cols * grid.sx;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let y = cy * grid.sy; y < (cy + 1) * grid.sy; y++) {
    for (let x = cx * grid.sx; x < (cx + 1) * grid.sx; x++) {
      const j = (y * w + x) * 3;
      r += field.rgb[j]!;
      g += field.rgb[j + 1]!;
      b += field.rgb[j + 2]!;
    }
  }
  const inv = 1 / (grid.sx * grid.sy);
  out[0] = r * inv;
  out[1] = g * inv;
  out[2] = b * inv;
  return out;
}

/** Write linear fg (and bg, or the background colour when null) as sRGB into cell i. */
export function setCellColor(
  cells: CellBuffer,
  i: number,
  fgLin: ArrayLike<number>,
  bgLin: ArrayLike<number> | null,
  background: Background,
): void {
  const o = i * 3;
  const paper = backgroundRgb(background);
  for (let c = 0; c < 3; c++) {
    cells.fg[o + c] = linearToSrgb(fgLin[c]!);
    cells.bg[o + c] = bgLin === null ? paper[c]! : linearToSrgb(bgLin[c]!);
  }
}

function quantizeRgb(buf: Uint8Array, palette: Uint8Array): void {
  for (let o = 0; o < buf.length; o += 3) {
    const k = nearestIndex(palette, buf[o]!, buf[o + 1]!, buf[o + 2]!) * 3;
    buf[o] = palette[k]!;
    buf[o + 1] = palette[k + 1]!;
    buf[o + 2] = palette[k + 2]!;
  }
}

/** Apply colorMode/colorDepth to fg/bg: zero, snap to palette entry rgb, or leave truecolor. */
export function finalizeColors(
  cells: CellBuffer,
  opts: Pick<RenderOptions, "colorMode" | "colorDepth">,
): void {
  if (opts.colorMode === "none") {
    cells.fg.fill(0);
    cells.bg.fill(0);
    return;
  }
  switch (opts.colorDepth) {
    case "truecolor":
      return;
    case 16:
      quantizeRgb(cells.fg, PALETTE16);
      quantizeRgb(cells.bg, PALETTE16);
      return;
    case 256:
      quantizeRgb(cells.fg, PALETTE256);
      quantizeRgb(cells.bg, PALETTE256);
      return;
    default: {
      const unreachable: never = opts.colorDepth;
      throw new Error(`unreachable: ${String(unreachable)}`);
    }
  }
}
