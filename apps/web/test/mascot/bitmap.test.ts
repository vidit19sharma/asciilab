// @vitest-environment happy-dom
// apps/web/test/mascot/bitmap.test.ts
import { describe, expect, test } from "vitest";
import { BASE_POSE, glyphBitmap, glyphSvg, H, W } from "../../scripts/gen-mascot.ts";

const alpha = (f: { data: Uint8ClampedArray }, x: number, y: number): number =>
  f.data[(y * W + x) * 4 + 3]!;
const luma = (f: { data: Uint8ClampedArray }, x: number, y: number): number =>
  f.data[(y * W + x) * 4]!;
const firstOpaqueRow = (f: { data: Uint8ClampedArray }, x: number): number => {
  for (let y = 0; y < H; y++) if (alpha(f, x, y) > 0) return y;
  return -1;
};

describe("glyphBitmap", () => {
  const base = glyphBitmap();

  test("is a 128×168 RGBA frame", () => {
    expect([base.width, base.height, base.data.length]).toEqual([128, 168, 128 * 168 * 4]);
  });

  test("outside the silhouette is transparent, the belly opaque and bright", () => {
    expect(alpha(base, 0, 0)).toBe(0);
    expect(alpha(base, 127, 167)).toBe(0);
    expect(alpha(base, 64, 100)).toBe(255);
    expect(luma(base, 64, 88)).toBeGreaterThan(240);
  });

  test("the rim never drops below the 0.18 luminance floor", () => {
    let min = 255;
    for (let i = 0; i < base.data.length; i += 4) {
      if (base.data[i + 3]! > 0) min = Math.min(min, base.data[i]!);
    }
    expect(min).toBeGreaterThanOrEqual(Math.round(255 * 0.18) - 1);
  });

  test("open eyes are punched holes; closed eyes are filled", () => {
    expect(alpha(base, 47, 58)).toBe(0);
    expect(alpha(base, 81, 58)).toBe(0);
    expect(alpha(glyphBitmap({ ...BASE_POSE, eyes: "closed" }), 47, 58)).toBe(255);
  });

  test("a glance shifts the eye holes 2 px right", () => {
    const glance = glyphBitmap({ ...BASE_POSE, eyeShift: 2 });
    expect(alpha(base, 52, 58)).toBe(255);
    expect(alpha(glance, 52, 58)).toBe(0);
  });

  test("squint eyes punch a chevron apex; slit eyes are a 6 px band", () => {
    expect(alpha(glyphBitmap({ ...BASE_POSE, eyes: "squint" }), 47, 52)).toBeLessThan(64);
    const slit = glyphBitmap({ ...BASE_POSE, eyes: "slit" });
    expect(alpha(slit, 47, 55)).toBe(0);
    expect(alpha(slit, 47, 60)).toBe(0);
    expect(alpha(slit, 47, 54)).toBe(255);
    expect(alpha(slit, 47, 61)).toBe(255);
  });

  test("squash 0.9 deflates the body toward the bottom edge", () => {
    expect(firstOpaqueRow(base, 64)).toBe(8);
    expect(firstOpaqueRow(glyphBitmap({ ...BASE_POSE, squash: 0.9 }), 64)).toBeGreaterThanOrEqual(
      23,
    );
  });
});

describe("glyphSvg", () => {
  const doc = new DOMParser().parseFromString(glyphSvg(), "image/svg+xml");

  test("is well-formed SVG with the silhouette drawn twice (glow + body)", () => {
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.documentElement.tagName).toBe("svg");
    expect(doc.querySelectorAll("path")).toHaveLength(2);
  });

  test("both glow and body are masked by the eye cut-outs, on the bitmap's silhouette", () => {
    const paths = [...doc.querySelectorAll("path")];
    for (const p of paths) expect(p.getAttribute("mask")).toBe("url(#m)");
    expect(paths[1]!.getAttribute("d")).toMatch(/^M14 140L14 58A50 50 0 0 1 114 58/);
  });

  test("its eye cut-outs sit on the bitmap's eye holes", () => {
    const eyes = [...doc.querySelectorAll("mask ellipse")];
    expect(eyes).toHaveLength(2);
    const base = glyphBitmap();
    for (const e of eyes) {
      const x = Number(e.getAttribute("cx"));
      const y = Number(e.getAttribute("cy"));
      expect(alpha(base, Math.floor(x), Math.floor(y))).toBe(0);
    }
  });
});
