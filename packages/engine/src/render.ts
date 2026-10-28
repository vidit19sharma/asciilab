import { DEFAULT_ATLAS } from "./atlas.ts";
import { createCellBuffer } from "./cellbuffer.ts";
import { finalizeColors } from "./color.ts";
import { rowsFor, type SubcellGrid, subcellGrid } from "./geometry.ts";
import { renderBlocks } from "./modes/blocks.ts";
import { renderBraille } from "./modes/braille.ts";
import { renderEdge } from "./modes/edge.ts";
import { renderGlyph } from "./modes/glyph.ts";
import { renderTone } from "./modes/tone.ts";
import { resolveOptions } from "./options.ts";
import { cellAlpha, type SubcellField, sampleFrame } from "./sample.ts";
import { toneField } from "./tone.ts";
import { CELL_FLAG_TRANSPARENT, type CellBuffer, type Frame, type RenderOptions } from "./types.ts";

/** Everything a mode renderer needs; shared by all modes. */
export interface RenderContext {
  readonly opts: RenderOptions;
  readonly cols: number;
  readonly rows: number;
  readonly grid: SubcellGrid;
  readonly field: SubcellField;
  /** Per-SUBCELL tone, length field.w*field.h (equals per-cell for 1×1 modes). */
  readonly tone: Float32Array;
  /** opts.invert XOR light background: ramp indices are mirrored after quantization. */
  readonly flip: boolean;
  /** Code points of opts.ramp. */
  readonly ramp: readonly number[];
  readonly cells: CellBuffer;
}

/** Frame → CellBuffer. Reuses `out` when its dims match. */
export function render(
  frame: Frame,
  options: Partial<RenderOptions>,
  out?: CellBuffer,
): CellBuffer {
  const opts = resolveOptions(options);
  if (!(frame.width >= 1 && frame.height >= 1)) {
    throw new RangeError("frame width and height must be >= 1");
  }
  if (frame.data.length !== frame.width * frame.height * 4) {
    throw new RangeError(`frame.data length must be ${frame.width * frame.height * 4}`);
  }
  const cols = opts.cols;
  const rows = rowsFor(frame.width, frame.height, cols, opts.cellAspect);
  const grid = subcellGrid(opts.mode, opts.blockSet);
  const cells =
    out !== undefined && out.cols === cols && out.rows === rows
      ? out
      : createCellBuffer(cols, rows);
  cells.flags.fill(0);
  const field = sampleFrame(frame, cols, rows, grid.sx, grid.sy, opts.background);
  const ctx: RenderContext = {
    opts,
    cols,
    rows,
    grid,
    field,
    tone: toneField(field, opts),
    flip: opts.invert !== (opts.background === "light"),
    ramp: Array.from(opts.ramp, (c) => c.codePointAt(0)!),
    cells,
  };
  switch (opts.mode) {
    case "tone":
      renderTone(ctx);
      break;
    case "edge":
      renderEdge(ctx);
      break;
    case "braille":
      renderBraille(ctx);
      break;
    case "blocks":
      renderBlocks(ctx);
      break;
    case "glyph":
      renderGlyph(ctx, DEFAULT_ATLAS);
      break;
    default: {
      const unreachable: never = opts.mode;
      throw new Error(`unreachable: ${String(unreachable)}`);
    }
  }
  finalizeColors(cells, opts);
  if (opts.background === "transparent") {
    const alpha = cellAlpha(field, grid.sx, grid.sy);
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i]! < 0.5) {
        cells.glyphs[i] = 32;
        cells.flags[i] = cells.flags[i]! | CELL_FLAG_TRANSPARENT;
        cells.fg.fill(0, i * 3, i * 3 + 3);
        cells.bg.fill(0, i * 3, i * 3 + 3);
      }
    }
  }
  return cells;
}
