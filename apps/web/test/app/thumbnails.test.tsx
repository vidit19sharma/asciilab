import { type CellBuffer, type Frame, type RenderOptions, render } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { RenderClient } from "../../src/app/controller.ts";
import {
  resetThumbnails,
  shrinkFrame,
  type Thumbnails,
  thumbDeps,
  useThumbnails,
} from "../../src/app/useThumbnails.ts";
import { PRESET_IDS, PRESETS } from "../../src/state/presets.ts";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** In-memory RenderClient: keeps the last frame like EngineClient; `manual` holds each reply. */
class FakeClient implements RenderClient {
  readonly calls: { sentFrame: boolean; options: RenderOptions }[] = [];
  readonly held: (() => void)[] = [];
  manual = false;
  inFlight = 0;
  maxInFlight = 0;
  sentDims: number[] = [];
  #frame: Frame | null = null;
  async render(frame: Frame | null, options: RenderOptions): Promise<CellBuffer | null> {
    if (frame !== null) this.#frame = frame;
    if (frame !== null) this.sentDims = [frame.width, frame.height];
    this.calls.push({ sentFrame: frame !== null, options });
    this.maxInFlight = Math.max(this.maxInFlight, ++this.inFlight);
    if (this.manual) await new Promise<void>((r) => this.held.push(r));
    else await Promise.resolve();
    this.inFlight--;
    if (this.#frame === null) throw new Error("no frame");
    return render(this.#frame, options);
  }
}

const original = thumbDeps.client;
let fake: FakeClient;
let root: Root;
let latest: Thumbnails | null = null;
function Probe(): null {
  latest = useThumbnails();
  return null;
}
const flush = (): Promise<void> =>
  act(async () => {
    for (let i = 0; i < 100; i++) await Promise.resolve();
  });
const advance = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  resetThumbnails();
  fake = new FakeClient();
  thumbDeps.client = () => fake;
  appStore.getState().resetAll();
  appStore.getState().setRuntime({ source: null, cells: null, status: "idle" });
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
});

afterEach(() => {
  act(() => root.unmount());
  thumbDeps.client = original;
  vi.useRealTimers();
});

test("shrinkFrame point-samples to the long edge and keeps small frames as they are", () => {
  const data = new Uint8ClampedArray(256 * 128 * 4);
  for (let x = 0; x < 256; x++) data[x * 4] = x; // red = column index on row 0
  const out = shrinkFrame({ width: 256, height: 128, data }, 128);
  expect([out.width, out.height]).toEqual([128, 64]);
  expect([out.data[0], out.data[127 * 4]]).toEqual([0, 254]);
  const small = { width: 64, height: 32, data: new Uint8ClampedArray(64 * 32 * 4) };
  expect(shrinkFrame(small, 128)).toBe(small);
});

test("150 ms after settling, six presets render one at a time at 24 cols; frame sent once", async () => {
  await advance(149);
  expect(fake.calls).toHaveLength(0);
  await advance(1);
  await flush();
  expect(fake.calls.map((c) => c.options.mode)).toEqual(PRESET_IDS.map((id) => PRESETS[id].mode));
  expect(fake.calls.every((c) => c.options.cols === 24)).toBe(true);
  expect(fake.calls.map((c) => c.sentFrame)).toEqual([true, false, false, false, false, false]);
  expect(fake.maxInFlight).toBe(1);
  expect(Math.max(...fake.sentDims)).toBeLessThanOrEqual(128);
  expect(PRESET_IDS.every((id) => latest?.[id] != null)).toBe(true);
});

test("a remount shows cached tiles only for the same frame and options", async () => {
  await advance(150);
  await flush();
  const remount = (): void => {
    act(() => root.unmount());
    root = createRoot(document.createElement("div"));
    act(() => root.render(<Probe />));
  };
  remount();
  expect(PRESET_IDS.every((id) => latest?.[id] != null)).toBe(true);
  act(() => root.unmount());
  appStore.getState().setOptions({ gamma: 2 });
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  expect(PRESET_IDS.every((id) => latest?.[id] === null)).toBe(true);
});

test("changing only Size re-renders nothing; a tone change re-renders all six", async () => {
  await advance(150);
  await flush();
  act(() => appStore.getState().setOptions({ cols: 60 }));
  await advance(300);
  await flush();
  expect(fake.calls).toHaveLength(6);
  act(() => appStore.getState().setOptions({ gamma: 2 }));
  await advance(150);
  await flush();
  expect(fake.calls).toHaveLength(12);
  expect(fake.calls[11]?.options.gamma).toBe(2);
});

test("a new main render stops the batch after its current tile; finished tiles stay cached", async () => {
  // source stays null: with D7 the status flip alone unsettles and cleans up the effect.
  fake.manual = true;
  await advance(150); // batch A starts: classic sent (with the scene frame) and held
  expect(fake.calls).toHaveLength(1);
  expect(fake.calls[0]?.sentFrame).toBe(true);
  act(() => appStore.getState().setRuntime({ status: "rendering" })); // cleanup: A.live = false
  await advance(300); // unsettled: no new timer, no new batch
  expect(fake.calls).toHaveLength(1);
  fake.held.shift()?.(); // classic resolves → cached; A is stale, so not shown, and A stops
  await flush();
  expect(fake.calls).toHaveLength(1);
  expect(latest?.classic).toBeNull();
  act(() => appStore.getState().setRuntime({ status: "idle" })); // settled again: new timer
  await advance(150); // batch B: classic from cache (shown), detailed sent options-only, held
  expect(fake.calls).toHaveLength(2);
  expect(fake.calls[1]?.options.ramp).toBe(PRESETS.detailed.ramp);
  expect(fake.calls[1]?.sentFrame).toBe(false);
  expect(latest?.classic).not.toBeNull();
  expect(latest?.detailed).toBeNull();
});

test("no thumbnails while the demo is loading", async () => {
  act(() => appStore.getState().setRuntime({ status: "loading" }));
  await advance(500);
  expect(fake.calls).toHaveLength(0);
});

test("a client that cannot be created leaves the tiles empty without an unhandled rejection", async () => {
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown): void => {
    rejections.push(reason);
  };
  process.on("unhandledRejection", onRejection);
  thumbDeps.client = () => {
    throw new Error("no worker");
  };
  try {
    await advance(150);
    await flush();
    vi.useRealTimers();
    await new Promise((r) => setTimeout(r, 20)); // let Node report unhandled rejections
    expect(rejections).toEqual([]);
    expect(PRESET_IDS.every((id) => latest?.[id] === null)).toBe(true);
  } finally {
    process.off("unhandledRejection", onRejection);
  }
});
