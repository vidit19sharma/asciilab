import { render } from "@asciilab/engine";
import { afterEach, expect, test, vi } from "vitest";
import { documentStyle } from "../../src/export/html.ts";
import { rasterizePng } from "../../src/export/rasterize.ts";

afterEach(() => vi.unstubAllGlobals());

test.each([
  ["dark", "#ededf0"],
  ["light", "#161618"],
] as const)("documentStyle: transparent on the %s theme inks %s", (theme, ink) => {
  expect(documentStyle("transparent", "monospace", theme).color).toBe(ink);
});

test("documentStyle: dark/light backgrounds ignore the theme; default is today's ink", () => {
  expect(documentStyle("dark", "m", "light").color).toBe(documentStyle("dark", "m", "dark").color);
  expect(documentStyle("light", "m", "dark").color).toBe("#161618");
  expect(documentStyle("transparent", "m").color).toBe("#161618");
});

/** OffscreenCanvas stand-in that records the fill style of every fillText call. */
function fakeCanvas(): string[] {
  const inks: string[] = [];
  class Fake {
    width: number;
    height: number;
    constructor(w: number, h: number) {
      this.width = w;
      this.height = h;
    }
    getContext() {
      const ctx = {
        fillStyle: "",
        font: "",
        textBaseline: "",
        fillRect: () => undefined,
        fillText: () => inks.push(ctx.fillStyle),
      };
      return ctx;
    }
    convertToBlob() {
      return Promise.resolve(new Blob());
    }
  }
  vi.stubGlobal("OffscreenCanvas", Fake);
  return inks;
}

const cells = render(
  { width: 4, height: 4, data: new Uint8ClampedArray(64).fill(255) },
  { cols: 4, background: "transparent" },
);

test.each([
  ["dark", "#ededf0"],
  ["light", "#161618"],
] as const)("rasterizePng: transparent on the %s theme inks %s", async (theme, ink) => {
  const inks = fakeCanvas();
  await rasterizePng(cells, {
    fontFamily: "monospace",
    fontSize: 12,
    scale: 1,
    background: "transparent",
    transparent: true,
    colorMode: "none",
    theme,
    measure: () => ({ w: 7, h: 14, aspect: 0.5 }),
  });
  expect(inks.length).toBeGreaterThan(0);
  expect(new Set(inks)).toEqual(new Set([ink]));
});
