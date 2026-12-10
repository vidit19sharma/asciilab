import {
  type Background,
  CELL_FLAG_TRANSPARENT,
  type CellBuffer,
  type ColorMode,
} from "@asciilab/engine";
import type { ResolvedTheme } from "../../app/theme.ts";
import { PREVIEW_COLORS } from "../html.ts";
import { GLOW_STEPS } from "./animations.ts";

export type Rgb = readonly [number, number, number];
export interface Inks {
  readonly plate: Rgb;
  readonly ink: Rgb;
  readonly accent: Rgb;
}
/** Dim ink = 45 % of the way from the plate to the ink. */
export const DIM = 0.45;
/** Reserved last palette entry, only ever used as the transparent index. */
export const TRANSPARENT_SLOT: Rgb = [255, 0, 255];
/** DESIGN.md accent per plate (dark plate = dark theme accent). */
const ACCENT = { dark: "#7ade52", light: "#367b24" } as const;

export function hexRgb(hex: string): Rgb {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join("") : hex.slice(1);
  const at = (i: number): number => Number.parseInt(h.slice(i, i + 2), 16);
  return [at(0), at(2), at(4)];
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

/** Plate, ink and accent of the export; a transparent render uses the UI theme's plate (spec §5.4). */
export function inksFor(background: Background, theme: ResolvedTheme): Inks {
  const plate = background === "transparent" ? (theme === "dark" ? "dark" : "light") : background;
  const c = PREVIEW_COLORS[plate];
  return { plate: hexRgb(c.page ?? "#fff"), ink: hexRgb(c.text), accent: hexRgb(ACCENT[plate]) };
}

/** Anti-aliasing levels 1–3 of `ink` over `base`. */
const aa = (base: Rgb, ink: Rgb): Rgb[] => [1, 2, 3].map((l) => mix(base, ink, l / 3));

/** [plate, ink×3, dim×3, slot], or for Glow [plate, GLOW_STEPS ramp steps × 3, slot]. */
export function monoPalette(inks: Inks, glow: boolean): Rgb[] {
  const dim = mix(inks.plate, inks.ink, DIM);
  const body = glow
    ? Array.from({ length: GLOW_STEPS }, (_, s) =>
        aa(inks.plate, mix(dim, inks.accent, s / (GLOW_STEPS - 1))),
      ).flat()
    : [...aa(inks.plate, inks.ink), ...aa(inks.plate, dim)];
  return [inks.plate, ...body, TRANSPARENT_SLOT];
}

const pack = (c: Rgb): number => (c[0] << 16) | (c[1] << 8) | c[2];
const channel = (n: number, k: number): number => (n >> (16 - 8 * k)) & 255;

/** Weighted median cut over a `rgb24 → count` histogram; exact when ≤ `max` colours. */
export function medianCut(hist: ReadonlyMap<number, number>, max: number): Rgb[] {
  const weight = (c: number): number => hist.get(c) ?? 0;
  const boxes: number[][] = [[...hist.keys()]];
  while (boxes.length < max) {
    let pick = -1;
    let axis = 0;
    let widest = 0;
    boxes.forEach((box, i) => {
      for (let k = 0; k < 3; k++) {
        let lo = 255;
        let hi = 0;
        for (const c of box) {
          lo = Math.min(lo, channel(c, k));
          hi = Math.max(hi, channel(c, k));
        }
        if (hi - lo > widest) [widest, pick, axis] = [hi - lo, i, k];
      }
    });
    const box = boxes[pick];
    if (box === undefined) break; // every box is a single colour
    box.sort((a, b) => channel(a, axis) - channel(b, axis));
    const total = box.reduce((n, c) => n + weight(c), 0);
    let cut = 1;
    for (let acc = weight(box[0] ?? 0); cut < box.length - 1 && acc * 2 < total; cut++) {
      acc += weight(box[cut] ?? 0);
    }
    boxes.splice(pick, 1, box.slice(0, cut), box.slice(cut));
  }
  return boxes.map((box) => {
    const sum = [0, 0, 0];
    let w = 0;
    for (const c of box) {
      const n = weight(c);
      w += n;
      for (let k = 0; k < 3; k++) sum[k] = (sum[k] ?? 0) + channel(c, k) * n;
    }
    const avg = (k: number): number => Math.round((sum[k] ?? 0) / Math.max(1, w));
    return [avg(0), avg(1), avg(2)] as const;
  });
}

export interface ColourTables {
  /** ≤ 255 colours + TRANSPARENT_SLOT. */
  readonly palette: Rgb[];
  /** Palette index of the plate. */
  readonly plate: number;
  /** Per variant, per cell: 8 indices = ink levels 0–3, then dim levels 0–3. */
  readonly tables: Uint8Array[];
}

const rgbAt = (a: Uint8Array, i: number): Rgb => [
  a[i * 3] ?? 0,
  a[i * 3 + 1] ?? 0,
  a[i * 3 + 2] ?? 0,
];

/** The 8 colours a cell can show; background rules mirror `rasterizePng`. */
function cellColours(c: CellBuffer, i: number, plate: Rgb, colorMode: ColorMode): Rgb[] {
  const opaque = ((c.flags[i] ?? 0) & CELL_FLAG_TRANSPARENT) === 0;
  const bg = colorMode === "fg+bg" && opaque ? rgbAt(c.bg, i) : plate;
  const fg = rgbAt(c.fg, i);
  const dim = mix(bg, fg, DIM);
  const levels = [0, 1, 2, 3];
  return [...levels.map((l) => mix(bg, fg, l / 3)), ...levels.map((l) => mix(bg, dim, l / 3))];
}

export function colourTables(
  variants: readonly CellBuffer[],
  inks: Inks,
  colorMode: ColorMode,
): ColourTables {
  const hist = new Map<number, number>([[pack(inks.plate), 1]]);
  for (const v of variants)
    for (let i = 0; i < v.cols * v.rows; i++)
      for (const c of cellColours(v, i, inks.plate, colorMode))
        hist.set(pack(c), (hist.get(pack(c)) ?? 0) + 1);
  const palette = medianCut(hist, 255);
  const memo = new Map<number, number>();
  const nearest = (c: Rgb): number => {
    const key = pack(c);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let best = 0;
    let bestD = Number.POSITIVE_INFINITY;
    palette.forEach((p, j) => {
      const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
      if (d < bestD) [best, bestD] = [j, d];
    });
    memo.set(key, best);
    return best;
  };
  const tables = variants.map((v) => {
    const t = new Uint8Array(v.cols * v.rows * 8);
    for (let i = 0; i < v.cols * v.rows; i++)
      cellColours(v, i, inks.plate, colorMode).forEach((c, j) => {
        t[i * 8 + j] = nearest(c);
      });
    return t;
  });
  return { palette: [...palette, TRANSPARENT_SLOT], plate: nearest(inks.plate), tables };
}
