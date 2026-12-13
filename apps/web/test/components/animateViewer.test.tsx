import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AnimateViewer, viewerDeps } from "../../src/animate/AnimateViewer.tsx";
import { gifCopy, gifReadout } from "../../src/export/gif/copy.ts";
import { inksFor } from "../../src/export/gif/palette.ts";
import type { GifJob } from "../../src/export/gif/run.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** IntersectionObserver stand-in; `show()` reports every observed element fully on screen. */
class FakeIO {
  static all: FakeIO[] = [];
  readonly cb: (es: { isIntersecting: boolean; intersectionRatio: number }[]) => void;
  constructor(cb: FakeIO["cb"]) {
    this.cb = cb;
    FakeIO.all.push(this);
  }
  observe = (): void => undefined;
  disconnect = (): void => undefined;
}
const show = (): void =>
  act(() => {
    for (const io of FakeIO.all) io.cb([{ isIntersecting: true, intersectionRatio: 1 }]);
  });

const realTarget = viewerDeps.target;
let root: Root;
let host: HTMLDivElement;
let puts: number;
let changes: boolean[];

/** Develop on 4 × 3 cells of "#" (8 × 9 px): rows appear at frames 0, 6 and 12. */
const job = (): GifJob => {
  const cells = createCellBuffer(4, 3);
  cells.glyphs.fill(0x23);
  return {
    animation: "develop",
    colorMode: "none",
    grid: { cols: 4, rows: 3 },
    plan: { cellW: 2, cellH: 3, fontPx: 3, width: 8, height: 9 },
    variants: [cells],
    atlas: new Map([[0x23, new Uint8Array(6).fill(3)]]),
    inks: inksFor("dark", "dark"),
  };
};

beforeEach(() => {
  puts = 0;
  changes = [];
  FakeIO.all = [];
  vi.stubGlobal("IntersectionObserver", FakeIO);
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  viewerDeps.target = () => ({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {
      puts++;
    },
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  viewerDeps.target = realTarget;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mount(j: GifJob | null, playing: boolean): void {
  act(() =>
    root.render(
      <AnimateViewer
        job={j}
        playing={playing}
        onPlayingChange={(next) => changes.push(next)}
        empty={gifCopy.empty.image}
        preparing={false}
      />,
    ),
  );
}
const toggle = (): HTMLButtonElement | null => host.querySelector("button");
const advance = (ms: number): void =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

test("playing and on screen: frames advance; the readout names the GIF's size and loop", () => {
  mount(job(), true);
  show();
  advance(1100); // past frames 6 and 12
  expect(puts).toBeGreaterThanOrEqual(3);
  expect(host.textContent).toContain(gifReadout(8, 9, 3)); // 36 frames × 8 cs ≈ 3 s
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.pauseLabel);
  act(() => toggle()?.click());
  expect(changes).toEqual([false]);
});

test("off screen nothing ticks after the first frame", () => {
  mount(job(), true);
  advance(2000);
  expect(puts).toBe(1);
});

test("paused (reduced motion's start): one still of the middle frame, Play offered", () => {
  mount(job(), false);
  show();
  advance(2000);
  expect(puts).toBe(1);
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.playLabel);
});

test("no job: the empty message, no canvas, Play/Pause disabled", () => {
  mount(null, true);
  expect(host.querySelector("canvas")).toBeNull();
  expect(host.textContent).toContain(gifCopy.empty.image);
  expect(toggle()?.disabled).toBe(true);
});
