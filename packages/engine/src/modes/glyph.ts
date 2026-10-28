import { type Atlas, popcount } from "../atlas.ts";
import { setCellColor } from "../color.ts";
import type { RenderContext } from "../render.ts";
import { decodeSrgb } from "../srgb.ts";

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

/**
 * Glyph matching works in linear light: measured ink coverage is a linear quantity, so the
 * perceptual tone is decoded back before comparison.
 */
function linearContext(ctx: RenderContext): RenderContext {
  return { ...ctx, tone: ctx.tone.map(decodeSrgb) };
}

/** 32-bit target: linear subcell tone above the cell mean (s → 1 - s when flipped); flat → 0. */
export function cellTargetMask(perceptual: RenderContext, cx: number, cy: number): number {
  const ctx = linearContext(perceptual);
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

const HALF = N / 2;
const counts = new Int32Array(HALF + 2);

/** Stage-1 size: max(1, round(workFactor * size)); workFactor 1 visits every glyph. */
export function shortlistBudget(workFactor: number, size: number): number {
  return Math.max(1, Math.round(workFactor * size));
}

/**
 * Stage 1: the `budget` glyphs nearest to `target` by min(d, 32 - d) Hamming distance (a glyph
 * and its inverse are one entry: stage 2 can swap fg/bg), ties → lower index (counting sort).
 */
export function hammingShortlist(
  target: number,
  atlas: Atlas,
  budget: number,
  outIdx: Int32Array,
): number {
  const n = Math.min(budget, atlas.size);
  counts.fill(0);
  for (let i = 0; i < atlas.size; i++) {
    const d = popcount(target ^ atlas.masks[i]!);
    counts[Math.min(d, N - d) + 1]!++;
  }
  for (let d = 1; d <= HALF; d++) counts[d] = counts[d]! + counts[d - 1]!;
  for (let i = 0; i < atlas.size; i++) {
    const d = popcount(target ^ atlas.masks[i]!);
    const dist = Math.min(d, N - d);
    const pos = counts[dist]!;
    counts[dist] = pos + 1;
    if (pos < n) outIdx[pos] = i;
  }
  return n;
}

const UNSTRUCTURED = " ░▒▓█";

/** Flat-cell fallback candidates: ramp ∪ " ░▒▓█" present in the atlas; all glyphs if none are. */
function flatCandidates(atlas: Atlas, ramp: readonly number[]): Int32Array {
  const wanted = new Set([...ramp, ...Array.from(UNSTRUCTURED, (c) => c.codePointAt(0)!)]);
  const out: number[] = [];
  for (let i = 0; i < atlas.size; i++) if (wanted.has(atlas.codepoints[i]!)) out.push(i);
  return out.length > 0 ? Int32Array.from(out) : Int32Array.from(atlas.codepoints.keys());
}

/**
 * Glyph-match mode. Each shortlisted glyph is scored once, as drawn. Free paper ('fg+bg'): fg/bg
 * are the means under ink/paper, so an inverse is the same glyph with colours swapped. Fixed
 * paper ('none'/'fg'): linear tone space, paper = 0, ink = 1 ('none') or its free mean ('fg').
 */
export function renderGlyph(perceptual: RenderContext, atlas: Atlas): void {
  const ctx = linearContext(perceptual);
  const { opts, cols, rows, cells, field, tone, flip } = ctx;
  const budget = shortlistBudget(opts.workFactor, atlas.size);
  const idx = new Int32Array(budget);
  const rgb = new Float32Array(N * 3);
  const sig = new Float32Array(N);
  const fg = new Float32Array(3);
  const bg = new Float32Array(3);
  const sums = new Float64Array(4);
  const freePaper = opts.colorMode === "fg+bg";
  // 'none': the terminal draws ink at full strength, so ink is fixed too; 'fg': ink is the fg.
  const fixedInk = opts.colorMode === "none";
  const flatSet = fixedInk ? flatCandidates(atlas, ctx.ramp) : idx;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let sum = 0;
      let lo = Number.POSITIVE_INFINITY;
      let hi = Number.NEGATIVE_INFINITY;
      sums.fill(0);
      for (let k = 0; k < N; k++) {
        const j = subcellIndex(ctx, cx, cy, k);
        const r = field.rgb[j * 3]!;
        const g = field.rgb[j * 3 + 1]!;
        const b = field.rgb[j * 3 + 2]!;
        rgb[k * 3] = r;
        rgb[k * 3 + 1] = g;
        rgb[k * 3 + 2] = b;
        sums[0] = sums[0]! + r;
        sums[1] = sums[1]! + g;
        sums[2] = sums[2]! + b;
        sums[3] = sums[3]! + r * r + g * g + b * b;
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
        const i = nearestCoverage(atlas, flatSet, flip ? 1 - sum / N : sum / N);
        cells.glyphs[cell] = atlas.codepoints[i]!;
        continue;
      }
      const target = flat ? 0 : maskAboveMean(ctx, cx, cy, sum / N);
      const n = hammingShortlist(target, atlas, budget, idx);
      let bestI = -1;
      let bestErr = Number.POSITIVE_INFINITY;
      for (let s = 0; s < n; s++) {
        const i = idx[s]!;
        const err = freePaper
          ? rgbError(rgb, sums, atlas.masks[i]!)
          : toneError(sig, atlas.masks[i]!, fixedInk);
        if (err < bestErr || (err === bestErr && i < bestI)) {
          bestErr = err;
          bestI = i;
        }
      }
      cells.glyphs[cell] = atlas.codepoints[bestI]!;
      if (opts.colorMode === "none") continue;
      sideMeans(rgb, atlas.masks[bestI]!, fg, bg);
      setCellColor(cells, cell, fg, freePaper ? bg : null, opts.background);
    }
  }
}

/**
 * Σ squared error with free side means, closed form: Σ|x|² − (|S_on|²/n_on + |S_off|²/n_off).
 * Both sides are summed directly in ascending bit order (never off = total − on), so the on-side
 * of g and the off-side of ~g see identical summands in identical order; with on + off
 * commutative, a glyph and its inverse score bit-identically and the lower-index tie rule decides.
 * An empty side contributes nothing (its mean is undefined, error unchanged). Exported for tests.
 */
export function rgbError(rgb: Float32Array, sums: Float64Array, g: number): number {
  let r = 0;
  let gr = 0;
  let b = 0;
  let offR = 0;
  let offG = 0;
  let offB = 0;
  let nOn = 0;
  for (let k = 0; k < N; k++) {
    if ((g >>> k) & 1) {
      r += rgb[k * 3]!;
      gr += rgb[k * 3 + 1]!;
      b += rgb[k * 3 + 2]!;
      nOn++;
    } else {
      offR += rgb[k * 3]!;
      offG += rgb[k * 3 + 1]!;
      offB += rgb[k * 3 + 2]!;
    }
  }
  const nOff = N - nOn;
  const on = nOn > 0 ? (r * r + gr * gr + b * b) / nOn : 0;
  const off = nOff > 0 ? (offR * offR + offG * offG + offB * offB) / nOff : 0;
  return sums[3]! - (on + off);
}

/** fg/bg = mean linear RGB under set/unset bits of g; an empty side takes the cell mean. */
function sideMeans(rgb: Float32Array, g: number, fg: Float32Array, bg: Float32Array): void {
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

/** Candidate in `set` whose coverage is nearest `target`; ties → lowest index (set is ascending). */
function nearestCoverage(atlas: Atlas, set: Int32Array, target: number): number {
  let best = set[0]!;
  let bestD = Number.POSITIVE_INFINITY;
  for (const i of set) {
    const d = Math.abs(atlas.coverage[i]! - target);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
