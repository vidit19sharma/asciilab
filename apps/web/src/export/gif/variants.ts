import type { CellBuffer, Frame, RenderOptions } from "@asciilab/engine";
import type { RenderClient } from "../../app/controller.ts";
import { EngineClient } from "../../worker/client.ts";

export const SHIMMER_SEEDS = 4;

/** Spec §4: Shimmer re-dithers with noise at 0.5, seeds seed…seed+3, for the GIF only. */
export function shimmerOptions(o: RenderOptions, i: number): RenderOptions {
  return { ...o, dither: "noise", ditherStrength: 0.5, seed: o.seed + i };
}

/** Seam replaced in tests. A dedicated client: the main one is latest-wins (useThumbnails pattern). */
export const variantDeps: { client(): RenderClient & { dispose(): void } } = {
  client: () => new EngineClient(),
};

/** The four seed renders at `cols`, one at a time; null if a render was superseded. */
export async function renderVariants(
  frame: Frame,
  options: RenderOptions,
  cols: number,
): Promise<CellBuffer[] | null> {
  const client = variantDeps.client();
  try {
    const out: CellBuffer[] = [];
    for (let i = 0; i < SHIMMER_SEEDS; i++) {
      const cells = await client.render(i === 0 ? frame : null, {
        ...shimmerOptions(options, i),
        cols,
      });
      if (cells === null) return null;
      out.push(cells);
    }
    return out;
  } finally {
    client.dispose();
  }
}
