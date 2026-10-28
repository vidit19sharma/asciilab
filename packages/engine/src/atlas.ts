import { COVERAGE_JSON, GLYPH_ATLAS_JSON } from "./data/glyph-atlas.generated.ts";
import { DEFAULT_OPTIONS } from "./options.ts";

/** data/glyph-atlas.json: key = decimal code point, value = 4×8 mask, bit y*4+x (LSB first), 1 = ink. */
export interface AtlasJson {
  font: string;
  cellW: 4;
  cellH: 8;
  threshold: number;
  glyphs: Record<string, number>;
}

/** data/coverage.json: key = decimal code point, value = ink fraction 0..1. */
export interface CoverageJson {
  font: string;
  glyphs: Record<string, number>;
}

/** Glyph-match candidates; inverses are formed at match time (mask ^ 0xFFFFFFFF). */
export interface Atlas {
  readonly codepoints: Uint32Array;
  readonly masks: Uint32Array;
  /** Ink fraction 0..1 per candidate (coverage json, else popcount(mask) / 32). */
  readonly coverage: Float32Array;
  readonly size: number;
}

/** Set bits of a 32-bit mask. */
export function popcount(v: number): number {
  let x = v - ((v >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** Candidates = code points in both the atlas and glyphSet; identical masks keep the lowest code point. */
export function loadAtlas(json: AtlasJson, glyphSet: string, coverage?: CoverageJson): Atlas {
  const wanted = [...new Set(Array.from(glyphSet, (c) => c.codePointAt(0)!))]
    .filter((cp) => json.glyphs[String(cp)] !== undefined)
    .sort((a, b) => a - b);
  const seen = new Set<number>();
  const cps: number[] = [];
  const masks: number[] = [];
  const cov: number[] = [];
  for (const cp of wanted) {
    const mask = json.glyphs[String(cp)]! >>> 0;
    if (seen.has(mask)) continue;
    seen.add(mask);
    cps.push(cp);
    masks.push(mask);
    cov.push(coverage?.glyphs[String(cp)] ?? popcount(mask) / 32);
  }
  if (cps.length < 1) throw new RangeError("glyphSet has no glyphs present in the atlas");
  return {
    codepoints: Uint32Array.from(cps),
    masks: Uint32Array.from(masks),
    coverage: Float32Array.from(cov),
    size: cps.length,
  };
}

export const DEFAULT_ATLAS_JSON: AtlasJson = GLYPH_ATLAS_JSON;
export const DEFAULT_COVERAGE: CoverageJson = COVERAGE_JSON;
export const DEFAULT_ATLAS: Atlas = loadAtlas(
  DEFAULT_ATLAS_JSON,
  DEFAULT_OPTIONS.glyphSet,
  DEFAULT_COVERAGE,
);
