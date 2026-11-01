import { DEFAULT_OPTIONS, RAMPS } from "@asciilab/engine";
import { beforeEach, expect, test } from "vitest";
import {
  appStore,
  BANNER_FONT_SIZE,
  DEFAULT_SETTINGS,
  effectiveOptions,
  type Settings,
} from "../../src/state/store.ts";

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

test("banner preview font size: defaults to 20 within 12–40, banner Reset restores it, image size untouched", () => {
  const { setSettings } = appStore.getState();
  expect(DEFAULT_SETTINGS.banner.fontSize).toBe(20);
  expect(BANNER_FONT_SIZE).toEqual({ min: 12, max: 40 });
  const imageSize = appStore.getState().settings.fontSize;
  setSettings({ banner: { ...appStore.getState().settings.banner, fontSize: 36 } });
  expect(appStore.getState().settings.fontSize).toBe(imageSize);
  setSettings({ banner: { ...DEFAULT_SETTINGS.banner } });
  expect(appStore.getState().settings.banner.fontSize).toBe(20);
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
