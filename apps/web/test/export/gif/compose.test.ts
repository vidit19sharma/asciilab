import { CELL_FLAG_TRANSPARENT, createCellBuffer } from "@asciilab/engine";
import { expect, test } from "vitest";
import { TONE } from "../../../src/export/gif/animations.ts";
import { type ComposeJob, composeColour, composeMono } from "../../../src/export/gif/compose.ts";
import { colourTables, inksFor } from "../../../src/export/gif/palette.ts";

/** 2×1 cells of 2×2 px; glyph "A" = levels [3, 0 / 0, 1]. */
function job(): ComposeJob {
  const cells = createCellBuffer(2, 1);
  cells.glyphs.set([0x41, 0x41]);
  return {
    plan: { cellW: 2, cellH: 2, fontPx: 2, width: 4, height: 2 },
    variants: [cells],
    atlas: new Map([[0x41, Uint8Array.of(3, 0, 0, 1)]]),
  };
}
const spec = (tones: number[], glow = 0) => ({ variant: 0, tones: Uint8Array.from(tones), glow });

test("mono: ink base 1, dim base 4, level offsets, plate 0", () => {
  expect([...composeMono(job(), spec([TONE.ink, TONE.dim]))]).toEqual([3, 0, 6, 0, 0, 1, 0, 4]);
});

test("mono: cursor fills its cell at full ink; hidden stays plate", () => {
  expect([...composeMono(job(), spec([TONE.cursor, TONE.hidden]))]).toEqual([
    3, 3, 0, 0, 3, 3, 0, 0,
  ]);
});

test("mono: Glow shifts the ink base by 3 per step", () => {
  expect([...composeMono(job(), spec([TONE.ink, TONE.ink], 2))].slice(0, 2)).toEqual([9, 0]);
});

test("colour fg+bg: opaque cells fill bg, transparent-flagged cells show the plate", () => {
  const j = job();
  const c = j.variants[0];
  if (c === undefined) throw new Error("no cells");
  c.fg.set([255, 255, 255, 255, 255, 255]);
  c.bg.set([200, 0, 0, 0, 0, 200]);
  c.flags[1] = CELL_FLAG_TRANSPARENT;
  const t = colourTables(j.variants, inksFor("dark", "light"), "fg+bg");
  const px = [...composeColour(j, spec([TONE.ink, TONE.ink]), t)].map((i) => t.palette[i]?.join());
  expect([px[0], px[1], px[3]]).toEqual(["255,255,255", "200,0,0", "0,0,0"]);
});
