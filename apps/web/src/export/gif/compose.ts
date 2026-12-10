import type { CellBuffer } from "@asciilab/engine";
import { type FrameSpec, TONE } from "./animations.ts";
import type { ColourTables } from "./palette.ts";
import type { GifPlan } from "./plan.ts";

/** Code point → cellW × cellH coverage levels 0–3 (space has no entry). */
export type Atlas = ReadonlyMap<number, Uint8Array>;

export interface ComposeJob {
  readonly plan: GifPlan;
  readonly variants: readonly CellBuffer[];
  readonly atlas: Atlas;
}

/** Calls `paint(level, px)` for every pixel of cell `i` (level 0 = no ink). */
function eachPixel(
  job: ComposeJob,
  cells: CellBuffer,
  i: number,
  paint: (level: number, px: number) => void,
): void {
  const { cellW, cellH, width } = job.plan;
  const x0 = (i % cells.cols) * cellW;
  const y0 = Math.floor(i / cells.cols) * cellH;
  const mask = job.atlas.get(cells.glyphs[i] ?? 0x20);
  for (let y = 0; y < cellH; y++)
    for (let x = 0; x < cellW; x++) paint(mask?.[y * cellW + x] ?? 0, (y0 + y) * width + x0 + x);
}

/** Mono layout (palette.ts): 0 plate; ink base 1 + 3·glow; dim base 4; cursor = ink level 3. */
export function composeMono(job: ComposeJob, spec: FrameSpec): Uint8Array {
  const out = new Uint8Array(job.plan.width * job.plan.height);
  const cells = job.variants[spec.variant] ?? job.variants[0];
  if (cells === undefined) return out;
  const inkBase = 1 + 3 * spec.glow;
  for (let i = 0; i < cells.cols * cells.rows; i++) {
    const tone = spec.tones[i];
    if (tone === TONE.hidden) continue;
    const base = tone === TONE.dim ? 4 : inkBase;
    eachPixel(job, cells, i, (level, px) => {
      if (tone === TONE.cursor) out[px] = inkBase + 2;
      else if (level > 0) out[px] = base + level - 1;
    });
  }
  return out;
}

/** Colour: every visible cell paints its bg (level 0) and ink levels from its table row. */
export function composeColour(job: ComposeJob, spec: FrameSpec, t: ColourTables): Uint8Array {
  const out = new Uint8Array(job.plan.width * job.plan.height).fill(t.plate);
  const cells = job.variants[spec.variant] ?? job.variants[0];
  const table = t.tables[spec.variant] ?? t.tables[0];
  if (cells === undefined || table === undefined) return out;
  for (let i = 0; i < cells.cols * cells.rows; i++) {
    const tone = spec.tones[i];
    if (tone === TONE.hidden) continue;
    const row = i * 8 + (tone === TONE.dim ? 4 : 0);
    eachPixel(job, cells, i, (level, px) => {
      out[px] = table[tone === TONE.cursor ? i * 8 + 3 : row + level] ?? t.plate;
    });
  }
  return out;
}
