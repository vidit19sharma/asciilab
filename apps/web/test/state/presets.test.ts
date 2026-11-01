import { BLOCK_SETS, COLOR_MODES, DEFAULT_OPTIONS, DITHERS, MODES, RAMPS } from "@asciilab/engine";
import { beforeEach, expect, test } from "vitest";
import {
  matchPreset,
  PRESET_IDS,
  PRESETS,
  STYLE_KEYS,
  type Style,
} from "../../src/state/presets.ts";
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

test("PRESETS is exactly the §4.1 table", () => {
  const s = RAMPS.standard;
  expect(PRESETS).toEqual({
    classic: { mode: "tone", ramp: s, dither: "none", colorMode: "none", blockSet: "quadrant" },
    detailed: {
      mode: "tone",
      ramp: RAMPS.long70,
      dither: "none",
      colorMode: "none",
      blockSet: "quadrant",
    },
    braille: {
      mode: "braille",
      ramp: s,
      dither: "atkinson",
      colorMode: "none",
      blockSet: "quadrant",
    },
    blocks: {
      mode: "blocks",
      ramp: s,
      dither: "floyd-steinberg",
      colorMode: "none",
      blockSet: "quadrant",
    },
    color: { mode: "blocks", ramp: s, dither: "none", colorMode: "fg+bg", blockSet: "half" },
    sketch: { mode: "edge", ramp: s, dither: "none", colorMode: "none", blockSet: "quadrant" },
  });
});

test("matchPreset checks every style key", () => {
  // Values no preset uses, so changing any single key of any preset must break the match.
  const off: Style = {
    mode: "glyph",
    ramp: RAMPS.minimal,
    dither: "bayer4",
    colorMode: "fg",
    blockSet: "sextant",
  };
  for (const k of STYLE_KEYS) {
    for (const id of PRESET_IDS) {
      expect(PRESETS[id][k]).not.toBe(off[k]);
      expect(matchPreset({ ...PRESETS[id], [k]: off[k] })).toBeNull();
    }
  }
});
