import type { RenderContext } from "../render.ts";
import { subcellColors, subcellMasks } from "./subcells.ts";

export const BRAILLE_BASE = 0x2800;

/** Row-major bit (y*2+x) → braille dot bit. Left column rows 0..3 → dots 1,2,3,7; right → 4,5,6,8. */
const DOT_BIT = [0, 3, 1, 4, 2, 5, 6, 7] as const;

/** Map a 2×4 row-major mask to the braille dot bitmask. */
export function brailleBits(mask: number): number {
  let bits = 0;
  for (let k = 0; k < 8; k++) if ((mask >>> k) & 1) bits |= 1 << DOT_BIT[k]!;
  return bits;
}

export function renderBraille(ctx: RenderContext): void {
  const masks = subcellMasks(ctx, ctx.opts.colorMode === "fg+bg");
  for (let i = 0; i < masks.length; i++)
    ctx.cells.glyphs[i] = BRAILLE_BASE + brailleBits(masks[i]!);
  subcellColors(ctx, masks);
}
