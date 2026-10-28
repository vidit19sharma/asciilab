import { expect, test } from "vitest";
import { computeCalibratedRamp } from "../../src/lib/calibrate.ts";
import type { DrawCtx } from "../../src/lib/measureFont.ts";

/** A canvas whose ink count for a glyph is (code point − 96): a=1, b=2, c=3 … */
function fakeCtx(): DrawCtx {
  let last = 0;
  const ctx: DrawCtx = {
    canvas: { width: 1, height: 1 },
    font: "",
    fillStyle: "",
    textBaseline: "",
    measureText: () => ({ width: 0 }),
    clearRect: () => {},
    fillText: (s) => {
      last = (s.codePointAt(0) ?? 0) - 96;
    },
    getImageData: (_x, _y, w, h) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < last; i++) data[i * 4 + 3] = 255;
      return { data };
    },
  };
  return ctx;
}

test("computeCalibratedRamp re-sorts the ramp by measured ink when a ctx exists", () => {
  expect(computeCalibratedRamp("cab", "monospace", 16, fakeCtx())).toBe("abc");
});

test("computeCalibratedRamp returns null without a measuring ctx", () => {
  expect(computeCalibratedRamp("cab", "monospace", 16, null)).toBeNull();
});
