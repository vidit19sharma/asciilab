import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clear, deps, loadBlob } from "../../src/app/controller.ts";
import { DEVELOP_CLASS, markDevelop, OutputPane } from "../../src/components/OutputPane.tsx";
import type { FrameSource } from "../../src/sources/FrameSource.ts";
import { appStore, DEFAULT_SETTINGS } from "../../src/state/store.ts";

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

test("banner variant: short stage, banner font size bound to a 12–40 slider", () => {
  act(() => root.render(<OutputPane variant="banner" />));
  const scroller = container.querySelector<HTMLElement>('[data-variant="banner"]');
  expect(scroller?.className).toContain("min-h-[18rem]");
  expect(scroller?.className).toContain("lg:min-h-[24rem]");
  expect(scroller?.className).not.toContain("min-h-[50vh]");
  const slider = container.querySelector<HTMLInputElement>('input[type="range"]');
  expect(slider?.min).toBe("12");
  expect(slider?.max).toBe("40");
  expect(slider?.value).toBe(String(DEFAULT_SETTINGS.banner.fontSize));
  expect(output().style.fontSize).toBe(`${DEFAULT_SETTINGS.banner.fontSize}px`);
});

test("image variant keeps the 8–24 slider bound to settings.fontSize", () => {
  const slider = container.querySelector<HTMLInputElement>('input[type="range"]');
  expect(slider?.min).toBe("8");
  expect(slider?.max).toBe("24");
  expect(output().style.fontSize).toBe(`${appStore.getState().settings.fontSize}px`);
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
