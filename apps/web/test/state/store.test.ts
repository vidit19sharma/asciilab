import { DEFAULT_OPTIONS, RAMPS } from "@asciilab/engine";
import { beforeEach, expect, test } from "vitest";
import {
  appStore,
  DEFAULT_SETTINGS,
  effectiveOptions,
  type Settings,
} from "../../src/state/store.ts";
import { readZoom, zoomKey } from "../../src/state/zoom.ts";

const st = () => appStore.getState();
beforeEach(() => st().resetAll());

function withSettings(
  patch: Partial<Settings>,
  runtime: { measuredAspect?: number; calibratedRamp?: string } = {},
) {
  return {
    settings: { ...DEFAULT_SETTINGS, ...patch },
    measuredAspect: runtime.measuredAspect ?? null,
    calibratedRamp: runtime.calibratedRamp ?? null,
  };
}

test("defaults", () => {
  expect(st().settings).toEqual(DEFAULT_SETTINGS);
  expect(st().settings.options).toEqual(DEFAULT_OPTIONS);
  expect(st().status).toBe("idle");
});

test("setOptions with a preset ramp selects that preset", () => {
  st().setOptions({ ramp: RAMPS.blocks });
  expect(st().settings.rampPreset).toBe("blocks");
});

test("setOptions with a custom ramp selects custom", () => {
  st().setOptions({ ramp: " xX" });
  expect(st().settings.rampPreset).toBe("custom");
});

test("setSettings with a preset sets the ramp", () => {
  st().setSettings({ rampPreset: "minimal" });
  expect(st().settings.options.ramp).toBe(RAMPS.minimal);
});

test("resetSection(tone) reverts only tone keys", () => {
  st().setOptions({ cols: 80, invert: true, brightness: 0.3, gamma: 2, background: "light" });
  st().resetSection("tone");
  const o = st().settings.options;
  expect([o.invert, o.brightness, o.gamma, o.background]).toEqual([false, 0, 1, "dark"]);
  expect(o.cols).toBe(80);
});

test("resetAll restores defaults", () => {
  st().setOptions({ cols: 80, mode: "braille" });
  st().setSettings({ font: "courier" });
  st().resetAll();
  expect(st().settings).toEqual(DEFAULT_SETTINGS);
});

test("effectiveOptions coerces fg+bg to fg for tone", () => {
  const s = withSettings({ options: { ...DEFAULT_OPTIONS, mode: "tone", colorMode: "fg+bg" } });
  expect(effectiveOptions(s).colorMode).toBe("fg");
});

test("effectiveOptions keeps fg+bg for braille", () => {
  const s = withSettings({ options: { ...DEFAULT_OPTIONS, mode: "braille", colorMode: "fg+bg" } });
  expect(effectiveOptions(s).colorMode).toBe("fg+bg");
});

test("effectiveOptions applies measured aspect only when aspectAuto", () => {
  expect(
    effectiveOptions(withSettings({ aspectAuto: true }, { measuredAspect: 0.6 })).cellAspect,
  ).toBe(0.6);
  expect(
    effectiveOptions(withSettings({ aspectAuto: false }, { measuredAspect: 0.6 })).cellAspect,
  ).toBe(0.5);
});

test("effectiveOptions applies calibrated ramp only when calibrate", () => {
  expect(effectiveOptions(withSettings({ calibrate: true }, { calibratedRamp: " .#" })).ramp).toBe(
    " .#",
  );
  expect(effectiveOptions(withSettings({ calibrate: false }, { calibratedRamp: " .#" })).ramp).toBe(
    DEFAULT_OPTIONS.ramp,
  );
});

test("setZoom: remembered for the session, untouched by Reset all", () => {
  st().setZoom("image", 150);
  expect(sessionStorage.getItem(zoomKey("image"))).toBe("150");
  expect(readZoom("image")).toBe(150);
  st().resetAll();
  expect(st().zoom.image).toBe(150);
  st().setZoom("image", "fit");
  expect(readZoom("image")).toBe("fit");
});

test("setZoom: each variant keeps its own zoom", () => {
  st().setZoom("banner", "fit");
  st().setZoom("image", 200);
  expect(st().zoom).toEqual({ image: 200, banner: "fit" });
  expect(readZoom("banner")).toBe("fit");
  st().setZoom("image", "fit");
});

test.each([
  ["resetAll", () => st().resetAll()],
  ["resetRender", () => st().resetRender()],
  ["resetSection(tone)", () => st().resetSection("tone")],
  ["setOptions({ background })", () => st().setOptions({ background: "light" })],
  ["setOptions({ invert })", () => st().setOptions({ invert: false })],
])("%s clears the demo look", (_name, act) => {
  st().setRuntime({ demoLook: true });
  act();
  expect(st().demoLook).toBe(false);
});

test("a reset or patch that owns neither background nor invert keeps the demo look", () => {
  st().setRuntime({ demoLook: true });
  st().resetSection("size");
  st().setOptions({ cols: 90 });
  expect(st().demoLook).toBe(true);
  st().setRuntime({ demoLook: false });
});

test("an invert patch clears demoLook but keeps demoBackground", () => {
  st().setRuntime({ demoLook: true, demoBackground: true });
  st().setOptions({ invert: false });
  expect([st().demoLook, st().demoBackground]).toEqual([false, true]);
  st().setRuntime({ demoBackground: false });
});

test.each([
  ["setOptions({ background })", () => st().setOptions({ background: "dark" })],
  ["resetAll", () => st().resetAll()],
  ["resetRender", () => st().resetRender()],
  ["resetSection(tone)", () => st().resetSection("tone")],
])("%s clears both demo flags", (_n, act) => {
  st().setRuntime({ demoLook: true, demoBackground: true });
  act();
  expect([st().demoLook, st().demoBackground]).toEqual([false, false]);
});
