import { createCellBuffer } from "@asciilab/engine";
import { expect, test } from "vitest";
import { ANIMATIONS } from "../../../src/export/gif/animations.ts";
import { inksFor } from "../../../src/export/gif/palette.ts";
import { type GifJob, runGifJob } from "../../../src/export/gif/run.ts";
import { decodeGif } from "./decodeGif.ts";

function job(animation: GifJob["animation"], colorMode: GifJob["colorMode"] = "none"): GifJob {
  const cells = createCellBuffer(6, 4);
  cells.glyphs.fill(0x41);
  cells.fg.fill(180);
  return {
    animation,
    colorMode,
    grid: { cols: 6, rows: 4 },
    plan: { cellW: 2, cellH: 2, fontPx: 2, width: 12, height: 8 },
    variants: Array.from({ length: ANIMATIONS[animation].variants }, () => cells),
    atlas: new Map([[0x41, Uint8Array.of(3, 1, 2, 0)]]),
    inks: inksFor("dark", "light"),
  };
}

async function bytesOf(j: GifJob, progress: number[] = []): Promise<Uint8Array> {
  const blob = runGifJob(j, (done) => progress.push(done));
  expect(blob.type).toBe("image/gif");
  return new Uint8Array(await blob.arrayBuffer());
}

test("Develop: merged holds, looping, every frame reported once", async () => {
  const progress: number[] = [];
  const gif = decodeGif(await bytesOf(job("develop"), progress));
  expect(progress).toEqual(Array.from({ length: 36 }, (_, k) => k + 1));
  expect(gif.loops).toBe(true);
  expect(gif.frames.length).toBeLessThan(36);
  expect(gif.frames.reduce((n, f) => n + f.delayCs, 0)).toBe(36 * 8);
});

test("every animation encodes mono; colour encodes all but Glow", async () => {
  for (const id of Object.keys(ANIMATIONS) as GifJob["animation"][]) {
    expect(decodeGif(await bytesOf(job(id))).frames.length).toBeGreaterThan(0);
  }
  const colour = decodeGif(await bytesOf(job("scanline", "fg+bg")), true);
  expect(colour.paletteSize).toBeLessThanOrEqual(256);
  expect(colour.planes.length).toBe(colour.frames.length);
});
