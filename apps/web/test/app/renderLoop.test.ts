import {
  type CellBuffer,
  createCellBuffer,
  type Frame,
  type RenderOptions,
} from "@asciilab/engine";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clear, deps, loadBlob, setClient } from "../../src/app/controller.ts";
import { startRenderLoop } from "../../src/app/useRenderLoop.ts";
import type { FrameSource } from "../../src/sources/FrameSource.ts";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";
import { WorkerCrashError } from "../../src/worker/client.ts";

interface Call {
  frame: Frame | null;
  options: RenderOptions;
}

const real = { ...deps };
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

test("two option changes inside the debounce window coalesce into one render", async () => {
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
