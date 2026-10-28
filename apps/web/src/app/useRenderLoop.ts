import { useEffect } from "react";
import { FONT_STACKS, getMeasureCtx, measureCell } from "../lib/measureFont.ts";
import { appStore, effectiveOptions, type FontChoice } from "../state/store.ts";
import { strings } from "../strings.ts";
import { RenderError, WorkerCrashError } from "../worker/client.ts";
import {
  deps,
  getClient,
  getFrame,
  getFrameVersion,
  hasFrame,
  subscribeFrame,
} from "./controller.ts";

const DEBOUNCE_MS = 16;
const GLYPH_BUDGET_MS = 500;
const MIN_WORK_FACTOR = 0.05;
const MEASURE_PX = 100;

/** Seams replaced in tests. */
export const measureDeps: {
  /** Resolves once `family` can be drawn. WebKit loads @font-face lazily and resolves
   * `document.fonts.ready` before that load even starts, so ask for the face explicitly. */
  ready: (family: string, px: number) => Promise<unknown>;
  /** Cell aspect (w/h) of `family` at `px`, or null without a canvas. */
  measure: (family: string, px: number) => number | null;
} = {
  ready: async (family, px) => {
    if (typeof document !== "undefined") await document.fonts?.load(`${px}px ${family}`, "M");
  },
  measure: (family, px) => {
    const ctx = getMeasureCtx();
    return ctx === null ? null : measureCell(ctx, family, px).aspect;
  },
};

function errorMessage(err: unknown): string {
  if (err instanceof WorkerCrashError) return strings.errors.workerCrash;
  if (err instanceof RenderError) return err.message;
  return strings.errors.workerCrash;
}

/** Wires store + frame changes to the worker. Returns a stop function. */
export function startRenderLoop(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sentKey = "";
  let sentVersion = -1;
  // Font whose aspect is in the store; renders wait for it so the first one is final.
  let measuredFor = "";
  let pendingFor = "";
  let live = true;

  /** Aspect is size-invariant for a monospace font, so measure at a fixed reference size. */
  const measure = (font: FontChoice): void => {
    if (font === measuredFor || font === pendingFor) return;
    pendingFor = font;
    const family = FONT_STACKS[font];
    void measureDeps
      .ready(family, MEASURE_PX)
      .catch(() => undefined) // unavailable face: measure whatever the browser falls back to
      .then(() => {
        if (!live || appStore.getState().settings.font !== font) return;
        pendingFor = "";
        measuredFor = font;
        const aspect = measureDeps.measure(family, MEASURE_PX);
        if (aspect !== null) appStore.getState().setRuntime({ measuredAspect: aspect });
        onChange();
      });
  };

  const run = async (): Promise<void> => {
    const state = appStore.getState();
    if (!hasFrame()) return;
    const options = effectiveOptions(state);
    const version = getFrameVersion();
    const frameChanged = version !== sentVersion;
    sentVersion = version;
    sentKey = JSON.stringify(options);
    state.setRuntime({ status: "rendering" });
    const t0 = deps.now();
    // Cleared or replaced while in flight: the result belongs to a frame that is gone.
    const stale = (): boolean =>
      !live || getFrameVersion() !== version || appStore.getState().source === null;
    try {
      const cells = await getClient().render(frameChanged ? getFrame() : null, options);
      if (cells === null || stale()) return; // superseded by a newer request
      const renderMs = Math.round(deps.now() - t0);
      const { setRuntime, setOptions } = appStore.getState();
      setRuntime({ cells, renderMs, status: "idle", error: null });
      const wf = options.workFactor;
      if (options.mode === "glyph" && renderMs > GLYPH_BUDGET_MS && wf > MIN_WORK_FACTOR) {
        const next = Math.round((wf / 2) * 100) / 100;
        setRuntime({ notice: strings.notices.workFactorLowered(next) });
        setOptions({ workFactor: next });
      }
    } catch (err) {
      if (stale()) return;
      appStore.getState().setRuntime({ status: "error", error: errorMessage(err) });
    }
  };

  const onChange = (): void => {
    const s = appStore.getState();
    measure(s.settings.font);
    if (!hasFrame() || measuredFor !== s.settings.font) return;
    const key = JSON.stringify(effectiveOptions(s));
    if (key === sentKey && getFrameVersion() === sentVersion) return;
    clearTimeout(timer);
    timer = setTimeout(() => void run(), DEBOUNCE_MS);
  };

  const unsubStore = appStore.subscribe(onChange);
  const unsubFrame = subscribeFrame(onChange);
  onChange();
  return () => {
    live = false;
    clearTimeout(timer);
    unsubStore();
    unsubFrame();
  };
}

export function useRenderLoop(): void {
  useEffect(startRenderLoop, []);
}
