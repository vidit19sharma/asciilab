import {
  type CellBuffer,
  createCellBuffer,
  type Frame,
  type RenderOptions,
} from "@asciilab/engine";
import { act, type JSX, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { heroOptions, STRIP_COLS } from "../../../src/pages/home/modes.ts";
import {
  type HomeClient,
  type HomeRenders,
  homeDeps,
  resetHomeRenders,
  useHomeRenders,
} from "../../../src/pages/home/useHomeRenders.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...homeDeps };
const FRAME: Frame = { width: 4, height: 2, data: new Uint8ClampedArray(32).fill(255) };
/** What WebKit can hand back under load: decoded size, every pixel transparent. */
const BLANK: Frame = { width: 4, height: 2, data: new Uint8ClampedArray(32) };

/**
 * One row filled with a tag letter: `h` for the hero, else the mode's first letter. Tiles are told
 * apart by `STRIP_COLS`, so tests that inspect tags keep `wide: true` (hero at 96 cols).
 */
function cellsFor(o: RenderOptions): CellBuffer {
  const cells = createCellBuffer(o.cols, 1);
  const tag = o.cols === STRIP_COLS ? o.mode : "hero";
  cells.glyphs.fill(tag.codePointAt(0) ?? 32);
  return cells;
}

interface Call {
  readonly frame: Frame | null;
  readonly options: RenderOptions;
}
let calls: Call[] = [];
let clients = 0;
let disposed = 0;
let waits: number[] = [];
function fakeClient(): HomeClient {
  clients++;
  return {
    render: async (frame, options) => {
      calls.push({ frame, options });
      return cellsFor(options);
    },
    dispose: () => {
      disposed++;
    },
  };
}
const order = (): string[] =>
  calls.map((c) => (c.options.cols === STRIP_COLS ? c.options.mode : "hero"));

let latest: HomeRenders | null = null;
function Probe(): JSX.Element {
  const img = useRef<HTMLImageElement>(null);
  latest = useHomeRenders(img);
  return <img ref={img} src={latest.src} alt="" />;
}

let host: HTMLDivElement;
let root: Root;
const mount = (): void => act(() => root.render(<Probe />));
/** A macrotask: every microtask of the render chain (instant `wait`) has run by then. */
const settle = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

beforeEach(() => {
  resetHomeRenders();
  calls = [];
  clients = 0;
  disposed = 0;
  waits = [];
  latest = null;
  Object.assign(homeDeps, {
    client: fakeClient,
    pick: () => 3,
    frame: async () => FRAME,
    wide: () => true,
    wait: async (ms: number) => {
      waits.push(ms);
    },
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(homeDeps, real);
});

test("the picked pose is the <img> src in the first render", () => {
  mount();
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/demo/3.png");
});

test("no engine work before the frame resolves; then hero and the five modes, in order", async () => {
  let release: (f: Frame) => void = () => undefined;
  homeDeps.frame = () =>
    new Promise<Frame>((resolve) => {
      release = resolve;
    });
  mount();
  await settle();
  expect(clients).toBe(0);
  await act(async () => release(FRAME));
  await settle();
  expect(clients).toBe(1);
  expect(order()).toEqual(["hero", "tone", "edge", "braille", "blocks", "glyph"]);
  expect(calls[0]?.options).toEqual(heroOptions(96));
  expect(calls[0]?.options).toMatchObject({ background: "transparent", invert: true });
  expect(calls.map((c) => c.frame)).toEqual([FRAME, null, null, null, null, null]);
  expect(latest?.hero).toBe("h".repeat(96));
  expect(latest?.modes.glyph).toBe("g".repeat(STRIP_COLS));
  expect(latest?.aspect).toBe(2);
  // One gap before each tile, plus a trailing one before the loop sees nothing left.
  expect(waits).toEqual([150, 150, 150, 150, 150, 150]);
});

test("below 768 px the hero renders at 48 columns; the tiles still follow", async () => {
  homeDeps.wide = () => false;
  mount();
  await settle();
  expect(calls[0]?.options).toEqual(heroOptions(48));
  expect(calls.slice(1).map((c) => c.options.mode)).toEqual([
    "tone",
    "edge",
    "braille",
    "blocks",
    "glyph",
  ]);
});

test("unmount disposes the client; a remount with a full cache shows text at once, no client", async () => {
  mount();
  await settle();
  act(() => root.unmount());
  expect(disposed).toBe(1);
  root = createRoot(host);
  mount();
  expect(latest?.modes.edge).toBe("e".repeat(STRIP_COLS));
  expect(latest?.aspect).toBe(2);
  await settle();
  expect(clients).toBe(1);
});

test("unmounting mid-queue stops the queue", async () => {
  homeDeps.wait = () => new Promise<void>(() => undefined);
  mount();
  await settle();
  expect(order()).toEqual(["hero"]);
  act(() => root.unmount());
  root = createRoot(host);
  expect(disposed).toBe(1);
});

test("a failed decode or a missing Worker leaves the image alone", async () => {
  homeDeps.frame = () => Promise.reject(new Error("decode"));
  mount();
  await settle();
  expect(clients).toBe(0);
  expect(latest?.hero).toBeNull();
  act(() => root.unmount());
  root = createRoot(host);
  homeDeps.frame = async () => FRAME;
  homeDeps.client = () => {
    throw new Error("Worker blocked");
  };
  mount();
  await settle();
  expect(latest?.hero).toBeNull();
  expect(latest?.modes).toEqual({});
});

test("a wait that settles after unmount starts no further render", async () => {
  let resume: () => void = () => undefined;
  homeDeps.wait = () =>
    new Promise<void>((r) => {
      resume = r;
    });
  mount();
  await settle();
  act(() => root.unmount());
  root = createRoot(host);
  await act(async () => resume());
  await settle();
  expect(order()).toEqual(["hero"]);
});

test("a different pose clears the cache and renders again from the frame", async () => {
  mount();
  await settle();
  act(() => root.unmount());
  root = createRoot(host);
  homeDeps.pick = () => 2;
  mount();
  await settle();
  expect(clients).toBe(2);
  expect(calls[6]?.frame).toBe(FRAME);
  expect(calls.length).toBe(12);
});

test("a blank capture is retried; the hook renders the painted frame", async () => {
  const frames = [BLANK, FRAME];
  homeDeps.frame = async () => frames.shift() ?? FRAME;
  mount();
  await settle();
  expect(waits[0]).toBe(120);
  expect(calls[0]?.frame).toBe(FRAME);
  expect(latest?.hero).toBe("h".repeat(96));
});

test("a capture that stays blank renders nothing and keeps the image", async () => {
  homeDeps.frame = async () => BLANK;
  mount();
  await settle();
  expect(waits).toEqual([120, 120]);
  expect(clients).toBe(0);
  expect(latest?.hero).toBeNull();
});
