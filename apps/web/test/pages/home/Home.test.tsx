import {
  type CellBuffer,
  createCellBuffer,
  type Frame,
  type RenderOptions,
} from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Home } from "../../../src/pages/home/Home.tsx";
import { HOME_MODES, STRIP_COLS } from "../../../src/pages/home/modes.ts";
import {
  type HomeClient,
  homeDeps,
  resetHomeRenders,
} from "../../../src/pages/home/useHomeRenders.ts";
import { strings } from "../../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const h = strings.home;
const real = { ...homeDeps };
const FRAME: Frame = { width: 4, height: 4, data: new Uint8ClampedArray(64).fill(255) };
const MODES = HOME_MODES.map((m) => m.id);
let renders = 0;
let release: () => void = () => undefined;

/** Hero (96 cols, `wide: true`) → `h…`; tiles (48) → the mode's first letter. */
function cellsFor(o: RenderOptions): CellBuffer {
  const cells = createCellBuffer(o.cols, 1);
  cells.glyphs.fill((o.cols === STRIP_COLS ? o.mode : "hero").codePointAt(0) ?? 32);
  return cells;
}
const fakeClient = (): HomeClient => ({
  render: async (_frame, options) => {
    renders++;
    return cellsFor(options);
  },
  dispose: () => undefined,
});

const observers: FakeObserver[] = [];
class FakeObserver {
  readonly targets: Element[] = [];
  readonly cb: IntersectionObserverCallback;
  constructor(cb: IntersectionObserverCallback) {
    this.cb = cb;
    observers.push(this);
  }
  observe(el: Element): void {
    this.targets.push(el);
  }
  disconnect(): void {}
}
/** Report `el` entering (or leaving) the viewport to whichever observer watches it. */
const intersect = (el: Element, isIntersecting: boolean): void => {
  const entry = { isIntersecting, target: el } as unknown as IntersectionObserverEntry;
  act(() => observers.find((o) => o.targets.includes(el))?.cb([entry], {} as IntersectionObserver));
};

function stubMedia(opts: { wide: boolean; reduced: boolean }): void {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: (opts.wide && q.includes("min-width")) || (opts.reduced && q.includes("reduce")),
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

let host: HTMLDivElement;
let root: Root;
const q = (sel: string): HTMLElement | null => host.querySelector<HTMLElement>(sel);
const all = (sel: string): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(sel)];
const tiles = (): HTMLElement[] => all("[data-strip] li");
const pauseButton = (): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find(
    (b) => b.textContent === h.pause || b.textContent === h.play,
  );
const mount = (): void => act(() => root.render(<Home />));
const settle = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const decode = async (): Promise<void> => {
  await act(async () => release());
  await settle();
};

beforeEach(() => {
  resetHomeRenders();
  renders = 0;
  observers.length = 0;
  Object.assign(homeDeps, {
    client: fakeClient,
    pick: () => 2,
    frame: () =>
      new Promise<Frame>((resolve) => {
        release = () => resolve(FRAME);
      }),
    wide: () => true,
    wait: async () => undefined,
  });
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  stubMedia({ wide: false, reduced: false });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  Object.assign(homeDeps, real);
});

test("first render: picked pose, headings, CTA targets, ten tiles (five + hidden copy), captions, title", () => {
  mount();
  expect(q(".hero-art img")?.getAttribute("src")).toBe("/demo/2.png");
  expect(host.querySelectorAll("h1")).toHaveLength(1);
  expect(q("h1")?.textContent).toBe(h.h1);
  expect(all("h2").map((e) => e.textContent)).toEqual([
    h.modesTitle,
    h.privacyTitle,
    h.exportTitle,
    h.devTitle,
    h.ctaTitle,
  ]);
  expect(tiles().map((e) => e.dataset.mode)).toEqual([...MODES, ...MODES]);
  expect(tiles().map((e) => e.getAttribute("aria-hidden"))).toEqual([
    ...MODES.map(() => null),
    ...MODES.map(() => "true"),
  ]);
  for (const [i, id] of MODES.entries()) {
    const caption = tiles()[i]?.querySelector("figcaption");
    expect([...(caption?.children ?? [])].map((e) => e.textContent)).toEqual([
      h.modes[id].name,
      h.modes[id].body,
    ]);
  }
  expect(q("[data-strip]")?.getAttribute("aria-label")).toBe(h.modesStrip);
  const hrefs = (label: string): (string | null)[] =>
    all("a")
      .filter((a) => a.textContent === label)
      .map((a) => a.getAttribute("href"));
  expect(hrefs(h.cta)).toEqual(["/convert", "/convert"]);
  expect(hrefs(h.ctaBanner)).toEqual(["/text"]);
  expect(host.querySelectorAll(`[aria-label="${h.exportFormatsLabel}"] li`)).toHaveLength(8);
  expect(q("pre[data-mascot]")).toBeNull();
  expect(document.title).toBe(h.title);
});

test("no engine work until the image decodes; then the hero and every tile fill in", async () => {
  mount();
  await settle();
  expect(renders).toBe(0);
  expect(q(".hero-art")?.hasAttribute("data-art")).toBe(false);
  expect(tiles().map((t) => t.querySelector("img")?.getAttribute("src"))).toEqual(
    tiles().map(() => "/demo/2.png"),
  );
  await decode();
  expect(renders).toBe(6);
  expect(q(".hero-art pre")?.textContent).toBe("h".repeat(96));
  expect(q(".hero-art")?.hasAttribute("data-art")).toBe(true);
  expect(tiles().map((t) => t.querySelector("pre")?.textContent)).toEqual(
    [...MODES, ...MODES].map((id) => id[0]?.repeat(STRIP_COLS)),
  );
  expect(all("[data-strip] img")).toHaveLength(0);
});

test("Pause stops the strip and becomes Play; Play resumes it", () => {
  mount();
  const strip = q("[data-strip]");
  expect(strip?.hasAttribute("data-paused")).toBe(false);
  act(() => pauseButton()?.click());
  expect(strip?.hasAttribute("data-paused")).toBe(true);
  expect(pauseButton()?.textContent).toBe(h.play);
  act(() => pauseButton()?.click());
  expect(strip?.hasAttribute("data-paused")).toBe(false);
  expect(pauseButton()?.textContent).toBe(h.pause);
});

/** Spies `scrollTo` on every element; tile pitch 300 px, scroll range 0–2600 px. */
function spyScroll(): ReturnType<typeof vi.fn> {
  const scrollTo = vi.fn();
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(3000);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: scrollTo, configurable: true });
  return scrollTo;
}
const key = (el: Element, k: string): void => {
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  });
};

test("keyboard focus makes the strip a browsable scroller; arrows step one tile", () => {
  const scrollTo = spyScroll();
  mount();
  const strip = q("[data-strip]");
  if (strip === null) throw new Error("no strip");
  expect(strip.hasAttribute("data-browsing")).toBe(false);
  act(() => strip.focus());
  expect(strip.hasAttribute("data-browsing")).toBe(true);
  strip.scrollLeft = 900;
  key(strip, "ArrowRight");
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 1200, behavior: "smooth" });
  act(() => strip.dispatchEvent(new Event("scrollend")));
  key(strip, "ArrowLeft");
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 600, behavior: "smooth" });
  act(() => strip.blur());
  expect(strip.hasAttribute("data-browsing")).toBe(false);
});

test("Pause also makes the strip browsable; Play hands it back to the animation", () => {
  const scrollTo = spyScroll();
  mount();
  const strip = q("[data-strip]");
  if (strip === null) throw new Error("no strip");
  act(() => pauseButton()?.click());
  expect(strip.hasAttribute("data-browsing")).toBe(true);
  key(strip, "ArrowRight");
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 300, behavior: "smooth" });
  act(() => pauseButton()?.click());
  expect(strip.hasAttribute("data-browsing")).toBe(false);
});

test("quick presses step from the pending target, so none is lost mid-scroll; clamped to the ends", () => {
  const scrollTo = spyScroll();
  mount();
  const strip = q("[data-strip]");
  if (strip === null) throw new Error("no strip");
  act(() => strip.focus());
  key(strip, "Home");
  strip.scrollLeft = 120; // the Home scroll is still in flight
  key(strip, "ArrowRight");
  strip.scrollLeft = 150; // the first step is still in flight
  key(strip, "ArrowRight");
  expect(scrollTo.mock.calls.map(([o]) => o.left)).toEqual([0, 300, 600]);
  key(strip, "End");
  key(strip, "ArrowRight");
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 2600, behavior: "smooth" });
});

test("leaving browse mode seeks the marquee to the browsed offset, including 0", () => {
  mount();
  const strip = q("[data-strip]");
  const track = q(".home-strip-track");
  if (strip === null || track === null) throw new Error("no strip");
  const anim = {
    animationName: "home-marquee",
    currentTime: 30_000 as number | null,
    effect: { getTiming: () => ({ duration: 80_000 }) },
  };
  Object.defineProperty(track, "getAnimations", { value: () => [anim], configurable: true });
  Object.defineProperty(track, "scrollWidth", { value: 2000, configurable: true });
  act(() => strip.focus());
  strip.scrollLeft = 1250; // one cycle (1000) + 250 → a quarter of the loop
  act(() => strip.blur());
  expect(anim.currentTime).toBe(20_000);
  expect(strip.scrollLeft).toBe(0);
  act(() => strip.focus());
  strip.scrollLeft = 0; // Home after a pause: "back to the start" must seek, not keep the frozen time
  act(() => strip.blur());
  expect(anim.currentTime).toBe(0);
});

test("the strip runs only while it is on screen", () => {
  mount();
  const strip = q("[data-strip]");
  if (strip === null) throw new Error("no strip");
  expect(strip.hasAttribute("data-visible")).toBe(false);
  intersect(strip, true);
  expect(strip.hasAttribute("data-visible")).toBe(true);
  intersect(strip, false);
  expect(strip.hasAttribute("data-visible")).toBe(false);
});

test("reduced motion: five tiles, no hidden copy, no Pause button, all renders still run", async () => {
  stubMedia({ wide: false, reduced: true });
  mount();
  await decode();
  expect(tiles().map((e) => e.dataset.mode)).toEqual(MODES);
  expect(all("[data-strip] [data-dup]")).toHaveLength(0);
  expect(pauseButton()).toBeUndefined();
  expect(renders).toBe(6);
});

test("wide screens: the hero carries the [a.] mark and no Glyph (spec §14.3)", () => {
  stubMedia({ wide: true, reduced: false });
  mount();
  expect(host.querySelectorAll("pre[data-mascot]")).toHaveLength(0);
  expect(q('section[aria-labelledby="home-h1"] .brand-mark')?.textContent).toBe("[a.]");
});
