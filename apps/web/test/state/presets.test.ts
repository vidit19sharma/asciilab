import { BLOCK_SETS, COLOR_MODES, DEFAULT_OPTIONS, DITHERS, MODES, RAMPS } from "@asciilab/engine";
import { beforeEach, expect, test } from "vitest";
import { matchPreset, PRESET_IDS, PRESETS, STYLE_KEYS } from "../../src/state/presets.ts";
import { appStore } from "../../src/state/store.ts";

const st = () => appStore.getState();
beforeEach(() => st().resetAll());

test("every preset value is a real engine value", () => {
  const ramps: readonly string[] = Object.values(RAMPS);
  for (const id of PRESET_IDS) {
    const p = PRESETS[id];
    expect(MODES).toContain(p.mode);
    expect(DITHERS).toContain(p.dither);
    expect(COLOR_MODES).toContain(p.colorMode);
    expect(BLOCK_SETS).toContain(p.blockSet);
    expect(ramps).toContain(p.ramp);
  }
});

test("matchPreset finds each preset, and the engine defaults are Classic", () => {
  for (const id of PRESET_IDS) expect(matchPreset(PRESETS[id])).toBe(id);
  expect(matchPreset(DEFAULT_OPTIONS)).toBe("classic");
});

test("matchPreset returns null for a style that is no preset", () => {
  expect(matchPreset({ ...DEFAULT_OPTIONS, mode: "glyph" })).toBeNull();
  expect(matchPreset({ ...DEFAULT_OPTIONS, mode: "edge", ramp: RAMPS.long70 })).toBeNull();
});

test("presets differ pairwise on the style keys", () => {
  const keys = PRESET_IDS.map((id) => JSON.stringify(STYLE_KEYS.map((k) => PRESETS[id][k])));
  expect(new Set(keys).size).toBe(PRESET_IDS.length);
});

test("presets keep cols, invert and gamma; A → B → A restores A exactly", () => {
  st().setOptions({ cols: 200, invert: true, gamma: 2 });
  for (const id of PRESET_IDS) {
    st().setOptions(PRESETS[id]);
    const { cols, invert, gamma } = st().settings.options;
    expect({ cols, invert, gamma }).toEqual({ cols: 200, invert: true, gamma: 2 });
  }
  st().setOptions(PRESETS.braille);
  const a = st().settings;
  st().setOptions(PRESETS.sketch);
  st().setOptions(PRESETS.braille);
  expect(st().settings).toEqual(a);
});

test("applying Detailed re-derives the ramp preset", () => {
  st().setOptions(PRESETS.detailed);
  expect(st().settings.rampPreset).toBe("long70");
});
