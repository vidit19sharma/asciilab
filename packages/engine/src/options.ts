import {
  BACKGROUNDS,
  BLOCK_SETS,
  COLOR_DEPTHS,
  COLOR_MODES,
  DITHERS,
  LUMAS,
  MODES,
  type RenderOptions,
} from "./types.ts";

export const RAMP_STANDARD = " .:-=+*#%@";

/**
 * Glyph-match candidates (spec §3.1): the standard ramp, all block elements U+2580–U+259F, then
 * box drawing. No letters: a thresholded 4×8 mask of a letter does not read as that letter.
 */
export const DEFAULT_GLYPH_SET: string = `${RAMP_STANDARD}▀▁▂▃▄▅▆▇█▉▊▋▌▍▎▏▐░▒▓▔▕▖▗▘▙▚▛▜▝▞▟─│┌┐└┘├┤┬┴┼╱╲╳`;

export const DEFAULT_OPTIONS: Readonly<RenderOptions> = Object.freeze({
  mode: "tone",
  cols: 120,
  cellAspect: 0.5,
  ramp: RAMP_STANDARD,
  invert: false,
  brightness: 0,
  contrast: 0,
  gamma: 1,
  luma: "rec709",
  dither: "none",
  ditherStrength: 1,
  colorMode: "none",
  colorDepth: "truecolor",
  background: "dark",
  blockSet: "quadrant",
  edgeThreshold: 0.25,
  edgeBlend: 0.6,
  glyphSet: DEFAULT_GLYPH_SET,
  workFactor: 0.5,
  seed: 0,
});

function inRange(name: string, value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !(value >= min && value <= max)) {
    throw new RangeError(`${name} must be a number in ${min}..${max}`);
  }
  return value;
}

function intInRange(name: string, value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be an integer in ${min}..${max}`);
  }
  return value;
}

function safeInt(name: string, value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new RangeError(`${name} must be a safe integer`);
  }
  return value;
}

function minCodePoints(name: string, value: unknown, min: number): string {
  if (typeof value !== "string" || Array.from(value).length < min) {
    throw new RangeError(`${name} must be a string of at least ${min} code point(s)`);
  }
  return value;
}

function bool(name: string, value: unknown): boolean {
  if (typeof value !== "boolean") throw new RangeError(`${name} must be a boolean`);
  return value;
}

function oneOf<T>(name: string, value: unknown, allowed: readonly T[]): T {
  const hit = allowed.find((a) => a === value);
  if (hit === undefined) throw new RangeError(`${name} must be one of ${allowed.join(", ")}`);
  return hit;
}

/** Merge defined keys of `partial` over DEFAULT_OPTIONS and validate every field. */
export function resolveOptions(partial: Partial<RenderOptions> | undefined): RenderOptions {
  // Only `undefined` falls back; `null` and other junk reach validation and throw.
  const pick = <K extends keyof RenderOptions>(key: K): RenderOptions[K] => {
    const value = partial?.[key];
    return value === undefined ? DEFAULT_OPTIONS[key] : value;
  };
  return {
    mode: oneOf("mode", pick("mode"), MODES),
    cols: intInRange("cols", pick("cols"), 1, 10000),
    cellAspect: inRange("cellAspect", pick("cellAspect"), 0.1, 2),
    ramp: minCodePoints("ramp", pick("ramp"), 2),
    invert: bool("invert", pick("invert")),
    brightness: inRange("brightness", pick("brightness"), -1, 1),
    contrast: inRange("contrast", pick("contrast"), -1, 1),
    gamma: inRange("gamma", pick("gamma"), 0.2, 5),
    luma: oneOf("luma", pick("luma"), LUMAS),
    dither: oneOf("dither", pick("dither"), DITHERS),
    ditherStrength: inRange("ditherStrength", pick("ditherStrength"), 0, 1),
    colorMode: oneOf("colorMode", pick("colorMode"), COLOR_MODES),
    colorDepth: oneOf("colorDepth", pick("colorDepth"), COLOR_DEPTHS),
    background: oneOf("background", pick("background"), BACKGROUNDS),
    blockSet: oneOf("blockSet", pick("blockSet"), BLOCK_SETS),
    edgeThreshold: inRange("edgeThreshold", pick("edgeThreshold"), 0, 1),
    edgeBlend: inRange("edgeBlend", pick("edgeBlend"), 0, 1),
    glyphSet: minCodePoints("glyphSet", pick("glyphSet"), 1),
    workFactor: inRange("workFactor", pick("workFactor"), 0, 1),
    seed: safeInt("seed", pick("seed")),
  };
}
