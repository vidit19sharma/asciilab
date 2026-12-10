import { createCellBuffer, DEFAULT_OPTIONS, type RenderOptions } from "@asciilab/engine";
import { afterEach, expect, test } from "vitest";
import { gifFileName, sampleCells } from "../../../src/export/gif/job.ts";
import { renderVariants, shimmerOptions, variantDeps } from "../../../src/export/gif/variants.ts";

const real = variantDeps.client;
afterEach(() => {
  variantDeps.client = real;
});

test("sampleCells shrinks to ≤ 24 columns keeping the aspect, copying glyph and colour", () => {
  const c = createCellBuffer(96, 40);
  c.glyphs.fill(0x2e);
  c.glyphs[0] = 0x40;
  c.fg.set([9, 8, 7]);
  const s = sampleCells(c, 24);
  expect([s.cols, s.rows, s.glyphs[0], s.glyphs[1], [...s.fg.subarray(0, 3)]]).toEqual([
    24,
    10,
    0x40,
    0x2e,
    [9, 8, 7],
  ]);
  expect(sampleCells(createCellBuffer(10, 4), 24).cols).toBe(10);
});

test("file name is asciilab-<animation>.gif", () => {
  expect(gifFileName("scanline")).toBe("asciilab-scanline.gif");
});

test("Shimmer forces noise dither at 0.5 and walks four seeds", async () => {
  expect(shimmerOptions({ ...DEFAULT_OPTIONS, seed: 7, dither: "atkinson" }, 2)).toMatchObject({
    dither: "noise",
    ditherStrength: 0.5,
    seed: 9,
  });
  const calls: Pick<RenderOptions, "seed" | "cols">[] = [];
  let disposed = false;
  variantDeps.client = () => ({
    render: async (_frame, o) => {
      calls.push({ seed: o.seed, cols: o.cols });
      return createCellBuffer(o.cols, 2);
    },
    dispose: () => {
      disposed = true;
    },
  });
  const frame = { width: 1, height: 1, data: new Uint8ClampedArray(4) };
  const out = await renderVariants(frame, { ...DEFAULT_OPTIONS, seed: 3 }, 24);
  expect(out?.map((c) => c.cols)).toEqual([24, 24, 24, 24]);
  expect(calls.map((c) => c.seed)).toEqual([3, 4, 5, 6]);
  expect(disposed).toBe(true);
});
