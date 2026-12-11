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
  getPixelsVersion,
  hasFrame,
  subscribeFrame,
} from "./controller.ts";

/** Fallback frame length where requestAnimationFrame is absent. */
const FRAME_MS = 16;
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

/** Schedules `cb` for the next frame; returns a cancel function. */
function nextFrame(cb: () => void): () => void {
  if (typeof requestAnimationFrame === "function") {
    const id = requestAnimationFrame(cb);
    return () => cancelAnimationFrame(id);
  }
  const id = setTimeout(cb, FRAME_MS);
  return () => clearTimeout(id);
}

/** Wires store + frame changes to the worker. Returns a stop function. */
export function startRenderLoop(): () => void {
  // Non-resetting coalescer: at most one frame pending; it renders the latest state.
  let cancelFrame: (() => void) | null = null;
  let sentKey = "";
  let sentVersion = -1;
  let sentPixels = -1;
  // Font whose aspect is in the store; renders wait for it so the first one is final.
  let measuredFor = "";
  let pendingFor = "";
  let live = true;
  // One render in flight: superseding replies starves slow renders and inflates renderMs with
  // worker-queue wait. Changes during a render mark it dirty and run once it settles.
  let inFlight = false;
  let dirty = false;
  /** The shown error is this loop's own (set by its catch, untouched since), so a later
   * render clears it. */
  let renderFailed = false;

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
    const pixels = getPixelsVersion();
    const key = JSON.stringify(options);
    // Only new pixels of the same live source: render quietly (no 30 Hz "Rendering…" flicker,
    // thumbnails stay settled). Source or option changes still report "rendering".
    const quiet = version === sentVersion && key === sentKey;
    const frameChanged = pixels !== sentPixels;
    sentVersion = version;
    sentPixels = pixels;
    sentKey = key;
    if (!quiet) state.setRuntime({ status: "rendering" });
    inFlight = true;
    const t0 = deps.now();
    // Cleared or replaced while in flight: the result belongs to a frame that is gone.
    const stale = (): boolean =>
      !live || getFrameVersion() !== version || appStore.getState().source === null;
    try {
      const cells = await getClient().render(frameChanged ? getFrame() : null, options);
      if (cells === null || stale()) return; // superseded by a newer request
      const renderMs = Math.round(deps.now() - t0);
      const { setRuntime, setOptions } = appStore.getState();
      // New pixels alone never clear a source-load error; a load, clear() or option change does.
      if (quiet && !renderFailed) setRuntime({ cells, renderMs });
      else setRuntime({ cells, renderMs, status: "idle", error: null });
      renderFailed = false;
      const wf = options.workFactor;
      if (options.mode === "glyph" && renderMs > GLYPH_BUDGET_MS && wf > MIN_WORK_FACTOR) {
        const next = Math.round((wf / 2) * 100) / 100;
        setRuntime({ notice: strings.notices.workFactorLowered(next) });
        setOptions({ workFactor: next });
      }
    } catch (err) {
      if (stale()) return;
      appStore.getState().setRuntime({ status: "error", error: errorMessage(err) });
      renderFailed = true; // after the write: the store listener drops it on any other write
    } finally {
      inFlight = false;
      if (dirty && live) {
        dirty = false;
        onChange();
      }
    }
  };

  const onChange = (): void => {
    const s = appStore.getState();
    measure(s.settings.font);
    if (!hasFrame() || measuredFor !== s.settings.font) return;
    const key = JSON.stringify(effectiveOptions(s));
    if (key === sentKey && getPixelsVersion() === sentPixels) return;
    if (inFlight) {
      dirty = true;
      return;
    }
    cancelFrame ??= nextFrame(() => {
      cancelFrame = null;
      void run();
    });
  };

  // Warm: spawn the worker now so its script downloads in parallel with the first decode.
  // Environments without workers (happy-dom) create the client on first render as before.
  if (typeof Worker === "function") getClient();
  const unsubStore = appStore.subscribe((s, prev) => {
    // Someone else rewrote status/error (a load, clear, camera): the loop no longer owns it.
    if (s.status !== prev.status || s.error !== prev.error) renderFailed = false;
    onChange();
  });
  const unsubFrame = subscribeFrame(onChange);
  onChange();
  return () => {
    live = false;
    cancelFrame?.();
    unsubStore();
    unsubFrame();
  };
}

export function useRenderLoop(): void {
  useEffect(startRenderLoop, []);
}
