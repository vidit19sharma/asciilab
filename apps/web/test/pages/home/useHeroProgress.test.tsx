import { act, type JSX, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useHeroProgress } from "../../../src/pages/home/useHeroProgress.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let onIntersect: IntersectionObserverCallback | null = null;
let observed = 0;
class FakeObserver {
  constructor(cb: IntersectionObserverCallback) {
    onIntersect = cb;
  }
  observe(): void {
    observed++;
  }
  disconnect(): void {}
}
let frames: FrameRequestCallback[] = [];

function Probe(props: { reduced: boolean }): JSX.Element {
  const track = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  useHeroProgress(track, art, props.reduced);
  return (
    <div ref={track} data-track="">
      <div ref={art} data-art="" />
    </div>
  );
}

let host: HTMLDivElement;
let root: Root;
const mount = (reduced: boolean): void => act(() => root.render(<Probe reduced={reduced} />));
const stubNative = (native: boolean): void => {
  vi.stubGlobal("CSS", { supports: () => native });
};

beforeEach(() => {
  onIntersect = null;
  observed = 0;
  frames = [];
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("innerHeight", 800);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

test("fallback: while the track intersects, each frame writes --p from its rect", () => {
  stubNative(false);
  mount(false);
  const track = host.querySelector<HTMLElement>("[data-track]");
  if (track === null) throw new Error("no track");
  // inset 64, viewport 800, height 1600 → span 864; top 64 - 432 is the midpoint.
  track.getBoundingClientRect = () => ({ top: -368, height: 1600 }) as DOMRect;
  onIntersect?.(
    [{ isIntersecting: true } as IntersectionObserverEntry],
    {} as IntersectionObserver,
  );
  frames.shift()?.(0);
  expect(host.querySelector<HTMLElement>("[data-art]")?.style.getPropertyValue("--p")).toBe("0.5");
});

test("native scroll timelines and reduced motion start no observer", () => {
  stubNative(true);
  mount(false);
  expect(observed).toBe(0);
  stubNative(false);
  mount(true);
  expect(observed).toBe(0);
});

test("fallback: a batch ending in a leave stops the loop", () => {
  stubNative(false);
  mount(false);
  const entry = (isIntersecting: boolean) => ({ isIntersecting }) as IntersectionObserverEntry;
  onIntersect?.([entry(true), entry(false)], {} as IntersectionObserver);
  expect(frames).toHaveLength(0);
});
