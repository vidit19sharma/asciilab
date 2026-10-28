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

  const measure = (s: AppState): void => {
    const key = `${s.settings.font}:${s.settings.fontSize}`;
    if (key === measuredFor) return;
    measuredFor = key;
    const ctx = getMeasureCtx();
    if (ctx === null) return;
    const { aspect } = measureCell(ctx, FONT_STACKS[s.settings.font], s.settings.fontSize);
    s.setRuntime({ measuredAspect: aspect });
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
    try {
      const cells = await getClient().render(frameChanged ? getFrame() : null, options);
      if (cells === null) return; // superseded by a newer request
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
    clearTimeout(timer);
    unsubStore();
    unsubFrame();
  };
}

export function useRenderLoop(): void {
  useEffect(startRenderLoop, []);
}
