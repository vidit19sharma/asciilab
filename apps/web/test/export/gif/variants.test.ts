import type { CellBuffer } from "@asciilab/engine";
import { createCellBuffer, DEFAULT_OPTIONS } from "@asciilab/engine";
import { afterEach, expect, test } from "vitest";
import { renderVariants, variantDeps } from "../../../src/export/gif/variants.ts";

const real = { ...variantDeps };
afterEach(() => Object.assign(variantDeps, real));

test("aborting after the first seed render stops, disposes the client and rejects AbortError", async () => {
  const ac = new AbortController();
  let renders = 0;
  let disposed = 0;
  variantDeps.client = () => ({
    render: () => {
      renders++;
      ac.abort();
      return Promise.resolve<CellBuffer | null>(createCellBuffer(1, 1));
    },
    dispose: () => {
      disposed++;
    },
  });
  const frame = { width: 1, height: 1, data: new Uint8ClampedArray(4) };
  await expect(renderVariants(frame, DEFAULT_OPTIONS, 10, ac.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(renders).toBeLessThanOrEqual(1);
  expect(disposed).toBeGreaterThanOrEqual(1);
});
