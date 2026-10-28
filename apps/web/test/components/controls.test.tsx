import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Controls } from "../../src/components/Controls/Controls.tsx";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function mount(): void {
  act(() => root.render(<Controls />));
}

const q = <T extends Element>(sel: string): T => {
  const el = container.querySelector<T>(sel);
  if (el === null) throw new Error(`missing ${sel}`);
  return el;
};

const radio = (group: string, name: string): HTMLButtonElement =>
  [
    ...container.querySelectorAll<HTMLButtonElement>(`[data-section="${group}"] [role="radio"]`),
  ].find((b) => b.textContent === name) ??
  (() => {
    throw new Error(`missing radio ${name}`);
  })();

function type(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  appStore.getState().resetAll();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

test("Segmented: ArrowRight moves aria-checked to the next mode and updates the store", () => {
  mount();
  const tone = radio("mode", "Tone");
  act(() => tone.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  expect(appStore.getState().settings.options.mode).toBe("edge");
  expect(radio("mode", "Edge").getAttribute("aria-checked")).toBe("true");
  expect(radio("mode", "Tone").getAttribute("aria-checked")).toBe("false");
});

test("custom ramp 'ab' is applied with preset custom", () => {
  appStore.getState().setSettings({ rampPreset: "custom" });
  mount();
  type(q<HTMLInputElement>('[data-section="characters"] input[type="text"]'), "ab");
  const { settings } = appStore.getState();
  expect(settings.options.ramp).toBe("ab");
  expect(settings.rampPreset).toBe("custom");
});

test.each(["a", "aa"])("custom ramp %j is rejected with inline validation", (bad) => {
  appStore.getState().setSettings({ rampPreset: "custom" });
  const before = appStore.getState().settings.options.ramp;
  mount();
  const input = q<HTMLInputElement>('[data-section="characters"] input[type="text"]');
  type(input, bad);
  expect(appStore.getState().settings.options.ramp).toBe(before);
  expect(input.getAttribute("aria-invalid")).toBe("true");
  const err = document.getElementById(input.getAttribute("aria-describedby") ?? "");
  expect(err?.textContent).toMatch(/at least 2 different/);
});

test("fg+bg is disabled in tone mode", () => {
  appStore.getState().setOptions({ mode: "tone" });
  mount();
  expect(radio("color", "FG+BG").disabled).toBe(true);
});

test("fg+bg is enabled in braille mode", () => {
  appStore.getState().setOptions({ mode: "braille" });
  mount();
  expect(radio("color", "FG+BG").disabled).toBe(false);
});

test("the Tone section Reset reverts invert but keeps columns", () => {
  appStore.getState().setOptions({ cols: 50, invert: true });
  mount();
  act(() => q<HTMLButtonElement>('[data-section="tone"] button[aria-label="Reset Tone"]').click());
  const { options } = appStore.getState().settings;
  expect(options.invert).toBe(false);
  expect(options.cols).toBe(50);
});

test("dither strength is hidden for none and shown for floyd-steinberg", () => {
  mount();
  const strength = (): Element | null => container.querySelector('[aria-label="Strength"]');
  expect(strength()).toBeNull();
  act(() => appStore.getState().setOptions({ dither: "floyd-steinberg" }));
  expect(strength()).not.toBeNull();
});
