export const VERSION = "1.0.0";

export { createCellBuffer } from "./cellbuffer.ts";
export {
  type FigFont,
  type FigletLayout,
  type FigletOptions,
  FONT_NAMES,
  FONTS,
  type FontName,
  figletToCells,
  parseFlf,
  renderFiglet,
} from "./figlet/index.ts";
export { rowsFor } from "./geometry.ts";
export { DEFAULT_GLYPH_SET, DEFAULT_OPTIONS, RAMP_STANDARD, resolveOptions } from "./options.ts";
export { calibrateRamp, RAMPS, type RampPreset } from "./ramps.ts";
export { render } from "./render.ts";
export {
  type AnsiOptions,
  escapeHtml,
  type HtmlOptions,
  type SvgOptions,
  stripAnsi,
  type TextOptions,
  toAnsi,
  toHtml,
  toSvg,
  toText,
} from "./serialize/index.ts";
export {
  BACKGROUNDS,
  type Background,
  BLOCK_SETS,
  type BlockSet,
  CELL_FLAG_TRANSPARENT,
  type CellBuffer,
  COLOR_DEPTHS,
  COLOR_MODES,
  type ColorDepth,
  type ColorMode,
  DITHERS,
  type Dither,
  type Frame,
  LUMAS,
  type Luma,
  MODES,
  type Mode,
  type RenderOptions,
} from "./types.ts";
