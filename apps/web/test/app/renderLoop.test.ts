import {
  type CellBuffer,
  createCellBuffer,
  type Frame,
  type RenderOptions,
} from "@asciilab/engine";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clear, deps, loadBlob, notifyPixels, setClient } from "../../src/app/controller.ts";
import { measureDeps, startRenderLoop } from "../../src/app/useRenderLoop.ts";
import type { FrameSource } from "../../src/sources/FrameSource.ts";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";
import { WorkerCrashError } from "../../src/worker/client.ts";

interface Call {
  frame: Frame | null;
  options: RenderOptions;
}

const real = { ...deps };
const realMeasure = { ...measureDeps };
let measured: string[];
let calls: Call[];
let reply: () => Promise<CellBuffer | null>;
let stop: () => void;
let clock = 0;

const source: FrameSource = {
  info: {
    name: "a.png",
    width: 2,
    height: 2,
    originalWidth: 2,
    originalHeight: 2,
    thumbnailUrl: null,
  },
  current: () => ({ width: 2, height: 2, data: new Uint8ClampedArray(16) }),
  dispose: () => undefined,
};

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(20);
}

beforeEach(async () => {
  vi.useFakeTimers();
  calls = [];
  clock = 0;
  reply = () => Promise.resolve(createCellBuffer(3, 2));
  setClient({
    render: (frame, options) => {
      calls.push({ frame, options });
      return reply();
    },
  });
  deps.now = () => clock;
  measured = [];
  measureDeps.ready = () => Promise.resolve();
  measureDeps.measure = (family, px) => {
    measured.push(`${family}@${px}`);
    return 0.6;
  };
  deps.fromBlob = () => Promise.resolve(source);
  appStore.getState().resetAll();
  appStore.getState().setRuntime({ error: null, notice: null });
  stop = startRenderLoop();
  await loadBlob(new Blob(), "a.png");
  await settle();
});

afterEach(() => {
  stop();
  clear();
  setClient(null);
  Object.assign(deps, real);
  Object.assign(measureDeps, realMeasure);
  vi.useRealTimers();
});

test("first render sends the frame, option-only renders send null", async () => {
  expect(calls).toHaveLength(1);
  expect(calls[0]?.frame).not.toBeNull();
  expect(appStore.getState().cells?.cols).toBe(3);
  appStore.getState().setOptions({ cols: 50 });
  await settle();
  expect(calls).toHaveLength(2);
  expect(calls[1]?.frame).toBeNull();
  expect(calls[1]?.options.cols).toBe(50);
});

test("two option changes inside one frame coalesce into one render", async () => {
  appStore.getState().setOptions({ cols: 50 });
  appStore.getState().setOptions({ invert: true });
  await settle();
  expect(calls).toHaveLength(2);
  expect(calls[1]?.options).toMatchObject({ cols: 50, invert: true });
});

test("a slow glyph render halves workFactor and sets the notice", async () => {
  appStore.getState().setOptions({ mode: "glyph", workFactor: 0.5 });
  reply = () => {
    clock += 600;
    return Promise.resolve(createCellBuffer(3, 2));
  };
  await settle();
  expect(appStore.getState().settings.options.workFactor).toBe(0.25);
  expect(appStore.getState().notice).toBe(strings.notices.workFactorLowered(0.25));
});

test("a slow tone render leaves workFactor alone", async () => {
  appStore.getState().setOptions({ cols: 40, workFactor: 0.5 });
  reply = () => {
    clock += 600;
    return Promise.resolve(createCellBuffer(3, 2));
  };
  await settle();
  expect(appStore.getState().settings.options.workFactor).toBe(0.5);
});

test("WorkerCrashError surfaces the worker-crash copy", async () => {
  reply = () => Promise.reject(new WorkerCrashError("Worker crashed twice"));
  appStore.getState().setOptions({ cols: 60 });
  await settle();
  expect(appStore.getState().error).toBe(strings.errors.workerCrash);
});

test("a render resolving after clear() is dropped", async () => {
  let resolve: (c: CellBuffer) => void = () => undefined;
  reply = () => new Promise((r) => (resolve = r));
  appStore.getState().setOptions({ cols: 70 });
  await settle();
  clear();
  resolve(createCellBuffer(4, 4));
  await settle();
  expect(appStore.getState().cells).toBeNull();
});

test("a render rejecting after clear() does not surface an error", async () => {
  let reject: (e: Error) => void = () => undefined;
  reply = () => new Promise((_, r) => (reject = r));
  appStore.getState().setOptions({ cols: 70 });
  await settle();
  clear();
  reject(new WorkerCrashError("late"));
  await settle();
  expect(appStore.getState().error).toBeNull();
  expect(appStore.getState().status).toBe("idle");
});

test("font size changes do not re-measure; font changes do", async () => {
  const n = measured.length;
  appStore.getState().setSettings({ fontSize: 16 });
  await settle();
  expect(measured).toHaveLength(n);
  appStore.getState().setSettings({ font: "courier" });
  await settle();
  expect(measured).toHaveLength(n + 1);
  expect(measured.at(-1)).toMatch(/@100$/);
});

test("the first render waits for the font and uses the aspect measured after it loads", async () => {
  stop();
  clear();
  calls = [];
  let loaded = (): void => undefined;
  measureDeps.ready = () =>
    new Promise<void>((resolve) => {
      loaded = resolve;
    });
  let aspect = 0.515; // fallback face metrics before the webfont arrives
  measureDeps.measure = () => aspect;
  appStore.getState().setSettings({ aspectAuto: true });
  stop = startRenderLoop();
  await loadBlob(new Blob(), "a.png");
  await settle();
  expect(calls).toHaveLength(0);
  aspect = 0.5;
  loaded();
  await settle();
  expect(calls).toHaveLength(1);
  expect(calls[0]?.options.cellAspect).toBe(0.5);
});

test("a continuous drag renders every frame (no reset), ending on the latest options", async () => {
  const before = calls.length;
  // 10 changes spread over ~5 frames (8 ms apart): a resetting debounce would render once at the end.
  for (let i = 1; i <= 10; i++) {
    appStore.getState().setOptions({ cols: 40 + i });
    await vi.advanceTimersByTimeAsync(8);
  }
  await settle();
  const renders = calls.length - before;
  expect(renders).toBeGreaterThanOrEqual(2);
  expect(renders).toBeLessThanOrEqual(5);
  expect(calls.at(-1)?.options.cols).toBe(50);
});

test("a slow render is never superseded: changes during it coalesce into one follow-up", async () => {
  const before = calls.length;
  reply = () =>
    new Promise((r) =>
      setTimeout(() => {
        clock += 100;
        r(createCellBuffer(3, 2));
      }, 100),
    );
  // 10 changes over 300 ms while each render takes 100 ms.
  for (let i = 1; i <= 10; i++) {
    appStore.getState().setOptions({ cols: 40 + i });
    await vi.advanceTimersByTimeAsync(30);
  }
  await vi.advanceTimersByTimeAsync(500);
  const renders = calls.length - before;
  expect(renders).toBeLessThanOrEqual(4);
  expect(calls.at(-1)?.options.cols).toBe(50);
  expect(appStore.getState().cells?.cols).toBe(3);
});

test("queued changes behind one slow glyph render do not inflate renderMs of the next", async () => {
  appStore.getState().setOptions({ mode: "glyph", workFactor: 0.5 });
  await settle();
  let first = true;
  reply = () =>
    new Promise((r) => {
      const ms = first ? 400 : 50;
      first = false;
      setTimeout(() => {
        clock += ms;
        r(createCellBuffer(3, 2));
      }, ms);
    });
  for (let i = 1; i <= 8; i++) {
    appStore.getState().setOptions({ cols: 40 + i });
    await vi.advanceTimersByTimeAsync(50);
  }
  await vi.advanceTimersByTimeAsync(1000);
  expect(calls.at(-1)?.options.cols).toBe(48);
  expect(appStore.getState().settings.options.workFactor).toBe(0.5);
  expect(appStore.getState().notice).toBeNull();
});

test("new live pixels send the frame again without a rendering status", async () => {
  const statuses: string[] = [];
  const off = appStore.subscribe((s) => statuses.push(s.status));
  notifyPixels();
  await settle();
  off();
  expect(calls).toHaveLength(2);
  expect(calls[1]?.frame).not.toBeNull();
  expect(statuses).not.toContain("rendering");
});

test("a render of older pixels is kept and the newest pixels render next", async () => {
  let release: (cells: CellBuffer) => void = () => undefined;
  reply = () => new Promise((resolve) => (release = resolve));
  notifyPixels();
  await settle(); // render #2 in flight
  notifyPixels();
  notifyPixels(); // two updates while busy: one more render, not two
  release(createCellBuffer(7, 2));
  await settle();
  expect(appStore.getState().cells?.cols).toBe(7); // same source: not stale
  expect(calls).toHaveLength(3);
  expect(calls[2]?.frame).not.toBeNull();
});

test("new live pixels keep the error of a failed source load", async () => {
  deps.fromBlob = () => Promise.reject(new Error("decode"));
  await loadBlob(new Blob(), "b.png");
  notifyPixels();
  await settle();
  expect(calls).toHaveLength(2);
  expect(appStore.getState()).toMatchObject({
    status: "error",
    error: strings.errors.decode("b.png"),
  });
});

test("a failed load after a render error keeps its error through the next quiet render", async () => {
  reply = () => Promise.reject(new WorkerCrashError("boom"));
  notifyPixels();
  await settle();
  expect(appStore.getState().error).toBe(strings.errors.workerCrash);
  deps.fromBlob = () => Promise.reject(new Error("decode"));
  await loadBlob(new Blob(), "b.png");
  reply = () => Promise.resolve(createCellBuffer(3, 2));
  notifyPixels();
  await settle();
  expect(calls).toHaveLength(3);
  expect(appStore.getState()).toMatchObject({
    status: "error",
    error: strings.errors.decode("b.png"),
  });
});

test("a render error clears on the next quiet render", async () => {
  reply = () => Promise.reject(new WorkerCrashError("boom"));
  notifyPixels();
  await settle();
  reply = () => Promise.resolve(createCellBuffer(3, 2));
  notifyPixels();
  await settle();
  expect(appStore.getState()).toMatchObject({ status: "idle", error: null });
});
