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

/** The four seed renders at `cols`, one at a time; null if a render was superseded.
 * Aborting disposes the client at once (its in-flight render dies) and rejects with AbortError. */
export async function renderVariants(
  frame: Frame,
  options: RenderOptions,
  cols: number,
  signal?: AbortSignal,
): Promise<CellBuffer[] | null> {
  signal?.throwIfAborted();
  const client = variantDeps.client();
  const dispose = (): void => client.dispose();
  signal?.addEventListener("abort", dispose, { once: true });
  try {
    const out: CellBuffer[] = [];
    for (let i = 0; i < SHIMMER_SEEDS; i++) {
      signal?.throwIfAborted();
      let cells: CellBuffer | null;
      try {
        cells = await client.render(i === 0 ? frame : null, {
          ...shimmerOptions(options, i),
          cols,
        });
      } catch (err) {
        signal?.throwIfAborted(); // the abort's dispose killed this render: report the abort
        throw err;
      }
      signal?.throwIfAborted();
      if (cells === null) return null;
      out.push(cells);
    }
    return out;
  } finally {
    signal?.removeEventListener("abort", dispose);
    client.dispose();
  }
}
