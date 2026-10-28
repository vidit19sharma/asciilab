import type { RenderContext } from "../render.ts";
import { subcellColors, subcellMasks } from "./subcells.ts";

/** Indexed by 1×2 mask: bit0 = top, bit1 = bottom. */
export const HALF_BLOCKS: readonly number[] = [32, 0x2580, 0x2584, 0x2588];

/** Indexed by 2×2 mask: bit0 TL, bit1 TR, bit2 BL, bit3 BR. */
export const QUADRANT_BLOCKS: readonly number[] = [
  32, 0x2598, 0x259d, 0x2580, 0x2596, 0x258c, 0x259e, 0x259b, 0x2597, 0x259a, 0x2590, 0x259c,
  0x2584, 0x2599, 0x259f, 0x2588,
];

/** 2×3 mask (bit = y*2+x) → Unicode 13 sextant; half blocks and full/empty use legacy glyphs. */
export function sextantGlyph(mask: number): number {
  switch (mask) {
    case 0:
      return 32;
    case 21:
      return 0x258c;
    case 42:
      return 0x2590;
    case 63:
      return 0x2588;
    default:
      return 0x1fb00 + mask - 1 - (mask > 21 ? 1 : 0) - (mask > 42 ? 1 : 0);
  }
}

function glyphFor(ctx: RenderContext, mask: number): number {
  switch (ctx.opts.blockSet) {
    case "half":
      return HALF_BLOCKS[mask]!;
    case "quadrant":
      return QUADRANT_BLOCKS[mask]!;
    case "sextant":
      return sextantGlyph(mask);
    default: {
      const unreachable: never = ctx.opts.blockSet;
      throw new Error(`unreachable: ${String(unreachable)}`);
    }
  }
}

export function renderBlocks(ctx: RenderContext): void {
  const masks = subcellMasks(ctx, ctx.opts.colorMode === "fg+bg");
  for (let i = 0; i < masks.length; i++) ctx.cells.glyphs[i] = glyphFor(ctx, masks[i]!);
  subcellColors(ctx, masks);
}
