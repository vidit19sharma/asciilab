import { parseArgs } from "node:util";
import {
  BACKGROUNDS,
  BLOCK_SETS,
  COLOR_DEPTHS,
  COLOR_MODES,
  type ColorDepth,
  type ColorMode,
  DITHERS,
  type FigletLayout,
  FONT_NAMES,
  type FontName,
  MODES,
  RAMPS,
  type RenderOptions,
  resolveOptions,
} from "@asciilab/engine";

export type Align = "left" | "center" | "right";

export type Command =
  | { kind: "help" }
  | { kind: "version" }
  | { kind: "fonts" }
  | {
      kind: "image";
      input: string;
      out?: string;
      options: Partial<RenderOptions>;
      color?: ColorMode;
      depth?: ColorDepth;
      debug: boolean;
    }
  | {
      kind: "text";
      text: string;
      font: FontName;
      layout: FigletLayout;
      width?: number;
      align: Align;
      out?: string;
      debug: boolean;
    };

export class UsageError extends Error {
  override name = "UsageError";
}

export const USAGE: string = `Usage:
  asciilab <image> [options]            convert an image ("-" reads stdin)
  asciilab text "Hello" [options]       render a FIGlet banner
  asciilab fonts                        list bundled FIGlet fonts
  asciilab --help | --version

Options (image):
  -m, --mode <tone|edge|braille|blocks|glyph>   default tone
  -w, --width <cols>                             default: terminal columns, or 80 when piped
  -a, --aspect <ratio>                           default 0.5
  -r, --ramp <preset|chars>                      default standard
  -i, --invert
      --brightness/--contrast/--gamma <n>
  -d, --dither <none|bayer2|bayer4|bayer8|noise|floyd-steinberg|atkinson>
        braille/blocks are 1-bit without a dither; try floyd-steinberg
  -c, --color <none|fg|fg+bg>                    default: fg when stdout is a TTY, none when piped
      --depth <16|256|truecolor>                 default: detected from $COLORTERM / $TERM
      --bg <dark|light|transparent>
      --block-set <half|quadrant|sextant>
      --edge-threshold/--edge-blend <n>
      --work-factor <n>
  -o, --out <file>                               format by extension: .txt .ansi .html .svg .png
      --debug                                    print stack traces

Options (text):
  -f, --font <name>                              default standard (see: asciilab fonts)
  -l, --layout <full|fitted|smushed|controlled>  default controlled
  -w, --width <cols>                             default: terminal columns, or 80 when piped
      --align <left|center|right>                default left
  -o, --out <file>   --debug

Ramp presets: ${Object.keys(RAMPS).join(", ")}; any other string of 2+ characters is used as-is.
When --out is a file, color defaults to fg and depth to truecolor.
PNG output renders an SVG with "DejaVu Sans Mono"; install that font for exact metrics
(any installed monospace font is used as a fallback).

Exit codes: 0 success, 1 runtime error, 2 usage error.`;

const OPTIONS = {
  mode: { type: "string", short: "m" },
  width: { type: "string", short: "w" },
  aspect: { type: "string", short: "a" },
  ramp: { type: "string", short: "r" },
  invert: { type: "boolean", short: "i" },
  brightness: { type: "string" },
  contrast: { type: "string" },
  gamma: { type: "string" },
  dither: { type: "string", short: "d" },
  color: { type: "string", short: "c" },
  depth: { type: "string" },
  bg: { type: "string" },
  "block-set": { type: "string" },
  "edge-threshold": { type: "string" },
  "edge-blend": { type: "string" },
  "work-factor": { type: "string" },
  out: { type: "string", short: "o" },
  debug: { type: "boolean" },
  help: { type: "boolean", short: "h" },
  version: { type: "boolean", short: "v" },
  font: { type: "string", short: "f" },
  layout: { type: "string", short: "l" },
  align: { type: "string" },
} as const;

type OptionName = keyof typeof OPTIONS;
const SHARED = new Set<OptionName>(["width", "out", "debug", "help", "version"]);
const TEXT_ONLY = new Set<OptionName>(["font", "layout", "align"]);
const LAYOUTS = ["full", "fitted", "smushed", "controlled"] as const;
const ALIGNS = ["left", "center", "right"] as const;

/** Engine option field → CLI flag, for rewriting engine RangeError messages. */
export const FIELD_TO_FLAG: Readonly<Record<string, string>> = {
  cols: "--width",
  cellAspect: "--aspect",
  ramp: "--ramp",
  brightness: "--brightness",
  contrast: "--contrast",
  gamma: "--gamma",
  edgeThreshold: "--edge-threshold",
  edgeBlend: "--edge-blend",
  workFactor: "--work-factor",
  mode: "--mode",
  dither: "--dither",
  colorMode: "--color",
  colorDepth: "--depth",
  background: "--bg",
  blockSet: "--block-set",
};

function flagMessage(msg: string): string {
  return msg.replace(/^(\w+)/, (field: string) => FIELD_TO_FLAG[field] ?? field);
}

/** `--brightness -0.2` → `--brightness=-0.2`, so parseArgs does not read `-0.2` as a flag. */
function joinNegativeValues(argv: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i] ?? "";
    const next = argv[i + 1];
    if (tok === "--") {
      out.push(...argv.slice(i));
      break;
    }
    const name = tok.startsWith("--")
      ? tok.slice(2)
      : Object.entries(OPTIONS).find(([, o]) => "short" in o && `-${o.short}` === tok)?.[0];
    const def = name === undefined ? undefined : OPTIONS[name as OptionName];
    if (def?.type === "string" && next !== undefined && /^-\.?\d/.test(next)) {
      out.push(`--${name}=${next}`);
      i++;
    } else {
      out.push(tok);
    }
  }
  return out;
}

function oneOf<T extends string | number>(flag: string, value: string, valid: readonly T[]): T {
  const hit = valid.find((v) => String(v) === value);
  if (hit === undefined) {
    throw new UsageError(`Invalid --${flag} "${value}". Valid values: ${valid.join(", ")}`);
  }
  return hit;
}

function num(flag: string, value: string): number {
  const n = value.trim() === "" ? Number.NaN : Number(value);
  if (!Number.isFinite(n)) throw new UsageError(`Invalid --${flag} "${value}": expected a number`);
  return n;
}

function cols(value: string): number {
  const n = num("width", value);
  if (!Number.isInteger(n) || n < 1) {
    throw new UsageError(`Invalid --width "${value}": expected a positive integer`);
  }
  return n;
}

function ramp(value: string): string {
  if (Object.hasOwn(RAMPS, value)) return RAMPS[value as keyof typeof RAMPS];
  if ([...value].length < 2) {
    throw new UsageError(
      `Invalid --ramp "${value}": use a preset (${Object.keys(RAMPS).join(", ")}) or 2+ characters`,
    );
  }
  return value;
}

export function parseCommand(argv: readonly string[]): Command {
  let parsed: ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>;
  try {
    parsed = parseArgs({
      args: joinNegativeValues(argv),
      options: OPTIONS,
      strict: true,
      allowPositionals: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const unknown = /Unknown option '([^']+)'/.exec(msg);
    throw new UsageError(unknown ? `Unknown option ${unknown[1]}` : msg);
  }
  const { values: v, positionals } = parsed;
  if (v.help) return { kind: "help" };
  if (v.version) return { kind: "version" };

  const [first, ...rest] = positionals;
  const kind = first === "text" ? "text" : first === "fonts" ? "fonts" : "image";
  const given = (Object.keys(v) as OptionName[]).filter((k) => !SHARED.has(k));
  const misplaced = given.find((k) => TEXT_ONLY.has(k) !== (kind === "text"));
  if (misplaced !== undefined) {
    throw new UsageError(
      `Option --${misplaced} is not valid ${kind === "text" ? "with text" : `for ${kind}`}`,
    );
  }
  const out = v.out === undefined ? {} : { out: v.out };
  const debug = v.debug ?? false;

  switch (kind) {
    case "fonts":
      if (rest.length > 0 || given.length > 0 || v.width !== undefined || v.out !== undefined) {
        throw new UsageError("fonts takes no arguments");
      }
      return { kind: "fonts" };
    case "text": {
      if (rest.length === 0) throw new UsageError('Missing text: asciilab text "Hello"');
      return {
        kind: "text",
        text: rest.join(" "),
        font: v.font === undefined ? "standard" : oneOf("font", v.font, FONT_NAMES),
        layout: v.layout === undefined ? "controlled" : oneOf("layout", v.layout, LAYOUTS),
        ...(v.width === undefined ? {} : { width: cols(v.width) }),
        align: v.align === undefined ? "left" : oneOf("align", v.align, ALIGNS),
        ...out,
        debug,
      };
    }
    case "image": {
      if (first === undefined) throw new UsageError("Missing <image> (use - for stdin)");
      if (rest.length > 0) throw new UsageError(`Unexpected argument "${rest[0]}"`);
      const o: Partial<RenderOptions> = {};
      if (v.mode !== undefined) o.mode = oneOf("mode", v.mode, MODES);
      if (v.width !== undefined) o.cols = cols(v.width);
      if (v.aspect !== undefined) o.cellAspect = num("aspect", v.aspect);
      if (v.ramp !== undefined) o.ramp = ramp(v.ramp);
      if (v.invert !== undefined) o.invert = v.invert;
      if (v.brightness !== undefined) o.brightness = num("brightness", v.brightness);
      if (v.contrast !== undefined) o.contrast = num("contrast", v.contrast);
      if (v.gamma !== undefined) o.gamma = num("gamma", v.gamma);
      if (v.dither !== undefined) o.dither = oneOf("dither", v.dither, DITHERS);
      if (v.bg !== undefined) o.background = oneOf("bg", v.bg, BACKGROUNDS);
      if (v["block-set"] !== undefined) o.blockSet = oneOf("block-set", v["block-set"], BLOCK_SETS);
      if (v["edge-threshold"] !== undefined) {
        o.edgeThreshold = num("edge-threshold", v["edge-threshold"]);
      }
      if (v["edge-blend"] !== undefined) o.edgeBlend = num("edge-blend", v["edge-blend"]);
      if (v["work-factor"] !== undefined) o.workFactor = num("work-factor", v["work-factor"]);
      try {
        resolveOptions(o);
      } catch (err) {
        throw new UsageError(flagMessage(err instanceof Error ? err.message : String(err)));
      }
      return {
        kind: "image",
        input: first,
        ...out,
        options: o,
        ...(v.color === undefined ? {} : { color: oneOf("color", v.color, COLOR_MODES) }),
        ...(v.depth === undefined ? {} : { depth: oneOf("depth", v.depth, COLOR_DEPTHS) }),
        debug,
      };
    }
  }
}
