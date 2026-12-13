import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { DeferredAnimate } from "../../src/animate/DeferredAnimate.tsx";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../../src/animate/AnimateSection.tsx", () => ({ AnimateSection: () => null }));

afterEach(() => {
  history.replaceState(null, "", "/");
  appStore.getState().setRuntime({ animateRequest: 0 });
});

/** Mounts the slot at `url` and returns the reveal count it caused. */
function requestsAt(url: string): number {
  history.replaceState(null, "", url);
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(<DeferredAnimate />));
  const n = appStore.getState().animateRequest;
  act(() => root.unmount());
  return n;
}

test("/convert#animate reveals the section on arrival", () => {
  expect(requestsAt("/convert#animate")).toBe(1);
});

test("without the hash nothing is revealed", () => {
  expect(requestsAt("/convert")).toBe(0);
});
