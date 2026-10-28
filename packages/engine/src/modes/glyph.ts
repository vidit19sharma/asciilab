import { type Atlas, popcount } from "../atlas.ts";
import { setCellColor } from "../color.ts";
import type { RenderContext } from "../render.ts";

const SX = 4;
const SY = 8;
const N = SX * SY;

/** Field index of subcell bit k (= y*4 + x) of cell (cx, cy). */
function subcellIndex(ctx: RenderContext, cx: number, cy: number, k: number): number {
  return (cy * SY + (k >>> 2)) * ctx.field.w + cx * SX + (k & 3);
}

/**
 * Below this tone range a cell is flat: thresholding at its mean would only amplify noise (a
 * smooth gradient would become a half block everywhere), so the target is 0 like all-equal.
 */
export const MIN_CONTRAST = 0.1;

/** 32-bit target: subcell tone above the cell mean (s → 1 - s when flipped); flat cells → 0. */
export function cellTargetMask(ctx: RenderContext, cx: number, cy: number): number {
  let sum = 0;
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (let k = 0; k < N; k++) {
    const s = ctx.tone[subcellIndex(ctx, cx, cy, k)]!;
    sum += s;
    lo = Math.min(lo, s);
    hi = Math.max(hi, s);
  }
  return hi - lo < MIN_CONTRAST ? 0 : maskAboveMean(ctx, cx, cy, sum / N);
}

/** Bits of subcells above `mean` (below it when flipped). */
function maskAboveMean(ctx: RenderContext, cx: number, cy: number, mean: number): number {
  let mask = 0;
  for (let k = 0; k < N; k++) {
    const s = ctx.tone[subcellIndex(ctx, cx, cy, k)]!;
    if (ctx.flip ? s < mean : s > mean) mask |= 1 << k;
  }
  return mask >>> 0;
}

const counts = new Int32Array(N + 2);

/**
 * Stage 1: the `budget` atlas entries (candidate, inverted?) nearest to `target` by Hamming
 * distance, ordered by distance, then candidate index, then non-inverted first (counting sort).
 */
export function hammingShortlist(
  target: number,
  atlas: Atlas,
  budget: number,
  outIdx: Int32Array,
  outInv: Uint8Array,
): number {
  const n = Math.min(budget, atlas.size * 2);
  counts.fill(0);
  for (let i = 0; i < atlas.size; i++) {
    const d = popcount(target ^ atlas.masks[i]!);
    counts[d + 1]!++;
    counts[N - d + 1]!++;
  }
  for (let d = 1; d <= N; d++) counts[d] = counts[d]! + counts[d - 1]!;
  for (let i = 0; i < atlas.size; i++) {
    const d = popcount(target ^ atlas.masks[i]!);
    for (let inv = 0; inv < 2; inv++) {
      const dist = inv === 0 ? d : N - d;
      const pos = counts[dist]!;
      counts[dist] = pos + 1;
      if (pos < n) {
        outIdx[pos] = i;
        outInv[pos] = inv;
      }
    }
  }
  return n;
}

/**
 * Glyph-match mode. Stage 2 with a free paper (colorMode 'fg+bg'): colour-exact search over the
 * shortlist incl. inverses; an inverted winner keeps its glyph with fg/bg swapped. With a fixed
 * paper ('none'/'fg') the paper cannot take the ink colour, so each entry is scored as the glyph
 * actually displayed (its real mask) in tone space: flipped tone vs paper = 0 and ink = 1 ('none')
 * or the free ink mean ('fg').
 */
export function renderGlyph(ctx: RenderContext, atlas: Atlas): void {
  const { opts, cols, rows, cells, field, tone, flip } = ctx;
  const budget = Math.max(1, Math.round(opts.workFactor * atlas.size));
  const idx = new Int32Array(budget);
  const invs = new Uint8Array(budget);
  const rgb = new Float32Array(N * 3);
  const sig = new Float32Array(N);
  const fg = new Float32Array(3);
  const bg = new Float32Array(3);
  const freePaper = opts.colorMode === "fg+bg";
  // 'none': the terminal draws ink at full strength, so ink is fixed too; 'fg': ink is the fg.
  const fixedInk = opts.colorMode === "none";
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let sum = 0;
      let lo = Number.POSITIVE_INFINITY;
      let hi = Number.NEGATIVE_INFINITY;
      for (let k = 0; k < N; k++) {
        const j = subcellIndex(ctx, cx, cy, k);
        rgb[k * 3] = field.rgb[j * 3]!;
        rgb[k * 3 + 1] = field.rgb[j * 3 + 1]!;
        rgb[k * 3 + 2] = field.rgb[j * 3 + 2]!;
        const t = tone[j]!;
        sig[k] = flip ? 1 - t : t;
        sum += t;
        lo = Math.min(lo, t);
        hi = Math.max(hi, t);
      }
      const cell = cy * cols + cx;
      const flat = hi - lo < MIN_CONTRAST;
      if (flat && fixedInk) {
        // Flat cell, full-strength ink: match the cell's (flipped) mean tone by glyph coverage.
        cells.glyphs[cell] =
          atlas.codepoints[nearestCoverage(atlas, flip ? 1 - sum / N : sum / N)]!;
        continue;
      }
      const target = flat ? 0 : maskAboveMean(ctx, cx, cy, sum / N);
      const n = hammingShortlist(target, atlas, budget, idx, invs);
      let bestI = -1;
      let bestInv = 0;
      let bestErr = Number.POSITIVE_INFINITY;
      for (let s = 0; s < n; s++) {
        const i = idx[s]!;
        const inv = freePaper ? invs[s]! : 0;
        const err = freePaper
          ? rgbError(rgb, inv === 1 ? ~atlas.masks[i]! : atlas.masks[i]!, fg, bg)
          : toneError(sig, atlas.masks[i]!, fixedInk);
        if (err < bestErr || (err === bestErr && (i < bestI || (i === bestI && inv < bestInv)))) {
          bestErr = err;
          bestI = i;
          bestInv = inv;
        }
      }
      cells.glyphs[cell] = atlas.codepoints[bestI]!;
      if (opts.colorMode === "none") continue;
      if (freePaper) {
        // Inverted winner: g's ink is the glyph's paper, so the colours swap.
        rgbError(rgb, bestInv === 1 ? ~atlas.masks[bestI]! : atlas.masks[bestI]!, fg, bg);
        setCellColor(
          cells,
          cell,
          bestInv === 1 ? bg : fg,
          bestInv === 1 ? fg : bg,
          opts.background,
        );
      } else {
        rgbError(rgb, atlas.masks[bestI]!, fg, bg);
        setCellColor(cells, cell, fg, null, opts.background);
      }
    }
  }
}

/** Means under set (fg) / unset (bg) bits of g — cell mean for an empty side — and Σ squared error. */
function rgbError(rgb: Float32Array, g: number, fg: Float32Array, bg: Float32Array): number {
  let nOn = 0;
  fg.fill(0);
  bg.fill(0);
  for (let k = 0; k < N; k++) {
    const side = (g >>> k) & 1 ? fg : bg;
    nOn += (g >>> k) & 1;
    side[0] = side[0]! + rgb[k * 3]!;
    side[1] = side[1]! + rgb[k * 3 + 1]!;
    side[2] = side[2]! + rgb[k * 3 + 2]!;
  }
  const nOff = N - nOn;
  for (let c = 0; c < 3; c++) {
    const total = fg[c]! + bg[c]!;
    fg[c] = nOn > 0 ? fg[c]! / nOn : total / N;
    bg[c] = nOff > 0 ? bg[c]! / nOff : total / N;
  }
  let err = 0;
  for (let k = 0; k < N; k++) {
    const m = (g >>> k) & 1 ? fg : bg;
    for (let c = 0; c < 3; c++) {
      const d = rgb[k * 3 + c]! - m[c]!;
      err += d * d;
    }
  }
  return err;
}

/** Tone-space error of glyph mask g on paper 0; ink = 1 when fixed, else its free mean. */
function toneError(sig: Float32Array, g: number, fixedInk: boolean): number {
  let sum = 0;
  let nOn = 0;
  for (let k = 0; k < N; k++) {
    if ((g >>> k) & 1) {
      sum += sig[k]!;
      nOn++;
    }
  }
  const ink = fixedInk ? 1 : nOn > 0 ? sum / nOn : 0;
  let err = 0;
  for (let k = 0; k < N; k++) {
    const d = sig[k]! - ((g >>> k) & 1 ? ink : 0);
    err += d * d;
  }
  return err;
}

/** Candidate whose ink coverage is nearest to `target`; ties → lowest index. */
function nearestCoverage(atlas: Atlas, target: number): number {
  let best = 0;
  let bestD = Number.POSITIVE_INFINITY;
  for (let i = 0; i < atlas.size; i++) {
    const d = Math.abs(atlas.coverage[i]! - target);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
