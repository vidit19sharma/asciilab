import type { RenderOptions } from "@asciilab/engine";

export type SectionName =
  | "mode"
  | "size"
  | "characters"
  | "tone"
  | "dither"
  | "color"
  | "modeSpecific";

/** The seven Controls sections (spec §4.3), in display order, mapped to the options they own. */
export const SECTION_KEYS: Readonly<Record<SectionName, readonly (keyof RenderOptions)[]>> = {
  mode: ["mode"],
  size: ["cols", "cellAspect"],
  characters: ["ramp", "glyphSet"],
  tone: ["invert", "brightness", "contrast", "gamma", "background"],
  dither: ["dither", "ditherStrength", "seed"],
  color: ["colorMode", "colorDepth"],
  modeSpecific: ["edgeThreshold", "edgeBlend", "blockSet", "workFactor"],
};
