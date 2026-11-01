// apps/web/test/mascot/Mascot.test.tsx
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FRAMES } from "../../src/mascot/frames.ts";
import { Mascot } from "../../src/mascot/Mascot.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const realMatchMedia = window.matchMedia;
let host: HTMLDivElement;
let root: Root;

function stubMotion(reduce: boolean): void {
  window.matchMedia = (q: string) =>
    ({
      matches: reduce && q.includes("reduce"),
      media: q,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
}
const mount = (ui: ReactNode): void => act(() => root.render(ui));
const pre = (i = 0): HTMLPreElement => host.querySelectorAll("pre")[i]!;
const advance = (ms: number): void =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const idle40 = FRAMES[40].idle!.frames;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "setTimeout",
      "clearTimeout",
      "performance",
    ],
  });
  vi.stubGlobal("IntersectionObserver", undefined);
  stubMotion(false);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.matchMedia = realMatchMedia;
  Reflect.deleteProperty(document, "visibilityState");
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("renders a decorative pre with frame 0 of the mood", () => {
  mount(<Mascot mood="working" size={40} />);
  expect(pre().getAttribute("aria-hidden")).toBe("true");
  expect(pre().dataset.mascot).toBe("working");
  expect(pre().textContent).toBe(FRAMES[40].working!.frames[0]);
});

test("advances at the mood's fps and loops", () => {
  mount(<Mascot mood="idle" size={40} />);
  advance(1100); // first rAF ≈16 ms, so 1.1 s ≈ frame 5 at 5 fps
  expect(pre().textContent).toBe(idle40[5]);
  advance(3000); // ≈ frame 20 → wraps to 0, not clamped to the dim frame 19
  expect(pre().textContent).toBe(idle40[0]);
});

test("done plays once and holds its last frame", () => {
  const done = FRAMES[40].done!.frames;
  mount(<Mascot mood="done" size={40} />);
  advance(5000);
  expect(pre().textContent).toBe(done.at(-1));
});

test("reduced motion shows idle frame 0 for every mood and never advances", () => {
  stubMotion(true);
  mount(<Mascot mood="working" size={40} />);
  advance(2000);
  expect(pre().textContent).toBe(idle40[0]);
  expect(pre().dataset.mascot).toBe("idle");
  expect(pre().hasAttribute("data-animated")).toBe(false);
});

test("only the first mounted instance animates", () => {
  mount(
    <>
      <Mascot mood="idle" size={40} />
      <Mascot mood="waiting" size={40} />
    </>,
  );
  advance(1100);
  expect(pre(0).hasAttribute("data-animated")).toBe(true);
  expect(pre(1).hasAttribute("data-animated")).toBe(false);
  expect(pre(0).textContent).toBe(idle40[5]);
  expect(pre(1).textContent).toBe(FRAMES[40].waiting!.frames[0]);
});

function setVisibility(state: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

test("stays on frame 0 when mounted in a hidden tab", () => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
  mount(<Mascot mood="idle" size={40} />);
  advance(1100);
  expect(pre().textContent).toBe(idle40[0]);
});

test("pauses when the tab is hidden and resumes when visible again", () => {
  mount(<Mascot mood="idle" size={40} />);
  advance(1100);
  expect(pre().textContent).toBe(idle40[5]);
  setVisibility("hidden");
  advance(2000);
  expect(pre().textContent).toBe(idle40[5]);
  setVisibility("visible");
  advance(300);
  expect(pre().textContent).not.toBe(idle40[5]);
});

test("a mood missing at a size falls back to that size's idle", () => {
  mount(<Mascot mood="error" size={64} />);
  expect(pre().textContent).toBe(FRAMES[64].idle!.frames[0]);
});

test("pauses off-screen via IntersectionObserver and disconnects on unmount", () => {
  let notify: (entries: Array<{ isIntersecting: boolean }>) => void = () => undefined;
  let observed = 0;
  const disconnect = vi.fn();
  class FakeIO {
    constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
      notify = cb;
    }
    observe(): void {
      observed += 1;
    }
    disconnect(): void {
      disconnect();
    }
  }
  vi.stubGlobal("IntersectionObserver", FakeIO);
  mount(<Mascot mood="idle" size={40} />);
  expect(observed).toBe(1);
  advance(1100);
  expect(pre().textContent).toBe(idle40[5]);
  act(() => notify([{ isIntersecting: false }]));
  advance(2000);
  expect(pre().textContent).toBe(idle40[5]);
  act(() => notify([{ isIntersecting: true }]));
  advance(300);
  expect(pre().textContent).not.toBe(idle40[5]);
  act(() => root.unmount());
  expect(disconnect).toHaveBeenCalled();
  root = createRoot(host);
});

test("unmount cancels the frame loop and removes the visibility listener", () => {
  const remove = vi.spyOn(document, "removeEventListener");
  mount(<Mascot mood="idle" size={40} />);
  advance(500);
  act(() => root.unmount());
  expect(vi.getTimerCount()).toBe(0);
  expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  remove.mockRestore();
  root = createRoot(host);
});

test("unmounting the animated instance releases the lock", () => {
  mount(<Mascot key="a" mood="idle" size={40} />);
  expect(pre().hasAttribute("data-animated")).toBe(true);
  mount(null);
  mount(<Mascot key="b" mood="idle" size={40} />);
  expect(pre().hasAttribute("data-animated")).toBe(true);
});

test("a static instance mounted first does not take the lock", () => {
  expect(FRAMES[40].error!.frames).toHaveLength(1);
  mount(
    <>
      <Mascot mood="error" size={40} />
      <Mascot mood="idle" size={40} />
    </>,
  );
  expect(pre(0).hasAttribute("data-animated")).toBe(false);
  expect(pre(1).hasAttribute("data-animated")).toBe(true);
});

test("turning reduced motion on mid-loop drops to idle frame 0", () => {
  let reduce = false;
  const listeners = new Set<() => void>();
  window.matchMedia = (q: string) =>
    ({
      get matches() {
        return reduce && q.includes("reduce");
      },
      media: q,
      addEventListener: (_: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
    }) as unknown as MediaQueryList;
  mount(<Mascot mood="idle" size={40} />);
  advance(1100);
  expect(pre().textContent).toBe(idle40[5]);
  reduce = true;
  act(() => {
    for (const cb of listeners) cb();
  });
  advance(1000);
  expect(pre().hasAttribute("data-animated")).toBe(false);
  expect(pre().textContent).toBe(idle40[0]);
});

test("switching away and back before a tick restarts at frame 0", () => {
  mount(<Mascot mood="idle" size={40} />);
  advance(1100);
  expect(pre().textContent).toBe(idle40[5]);
  mount(<Mascot mood="done" size={40} />);
  mount(<Mascot mood="idle" size={40} />);
  expect(pre().textContent).toBe(idle40[0]);
});
