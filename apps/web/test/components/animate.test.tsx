import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AnimateSection } from "../../src/animate/AnimateSection.tsx";
import { viewerDeps } from "../../src/animate/AnimateViewer.tsx";
import { revealAnimate } from "../../src/animate/reveal.ts";
import * as controller from "../../src/app/controller.ts";
import { animateDeps } from "../../src/components/GifExport.tsx";
import type { GifProgress } from "../../src/export/gif/client.ts";
import { gifCopy, gifReadout } from "../../src/export/gif/copy.ts";
import { inksFor } from "../../src/export/gif/palette.ts";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

class FakeIO {
  static all: FakeIO[] = [];
  readonly cb: (es: { isIntersecting: boolean; intersectionRatio: number }[]) => void;
  readonly els: Element[] = [];
  constructor(cb: FakeIO["cb"]) {
    this.cb = cb;
    FakeIO.all.push(this);
  }
  observe = (el: Element): void => void this.els.push(el);
  disconnect = (): void => undefined;
}

const real = { ...animateDeps };
const realTarget = viewerDeps.target;
const realMatchMedia = window.matchMedia;
let root: Root;
let host: HTMLDivElement;
let calls: {
  animation: string;
  scale: number;
  signal: AbortSignal;
  progress(p: GifProgress): void;
}[];
let downloads: string[];

function media(on: { wide: boolean; reduced: boolean }): void {
  window.matchMedia = (q: string) =>
    ({
      matches: (q.includes("min-width") && on.wide) || (q.includes("reduce") && on.reduced),
      media: q,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
}

beforeEach(() => {
  calls = [];
  downloads = [];
  FakeIO.all = [];
  vi.stubGlobal("IntersectionObserver", FakeIO);
  media({ wide: true, reduced: false });
  animateDeps.hasSource = () => true;
  animateDeps.renderVariants = async () => null;
  animateDeps.download = (_blob, name) => {
    downloads.push(name);
  };
  // The fake job carries the choice: scale in plan.cellW, and a 4·scale × 3 px plate.
  animateDeps.buildJob = (_s, choice) => ({
    animation: choice.animation,
    colorMode: "none",
    grid: { cols: 1, rows: 1 },
    plan: { cellW: choice.scale, cellH: 1, fontPx: 1, width: 4 * choice.scale, height: 3 },
    variants: [createCellBuffer(1, 1)],
    atlas: new Map(),
    inks: inksFor("dark", "light"),
  });
  animateDeps.exportGif = (job, opts) => {
    calls.push({
      animation: job.animation,
      scale: job.plan.cellW,
      signal: opts.signal,
      progress: opts.onProgress,
    });
    return new Promise((_, reject) => {
      opts.signal.addEventListener("abort", () => reject(opts.signal.reason));
    });
  };
  viewerDeps.target = () => ({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => undefined,
  });
  const cells = createCellBuffer(30, 10);
  cells.glyphs.fill(0x23);
  appStore.getState().setRuntime({ cells, flash: null, tab: "image" });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(animateDeps, real);
  viewerDeps.target = realTarget;
  window.matchMedia = realMatchMedia;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  appStore.getState().setOptions({ colorMode: "none" });
  appStore.getState().setRuntime({ flash: null, tab: "image" });
});

function mount(colorMode: "none" | "fg" = "none"): void {
  appStore.getState().setOptions({ colorMode });
  act(() => root.render(<AnimateSection />));
}
// Scoped to the chooser: the Size `Segmented` (1×/2×) also renders role="radio".
const radios = (): HTMLElement[] => [
  ...(host
    .querySelector(`[role='radiogroup'][aria-label='${gifCopy.animation}']`)
    ?.querySelectorAll<HTMLElement>("[role='radio']") ?? []),
];
const byName = (name: string): HTMLElement | undefined =>
  radios().find((r) => r.querySelector("[data-name]")?.textContent === name);
const button = (name: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === name);
const describedBy = (el: HTMLElement | undefined): string | null | undefined =>
  document.getElementById(el?.getAttribute("aria-describedby") ?? "")?.textContent;
const status = (): string | null | undefined =>
  host.querySelector("[aria-live='polite']")?.textContent;
const a = gifCopy.animations;

test("a region titled by its h2 with the five animations; Develop is chosen", () => {
  mount();
  const section = host.querySelector("section");
  expect(document.getElementById(section?.getAttribute("aria-labelledby") ?? "")?.tagName).toBe(
    "H2",
  );
  expect(radios().map((r) => r.querySelector("[data-name]")?.textContent)).toEqual(
    [a.develop, a.shimmer, a.scanline, a.typewriter, a.glow].map((x) => x.name),
  );
  expect(byName(a.develop.name)?.getAttribute("aria-checked")).toBe("true");
  expect(host.textContent).toContain(gifReadout(4, 3, 3));
});

test("colour render: Glow is unavailable and says why", () => {
  mount("fg");
  expect(byName(a.glow.name)?.getAttribute("aria-disabled")).toBe("true");
  expect(describedBy(byName(a.glow.name))).toBe(gifCopy.reasons.colour);
});

test("without a source, Shimmer is unavailable and says why", () => {
  animateDeps.hasSource = () => false;
  mount();
  expect(describedBy(byName(a.shimmer.name))).toBe(gifCopy.reasons.source);
});

test("arrow keys move the selection and skip unavailable options", () => {
  mount("fg");
  const typewriter = byName(a.typewriter.name);
  act(() => typewriter?.click());
  act(() =>
    typewriter?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })),
  );
  expect(byName(a.develop.name)?.getAttribute("aria-checked")).toBe("true"); // wrapped past Glow
  expect(document.activeElement).toBe(byName(a.develop.name));
});

test("Export sends animation + Size; Cancel takes the slot and focus, aborts, Export returns", async () => {
  mount();
  act(() => byName(a.scanline.name)?.click());
  act(() => button("2×")?.click());
  await act(async () => button(gifCopy.export)?.click());
  expect(calls.map(({ animation, scale }) => ({ animation, scale }))).toEqual([
    { animation: "scanline", scale: 2 },
  ]);
  act(() => calls[0]?.progress({ done: 9, total: 36 }));
  expect(host.querySelector("[role='progressbar']")?.getAttribute("aria-valuenow")).toBe("25");
  expect([button(gifCopy.export), document.activeElement]).toEqual([
    undefined,
    button(gifCopy.cancel),
  ]);
  await act(async () => button(gifCopy.cancel)?.click());
  expect(calls[0]?.signal.aborted).toBe(true);
  expect(status()).toBe(gifCopy.cancelled);
  expect(document.activeElement).toBe(button(gifCopy.export));
});

test("unmount mid-export aborts", async () => {
  mount();
  await act(async () => button(gifCopy.export)?.click());
  act(() => root.unmount());
  expect(calls[0]?.signal.aborted).toBe(true);
  root = createRoot(host);
});

test("a finished GIF downloads as asciilab-<animation>.gif and reports done", async () => {
  animateDeps.exportGif = async () => new Blob([Uint8Array.of(0x47, 0x49, 0x46)]);
  mount();
  act(() => byName(a.typewriter.name)?.click());
  await act(async () => button(gifCopy.export)?.click());
  expect(downloads).toEqual(["asciilab-typewriter.gif"]);
  expect([status(), appStore.getState().flash]).toEqual([gifCopy.done, gifCopy.done]);
});

test("Pause / Play switches the preview's label; reduced motion starts paused", () => {
  mount();
  const toggle = (): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>(
      `[aria-label='${gifCopy.pauseLabel}'], [aria-label='${gifCopy.playLabel}']`,
    );
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.pauseLabel);
  act(() => toggle()?.click());
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.playLabel);
  act(() => root.unmount());
  root = createRoot(host);
  media({ wide: true, reduced: true });
  mount();
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.playLabel);
});

test("no art: the well says what to do, every option and Export are disabled", () => {
  appStore.getState().setRuntime({ cells: null });
  mount();
  expect(host.textContent).toContain(gifCopy.empty.image);
  expect(radios().every((r) => r.getAttribute("aria-disabled") === "true")).toBe(true);
  expect(button(gifCopy.export)?.disabled).toBe(true);
  act(() => appStore.getState().setRuntime({ tab: "text", bannerCells: null }));
  expect(host.textContent).toContain(gifCopy.empty.text);
});

test("/text with an empty input (one blank cell, renderBanner's stand-in) is no art either", () => {
  const blank = createCellBuffer(1, 1);
  blank.glyphs.fill(0x20);
  appStore.getState().setRuntime({ tab: "text", bannerCells: blank });
  mount();
  expect(host.textContent).toContain(gifCopy.empty.text);
  expect(host.querySelector("canvas")).toBeNull();
  expect(radios().every((r) => r.getAttribute("aria-disabled") === "true")).toBe(true);
  expect(button(gifCopy.export)?.disabled).toBe(true);
  const ink = createCellBuffer(2, 1);
  ink.glyphs.fill(0x5f);
  act(() => appStore.getState().setRuntime({ bannerCells: ink }));
  expect(host.querySelector("canvas")).not.toBeNull();
  expect(button(gifCopy.export)?.disabled).toBe(false);
});

test("a grid too large for a GIF disables Export and says why", () => {
  appStore.getState().setRuntime({ cells: createCellBuffer(320, 640) });
  mount();
  expect(button(gifCopy.export)?.disabled).toBe(true);
  expect(host.textContent).toContain(gifCopy.reasons.size);
});

test("revealAnimate() scrolls the title and focuses the chosen animation", () => {
  const scrolled: Element[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    scrolled.push(this);
  });
  mount();
  act(() => byName(a.scanline.name)?.click());
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  act(() => revealAnimate());
  expect(scrolled.map((el) => el.tagName)).toEqual(["H2"]);
  expect(document.activeElement).toBe(byName(a.scanline.name));
});

test("the dock flag rises as soon as the viewer/panel grid (the action row's block) shows", () => {
  mount();
  const grid = host.querySelector("section > .grid");
  act(() => {
    for (const io of FakeIO.all)
      if (io.els.includes(grid as Element))
        io.cb([{ isIntersecting: true, intersectionRatio: 0.01 }]);
  });
  expect(appStore.getState().animateInView).toBe(true);
  act(() => root.unmount());
  root = createRoot(host);
  expect(appStore.getState().animateInView).toBe(false);
});

test("the idle status row says so (the phone row collapses it); a busy one does not", async () => {
  mount();
  expect(host.querySelector(".animate-actions > [data-idle]")).not.toBeNull();
  await act(async () => button(gifCopy.export)?.click());
  expect(host.querySelector(".animate-actions > [data-idle]")).toBeNull();
});

test("re-choosing Shimmer for the same art keeps its seeds: one render", async () => {
  let renders = 0;
  animateDeps.renderVariants = async () => {
    renders++;
    return [0, 1, 2, 3].map(() => createCellBuffer(30, 10));
  };
  vi.spyOn(controller, "getFrame").mockReturnValue({
    width: 1,
    height: 1,
    data: new Uint8ClampedArray(4),
  });
  mount();
  await act(async () => byName(a.shimmer.name)?.click());
  await act(async () => byName(a.develop.name)?.click());
  await act(async () => byName(a.shimmer.name)?.click());
  expect(renders).toBe(1);
  expect(host.textContent).not.toContain(gifCopy.preparing);
});

test("Shimmer's seeds render once and go to Export with the choice", async () => {
  const seeds = [0, 1, 2, 3].map(() => createCellBuffer(30, 10));
  let renders = 0;
  animateDeps.renderVariants = async (_f, _o, cols) => {
    renders++;
    expect(cols).toBe(30);
    return seeds;
  };
  const handed: unknown[] = [];
  const build = animateDeps.buildJob;
  animateDeps.buildJob = (s, c) => {
    handed.push(c.variants);
    return build(s, c);
  };
  vi.spyOn(controller, "getFrame").mockReturnValue({
    width: 1,
    height: 1,
    data: new Uint8ClampedArray(4),
  });
  mount();
  await act(async () => byName(a.shimmer.name)?.click());
  await act(async () => button(gifCopy.export)?.click());
  expect(renders).toBe(1);
  expect(handed.at(-1)).toBe(seeds);
});
