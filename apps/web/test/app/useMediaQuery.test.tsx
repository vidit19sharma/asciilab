import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { useMediaQuery } from "../../src/app/useMediaQuery.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** A controllable MediaQueryList: `set(true)` flips `matches` and fires "change". */
function fakeMatchMedia(initial: boolean): { set(next: boolean): void } {
  let matches = initial;
  const listeners = new Set<() => void>();
  const mql = {
    get matches() {
      return matches;
    },
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  };
  window.matchMedia = () => mql as unknown as MediaQueryList;
  return {
    set(next) {
      matches = next;
      for (const cb of listeners) cb();
    },
  };
}

const realMatchMedia = window.matchMedia;
let container: HTMLDivElement;
let root: Root;

function Probe(): string {
  return useMediaQuery("(min-width: 1024px)") ? "wide" : "narrow";
}

beforeEach(() => {
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  window.matchMedia = realMatchMedia;
});

test("reports the current match", () => {
  fakeMatchMedia(true);
  act(() => root.render(<Probe />));
  expect(container.textContent).toBe("wide");
});

test("re-renders when the query flips", () => {
  const media = fakeMatchMedia(false);
  act(() => root.render(<Probe />));
  expect(container.textContent).toBe("narrow");
  act(() => media.set(true));
  expect(container.textContent).toBe("wide");
});
