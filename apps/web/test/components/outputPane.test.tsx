import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clear, deps, loadBlob } from "../../src/app/controller.ts";
import { DEVELOP_CLASS, markDevelop, OutputPane } from "../../src/components/OutputPane.tsx";
import type { FrameSource } from "../../src/sources/FrameSource.ts";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...deps };
let container: HTMLDivElement;
let root: Root;

const source: FrameSource = {
  info: {
    name: "a.png",
    width: 4,
    height: 2,
    originalWidth: 4,
    originalHeight: 2,
    thumbnailUrl: null,
  },
  current: () => ({ width: 4, height: 2, data: new Uint8ClampedArray(32) }),
  dispose: () => undefined,
};

const output = (): HTMLElement => {
  const el = container.querySelector<HTMLElement>("#output");
  if (el === null) throw new Error("missing #output");
  return el;
};
const showCells = (): void =>
  act(() => appStore.getState().setRuntime({ cells: createCellBuffer(3, 2) }));

beforeEach(() => {
  clear();
  deps.fromBlob = () => Promise.resolve(source);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<OutputPane />));
});

afterEach(() => {
  act(() => appStore.getState().setZoom("image", "fit"));
  act(() => root.unmount());
  container.remove();
  Object.assign(deps, real);
  clear();
});

test("a render from a newly loaded source plays the develop animation", async () => {
  await act(() => loadBlob(new Blob(), "a.png"));
  showCells();
  expect(output().classList.contains(DEVELOP_CLASS)).toBe(true);
});

test("a re-render of the same source leaves a running develop alone; it ends on animationend", async () => {
  await act(() => loadBlob(new Blob(), "a.png"));
  showCells();
  act(() => appStore.getState().setOptions({ mode: "edge" }));
  showCells();
  expect(output().classList.contains(DEVELOP_CLASS)).toBe(true);
  output().dispatchEvent(new Event("animationend"));
  expect(output().classList.contains(DEVELOP_CLASS)).toBe(false);
  showCells();
  expect(output().classList.contains(DEVELOP_CLASS)).toBe(false);
});

test("markDevelop: same frame version touches nothing; a new version re-applies the class", () => {
  const el = document.createElement("pre");
  markDevelop(el, 1, 0);
  expect(el.classList.contains(DEVELOP_CLASS)).toBe(true);
  const remove = vi.spyOn(el.classList, "remove");
  const add = vi.spyOn(el.classList, "add");
  markDevelop(el, 1, 1);
  expect(remove).not.toHaveBeenCalled();
  expect(add).not.toHaveBeenCalled();
  markDevelop(el, 2, 1);
  expect(remove).toHaveBeenCalledWith(DEVELOP_CLASS);
  expect(add).toHaveBeenCalledWith(DEVELOP_CLASS);
});

/** Captures the OutputPane's ResizeObserver so a test can report a new stage size. */
let resize: (() => void) | null = null;
class FakeObserver {
  constructor(cb: () => void) {
    resize = cb;
  }
  observe(): void {}
  disconnect(): void {}
}

const scroller = (): HTMLElement => {
  const el = output().parentElement;
  if (el === null) throw new Error("missing scroller");
  return el;
};
function setStage(w: number, h: number): void {
  Object.defineProperty(scroller(), "clientWidth", { value: w, configurable: true });
  Object.defineProperty(scroller(), "clientHeight", { value: h, configurable: true });
  act(() => resize?.());
}
/** Remount with the fake observer installed (the pane observes its stage on mount). */
function remountObserved(): void {
  vi.stubGlobal("ResizeObserver", FakeObserver);
  act(() => root.unmount());
  root = createRoot(container);
  act(() => root.render(<OutputPane />));
}
const button = (name: string): HTMLButtonElement => {
  const el = container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
  if (el === null) throw new Error(`missing ${name}`);
  return el;
};

test("banner variant: a short stage of fixed height", () => {
  act(() => root.render(<OutputPane variant="banner" />));
  const el = container.querySelector<HTMLElement>('[data-variant="banner"]');
  expect(el?.className).toContain("h-[18rem]");
  expect(el?.className).toContain("lg:h-[24rem]");
});

test("no layout yet (zero stage): the art shows at the 100 % size", () => {
  showCells();
  expect(output().style.fontSize).toBe(`${appStore.getState().settings.fontSize}px`);
});

test("Fit: the font fills the stage box and refits when the stage resizes", () => {
  remountObserved();
  act(() => appStore.getState().setRuntime({ cells: createCellBuffer(100, 10) }));
  // 100 cols × 0.6 em in 600 px → 10 px (height allows 50).
  setStage(600, 600);
  expect(output().style.fontSize).toBe("10px");
  setStage(300, 600);
  expect(output().style.fontSize).toBe("5px");
  vi.unstubAllGlobals();
});

test("Zoom: + leaves Fit for the next preset above the fitted size; Fit returns", () => {
  remountObserved();
  act(() => appStore.getState().setRuntime({ cells: createCellBuffer(100, 10) }));
  setStage(600, 600); // fit = 10 px = 83 % of 12
  expect(button("Fit to stage").getAttribute("aria-pressed")).toBe("true");
  act(() => button("Zoom in").click());
  expect(appStore.getState().zoom.image).toBe(90);
  expect(output().style.fontSize).toBe(`${(12 * 90) / 100}px`);
  expect(button("Fit to stage").getAttribute("aria-pressed")).toBe("false");
  act(() => button("Fit to stage").click());
  expect(appStore.getState().zoom.image).toBe("fit");
  expect(output().style.fontSize).toBe("10px");
  vi.unstubAllGlobals();
});

test("a colour-mode change paints once, when the re-rendered cells land, not on the stale buffer", () => {
  showCells();
  const seq = (): string | undefined => output().dataset.renderSeq;
  const before = seq();
  act(() => appStore.getState().setOptions({ colorMode: "fg" }));
  expect(seq()).toBe(before);
  showCells();
  expect(Number(seq())).toBe(Number(before) + 1);
  expect(output().querySelector("span")).not.toBeNull();
});
