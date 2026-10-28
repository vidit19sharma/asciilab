import { useEffect } from "react";
import { FONT_STACKS, getMeasureCtx, measureCell } from "../lib/measureFont.ts";
import { type AppState, appStore, effectiveOptions } from "../state/store.ts";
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

/** Seam replaced in tests: cell aspect (w/h) of `family` at `px`, or null without a canvas. */
export const measureDeps: { measure: (family: string, px: number) => number | null } = {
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
  let measuredFor = "";

  /** Aspect is size-invariant for a monospace font, so measure at a fixed reference size. */
  const measure = (s: AppState, force = false): void => {
    if (!force && s.settings.font === measuredFor) return;
    measuredFor = s.settings.font;
    const aspect = measureDeps.measure(FONT_STACKS[s.settings.font], MEASURE_PX);
    if (aspect !== null) s.setRuntime({ measuredAspect: aspect });
  };
  let live = true;
  // The webfont may finish loading after the first measure.
  void (typeof document === "undefined" ? undefined : document.fonts?.ready)?.then(() => {
    if (live) measure(appStore.getState(), true);
  });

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
      getFrameVersion() !== version || appStore.getState().source === null;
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
    measure(s);
    if (!hasFrame()) return;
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
