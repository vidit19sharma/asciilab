import { setCellColor } from "../color.ts";
import { quantize } from "../dither.ts";
import type { RenderContext } from "../render.ts";

export function popcount32(v: number): number {
  let x = v >>> 0;
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  x = (x + (x >>> 4)) & 0x0f0f0f0f;
  return Math.imul(x, 0x01010101) >>> 24;
}

/**
 * Per-cell bitmask of "on" subcells. Bit index = y*sx + x, LSB first.
 * relative=false: dithered 2-level threshold. relative=true: tone > cell mean (ties off).
 * Then XOR with the full mask when ctx.flip.
 */
export function subcellMasks(
  ctx: RenderContext,
  relative: boolean,
  out?: Uint32Array,
): Uint32Array {
  const { cols, rows, field, tone, opts } = ctx;
  const { sx, sy } = ctx.grid;
  const n = cols * rows;
  const masks = out !== undefined && out.length === n ? out : new Uint32Array(n);
  const flipMask = ctx.flip ? (1 << (sx * sy)) - 1 : 0;
  const on = relative
    ? null
    : quantize(tone, field.w, field.h, 2, opts.dither, opts.ditherStrength, opts.seed);
  const inv = 1 / (sx * sy);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let mean = 0;
      if (on === null) {
        for (let y = 0; y < sy; y++) {
          for (let x = 0; x < sx; x++) mean += tone[(cy * sy + y) * field.w + cx * sx + x]!;
        }
        mean *= inv;
      }
      let m = 0;
      for (let y = 0; y < sy; y++) {
        for (let x = 0; x < sx; x++) {
          const j = (cy * sy + y) * field.w + cx * sx + x;
          const lit = on === null ? tone[j]! > mean : on[j] === 1;
          if (lit) m |= 1 << (y * sx + x);
        }
      }
      masks[cy * cols + cx] = (m ^ flipMask) >>> 0;
    }
  }
  return masks;
}

/** fg = mean linear rgb of ON subcells, bg = mean of OFF; an empty side falls back to the cell mean. */
export function subcellColors(ctx: RenderContext, masks: Uint32Array): void {
  const { opts, cols, rows, field } = ctx;
  if (opts.colorMode === "none") return;
  const { sx, sy } = ctx.grid;
  const fg = new Float32Array(3);
  const bg = new Float32Array(3);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const i = cy * cols + cx;
      const mask = masks[i]!;
      fg.fill(0);
      bg.fill(0);
      let nOn = 0;
      for (let y = 0; y < sy; y++) {
        for (let x = 0; x < sx; x++) {
          const j = ((cy * sy + y) * field.w + cx * sx + x) * 3;
          const side = (mask >>> (y * sx + x)) & 1 ? fg : bg;
          if (side === fg) nOn++;
          side[0] = side[0]! + field.rgb[j]!;
          side[1] = side[1]! + field.rgb[j + 1]!;
          side[2] = side[2]! + field.rgb[j + 2]!;
        }
      }
      const total = sx * sy;
      const nOff = total - nOn;
      for (let c = 0; c < 3; c++) {
        const sum = fg[c]! + bg[c]!;
        fg[c] = nOn === 0 ? sum / total : fg[c]! / nOn;
        bg[c] = nOff === 0 ? sum / total : bg[c]! / nOff;
      }
      setCellColor(ctx.cells, i, fg, opts.colorMode === "fg" ? null : bg, opts.background);
    }
  }
}
