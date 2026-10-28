import { describe, expect, test } from "vitest";
import {
  type AtlasJson,
  DEDUPE_COVERAGE_EPSILON,
  DEFAULT_ATLAS,
  DEFAULT_ATLAS_JSON,
  DEFAULT_COVERAGE,
  loadAtlas,
} from "../src/atlas.ts";

const LEFT = 0x33333333;
const RIGHT = 0xcccccccc;
const FULL = 0xffffffff;
const synthetic: AtlasJson = {
  font: "test",
  cellW: 4,
  cellH: 8,
  threshold: 0.3,
  glyphs: { "32": 0, "9608": FULL, "9612": LEFT, "9616": RIGHT, "65": FULL },
};

describe("loadAtlas", () => {
  test("dedupes identical masks keeping the lowest code point, sorted ascending", () => {
    const a = loadAtlas(synthetic, " █▌▐A");
    // "A" (65) duplicates █ (9608): the LOWER code point wins, so 9608 is dropped.
    expect(Array.from(a.codepoints)).toEqual([32, 65, 9612, 9616]);
    expect(Array.from(a.masks)).toEqual([0, FULL, LEFT, RIGHT]);
    expect(a.size).toBe(4);
  });

  test("identical mask with coverage within DEDUPE_COVERAGE_EPSILON is dropped; survivor keeps its coverage", () => {
    // Given: "A" (65) and █ (9608) share a mask; coverage differs by 0.02 < epsilon.
    const cov = { font: "test", glyphs: { "32": 0, "65": 0.97, "9608": 0.99, "9612": 0.5 } };
    // When
    const a = loadAtlas(synthetic, " █▌▐A", cov);
    // Then: 9608 dropped, 65 keeps ITS coverage; ▐ (absent from the json) falls back to 16/32.
    expect(Array.from(a.codepoints)).toEqual([32, 65, 9612, 9616]);
    expect(Array.from(a.coverage)).toEqual([0, Math.fround(0.97), 0.5, 0.5]);
  });

  test("identical mask with coverage differing by >= DEDUPE_COVERAGE_EPSILON keeps both", () => {
    // Given: same mask, coverage 0.52 vs 0.99 (like ▒ vs █).
    const cov = { font: "test", glyphs: { "32": 0, "65": 0.52, "9608": 0.99 } };
    // When
    const a = loadAtlas(synthetic, " █A", cov);
    // Then
    expect(Array.from(a.codepoints)).toEqual([32, 65, 9608]);
    expect(Array.from(a.masks)).toEqual([0, FULL, FULL]);
    expect(DEDUPE_COVERAGE_EPSILON).toBe(0.05);
    expect(0.99 - 0.52).toBeGreaterThanOrEqual(DEDUPE_COVERAGE_EPSILON);
  });

  test("the epsilon boundary: a difference of exactly epsilon keeps both", () => {
    const cov = { font: "test", glyphs: { "65": 0.5, "9608": 0.55 } };
    const a = loadAtlas(synthetic, "█A", cov);
    expect(Array.from(a.codepoints)).toEqual([65, 9608]);
  });

  test("without a coverage json, coverage = popcount(mask) / 32", () => {
    const a = loadAtlas({ ...synthetic, glyphs: { "32": 0, "65": 0xf, "9608": FULL } }, " A█");
    expect(Array.from(a.coverage)).toEqual([0, 0.125, 1]);
  });

  test("code points absent from glyphSet are excluded", () => {
    const a = loadAtlas(synthetic, " ▌");
    expect(Array.from(a.codepoints)).toEqual([32, 9612]);
  });

  test("glyphSet characters missing from the atlas are ignored", () => {
    const a = loadAtlas(synthetic, " ▌Z");
    expect(Array.from(a.codepoints)).toEqual([32, 9612]);
  });

  test("no survivors → RangeError", () => {
    expect(() => loadAtlas(synthetic, "xyz")).toThrow(RangeError);
    expect(() => loadAtlas(synthetic, "xyz")).toThrow(/^glyphSet/);
  });
});

describe("generated atlas data", () => {
  test("contains the core glyphs", () => {
    for (const k of ["32", "9608", "9612", "9616", "47", "92", "124", "45", "95"]) {
      expect(DEFAULT_ATLAS_JSON.glyphs[k]).toBeTypeOf("number");
    }
    expect(DEFAULT_ATLAS_JSON.glyphs["32"]).toBe(0);
    expect(DEFAULT_ATLAS_JSON.glyphs["9608"]).toBe(FULL);
    expect(DEFAULT_ATLAS_JSON.glyphs["9612"]).toBe(LEFT);
    expect(DEFAULT_ATLAS_JSON.glyphs["9616"]).toBe(RIGHT);
  });

  test("coverage orders . < : < @ and spans space..full block", () => {
    const c = DEFAULT_COVERAGE.glyphs;
    expect(c["32"]).toBe(0);
    expect(c["9608"]).toBeGreaterThanOrEqual(0.95);
    expect(c["46"]).toBeLessThan(0.1);
    expect(c["46"]!).toBeLessThan(c["58"]!);
    expect(c["58"]!).toBeLessThan(c["64"]!);
  });

  test("default atlas keeps most of the default glyph set", () => {
    expect(DEFAULT_ATLAS.size).toBe(56);
    // The default set is mask-unique enough that nothing is deduped; ▒ ▓ stay (distinct coverage).
    expect(Array.from(DEFAULT_ATLAS.codepoints)).toEqual(expect.arrayContaining([0x2592, 0x2593]));
    const cps = Array.from(DEFAULT_ATLAS.codepoints);
    expect(cps).toEqual([...cps].sort((a, b) => a - b));
  });
});
