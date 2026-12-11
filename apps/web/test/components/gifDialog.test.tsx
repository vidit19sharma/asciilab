import { createCellBuffer } from "@asciilab/engine";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as controller from "../../src/app/controller.ts";
import { GifDialog, gifDialogDeps } from "../../src/components/GifDialog.tsx";
import type { GifProgress } from "../../src/export/gif/client.ts";
import { gifCopy } from "../../src/export/gif/copy.ts";
import { inksFor } from "../../src/export/gif/palette.ts";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...gifDialogDeps };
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
let openChanges: boolean[];

beforeEach(() => {
  calls = [];
  downloads = [];
  openChanges = [];
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  gifDialogDeps.hasSource = () => true;
  gifDialogDeps.renderVariants = async () => null;
  gifDialogDeps.download = (_blob, name) => {
    downloads.push(name);
  };
  // The fake job carries the choice: animation as is, scale in plan.cellW.
  gifDialogDeps.buildJob = (_s, choice) => ({
    animation: choice.animation,
    colorMode: "none",
    grid: { cols: 1, rows: 1 },
    plan: { cellW: choice.scale, cellH: 1, fontPx: 1, width: 1, height: 1 },
    variants: [createCellBuffer(1, 1)],
    atlas: new Map(),
    inks: inksFor("dark", "light"),
  });
  gifDialogDeps.exportGif = (job, opts) => {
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
  const cells = createCellBuffer(30, 10);
  cells.glyphs.fill(0x23); // "#": a visible glyph in every cell
  appStore.getState().setRuntime({ cells, flash: null });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(gifDialogDeps, real);
  window.matchMedia = realMatchMedia;
  vi.useRealTimers();
  appStore.getState().setOptions({ colorMode: "none" });
  appStore.getState().setRuntime({ flash: null });
});

function mount(colorMode: "none" | "fg"): void {
  appStore.getState().setOptions({ colorMode });
  act(() =>
    root.render(
      <GifDialog
        open
        compact={false}
        onOpenChange={(open) => openChanges.push(open)}
        returnFocus={createRef()}
      />,
    ),
  );
}
// Scoped to the chooser: the Size `Segmented` (1×/2×) also renders role="radio".
const radios = (): HTMLElement[] => [
  ...(document
    .querySelector(`[role='radiogroup'][aria-label='${gifCopy.animation}']`)
    ?.querySelectorAll<HTMLElement>("[role='radio']") ?? []),
];
const byName = (name: string): HTMLElement | undefined =>
  radios().find((r) => r.textContent?.includes(name));
const button = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name);
/** The visible lines of an animation's preview. */
const preview = (name: string): string[] =>
  (byName(name)?.querySelector("[data-preview]")?.textContent ?? "")
    .split("\n")
    .filter((l) => l.trim() !== "");
const describedBy = (el: HTMLElement | undefined): string | null | undefined =>
  document.getElementById(el?.getAttribute("aria-describedby") ?? "")?.textContent;

test("five animations; Glow is unavailable for a colour render", () => {
  mount("fg");
  const a = gifCopy.animations;
  expect(radios().map((r) => r.querySelector("[data-name]")?.textContent)).toEqual(
    [a.develop, a.shimmer, a.scanline, a.typewriter, a.glow].map((x) => x.name),
  );
  expect(byName(a.glow.name)?.getAttribute("aria-disabled")).toBe("true");
  expect(describedBy(byName(a.glow.name))).toBe(gifCopy.reasons.colour);
  expect(byName(a.develop.name)?.getAttribute("aria-checked")).toBe("true");
  expect(document.activeElement).toBe(byName(a.develop.name)); // opening focuses the selection
});

test("without a source frame, Shimmer is unavailable and says why", () => {
  gifDialogDeps.hasSource = () => false;
  mount("none");
  const shimmer = byName(gifCopy.animations.shimmer.name);
  expect(shimmer?.getAttribute("aria-disabled")).toBe("true");
  expect(describedBy(shimmer)).toBe(gifCopy.reasons.source);
  expect(byName(gifCopy.animations.glow.name)?.getAttribute("aria-disabled")).toBeNull();
});

test("arrow keys move the selection and skip unavailable options", () => {
  mount("fg");
  const a = gifCopy.animations;
  const typewriter = byName(a.typewriter.name);
  act(() => typewriter?.click());
  act(() =>
    typewriter?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })),
  );
  expect(byName(a.develop.name)?.getAttribute("aria-checked")).toBe("true"); // wrapped past Glow
  expect(document.activeElement).toBe(byName(a.develop.name));
});

test("export sends the choice, shows determinate progress, cancel aborts and re-enables", async () => {
  mount("none");
  act(() => byName(gifCopy.animations.scanline.name)?.click());
  await act(async () => button(gifCopy.export)?.click());
  expect(calls.map(({ animation, scale }) => ({ animation, scale }))).toEqual([
    { animation: "scanline", scale: 1 },
  ]);
  act(() => calls[0]?.progress({ done: 9, total: 36 }));
  expect(document.querySelector("[role='progressbar']")?.getAttribute("aria-valuenow")).toBe("25");
  expect(button(gifCopy.export)?.disabled).toBe(true);
  await act(async () => button(gifCopy.cancel)?.click());
  expect(calls[0]?.signal.aborted).toBe(true);
  expect(document.querySelector("[role='progressbar']")).toBeNull();
  expect(document.querySelector("[aria-live='polite']")?.textContent).toBe(gifCopy.cancelled);
  expect(button(gifCopy.export)?.disabled).toBe(false);
  expect(openChanges).toEqual([]); // Cancel during an export stops it; the dialog stays
});

test("unmount mid-export aborts", async () => {
  mount("none");
  await act(async () => button(gifCopy.export)?.click());
  act(() => root.unmount());
  expect(calls[0]?.signal.aborted).toBe(true);
  root = createRoot(host);
});

test("Escape mid-export aborts and closes", async () => {
  mount("none");
  await act(async () => button(gifCopy.export)?.click());
  act(() => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });
  expect(calls[0]?.signal.aborted).toBe(true);
  expect(openChanges).toEqual([false]);
});

test("a finished GIF downloads as asciilab-<animation>.gif, flashes and closes", async () => {
  gifDialogDeps.exportGif = async () => new Blob([Uint8Array.of(0x47, 0x49, 0x46)]);
  mount("none");
  act(() => byName(gifCopy.animations.typewriter.name)?.click());
  await act(async () => button(gifCopy.export)?.click());
  expect(downloads).toEqual(["asciilab-typewriter.gif"]);
  expect(appStore.getState().flash).toBe(gifCopy.done);
  expect(openChanges).toEqual([false]);
});

test("a failed export says so and keeps the dialog open", async () => {
  gifDialogDeps.buildJob = () => null;
  mount("none");
  await act(async () => button(gifCopy.export)?.click());
  expect(document.querySelector("[aria-live='polite']")?.textContent).toBe(gifCopy.failed);
  expect(openChanges).toEqual([]);
});

test("previews tick at 12 fps; reduced motion holds each one's middle frame", () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  mount("none");
  const develop = gifCopy.animations.develop.name;
  expect(preview(develop)).toHaveLength(1); // frame 0: the first of 8 rows
  act(() => {
    vi.advanceTimersByTime(17 * (1000 / 12) + 1);
  });
  expect(preview(develop)).toHaveLength(8); // frame 17: every row
  act(() => root.unmount());
  root = createRoot(host);
  window.matchMedia = (q: string) =>
    ({
      matches: q.includes("reduce"),
      media: q,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
  mount("none");
  const still = preview(gifCopy.animations.typewriter.name).join("\n");
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  expect(preview(gifCopy.animations.typewriter.name).join("\n")).toBe(still);
  expect(still).toContain("█"); // the middle of Typewriter: write head mid-way
  expect(preview(develop)).toHaveLength(8);
});

test("colour render: preview glyphs take their cell fg, one span per colour run", () => {
  const cells = createCellBuffer(30, 10);
  cells.glyphs.fill(0x23);
  for (let i = 0; i < 300; i++) cells.fg.set(i % 30 < 15 ? [200, 10, 10] : [10, 10, 200], i * 3);
  appStore.getState().setRuntime({ cells });
  mount("fg");
  const tile = byName(gifCopy.animations.develop.name)?.querySelector("[data-preview]");
  const inked = [...(tile?.querySelectorAll<HTMLElement>("[data-run]") ?? [])].map((s) =>
    s.style.color.replaceAll(",", ""),
  );
  expect(inked).toContain("rgb(200 10 10)");
  expect(inked).toContain("rgb(10 10 200)");
  expect(inked.length).toBeLessThanOrEqual(2 * 8);
});

test("mono render: preview has no per-glyph colour runs", () => {
  mount("none");
  const tile = byName(gifCopy.animations.scanline.name)?.querySelector("[data-preview]");
  expect(tile?.querySelectorAll("[data-run]")).toHaveLength(0);
});

test("a grid too tall for the GIF cap disables Export and says why", () => {
  appStore.getState().setRuntime({ cells: createCellBuffer(320, 640) });
  mount("none");
  expect(button(gifCopy.export)?.disabled).toBe(true);
  expect(document.body.textContent).toContain(gifCopy.reasons.size);
});

test("Cancel during Shimmer preparation aborts it and builds no job", async () => {
  const signals: (AbortSignal | undefined)[] = [];
  gifDialogDeps.renderVariants = (_f, _o, _c, signal) => {
    signals.push(signal);
    return new Promise(() => undefined);
  };
  let built = 0;
  const build = gifDialogDeps.buildJob;
  gifDialogDeps.buildJob = (s, c) => {
    built++;
    return build(s, c);
  };
  vi.spyOn(controller, "getFrame").mockReturnValue({
    width: 1,
    height: 1,
    data: new Uint8ClampedArray(4),
  });
  mount("none");
  act(() => byName(gifCopy.animations.shimmer.name)?.click());
  await act(async () => button(gifCopy.export)?.click());
  await act(async () => button(gifCopy.cancel)?.click());
  expect(signals.at(-1)?.aborted).toBe(true);
  expect(document.querySelector("[aria-live='polite']")?.textContent).toBe(gifCopy.cancelled);
  expect(built).toBe(0);
});
