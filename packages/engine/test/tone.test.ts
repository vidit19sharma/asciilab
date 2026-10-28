import { expect, test } from "vitest";
import {
  createSubcellField,
  type RenderOptions,
  SRGB_TO_LINEAR,
  type SubcellField,
  toneField,
} from "./internal.ts";

type ToneOpts = Pick<RenderOptions, "luma" | "brightness" | "contrast" | "gamma">;
const DEFAULTS: ToneOpts = { luma: "rec709", brightness: 0, contrast: 0, gamma: 1 };

function field(rgbs: readonly (readonly [number, number, number])[]): SubcellField {
  const f = createSubcellField(rgbs.length, 1);
  for (const [i, c] of rgbs.entries()) f.rgb.set(c, i * 3);
  return f;
}

/** sRGB EOTF as a float: perceptual lightness → linear light. */
function decode(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function grey(perceptual: number): SubcellField {
  const l = decode(perceptual);
  return field([[l, l, l]]);
}

/** n greys evenly spaced in perceptual lightness. */
function greys(n: number): SubcellField {
  return field(
    Array.from({ length: n }, (_, i) => {
      const l = decode(i / (n - 1));
      return [l, l, l] as const;
    }),
  );
}

test("defaults: white 1, black 0, sRGB 128 is back at 128/255", () => {
  const g = SRGB_TO_LINEAR[128] ?? Number.NaN;
  const t = toneField(
    field([
      [1, 1, 1],
      [0, 0, 0],
      [g, g, g],
    ]),
    DEFAULTS,
  );
  expect(t[0]).toBeCloseTo(1, 6);
  expect(t[1]).toBe(0);
  expect(t[2]).toBeCloseTo(128 / 255, 5);
});

test("tone is perceptual: linear 0.5 → ~0.735, linear 0.214 → ~0.5", () => {
  const t = toneField(
    field([
      [0.5, 0.5, 0.5],
      [0.214, 0.214, 0.214],
    ]),
    DEFAULTS,
  );
  expect(t[0]).toBeCloseTo(0.735357, 5);
  expect(t[1]).toBeCloseTo(0.499956, 5);
});

test("tone is monotonic in linear luma", () => {
  const n = 256;
  const t = toneField(
    field(Array.from({ length: n }, (_, i) => [i / 255, i / 255, i / 255] as const)),
    DEFAULTS,
  );
  for (let i = 1; i < n; i++) expect(t[i]).toBeGreaterThan(t[i - 1] ?? 1);
});

test("rec601 and rec709 differ on pure green", () => {
  const f = field([[0, 1, 0]]);
  expect(toneField(f, DEFAULTS)[0]).toBeCloseTo(0.862481, 5);
  expect(toneField(f, { ...DEFAULTS, luma: "rec601" })[0]).toBeCloseTo(0.78999, 5);
});

test("contrast -1 collapses everything to 0.5", () => {
  for (const v of toneField(greys(11), { ...DEFAULTS, contrast: -1 }))
    expect(v).toBeCloseTo(0.5, 6);
});

test("contrast +1 pushes values to the extremes", () => {
  const t = toneField(greys(11), { ...DEFAULTS, contrast: 1 });
  expect(t[2]).toBe(0);
  expect(t[8]).toBe(1);
  // ×200 contrast amplifies Float32 rounding of the decoded grey.
  expect(t[5]).toBeCloseTo(0.5, 4);
});

test("brightness offsets then clamps", () => {
  const f = greys(5);
  expect(Array.from(toneField(f, { ...DEFAULTS, brightness: 1 }))).toEqual([1, 1, 1, 1, 1]);
  expect(Array.from(toneField(f, { ...DEFAULTS, brightness: -1 }))).toEqual([0, 0, 0, 0, 0]);
  expect(toneField(f, { ...DEFAULTS, brightness: 0.25 })[0]).toBeCloseTo(0.25, 6);
});

test("gamma applies t ** (1/g): < 1 darkens, > 1 brightens", () => {
  const f = grey(0.25);
  expect(toneField(f, { ...DEFAULTS, gamma: 2 })[0]).toBeCloseTo(0.5, 6);
  expect(toneField(f, { ...DEFAULTS, gamma: 0.5 })[0]).toBeCloseTo(0.0625, 6);
});

test.each<Partial<ToneOpts>>([
  { contrast: 1 },
  { contrast: -1 },
  { gamma: 0.2 },
  { gamma: 5 },
  { brightness: 1 },
  { brightness: -1 },
  { contrast: 0.7, brightness: -0.3, gamma: 3, luma: "rec601" },
])("extreme %o stays within [0, 1]", (opts) => {
  for (const v of toneField(greys(64), { ...DEFAULTS, ...opts })) {
    expect(Number.isFinite(v) && v >= 0 && v <= 1).toBe(true);
  }
});

test("reuses a matching out and replaces a mismatched one", () => {
  const f = greys(4);
  const out = new Float32Array(4);
  expect(toneField(f, DEFAULTS, out)).toBe(out);
  const other = toneField(f, DEFAULTS, new Float32Array(3));
  expect(other.length).toBe(4);
});

test("contrast is applied before brightness", () => {
  const t = toneField(grey(0.25), {
    luma: "rec709",
    contrast: 0.5,
    brightness: 0.25,
    gamma: 1,
  });
  expect(t[0]).toBeCloseTo(0, 6);
});
