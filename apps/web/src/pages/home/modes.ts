import { DEFAULT_OPTIONS, type RenderOptions } from "@asciilab/engine";
import { PRESETS } from "../../state/presets.ts";

export type HomeMode = "tone" | "edge" | "braille" | "blocks" | "glyph";

/** Strip tile grid width at every viewport (tiles are strip-height); glyphs scale with the box (`cqi`). */
export const STRIP_COLS = 48;

/**
 * The hero look (spec §5.4): no plate; transparent cells blank; `invert` gives dark pixels
 * (hair, hoodie) dense glyphs. 0.5 = the 0.6 em advance over `leading-[1.2]`.
 */
const LOOK = { cellAspect: 0.5, background: "transparent", invert: true } as const;

export function heroOptions(cols: number): RenderOptions {
  return { ...DEFAULT_OPTIONS, ...PRESETS.classic, cols, ...LOOK };
}

const tile = (style: Partial<RenderOptions>): RenderOptions => ({
  ...DEFAULT_OPTIONS,
  ...style,
  cols: STRIP_COLS,
  ...LOOK,
});

/** Tiles in strip order. Styles are the converter's presets, so both pages show the same output. */
export const HOME_MODES: readonly { readonly id: HomeMode; readonly options: RenderOptions }[] = [
  { id: "tone", options: tile(PRESETS.classic) },
  { id: "edge", options: tile(PRESETS.sketch) },
  { id: "braille", options: tile(PRESETS.braille) },
  { id: "blocks", options: tile(PRESETS.blocks) },
  { id: "glyph", options: tile({ ...PRESETS.classic, mode: "glyph" }) },
];

/** Grid width of a `toText(…, { keepTrailing: true })` block: code points in its first row (D4). */
export function colsOf(text: string): number {
  return [...(text.split("\n", 1)[0] ?? "")].length;
}
