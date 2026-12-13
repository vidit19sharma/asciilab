import {
  type CellBuffer,
  DEFAULT_OPTIONS,
  type FontName,
  RAMPS,
  type RampPreset,
  type RenderOptions,
} from "@asciilab/engine";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { SourceInfo } from "../sources/FrameSource.ts";
import { type InspectorMode, readInspector, writeInspector } from "./inspector.ts";
import { SECTION_KEYS, type SectionName } from "./sections.ts";
import { readZooms, writeZoom, type Zoom, type Zooms, type ZoomVariant } from "./zoom.ts";

export type FontChoice = "jetbrains" | "system" | "courier";

export interface BannerSettings {
  text: string;
  font: FontName;
  layout: "full" | "fitted" | "smushed";
  width: number;
  align: "left" | "center" | "right";
}

export interface Settings {
  options: RenderOptions;
  aspectAuto: boolean;
  rampPreset: RampPreset | "custom";
  calibrate: boolean;
  font: FontChoice;
  /** SVG/PNG export px size, and the preview's 100 % zoom. */
  fontSize: number;
  banner: BannerSettings;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  options: DEFAULT_OPTIONS,
  aspectAuto: true,
  rampPreset: "standard",
  calibrate: false,
  font: "jetbrains",
  fontSize: 12,
  banner: Object.freeze({
    text: "asciilab",
    font: "standard",
    layout: "smushed",
    width: 80,
    align: "left",
  }),
});

/**
 * The demo's starting look. The mascot's near-black hair and shirt sit on transparency: on a
 * dark plate they vanish. Inverted on the transparent plate the dark areas draw dense, the
 * backdrop stays blank, and the stage's theme-aware checker shows through (no white rectangle).
 */
export const DEMO_LOOK: Readonly<{ background: "transparent"; invert: true }> = Object.freeze({
  background: "transparent",
  invert: true,
} as const satisfies Partial<RenderOptions>);

export type Status = "idle" | "loading" | "rendering" | "ready" | "error";

/** Camera source lifecycle (spec 2026-11-02 §3); runtime only, never in the URL. */
export type CameraPhase = "off" | "requesting" | "live" | "captured";

export interface RuntimeState {
  tab: "image" | "text";
  source: SourceInfo | null;
  cells: CellBuffer | null;
  bannerCells: CellBuffer | null;
  status: Status;
  renderMs: number | null;
  /** FIGlet render time on `/text`, kept apart from the image `renderMs`. */
  bannerMs: number | null;
  error: string | null;
  notice: string | null;
  flash: string | null;
  /** Bumped on every copy success; the hero plays `done` once per bump. */
  celebrations: number;
  /** Bumped by `revealAnimate()`: mounts the Animate section and asks it to scroll into view. */
  animateRequest: number;
  /** ≥ 30 % of the Animate section is on screen: the phone export dock steps aside. */
  animateInView: boolean;
  plainText: boolean;
  measuredAspect: number | null;
  calibratedRamp: string | null;
  helpOpen: boolean;
  /** Columns that resets and the URL treat as the default: the engine's, or fitted to the pane. */
  defaultCols: number;
  /** Simple or Pro inspector; a URL with Pro-only values forces Pro for the session only. */
  inspector: InspectorMode;
  /** The demo set DEMO_LOOK itself: not a user choice, so the URL omits it. */
  demoLook: boolean;
  /**
   * The demo's background is still its own: set with demoLook, but an invert toggle (a Simple
   * action) leaves it, so Simple never writes the Pro-only `bg`. Cleared by a background patch,
   * a reset owning it, or a user image replacing the demo.
   */
  demoBackground: boolean;
  camera: CameraPhase;
  /** Flip camera frames horizontally before render (exports match the preview). */
  mirror: boolean;
  /** Video inputs listed after permission; Switch camera shows above 1. */
  cameraCount: number;
  /** Preview zoom of each output stage (session-only, per variant). */
  zoom: Zooms;
}

export interface AppState extends RuntimeState {
  settings: Settings;
  setOptions(patch: Partial<RenderOptions>): void;
  setSettings(patch: Partial<Settings>): void;
  setRuntime(patch: Partial<RuntimeState>): void;
  /** The user's toggle: sets the view and persists it (URL-forced Pro uses setRuntime). */
  setInspector(mode: InspectorMode): void;
  /** Sets the preview zoom and remembers it for the session. */
  setZoom(variant: ZoomVariant, zoom: Zoom): void;
  resetSection(name: SectionName): void;
  resetAll(): void;
  /** Resets the image render settings only; the banner, font and font size survive. */
  resetRender(): void;
}

const INITIAL_RUNTIME: Readonly<RuntimeState> = Object.freeze({
  tab: "image",
  source: null,
  cells: null,
  bannerCells: null,
  status: "idle",
  renderMs: null,
  bannerMs: null,
  error: null,
  notice: null,
  flash: null,
  celebrations: 0,
  animateRequest: 0,
  animateInView: false,
  plainText: false,
  measuredAspect: null,
  calibratedRamp: null,
  helpOpen: false,
  defaultCols: DEFAULT_OPTIONS.cols,
  inspector: "simple",
  demoLook: false,
  demoBackground: false,
  camera: "off",
  mirror: true,
  cameraCount: 0,
  zoom: { image: "fit", banner: "fit" } satisfies Zooms,
});

const RAMP_ENTRIES = Object.entries(RAMPS) as [RampPreset, string][];

export function presetFor(ramp: string): RampPreset | "custom" {
  return RAMP_ENTRIES.find(([, value]) => value === ramp)?.[0] ?? "custom";
}

function defaultSettings(cols: number = DEFAULT_OPTIONS.cols): Settings {
  return {
    ...DEFAULT_SETTINGS,
    options: { ...DEFAULT_OPTIONS, cols },
    banner: { ...DEFAULT_SETTINGS.banner },
  };
}

export const appStore: StoreApi<AppState> = createStore<AppState>()((set) => ({
  ...INITIAL_RUNTIME,
  inspector: readInspector(),
  zoom: readZooms(),
  settings: defaultSettings(),
  setOptions: (patch) =>
    set(({ settings }) => {
      const options = { ...settings.options, ...patch };
      const rampPreset = patch.ramp === undefined ? settings.rampPreset : presetFor(patch.ramp);
      // A background or invert set here is a choice; the demo re-flags its look after this call.
      const own =
        patch.background !== undefined
          ? { demoLook: false, demoBackground: false }
          : patch.invert !== undefined
            ? { demoLook: false }
            : {};
      return { settings: { ...settings, options, rampPreset }, ...own };
    }),
  setSettings: (patch) =>
    set(({ settings }) => {
      const next = { ...settings, ...patch };
      const preset = patch.rampPreset;
      if (preset !== undefined && preset !== "custom") {
        next.options = { ...next.options, ramp: RAMPS[preset] };
      }
      return { settings: next };
    }),
  setRuntime: (patch) => set(patch),
  setInspector: (mode) => {
    writeInspector(mode);
    set({ inspector: mode });
  },
  setZoom: (variant, zoom) => {
    writeZoom(variant, zoom);
    set((s) => ({ zoom: { ...s.zoom, [variant]: zoom } }));
  },
  resetSection: (name) =>
    set(({ settings, defaultCols }) => {
      const options: RenderOptions = { ...settings.options };
      const defaults: RenderOptions = { ...DEFAULT_OPTIONS, cols: defaultCols };
      for (const key of SECTION_KEYS[name]) Object.assign(options, { [key]: defaults[key] });
      const next: Settings = { ...settings, options };
      if (name === "size") next.aspectAuto = DEFAULT_SETTINGS.aspectAuto;
      if (name === "characters") {
        next.rampPreset = DEFAULT_SETTINGS.rampPreset;
        next.calibrate = DEFAULT_SETTINGS.calibrate;
      }
      const keys: readonly string[] = SECTION_KEYS[name];
      const ownsLook = keys.includes("background") || keys.includes("invert");
      return ownsLook
        ? { settings: next, demoLook: false, demoBackground: false }
        : { settings: next };
    }),
  resetAll: () =>
    set(({ defaultCols }) => ({
      settings: defaultSettings(defaultCols),
      demoLook: false,
      demoBackground: false,
    })),
  resetRender: () =>
    set(({ defaultCols, settings: { font, fontSize, banner } }) => ({
      settings: { ...defaultSettings(defaultCols), font, fontSize, banner },
      demoLook: false,
      demoBackground: false,
    })),
}));

export function useAppStore<T>(selector: (s: AppState) => T): T {
  return useStore(appStore, selector);
}

/** The options actually sent to the renderer: settings plus measured/calibrated overrides. */
export function effectiveOptions(
  s: Pick<AppState, "settings" | "measuredAspect" | "calibratedRamp">,
): RenderOptions {
  const { options, aspectAuto, calibrate } = s.settings;
  const out: RenderOptions = { ...options };
  if (aspectAuto && s.measuredAspect !== null) out.cellAspect = s.measuredAspect;
  if (calibrate && s.calibratedRamp !== null) out.ramp = s.calibratedRamp;
  // tone and edge draw one glyph on a flat background; a per-cell bg would erase the art.
  const glyphOnly = out.mode === "tone" || out.mode === "edge";
  if (glyphOnly && out.colorMode === "fg+bg") out.colorMode = "fg";
  return out;
}

/** The buffer the output pane and exports show: the banner on `/text`, the image render on `/`. */
export function activeCells(s: Pick<AppState, "tab" | "cells" | "bannerCells">): CellBuffer | null {
  return s.tab === "text" ? s.bannerCells : s.cells;
}

/** Banners carry no colour, so they always export as plain glyphs. */
export function activeColorMode(
  s: Pick<AppState, "tab" | "settings" | "measuredAspect" | "calibratedRamp">,
): RenderOptions["colorMode"] {
  return s.tab === "text" ? "none" : effectiveOptions(s).colorMode;
}

export function activeBaseName(s: Pick<AppState, "tab" | "source">): string | null {
  return s.tab === "text" ? "banner" : (s.source?.name ?? null);
}

/** The middle segment of the status line: render mode on `/`, FIGlet font on `/text`. */
export function activeStatusLabel(s: Pick<AppState, "tab" | "settings">): string {
  return s.tab === "text" ? s.settings.banner.font : s.settings.options.mode;
}

/** Render time for the active tab's output. */
export function activeRenderMs(s: Pick<AppState, "tab" | "renderMs" | "bannerMs">): number | null {
  return s.tab === "text" ? s.bannerMs : s.renderMs;
}

/** Image-pipeline status, notice and error belong to `/` only; `/text` renders synchronously. */
export function activeStatus(s: Pick<AppState, "tab" | "status">): Status {
  return s.tab === "text" ? "idle" : s.status;
}

export function activeNotice(s: Pick<AppState, "tab" | "notice">): string | null {
  return s.tab === "text" ? null : s.notice;
}

export function activeError(s: Pick<AppState, "tab" | "error">): string | null {
  return s.tab === "text" ? null : s.error;
}
