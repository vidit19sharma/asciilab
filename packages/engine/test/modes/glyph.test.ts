import { describe, expect, test } from "vitest";
import { type Atlas, type AtlasJson, DEFAULT_ATLAS, loadAtlas } from "../../src/atlas.ts";
import {
  cellTargetMask,
  hammingShortlist,
  MIN_CONTRAST,
  renderGlyph,
  rgbError,
  shortlistBudget,
} from "../../src/modes/glyph.ts";
import { encodeSrgb } from "../../src/srgb.ts";
import { circle } from "../fixtures.ts";
import { frame, rgbAt } from "../helpers.ts";
import {
  createCellBuffer,
  type Frame,
  type RenderContext,
  type RenderOptions,
  render,
  resolveOptions,
  rowsFor,
  sampleFrame,
  subcellGrid,
  toneField,
} from "../internal.ts";

const LEFT = 0x33333333;
const RIGHT = 0xcccccccc;
const FULL = 0xffffffff;
const json: AtlasJson = {
  font: "test",
  cellW: 4,
  cellH: 8,
  threshold: 0.3,
  glyphs: { "32": 0, "9608": FULL, "9612": LEFT, "9616": RIGHT },
};
// Candidate indices: 0 = space, 1 = █, 2 = ▌, 3 = ▐.
const atlas = loadAtlas(json, " █▌▐");
const SPACE = 32;
const FULLB = 9608;
const LHALF = 9612;
const RHALF = 9616;

/** Same context render() builds, but lets the test pass its own atlas. */
function ctxFor(f: Frame, o: Partial<RenderOptions>): RenderContext {
  const opts = resolveOptions({ mode: "glyph", cellAspect: 0.5, ...o });
  const rows = rowsFor(f.width, f.height, opts.cols, opts.cellAspect);
  const grid = subcellGrid("glyph", opts.blockSet);
  const field = sampleFrame(f, opts.cols, rows, grid.sx, grid.sy, opts.background);
  return {
    opts,
    cols: opts.cols,
    rows,
    grid,
    field,
    tone: toneField(field, opts),
    flip: opts.invert !== (opts.background === "light"),
    ramp: [],
    cells: createCellBuffer(opts.cols, rows),
  };
}

function run(f: Frame, o: Partial<RenderOptions>, a: Atlas = atlas): RenderContext {
  const ctx = ctxFor(f, { cols: 1, ...o });
  renderGlyph(ctx, a);
  return ctx;
}

const W = 255;
const leftWhite = frame(8, 16, (x) => (x < 4 ? [W, W, W, 255] : [0, 0, 0, 255]));
const rightWhite = frame(8, 16, (x) => (x >= 4 ? [W, W, W, 255] : [0, 0, 0, 255]));
const dark = frame(8, 16, () => [0, 0, 0, 255]);
const bright = frame(8, 16, () => [W, W, W, 255]);

describe("cellTargetMask", () => {
  test("thresholds the 32 subcell tones at the cell mean (bit = y*4 + x)", () => {
    expect(cellTargetMask(ctxFor(leftWhite, { cols: 1 }), 0, 0)).toBe(LEFT);
    expect(cellTargetMask(ctxFor(rightWhite, { cols: 1 }), 0, 0)).toBe(RIGHT);
    const top = frame(8, 16, (_x, y) => (y < 2 ? [W, W, W, 255] : [0, 0, 0, 255]));
    expect(cellTargetMask(ctxFor(top, { cols: 1 }), 0, 0)).toBe(0xf);
  });

  test("all-equal tones → 0, with or without flip", () => {
    expect(cellTargetMask(ctxFor(bright, { cols: 1 }), 0, 0)).toBe(0);
    expect(cellTargetMask(ctxFor(bright, { cols: 1, invert: true }), 0, 0)).toBe(0);
  });

  test("a flat cell (tone range < 0.1) → 0 instead of a noise-amplified pattern", () => {
    const ramp = frame(8, 16, (x) => [200 + x, 200 + x, 200 + x, 255]);
    expect(cellTargetMask(ctxFor(ramp, { cols: 1 }), 0, 0)).toBe(0);
    const steep = frame(8, 16, (x) => [x * 32, x * 32, x * 32, 255]);
    expect(cellTargetMask(ctxFor(steep, { cols: 1 }), 0, 0)).toBe(RIGHT);
  });

  test("tone range 0.3 is NOT flat: MIN_CONTRAST is 0.1, not larger", () => {
    // Given: left half tone 0, right half tone ≈ 0.3 (sRGB 149 → linear ≈ 0.30).
    const f = frame(8, 16, (x) => (x >= 4 ? [149, 149, 149, 255] : [0, 0, 0, 255]));
    // Then
    expect(MIN_CONTRAST).toBe(0.1);
    expect(cellTargetMask(ctxFor(f, { cols: 1 }), 0, 0)).toBe(RIGHT);
  });

  test("flip is 1 - s, not a bit XOR: a subcell exactly at the mean stays off", () => {
    // Given: three linear levels — bits 0..7 = 0, bits 8..23 = 0.1 (== mean), bits 24..31 = 0.2,
    // stored sRGB-encoded (glyph mode decodes back; 0.1/0.2 keep the tie exact through f32).
    const ctx = ctxFor(dark, { cols: 1, invert: true });
    const mid = encodeSrgb(0.1);
    const top = encodeSrgb(0.2);
    for (let k = 0; k < 32; k++) ctx.tone[k] = k < 8 ? 0 : k < 24 ? mid : top;
    // Then: only the darkest subcells (1 - s above 1 - mean) are on; XOR would give 0x00ffffff.
    expect(cellTargetMask(ctx, 0, 0)).toBe(0xff);
  });

  test("flip maps s → 1 - s on the target", () => {
    expect(cellTargetMask(ctxFor(leftWhite, { cols: 1, invert: true }), 0, 0)).toBe(RIGHT);
  });

  test("addresses the requested cell of a multi-cell field", () => {
    const f = frame(16, 32, (x, y) =>
      x >= 8 && y >= 16 && x < 12 ? [W, W, W, 255] : [0, 0, 0, 255],
    );
    const ctx = ctxFor(f, { cols: 2 });
    expect(ctx.rows).toBe(2);
    expect(cellTargetMask(ctx, 1, 1)).toBe(LEFT);
    expect(cellTargetMask(ctx, 0, 1)).toBe(0);
  });
});

describe("hammingShortlist", () => {
  const idx = new Int32Array(8);

  test("each glyph enters once, by min(d, 32 - d), ties → lower index", () => {
    // target LEFT: ▌ d=0, ▐ d=32→0, space/█ d=16.
    const n = hammingShortlist(LEFT, atlas, 8, idx);
    expect(Array.from(idx.subarray(0, n))).toEqual([2, 3, 0, 1]);
  });

  test("a bright (all-zero) target still shortlists █ via 32 - d", () => {
    const n = hammingShortlist(0, atlas, 2, idx);
    expect(Array.from(idx.subarray(0, n))).toEqual([0, 1]);
  });

  test("returns at most budget entries", () => {
    expect(hammingShortlist(0, atlas, 1, idx)).toBe(1);
    expect(idx[0]).toBe(0);
  });

  test("workFactor 1 is exhaustive: the budget covers every glyph once", () => {
    const n = hammingShortlist(LEFT, atlas, shortlistBudget(1, atlas.size), idx);
    expect(n).toBe(atlas.size);
    expect([...idx.subarray(0, n)].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe("shortlistBudget", () => {
  test("max(1, round(workFactor * size)) with a fractional product rounding up", () => {
    expect(shortlistBudget(0.375, 4)).toBe(2); // round(1.5)
    expect(shortlistBudget(0, 4)).toBe(1);
    expect(shortlistBudget(0.5, 56)).toBe(28);
  });
});

describe("renderGlyph (synthetic atlas)", () => {
  test("left half white → ▌ with fg white, bg black in fg+bg", () => {
    const { cells } = run(leftWhite, { colorMode: "fg+bg" });
    expect(cells.glyphs[0]).toBe(LHALF);
    expect(rgbAt(cells.fg, 0)).toEqual([255, 255, 255]);
    expect(rgbAt(cells.bg, 0)).toEqual([0, 0, 0]);
  });

  test("right half white → ▐ on a fixed paper", () => {
    expect(run(rightWhite, { colorMode: "none" }).cells.glyphs[0]).toBe(RHALF);
    expect(run(rightWhite, { colorMode: "fg" }).cells.glyphs[0]).toBe(RHALF);
  });

  test("right half white in fg+bg: ▌ with swapped colours ties ▐ at zero error, lower index wins", () => {
    const { cells } = run(rightWhite, { colorMode: "fg+bg" });
    expect(cells.glyphs[0]).toBe(LHALF);
    expect(rgbAt(cells.fg, 0)).toEqual([0, 0, 0]);
    expect(rgbAt(cells.bg, 0)).toEqual([255, 255, 255]);
  });

  test("uniform dark → space; uniform bright → █ when the paper is fixed", () => {
    expect(run(dark, { colorMode: "none" }).cells.glyphs[0]).toBe(SPACE);
    expect(run(dark, { colorMode: "fg+bg" }).cells.glyphs[0]).toBe(SPACE);
    expect(run(bright, { colorMode: "none" }).cells.glyphs[0]).toBe(FULLB);
    expect(run(bright, { colorMode: "fg" }).cells.glyphs[0]).toBe(FULLB);
  });

  test("uniform bright in fg+bg: space on a white paper ties with █ and the lower code point wins", () => {
    const { cells } = run(bright, { colorMode: "fg+bg" });
    expect(cells.glyphs[0]).toBe(SPACE);
    expect(rgbAt(cells.bg, 0)).toEqual([255, 255, 255]);
  });

  test("workFactor 0 keeps a budget of 1: the Hamming-nearest entry wins", () => {
    // Uniform bright: target 0 → the only shortlisted entry is space (d = 0, index 0),
    // although █ (free ink) would fit with zero error with a larger budget.
    expect(run(bright, { colorMode: "fg", workFactor: 0 }).cells.glyphs[0]).toBe(SPACE);
    expect(run(bright, { colorMode: "fg", workFactor: 1 }).cells.glyphs[0]).toBe(FULLB);
  });

  test("budget = max(1, round(workFactor * size)): 0.25 * 4 = 1 entry, 0.5 * 4 = 2", () => {
    // Uniform bright target 0 shortlist: space, █, ... → 2 entries reach █.
    expect(run(bright, { colorMode: "fg", workFactor: 0.25 }).cells.glyphs[0]).toBe(SPACE);
    expect(run(bright, { colorMode: "fg", workFactor: 0.5 }).cells.glyphs[0]).toBe(FULLB);
  });

  test("a fractional budget product rounds: workFactor 0.375 * 4 = 1.5 → 2 entries reach █", () => {
    expect(run(bright, { colorMode: "fg", workFactor: 0.375 }).cells.glyphs[0]).toBe(FULLB);
  });

  test("flip with a fixed paper inverts the shape: left half white + invert → ▐", () => {
    // flip turns the target into RIGHT; ink must sit on the (now bright) right side because the
    // paper cannot move. ▐'s ink covers it with zero error.
    expect(run(leftWhite, { colorMode: "none", invert: true }).cells.glyphs[0]).toBe(RHALF);
  });

  test("flip with a free paper is colour-exact: output equals the non-flipped render", () => {
    // Target RIGHT; ▌ (free fg = white) and ▐ (free fg = black) both reproduce the cell exactly;
    // the tie goes to the lower candidate index, i.e. ▌ with fg white, bg black.
    const { cells } = run(leftWhite, { colorMode: "fg+bg", invert: true });
    expect(cells.glyphs[0]).toBe(LHALF);
    expect(rgbAt(cells.fg, 0)).toEqual([255, 255, 255]);
    expect(rgbAt(cells.bg, 0)).toEqual([0, 0, 0]);
  });

  test("colorMode fg: bg is the background colour", () => {
    const { cells } = run(leftWhite, { colorMode: "fg", background: "dark" });
    expect(cells.glyphs[0]).toBe(LHALF);
    expect(rgbAt(cells.fg, 0)).toEqual([255, 255, 255]);
    expect(rgbAt(cells.bg, 0)).toEqual([0, 0, 0]);
    const red = frame(8, 16, (x) => (x < 4 ? [W, 0, 0, 255] : [0, 0, 0, 255]));
    const light = run(red, { colorMode: "fg", background: "light" }).cells;
    expect(rgbAt(light.bg, 0)).toEqual([255, 255, 255]);
  });

  test("colorMode none: a flat cell picks the glyph whose coverage is nearest its mean tone", () => {
    // Synthetic coverage: space 0, █ 1, ▌/▐ 0.5 (popcount). sRGB 188 → linear tone ≈ 0.503.
    const grey = (v: number): Frame => frame(8, 16, () => [v, v, v, 255]);
    // ▌ (coverage 0.5) is nearer but structured: only ramp ∪ " ░▒▓█" glyphs are candidates.
    expect(run(grey(188), { colorMode: "none" }).cells.glyphs[0]).toBe(FULLB);
    expect(run(grey(60), { colorMode: "none" }).cells.glyphs[0]).toBe(SPACE);
    expect(run(grey(240), { colorMode: "none" }).cells.glyphs[0]).toBe(FULLB);
    // flip targets 1 - mean: bright → space.
    expect(run(grey(240), { colorMode: "none", invert: true }).cells.glyphs[0]).toBe(SPACE);
  });

  test("colorMode fg: a flat cell is still a tinted █ (ink colour is free)", () => {
    const grey = frame(8, 16, () => [188, 188, 188, 255]);
    expect(run(grey, { colorMode: "fg" }).cells.glyphs[0]).toBe(FULLB);
  });

  test("the coverage fallback leaves high-contrast cells to shape matching", () => {
    expect(run(leftWhite, { colorMode: "none" }).cells.glyphs[0]).toBe(LHALF);
  });

  test("deterministic across runs", () => {
    const f = frame(32, 64, (x, y) => [(x * 37 + y * 11) % 256, (x * y) % 256, (y * 7) % 256, 255]);
    const a = run(f, { cols: 4, colorMode: "fg+bg" }).cells;
    const b = run(f, { cols: 4, colorMode: "fg+bg" }).cells;
    expect(Array.from(a.glyphs)).toEqual(Array.from(b.glyphs));
    expect(Array.from(a.fg)).toEqual(Array.from(b.fg));
    expect(Array.from(a.bg)).toEqual(Array.from(b.bg));
  });
});

describe("render() glyph mode", () => {
  test("2×2 cells: dims and one glyph per cell", () => {
    const f = frame(16, 32, (x, y) => (x < 8 !== y < 16 ? [W, W, W, 255] : [0, 0, 0, 255]));
    const c = render(f, { mode: "glyph", cols: 2, cellAspect: 0.5, colorMode: "none" });
    expect([c.cols, c.rows, c.glyphs.length]).toEqual([2, 2, 4]);
    expect(Array.from(c.glyphs)).toEqual([SPACE, FULLB, FULLB, SPACE]);
  });

  test("real atlas, colorMode none: gradient row is a smooth coverage ramp", () => {
    const gradient = frame(256, 64, (x) => [x, x, x, 255]);
    const c = render(gradient, { mode: "glyph", cols: 32, cellAspect: 0.5, colorMode: "none" });
    const row = Array.from(c.glyphs.subarray(0, 32));
    const cov = row.map((g) => DEFAULT_ATLAS.coverage[DEFAULT_ATLAS.codepoints.indexOf(g)]!);
    for (let x = 1; x < 32; x++) expect(cov[x]!).toBeGreaterThanOrEqual(cov[x - 1]!);
    expect(row[0]).toBe(SPACE);
    expect(cov[31]!).toBeGreaterThanOrEqual(0.9);
    expect(new Set(row).size).toBeGreaterThanOrEqual(7);
    // Unstructured fallback: no half/partial blocks (other than █) and no box drawing.
    expect(row.filter((g) => g >= 0x2580 && g <= 0x2590 && g !== FULLB)).toEqual([]);
    expect(row.filter((g) => g >= 0x2500 && g <= 0x257f)).toEqual([]);
    expect(row).toContain(0x2592);
    expect(row).toContain(0x2593);
    const distinct = [...new Set(cov)];
    for (let i = 1; i < distinct.length; i++) {
      expect(distinct[i]! - distinct[i - 1]!).toBeLessThanOrEqual(0.3);
    }
  });

  test("real atlas: same-mask shade glyphs never beat █ on a flat bright cell", () => {
    // fg: █, ▒, ▓ share a mask so their tone error is equal → lowest code point █ wins.
    const bright = frame(8, 16, () => [W, W, W, 255]);
    const fg = render(bright, { mode: "glyph", cols: 1, cellAspect: 0.5, colorMode: "fg" });
    expect(fg.glyphs[0]).toBe(FULLB);
  });

  test("real atlas, fg+bg flat bright: space on white paper ties █/▒/▓ and wins (lowest code point)", () => {
    const bright = frame(8, 16, () => [W, W, W, 255]);
    const c = render(bright, { mode: "glyph", cols: 1, cellAspect: 0.5, colorMode: "fg+bg" });
    expect(c.glyphs[0]).toBe(SPACE);
    expect(rgbAt(c.bg, 0)).toEqual([255, 255, 255]);
  });

  test("honours glyphSet: ' █' on the circle yields only space and █", () => {
    const c = render(circle(), { mode: "glyph", cols: 48, cellAspect: 0.5, glyphSet: " █" });
    expect(new Set(c.glyphs)).toEqual(new Set([SPACE, FULLB]));
  });

  test("honours glyphSet: 'ab' yields only a and b", () => {
    const c = render(circle(), {
      mode: "glyph",
      cols: 48,
      cellAspect: 0.5,
      colorMode: "fg+bg",
      glyphSet: "ab",
    });
    expect(new Set(c.glyphs)).toEqual(new Set([0x61, 0x62]));
  });

  test("real atlas, colorMode fg: gradient still ends in █", () => {
    const gradient = frame(256, 64, (x) => [x, x, x, 255]);
    const c = render(gradient, { mode: "glyph", cols: 32, cellAspect: 0.5, colorMode: "fg" });
    expect(c.glyphs[31]).toBe(FULLB);
  });

  test("real atlas: gradient runs from space to a dense glyph", () => {
    const gradient = frame(256, 64, (x) => [x, x, x, 255]);
    const c = render(gradient, { mode: "glyph", cols: 32, cellAspect: 0.5, colorMode: "none" });
    for (let y = 0; y < c.rows; y++) {
      expect(c.glyphs[y * 32]).toBe(SPACE);
      expect(c.glyphs[y * 32 + 31]).toBe(FULLB);
    }
  });
});

test("render in glyph mode: a glyphSet with no atlas glyphs throws a glyphSet RangeError", () => {
  const fn = () => render(circle(), { mode: "glyph", cols: 8, glyphSet: "😀" });
  expect(fn).toThrow(RangeError);
  expect(fn).toThrow(/^glyphSet .*no renderable glyphs in the atlas/);
});

describe("rgbError", () => {
  test("a glyph and its inverse score bit-identically on wide-dynamic-range cells", () => {
    for (let seed = 1; seed <= 1000; seed++) {
      let state = seed;
      const lcg = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 2 ** 32;
      };
      const rgb = Float32Array.from({ length: 96 }, () => lcg() ** 12);
      const sums = new Float64Array(4);
      for (let k = 0; k < 32; k++) {
        const [r, g, b] = [rgb[k * 3]!, rgb[k * 3 + 1]!, rgb[k * 3 + 2]!];
        sums[0] = sums[0]! + r;
        sums[1] = sums[1]! + g;
        sums[2] = sums[2]! + b;
        sums[3] = sums[3]! + r * r + g * g + b * b;
      }
      const m = (lcg() * 2 ** 32) >>> 0;
      expect({ seed, err: rgbError(rgb, sums, m) }).toEqual({ seed, err: rgbError(rgb, sums, ~m) });
    }
  });
});
