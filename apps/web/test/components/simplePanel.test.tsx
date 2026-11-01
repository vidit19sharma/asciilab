import { type Frame, render } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resetThumbnails, thumbDeps } from "../../src/app/useThumbnails.ts";
import { StylePicker } from "../../src/components/Controls/StylePicker.tsx";
import { appStore, DEMO_LOOK } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const s = strings.simple;
const originalClient = thumbDeps.client;
let container: HTMLDivElement;
let root: Root;

const radios = (): HTMLButtonElement[] => [
  ...container.querySelectorAll<HTMLButtonElement>('[role="radiogroup"] [role="radio"]'),
];
/** The visible label (last child); the thumbnail text is aria-hidden and excluded. */
const nameOf = (b: HTMLButtonElement): string => b.lastElementChild?.textContent ?? "";
const radio = (name: string): HTMLButtonElement =>
  radios().find((b) => nameOf(b) === name) ??
  (() => {
    throw new Error(`missing radio ${name}`);
  })();
const checkedNames = (): string[] =>
  radios()
    .filter((b) => b.getAttribute("aria-checked") === "true")
    .map(nameOf);
const press = (el: HTMLElement, key: string): void =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
const mountPicker = (): void => act(() => root.render(<StylePicker />));

beforeEach(() => {
  resetThumbnails();
  // In-memory client over the real engine: keeps the last frame, like EngineClient.
  let kept: Frame | null = null;
  thumbDeps.client = () => ({
    render: async (frame, options) => {
      kept = frame ?? kept;
      return kept === null ? null : render(kept, options);
    },
  });
  appStore.getState().resetAll();
  appStore.getState().setRuntime({
    source: null,
    cells: null,
    status: "idle",
    demoLook: false,
    demoBackground: false,
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  thumbDeps.client = originalClient;
  vi.useRealTimers();
});

test("six labelled radios; defaults check Classic, the single tab stop", () => {
  mountPicker();
  const group = container.querySelector('[role="radiogroup"]');
  const labelId = group?.getAttribute("aria-labelledby") ?? "";
  expect(document.getElementById(labelId)?.textContent).toBe(s.style);
  expect(radios().map(nameOf)).toEqual(Object.values(s.styles));
  expect(checkedNames()).toEqual([s.styles.classic]);
  expect(radios().filter((b) => b.tabIndex === 0)).toEqual([radio(s.styles.classic)]);
});

test("clicking Sketch applies the edge preset", () => {
  mountPicker();
  act(() => radio(s.styles.sketch).click());
  expect(appStore.getState().settings.options.mode).toBe("edge");
  expect(checkedNames()).toEqual([s.styles.sketch]);
});

test("arrows move and select with wrap; Home/End jump", () => {
  mountPicker();
  press(radio(s.styles.classic), "ArrowRight");
  expect(checkedNames()).toEqual([s.styles.detailed]);
  expect(document.activeElement).toBe(radio(s.styles.detailed));
  press(radio(s.styles.detailed), "End");
  expect(appStore.getState().settings.options.mode).toBe("edge");
  press(radio(s.styles.sketch), "ArrowDown");
  expect(checkedNames()).toEqual([s.styles.classic]);
  press(radio(s.styles.classic), "ArrowLeft");
  expect(checkedNames()).toEqual([s.styles.sketch]);
  press(radio(s.styles.sketch), "Home");
  expect(checkedNames()).toEqual([s.styles.classic]);
});

test("a style that is no preset: nothing checked, Custom chip, first tile tabbable", () => {
  appStore.getState().setOptions({ mode: "glyph" });
  mountPicker();
  expect(checkedNames()).toEqual([]);
  expect(container.textContent).toContain(s.custom);
  expect(radio(s.styles.classic).tabIndex).toBe(0);
});

test("Pro-only values: caption describes the group; Reset all clears it", () => {
  appStore.getState().setOptions({ gamma: 2 });
  mountPicker();
  const group = container.querySelector('[role="radiogroup"]');
  const caption = document.getElementById(group?.getAttribute("aria-describedby") ?? "");
  expect(caption?.textContent).toBe(s.proActive);
  expect(checkedNames()).toEqual([s.styles.classic]);
  act(() => appStore.getState().resetAll());
  expect(group?.hasAttribute("aria-describedby")).toBe(false);
});

test("the demo's own look is no Pro setting: no caption, even after Invert off", () => {
  appStore.getState().setOptions(DEMO_LOOK);
  appStore.getState().setRuntime({ demoLook: true, demoBackground: true });
  mountPicker();
  const group = container.querySelector('[role="radiogroup"]');
  expect(group?.hasAttribute("aria-describedby")).toBe(false);
  act(() => appStore.getState().setOptions({ invert: false })); // Simple's Invert switch
  expect(group?.hasAttribute("aria-describedby")).toBe(false);
  act(() => appStore.getState().setOptions({ background: "transparent" })); // a Pro choice
  expect(group?.hasAttribute("aria-describedby")).toBe(true);
});

test("thumbnails draw into the tiles: text for mono styles, spans for Color", async () => {
  vi.useFakeTimers();
  mountPicker();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(150);
    for (let i = 0; i < 100; i++) await Promise.resolve();
  });
  const thumbs = [...container.querySelectorAll<HTMLElement>("[data-thumb] > span")];
  expect(thumbs).toHaveLength(6);
  expect(thumbs.every((t) => (t.textContent ?? "").trim().length > 0)).toBe(true);
  expect(thumbs[4]?.querySelector("span")).not.toBeNull(); // Color: engine spans
  expect(thumbs[0]?.children).toHaveLength(0); // Classic: one text node
  expect(container.querySelectorAll('[data-thumb]:not([aria-hidden="true"])')).toHaveLength(0);
});

test("a preset keeps the other options (cols, invert)", () => {
  appStore.getState().setOptions({ cols: 200, invert: true });
  mountPicker();
  act(() => radio(s.styles.sketch).click());
  const o = appStore.getState().settings.options;
  expect([o.cols, o.invert, o.mode]).toEqual([200, true, "edge"]);
});

test("Tab is left to the browser", () => {
  mountPicker();
  const e = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
  act(() => {
    radio(s.styles.classic).dispatchEvent(e);
  });
  expect(e.defaultPrevented).toBe(false);
});
