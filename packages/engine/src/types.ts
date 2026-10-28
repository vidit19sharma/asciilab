/** RGBA pixels, length = width*height*4, sRGB, straight alpha. */
export interface Frame {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface CellBuffer {
  cols: number;
  rows: number;
  /** Unicode codepoint per cell, length cols*rows. */
  glyphs: Uint32Array;
  /** RGB per cell, length cols*rows*3. */
  fg: Uint8Array;
  /** RGB per cell, length cols*rows*3. */
  bg: Uint8Array;
  /** Per-cell bit flags; see CELL_FLAG_*. */
  flags: Uint8Array;
}

export const MODES: readonly ["tone", "edge", "braille", "blocks", "glyph"] = [
  "tone",
  "edge",
  "braille",
  "blocks",
  "glyph",
] as const;
export const DITHERS: readonly [
  "none",
  "bayer2",
  "bayer4",
  "bayer8",
  "noise",
  "floyd-steinberg",
  "atkinson",
] = ["none", "bayer2", "bayer4", "bayer8", "noise", "floyd-steinberg", "atkinson"] as const;
export const COLOR_MODES: readonly ["none", "fg", "fg+bg"] = ["none", "fg", "fg+bg"] as const;
export const COLOR_DEPTHS: readonly [16, 256, "truecolor"] = [16, 256, "truecolor"] as const;
export const BACKGROUNDS: readonly ["dark", "light", "transparent"] = [
  "dark",
  "light",
  "transparent",
] as const;
export const BLOCK_SETS: readonly ["half", "quadrant", "sextant"] = [
  "half",
  "quadrant",
  "sextant",
] as const;
export const LUMAS: readonly ["rec709", "rec601"] = ["rec709", "rec601"] as const;

export type Mode = (typeof MODES)[number];
export type Dither = (typeof DITHERS)[number];
export type ColorMode = (typeof COLOR_MODES)[number];
export type ColorDepth = (typeof COLOR_DEPTHS)[number];
export type Background = (typeof BACKGROUNDS)[number];
export type BlockSet = (typeof BLOCK_SETS)[number];
export type Luma = (typeof LUMAS)[number];

export interface RenderOptions {
  mode: Mode;
  cols: number;
  cellAspect: number;
  ramp: string;
  invert: boolean;
  brightness: number;
  contrast: number;
  gamma: number;
  luma: Luma;
  dither: Dither;
  ditherStrength: number;
  colorMode: ColorMode;
  colorDepth: ColorDepth;
  background: Background;
  blockSet: BlockSet;
  edgeThreshold: number;
  edgeBlend: number;
  /**
   * Glyph-mode candidates. Options only check it is non-empty; membership in the atlas is
   * validated at render time in glyph mode (none present → RangeError starting with `glyphSet`).
   */
  glyphSet: string;
  workFactor: number;
  seed: number;
}

/** flags bit0: source alpha < 0.5 and background === 'transparent'. */
export const CELL_FLAG_TRANSPARENT = 1;
