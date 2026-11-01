import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Controls, useCalibration } from "../../src/components/Controls/Controls.tsx";
import { ColorSection } from "../../src/components/Controls/RenderSections.tsx";
import { Segmented } from "../../src/components/ui/Segmented.tsx";
import type { DrawCtx } from "../../src/lib/measureFont.ts";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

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
  appStore.getState().setRuntime({ inspector: "pro" });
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

test("dither hint shows only for braille/blocks with dither none, wired via aria-describedby", () => {
  mount();
  const trigger = (): Element => q('[data-section="dither"] [role="combobox"]');
  const hint = (): Element | null =>
    document.getElementById(trigger().getAttribute("aria-describedby") ?? "");
  act(() => appStore.getState().setOptions({ mode: "tone", dither: "none" }));
  expect(trigger().hasAttribute("aria-describedby")).toBe(false);
  act(() => appStore.getState().setOptions({ mode: "braille", dither: "none" }));
  expect(hint()?.textContent).toBe(strings.controls.ditherHint);
  act(() => appStore.getState().setOptions({ mode: "braille", dither: "bayer4" }));
  expect(trigger().hasAttribute("aria-describedby")).toBe(false);
  expect(container.textContent).not.toContain(strings.controls.ditherHint);
  act(() => appStore.getState().setOptions({ mode: "blocks", dither: "none" }));
  expect(hint()?.textContent).toBe(strings.controls.ditherHint);
});

test("Segmented: a disabled checked value leaves the first enabled option tabbable", () => {
  act(() =>
    root.render(
      <Segmented
        label="X"
        value="b"
        options={[
          { value: "a", label: "A" },
          { value: "b", label: "B", disabled: true },
          { value: "c", label: "C" },
        ]}
        onChange={() => {}}
      />,
    ),
  );
  const tabs = [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')].map(
    (b) => b.tabIndex,
  );
  expect(tabs).toEqual([0, -1, -1]);
});

test("ColorSection shows fg checked when the store holds fg+bg in tone mode", () => {
  appStore.getState().setOptions({ mode: "tone", colorMode: "fg+bg" });
  act(() => root.render(<ColorSection />));
  const checked = container.querySelector('[role="radio"][aria-checked="true"]');
  expect(checked?.textContent).toBe("FG");
});

test("section headings are h3 under the controls h2", () => {
  mount();
  expect(container.querySelectorAll("section h3").length).toBeGreaterThan(0);
  expect(container.querySelectorAll("section h2")).toHaveLength(0);
});

test.each([
  ["mode", "Mode"],
  ["color", "Color"],
])("%s section shows its title once and names the radiogroup", (section, title) => {
  mount();
  const el = q(`[data-section="${section}"]`);
  const visible = [...el.querySelectorAll("*")].filter(
    (n) => n.children.length === 0 && n.textContent === title,
  );
  expect(visible).toHaveLength(1);
  expect(q(`[data-section="${section}"] [role="radiogroup"]`).getAttribute("aria-label")).toBe(
    title,
  );
});

/** Ink for a glyph = code point − 96 (a=1, b=2, …); records each font string set. */
function fakeCtx(fonts: string[]): DrawCtx {
  let last = 0;
  return {
    canvas: { width: 1, height: 1 },
    get font() {
      return fonts.at(-1) ?? "";
    },
    set font(f: string) {
      fonts.push(f);
    },
    fillStyle: "",
    textBaseline: "",
    measureText: () => ({ width: 0 }),
    clearRect: () => {},
    fillText: (s) => {
      last = (s.codePointAt(0) ?? 0) - 96;
    },
    getImageData: (_x, _y, w, h) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < last; i++) data[i * 4 + 3] = 255;
      return { data };
    },
  };
}

function Calibrator({ ctx }: { ctx: () => DrawCtx | null }): null {
  useCalibration(ctx);
  return null;
}

test("useCalibration: on → calibratedRamp re-sorted, measured at 32 px; fontSize does not re-measure", () => {
  const fonts: string[] = [];
  let calls = 0;
  const ctx = (): DrawCtx => {
    calls++;
    return fakeCtx(fonts);
  };
  appStore.getState().setSettings({ calibrate: true, rampPreset: "custom" });
  appStore.getState().setOptions({ ramp: "cab" });
  act(() => root.render(<Calibrator ctx={ctx} />));
  expect(appStore.getState().calibratedRamp).toBe("abc");
  expect(fonts.every((f) => f.startsWith("32px "))).toBe(true);
  expect(fonts.length).toBeGreaterThan(0);
  const before = calls;
  act(() =>
    appStore.getState().setSettings({ fontSize: appStore.getState().settings.fontSize + 4 }),
  );
  expect(calls).toBe(before);
});

test("useCalibration: off → calibratedRamp null", () => {
  appStore.setState({ calibratedRamp: "stale" });
  appStore.getState().setSettings({ calibrate: false });
  act(() => root.render(<Calibrator ctx={() => fakeCtx([])} />));
  expect(appStore.getState().calibratedRamp).toBeNull();
});

const viewRadio = (name: string): HTMLButtonElement =>
  [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(
    (b) => b.textContent === name && b.closest("[data-section]") === null,
  ) ??
  (() => {
    throw new Error(`missing view radio ${name}`);
  })();
/** Style tiles carry their label in the last child (the thumbnail before it is aria-hidden). */
const styleTile = (name: string): HTMLButtonElement =>
  [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(
    (b) => b.lastElementChild?.textContent === name,
  ) ??
  (() => {
    throw new Error(`missing style tile ${name}`);
  })();

test("Simple view: Style, Size and Invert only", () => {
  appStore.getState().setRuntime({ inspector: "simple" });
  mount();
  expect(container.querySelector("[data-section]")).toBeNull();
  expect(viewRadio(strings.inspector.simple).getAttribute("aria-checked")).toBe("true");
  expect(q('[role="slider"]').getAttribute("aria-label")).toBe(strings.simple.size);
  const invert = q<HTMLInputElement>('input[role="switch"]');
  act(() => invert.click());
  expect(appStore.getState().settings.options.invert).toBe(true);
});

test("toggling Pro shows the sections with the values the last preset set, and persists", () => {
  appStore.getState().setRuntime({ inspector: "simple" });
  mount();
  act(() => styleTile(strings.simple.styles.braille).click());
  act(() => viewRadio(strings.inspector.pro).click());
  expect(appStore.getState().inspector).toBe("pro");
  expect(localStorage.getItem("asciilab.inspector")).toBe("pro");
  expect(radio("mode", strings.controls.modes.braille).getAttribute("aria-checked")).toBe("true");
  expect(container.querySelectorAll("[data-section]").length).toBeGreaterThanOrEqual(6);
  q('[data-section="dither"]'); // the Dither section is back (its Radix value text is portal-driven)
  expect(appStore.getState().settings.options.dither).toBe("atkinson");
});

test("the sheet body (titled=false) still starts with the view toggle", () => {
  act(() => root.render(<Controls titled={false} />));
  expect(container.querySelector("h2")).toBeNull();
  expect(container.querySelector('[role="radiogroup"]')?.getAttribute("aria-label")).toBe(
    strings.inspector.label,
  );
});
