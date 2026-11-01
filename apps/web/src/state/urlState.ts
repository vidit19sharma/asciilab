import {
  BACKGROUNDS,
  BLOCK_SETS,
  COLOR_MODES,
  DITHERS,
  MODES,
  RAMPS,
  type RampPreset,
  type RenderOptions,
} from "@asciilab/engine";
import { useEffect } from "react";
import * as z from "zod/mini";
import { useRoute } from "../app/router.ts";
import { matchPreset } from "./presets.ts";
import {
  type AppState,
  appStore,
  DEFAULT_SETTINGS,
  type FontChoice,
  presetFor,
  type Settings,
} from "./store.ts";

type Target = keyof RenderOptions | "aspectAuto" | "rampPreset" | "calibrate" | "font" | "fontSize";

/** A URL value: parse a raw query string into T (undefined = invalid), and write it back. */
interface Codec<T> {
  parse(raw: string): T | undefined;
  write(value: T): string;
}

function codec<T>(schema: z.ZodMiniType<T, string>, write: (v: T) => string = String): Codec<T> {
  return {
    parse: (raw) => {
      const r = schema.safeParse(raw);
      return r.success ? r.data : undefined;
    },
    write,
  };
}

const toNumber = z.pipe(
  z.string(),
  z.transform((s) => (s.trim() === "" ? Number.NaN : Number(s))),
);
const num = (min: number, max: number): Codec<number> =>
  codec(z.pipe(toNumber, z.number().check(z.gte(min), z.lte(max))));
const int = (min: number, max: number): Codec<number> =>
  codec(z.pipe(toNumber, z.number().check(z.int(), z.gte(min), z.lte(max))));
const oneOf = <const T extends readonly [string, ...string[]]>(values: T): Codec<T[number]> =>
  codec(z.enum(values));
const flag: Codec<boolean> = codec(
  z.pipe(
    z.enum(["0", "1"]),
    z.transform((s) => s === "1"),
  ),
  (v) => (v ? "1" : "0"),
);
const ramp: Codec<string> = codec(
  z.string().check(z.refine((s) => new Set(s).size >= 2 && [...s].length <= 256)),
);
const DEPTHS = { "16": 16, "256": 256, tc: "truecolor" } as const;
const depth: Codec<RenderOptions["colorDepth"]> = {
  parse: (raw) => (Object.hasOwn(DEPTHS, raw) ? DEPTHS[raw as keyof typeof DEPTHS] : undefined),
  write: (v) => (v === "truecolor" ? "tc" : String(v)),
};
const FONTS = ["jetbrains", "system", "courier"] as const satisfies readonly FontChoice[];
const PRESETS = Object.keys(RAMPS) as [RampPreset, ...RampPreset[]];

interface Entry {
  key: string;
  target: Target;
  apply(s: Settings, raw: string): Settings;
  read(s: Settings): string;
}

function opt<K extends keyof RenderOptions>(
  key: string,
  target: K,
  c: Codec<RenderOptions[K]>,
): Entry {
  return {
    key,
    target,
    apply: (s, raw) => {
      const v = c.parse(raw);
      return v === undefined ? s : { ...s, options: { ...s.options, [target]: v } };
    },
    read: (s) => c.write(s.options[target]),
  };
}

type TopKey = "calibrate" | "font" | "fontSize";
function top<K extends TopKey>(key: string, target: K, c: Codec<Settings[K]>): Entry {
  return {
    key,
    target,
    apply: (s, raw) => {
      const v = c.parse(raw);
      return v === undefined ? s : { ...s, [target]: v };
    },
    read: (s) => c.write(s[target]),
  };
}

const aspect = num(0.3, 0.8);

// Order matters: `r` is applied before `rc` so a preset overrides a custom ramp.
const ENTRIES: readonly Entry[] = [
  opt("m", "mode", oneOf(MODES)),
  opt("c", "cols", int(8, 400)),
  {
    ...opt("a", "cellAspect", aspect),
    apply: (s, raw) => {
      const v = aspect.parse(raw);
      return v === undefined
        ? s
        : { ...s, aspectAuto: false, options: { ...s.options, cellAspect: v } };
    },
  },
  {
    ...opt("r", "ramp", ramp),
    apply: (s, raw) => {
      const v = ramp.parse(raw);
      return v === undefined
        ? s
        : { ...s, rampPreset: presetFor(v), options: { ...s.options, ramp: v } };
    },
  },
  {
    key: "rc",
    target: "rampPreset",
    apply: (s, raw) => {
      const v = oneOf(PRESETS).parse(raw);
      return v === undefined
        ? s
        : { ...s, rampPreset: v, options: { ...s.options, ramp: RAMPS[v] } };
    },
    read: (s) => s.rampPreset,
  },
  top("cal", "calibrate", flag),
  opt("i", "invert", flag),
  opt("b", "brightness", num(-1, 1)),
  opt("k", "contrast", num(-1, 1)),
  opt("g", "gamma", num(0.2, 5)),
  opt("d", "dither", oneOf(DITHERS)),
  opt("ds", "ditherStrength", num(0, 1)),
  opt("col", "colorMode", oneOf(COLOR_MODES)),
  opt("dep", "colorDepth", depth),
  opt("bg", "background", oneOf(BACKGROUNDS)),
  opt("bs", "blockSet", oneOf(BLOCK_SETS)),
  opt("et", "edgeThreshold", num(0, 1)),
  opt("eb", "edgeBlend", num(0, 1)),
  opt("wf", "workFactor", num(0, 1)),
  top("f", "font", oneOf(FONTS)),
  top("fs", "fontSize", int(8, 24)),
];

export const URL_KEYS: Readonly<Record<string, Target>> = Object.fromEntries(
  ENTRIES.map((e) => [e.key, e.target]),
);

export function parseSettings(search: string, base: Settings = DEFAULT_SETTINGS): Settings {
  const params = new URLSearchParams(search);
  let s: Settings = { ...base, options: { ...base.options } };
  for (const e of ENTRIES) {
    const raw = params.get(e.key);
    if (raw !== null) s = e.apply(s, raw);
  }
  return s;
}

/** Whether an entry belongs in the URL: `a` only for manual aspect; `r` xor `rc` by preset. */
function relevant(e: Entry, s: Settings, defaultCols: number): boolean {
  switch (e.key) {
    case "c":
      return s.options.cols !== defaultCols;
    case "a":
      return !s.aspectAuto;
    case "r":
      return s.rampPreset === "custom";
    case "rc":
      return s.rampPreset !== "custom" && s.rampPreset !== DEFAULT_SETTINGS.rampPreset;
    default:
      return e.read(s) !== e.read(DEFAULT_SETTINGS);
  }
}

export function serializeSettings(
  settings: Settings,
  defaultCols: number = DEFAULT_SETTINGS.options.cols,
): string {
  const params = new URLSearchParams();
  for (const e of ENTRIES)
    if (relevant(e, settings, defaultCols)) params.set(e.key, e.read(settings));
  const qs = params.toString();
  return qs === "" ? "" : `?${qs}`;
}

/** The user's settings: the demo's own starting look is not a choice to share or flag. */
export function sharedSettings(
  s: Pick<AppState, "settings" | "demoLook" | "demoBackground">,
): Settings {
  // Each flag clears on its own patch, so while set the option still holds DEMO_LOOK's value.
  // Accepted edge: a link shared after toggling the demo's invert off opens with the demo look.
  const options = { ...s.settings.options };
  if (s.demoBackground) options.background = DEFAULT_SETTINGS.options.background;
  if (s.demoLook) options.invert = DEFAULT_SETTINGS.options.invert;
  return s.demoBackground || s.demoLook ? { ...s.settings, options } : s.settings;
}

/** The query keys Simple can write: style presets, Size and Invert (spec §3). */
export const SIMPLE_URL_KEYS: ReadonlySet<string> = new Set([
  "m",
  "rc",
  "d",
  "col",
  "bs",
  "c",
  "i",
]);

/** True when Simple can show `s` exactly: a preset matches and nothing Pro-only is in the URL. */
export function isSimple(s: Settings, defaultCols: number): boolean {
  if (matchPreset(s.options) === null) return false;
  return ENTRIES.every((e) => !relevant(e, s, defaultCols) || SIMPLE_URL_KEYS.has(e.key));
}

const DEBOUNCE_MS = 100;

export interface UrlEnv {
  readonly location: Pick<Location, "pathname" | "search">;
  readonly history: Pick<History, "replaceState">;
}

/**
 * Mirror render settings into the `/` query string (never image data). On entering `/` the
 * URL is rewritten at once, so a link shared right after `/text → /` carries the settings.
 */
export function useUrlSync(env: UrlEnv = window): void {
  const onImage = useRoute().kind === "image";
  useEffect(() => {
    if (!onImage) return;
    const write = (): void => {
      const state = appStore.getState();
      const qs = serializeSettings(sharedSettings(state), state.defaultCols);
      env.history.replaceState(null, "", env.location.pathname + qs);
    };
    const { settings, setSettings } = appStore.getState();
    setSettings(parseSettings(env.location.search, settings));
    // A shared link with Pro-only values opens Pro for this session; the stored choice is kept.
    const parsed = appStore.getState();
    if (env.location.search !== "" && !isSimple(parsed.settings, parsed.defaultCols)) {
      parsed.setRuntime({ inspector: "pro" });
    }
    write();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = appStore.subscribe((state, prev) => {
      if (state.settings === prev.settings) return;
      clearTimeout(timer);
      timer = setTimeout(write, DEBOUNCE_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [onImage, env]);
}
