import { describe, expect, test } from "vitest";
import { bayerMatrix, DITHERS, type Dither, hashNoise, quantize } from "../src/index.ts";

function uniform(w: number, h: number, v: number): Float32Array {
  return new Float32Array(w * h).fill(v);
}

function longestRowRun(out: Uint16Array, w: number, h: number): number {
  let best = 0;
  for (let y = 0; y < h; y++) {
    let run = 1;
    for (let x = 1; x < w; x++) {
      run = out[y * w + x] === out[y * w + x - 1] ? run + 1 : 1;
      best = Math.max(best, run);
    }
  }
  return best;
}

function countOnes(out: Uint16Array): number {
  return out.reduce((acc, v) => acc + v, 0);
}

describe("bayerMatrix", () => {
  test("2x2 is the standard matrix", () => {
    expect([...bayerMatrix(2)]).toEqual([0, 2, 3, 1]);
  });

  test("4x4 is the standard matrix", () => {
    expect([...bayerMatrix(4)]).toEqual([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);
  });

  test("8x8 is a permutation of 0..63", () => {
    expect([...bayerMatrix(8)].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 64 }, (_, i) => i),
    );
  });
});

describe("hashNoise", () => {
  test("is in [0,1) with mean near 0.5", () => {
    let sum = 0;
    for (let x = 0; x < 1000; x++) {
      const v = hashNoise(x, 0, 0);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    expect(sum / 1000).toBeGreaterThan(0.45);
    expect(sum / 1000).toBeLessThan(0.55);
  });

  test("is deterministic", () => {
    expect(hashNoise(3, 7, 42)).toBe(hashNoise(3, 7, 42));
  });
});

describe("quantize none", () => {
  test.each([
    [2, 0.49, 0],
    [2, 0.5, 1],
    [2, 1, 1],
    [10, 0.5, 5],
  ])("levels %i, value %f -> %i", (levels, v, expected) => {
    expect([...quantize(Float32Array.of(v), 1, 1, levels, "none", 1, 0)]).toEqual([expected]);
  });
});

describe("quantize bayer", () => {
  test("uniform 0.5 4x4 bayer4 fires exactly half", () => {
    expect(countOnes(quantize(uniform(4, 4, 0.5), 4, 4, 2, "bayer4", 1, 0))).toBe(8);
  });

  test("uniform 0.25 2x2 bayer2 fires only the M=3 position", () => {
    expect([...quantize(uniform(2, 2, 0.25), 2, 2, 2, "bayer2", 1, 0)]).toEqual([0, 0, 1, 0]);
  });

  test("clamps to levels-1 on a white field", () => {
    const out = quantize(uniform(8, 8, 1), 8, 8, 4, "bayer8", 1, 0);
    expect(out.every((v) => v === 3)).toBe(true);
  });
});

describe("quantize noise", () => {
  test("same seed is identical, different seed differs", () => {
    const field = uniform(16, 16, 0.5);
    const a = quantize(field, 16, 16, 2, "noise", 1, 7);
    const b = quantize(field, 16, 16, 2, "noise", 1, 7);
    const c = quantize(field, 16, 16, 2, "noise", 1, 8);
    expect([...a]).toEqual([...b]);
    expect([...a]).not.toEqual([...c]);
  });
});

describe("quantize error diffusion", () => {
  test.each<[Dither, number]>([
    ["floyd-steinberg", 3],
    ["atkinson", 4],
  ])("%s on uniform 0.5 is balanced with short runs (<= %i)", (dither, maxRun) => {
    const out = quantize(uniform(16, 16, 0.5), 16, 16, 2, dither, 1, 0);
    const ones = countOnes(out);
    expect(ones).toBeGreaterThanOrEqual(256 * 0.4);
    expect(ones).toBeLessThanOrEqual(256 * 0.6);
    expect(longestRowRun(out, 16, 16)).toBeLessThanOrEqual(maxRun);
  });

  test("single bright pixel stays single under floyd-steinberg", () => {
    const field = new Float32Array(25);
    field[12] = 1;
    const out = quantize(field, 5, 5, 2, "floyd-steinberg", 1, 0);
    expect([...out]).toEqual(Array.from({ length: 25 }, (_, i) => (i === 12 ? 1 : 0)));
  });

  test("does not mutate the input", () => {
    const field = uniform(4, 4, 0.3);
    quantize(field, 4, 4, 2, "atkinson", 1, 0);
    expect(field.every((v) => Math.abs(v - 0.3) < 1e-6)).toBe(true);
  });
});

test("strength 0 makes every dither equal to none", () => {
  const w = 12;
  const h = 9;
  const field = new Float32Array(w * h);
  for (let i = 0; i < field.length; i++) field[i] = hashNoise(i, 1, 99);
  const base = [...quantize(field, w, h, 5, "none", 1, 0)];
  for (const d of DITHERS) {
    expect([...quantize(field, w, h, 5, d, 0, 3)]).toEqual(base);
  }
});

describe("quantize validation and out", () => {
  test("reuses out", () => {
    const out = new Uint16Array(4);
    expect(quantize(uniform(2, 2, 0.5), 2, 2, 2, "none", 1, 0, out)).toBe(out);
  });

  test.each<[string, () => unknown]>([
    ["out", () => quantize(uniform(2, 2, 0), 2, 2, 2, "none", 1, 0, new Uint16Array(3))],
    ["levels", () => quantize(uniform(2, 2, 0), 2, 2, 1, "none", 1, 0)],
    ["levels", () => quantize(uniform(2, 2, 0), 2, 2, 2.5, "none", 1, 0)],
    ["values", () => quantize(uniform(2, 2, 0), 3, 2, 2, "none", 1, 0)],
    ["strength", () => quantize(uniform(2, 2, 0), 2, 2, 2, "none", 1.5, 0)],
    ["seed", () => quantize(uniform(2, 2, 0), 2, 2, 2, "none", 1, 0.5)],
  ])("bad %s throws RangeError", (field, fn) => {
    expect(fn).toThrow(RangeError);
    expect(fn).toThrow(new RegExp(`^${field}`));
  });
});
