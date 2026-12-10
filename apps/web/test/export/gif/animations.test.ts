import { expect, test } from "vitest";
import {
  ANIMATION_IDS,
  ANIMATIONS,
  availability,
  type Grid,
  TONE,
} from "../../../src/export/gif/animations.ts";

const G: Grid = { cols: 10, rows: 6 };
const row = (t: Uint8Array, r: number): number[] => [...t.subarray(r * G.cols, (r + 1) * G.cols)];

test("every transform is pure and sized to the grid", () => {
  for (const id of ANIMATION_IDS) {
    const a = ANIMATIONS[id];
    for (let k = 0; k < a.frames; k++) {
      const one = a.frame(G, k);
      expect(one.tones).toHaveLength(60);
      expect(a.frame(G, k)).toEqual(one);
      expect(one.variant).toBeLessThan(a.variants);
    }
  }
});

test("Develop reveals row 0 first and every row by frame 17, then holds", () => {
  const a = ANIMATIONS.develop;
  expect(row(a.frame(G, 0).tones, 0).every((t) => t === TONE.ink)).toBe(true);
  expect(row(a.frame(G, 0).tones, 5).every((t) => t === TONE.hidden)).toBe(true);
  expect(a.frame(G, 17).tones.every((t) => t === TONE.ink)).toBe(true);
  expect(a.frame(G, 35)).toEqual(a.frame(G, 17));
});

test("Typewriter puts the cursor on the head cell and drops it in the hold", () => {
  const a = ANIMATIONS.typewriter;
  const t = a.frame(G, 0).tones; // head = ceil(60 / 24) = 3
  expect([...t.subarray(0, 4)]).toEqual([TONE.ink, TONE.ink, TONE.ink, TONE.cursor]);
  expect(t[4]).toBe(TONE.hidden);
  expect(a.frame(G, 30).tones.every((x) => x === TONE.ink)).toBe(true);
});

test("Scanline lights exactly a 2-row band and dims the rest", () => {
  const t = ANIMATIONS.scanline.frame(G, 18).tones; // top = round(18 * 8 / 36) - 2 = 2
  expect([0, 1, 2, 3, 4, 5].map((r) => row(t, r)[0])).toEqual([
    TONE.dim,
    TONE.dim,
    TONE.ink,
    TONE.ink,
    TONE.dim,
    TONE.dim,
  ]);
});

test("Shimmer switches seed variant every 3 frames, cycling 0-3", () => {
  const v = Array.from({ length: 24 }, (_, k) => ANIMATIONS.shimmer.frame(G, k).variant);
  expect(v.filter((_, k) => k % 3 === 0)).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
});

test("Glow ramps 0 → 5 → 0 over the loop", () => {
  const g = (k: number): number => ANIMATIONS.glow.frame(G, k).glow;
  expect([g(0), g(6), g(12), g(18)]).toEqual([0, 2, 5, 3]); // cos(π/2) float noise rounds k=6 down
});

test("availability: Glow needs mono, Shimmer needs a source", () => {
  expect(availability("glow", { colour: true, hasSource: true })).toEqual({
    ok: false,
    reason: "colour",
  });
  expect(availability("shimmer", { colour: false, hasSource: false })).toEqual({
    ok: false,
    reason: "source",
  });
  expect(availability("develop", { colour: true, hasSource: false })).toEqual({ ok: true });
});
