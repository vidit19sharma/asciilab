import { expect, test } from "vitest";
import { GLOW_STEPS } from "../../../src/export/gif/animations.ts";
import {
  DIM,
  inksFor,
  medianCut,
  mix,
  monoPalette,
  TRANSPARENT_SLOT,
} from "../../../src/export/gif/palette.ts";

test("inks follow the plate; a transparent render takes the UI theme's plate", () => {
  expect(inksFor("dark", "light")).toEqual({
    plate: [0, 0, 0],
    ink: [232, 232, 234],
    accent: [122, 222, 82],
  });
  expect(inksFor("transparent", "dark").plate).toEqual([0, 0, 0]);
  expect(inksFor("transparent", "light")).toEqual({
    plate: [255, 255, 255],
    ink: [22, 22, 24],
    accent: [54, 123, 36],
  });
});

test("mono palettes: 8 entries, Glow 20; transparent slot last; Glow step 0 = dim", () => {
  const inks = inksFor("dark", "light");
  const mono = monoPalette(inks, false);
  const glow = monoPalette(inks, true);
  expect([mono.length, glow.length]).toEqual([8, 2 + 3 * GLOW_STEPS]);
  expect([mono.at(-1), glow.at(-1)]).toEqual([TRANSPARENT_SLOT, TRANSPARENT_SLOT]);
  expect(glow.slice(1, 4)).toEqual(mono.slice(4, 7));
  expect(mono[3]).toEqual(inks.ink);
  expect(mono[6]).toEqual(mix(inks.plate, inks.ink, DIM));
});

test("medianCut is exact when the colours fit and bounded when they do not", () => {
  const few = new Map([
    [0xff0000, 3],
    [0x00ff00, 1],
    [0x0000ff, 9],
  ]);
  expect(new Set(medianCut(few, 255).map((c) => c.join()))).toEqual(
    new Set(["255,0,0", "0,255,0", "0,0,255"]),
  );
  const many = new Map(Array.from({ length: 1000 }, (_, i) => [i * 16_777, 1] as const));
  expect(medianCut(many, 16)).toHaveLength(16);
});
