import { RAMPS, type RenderOptions } from "@asciilab/engine";

/** The options a Simple style owns. A preset sets all five, so presets are mutually exclusive. */
export const STYLE_KEYS: readonly ["mode", "ramp", "dither", "colorMode", "blockSet"] = [
  "mode",
  "ramp",
  "dither",
  "colorMode",
  "blockSet",
] as const;
export type StyleKey = (typeof STYLE_KEYS)[number];
export type Style = Pick<RenderOptions, StyleKey>;

export const PRESET_IDS: readonly ["classic", "detailed", "braille", "blocks", "color", "sketch"] =
  ["classic", "detailed", "braille", "blocks", "color", "sketch"] as const;
export type PresetId = (typeof PRESET_IDS)[number];

/** Unused keys carry the engine default, so A → B → A restores A (spec §4.1). */
export const PRESETS: Readonly<Record<PresetId, Readonly<Style>>> = Object.freeze({
  classic: {
    mode: "tone",
    ramp: RAMPS.standard,
    dither: "none",
    colorMode: "none",
    blockSet: "quadrant",
  },
  detailed: {
    mode: "tone",
    ramp: RAMPS.long70,
    dither: "none",
    colorMode: "none",
    blockSet: "quadrant",
  },
  braille: {
    mode: "braille",
    ramp: RAMPS.standard,
    dither: "atkinson",
    colorMode: "none",
    blockSet: "quadrant",
  },
  blocks: {
    mode: "blocks",
    ramp: RAMPS.standard,
    dither: "floyd-steinberg",
    colorMode: "none",
    blockSet: "quadrant",
  },
  color: {
    mode: "blocks",
    ramp: RAMPS.standard,
    dither: "none",
    colorMode: "fg+bg",
    blockSet: "half",
  },
  sketch: {
    mode: "edge",
    ramp: RAMPS.standard,
    dither: "none",
    colorMode: "none",
    blockSet: "quadrant",
  },
});

/** The first preset whose five style values all equal `o`, else null. */
export function matchPreset(o: Style): PresetId | null {
  return PRESET_IDS.find((id) => STYLE_KEYS.every((k) => PRESETS[id][k] === o[k])) ?? null;
}
