import {
  type CellBuffer,
  type FigFont,
  FONTS,
  type FontName,
  figletToCells,
  parseFlf,
  renderFiglet,
} from "@asciilab/engine";
import type { BannerSettings } from "../state/store.ts";

const fonts = new Map<FontName, FigFont>();
const previews = new Map<FontName, readonly string[]>();

/** Parses each bundled .flf once per page load. */
export function getFont(name: FontName): FigFont {
  let font = fonts.get(name);
  if (font === undefined) {
    font = parseFlf(FONTS[name]);
    fonts.set(name, font);
  }
  return font;
}

export function renderBanner(b: Omit<BannerSettings, "fontSize">): CellBuffer {
  // An empty textarea still shows one blank cell rather than an empty pane.
  const lines = b.text === "" ? [] : renderFiglet(b.text, getFont(b.font), b);
  return figletToCells(lines);
}

/** "Ab" in the font, smushed: the per-option sample in the font picker. */
export function fontPreview(name: FontName): readonly string[] {
  let lines = previews.get(name);
  if (lines === undefined) {
    lines = renderFiglet("Ab", getFont(name), { layout: "smushed" });
    previews.set(name, lines);
  }
  return lines;
}
