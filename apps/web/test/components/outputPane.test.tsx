import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { clear, deps, loadBlob } from "../../src/app/controller.ts";
import { DEVELOP_CLASS, OutputPane } from "../../src/components/OutputPane.tsx";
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

test("a re-render of the same source (an option change) does not develop", async () => {
  await act(() => loadBlob(new Blob(), "a.png"));
  showCells();
  act(() => appStore.getState().setOptions({ mode: "edge" }));
  showCells();
  expect(output().classList.contains(DEVELOP_CLASS)).toBe(false);
});
