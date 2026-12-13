import type { CellBuffer } from "@asciilab/engine";
import type { JSX } from "react";
import { ANIMATIONS, type AnimationId, GLOW_STEPS, TONE } from "../export/gif/animations.ts";
import { sampleCells } from "../export/gif/job.ts";
import { DIM, type Inks, mix, type Rgb } from "../export/gif/palette.ts";

/** The preview window: ≤ 15 × 8 cells of 6 px mono at line-height 1 (≤ 54 × 48 px). */
const PREVIEW_COLS = 15;
const PREVIEW_ROWS = 8;

/** The current cells, nearest-sampled to fit the preview window with their aspect kept. */
export function previewCells(cells: CellBuffer): CellBuffer {
  const fit = Math.floor((PREVIEW_ROWS * cells.cols) / cells.rows);
  return sampleCells(cells, Math.max(1, Math.min(PREVIEW_COLS, fit)));
}

interface PreviewRow {
  readonly text: string;
  readonly dim: boolean;
}

/** Preview of `id` at tick `k`: hidden → space, cursor → █; a row is dim when its cells are. */
export function previewRows(
  cells: CellBuffer,
  variants: readonly CellBuffer[] | null,
  id: AnimationId,
  k: number,
): { rows: PreviewRow[]; glow: number; src: CellBuffer } {
  const a = ANIMATIONS[id];
  const grid = a.variants > 1 ? (variants?.[0] ?? cells) : cells;
  const spec = a.frame(grid, k % a.frames);
  const src = a.variants > 1 ? (variants?.[spec.variant] ?? grid) : cells;
  const rows: PreviewRow[] = [];
  for (let r = 0; r < grid.rows; r++) {
    let text = "";
    for (let c = 0; c < grid.cols; c++) {
      const i = r * grid.cols + c;
      const tone = spec.tones[i];
      text +=
        tone === TONE.hidden
          ? " "
          : tone === TONE.cursor
            ? "█"
            : String.fromCodePoint(src.glyphs[i] || 0x20);
    }
    rows.push({ text, dim: spec.tones[r * grid.cols] === TONE.dim });
  }
  return { rows, glow: spec.glow, src };
}

const rgb = (c: Rgb): string => `rgb(${c[0]} ${c[1]} ${c[2]})`;

interface Run {
  readonly text: string;
  readonly color: string;
}

/** Row `r` of a colour preview as runs of one fg each (dim rows mixed toward the plate). */
function colourRuns(row: PreviewRow, at: { src: CellBuffer; r: number; plate: Rgb }): Run[] {
  const { src, r, plate } = at;
  const runs: Run[] = [];
  let text = "";
  let color = "";
  [...row.text].forEach((ch, c) => {
    const i = (r * src.cols + c) * 3;
    const fg: Rgb = [src.fg[i] ?? 0, src.fg[i + 1] ?? 0, src.fg[i + 2] ?? 0];
    const next = ch === " " && color !== "" ? color : rgb(row.dim ? mix(plate, fg, DIM) : fg);
    if (next !== color && text !== "") {
      runs.push({ text, color });
      text = "";
    }
    color = next;
    text += ch;
  });
  if (text !== "") runs.push({ text, color });
  return runs;
}

/** The GIF's own plate, ink and dim; Glow's ink is its ramp step, dim → accent. */
function tileColours(
  inks: Inks,
  id: AnimationId,
  glow: number,
): Record<"plate" | "ink" | "dim", string> {
  const dim = mix(inks.plate, inks.ink, DIM);
  const ink = id === "glow" ? mix(dim, inks.accent, glow / (GLOW_STEPS - 1)) : inks.ink;
  return { plate: rgb(inks.plate), ink: rgb(ink), dim: rgb(dim) };
}

/** One animation's tile at tick `tick`; `inks: null` draws it in the disabled tokens. */
export function GifPreview(props: {
  cells: CellBuffer | null;
  variants: readonly CellBuffer[] | null;
  id: AnimationId;
  tick: number;
  inks: Inks | null;
  /** Colour render: each glyph shows its cell fg (spec §3.3). */
  colour: boolean;
  /** Tile box (size) classes, e.g. "h-12 w-16". */
  className: string;
}): JSX.Element {
  const { cells, inks } = props;
  const pv = cells === null ? null : previewRows(cells, props.variants, props.id, props.tick);
  const c = inks === null ? null : tileColours(inks, props.id, pv?.glow ?? 0);
  return (
    <span
      aria-hidden="true"
      data-preview
      style={c === null ? undefined : { backgroundColor: c.plate, color: c.ink }}
      className={`grid ${props.className} shrink-0 place-items-center overflow-hidden rounded-10 ring-1 ring-line ring-inset select-none ${c === null ? "bg-surface-2 text-text-3" : ""}`}
    >
      <span className="font-mono text-[6px] leading-none tracking-normal whitespace-pre [font-variant-ligatures:none]">
        {pv?.rows.map((r, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional and fixed per grid
          <span key={i} style={r.dim && c !== null ? { color: c.dim } : undefined}>
            {props.colour && inks !== null
              ? colourRuns(r, { src: pv.src, r: i, plate: inks.plate }).map((run, j) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: runs are positional within a row
                  <span key={j} data-run style={{ color: run.color }}>
                    {run.text}
                  </span>
                ))
              : r.text}
            {"\n"}
          </span>
        ))}
      </span>
    </span>
  );
}
