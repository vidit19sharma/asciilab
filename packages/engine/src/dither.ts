import type { Dither } from "./types.ts";

/** Recursive Bayer threshold matrix, row-major, values 0..n*n-1. */
export function bayerMatrix(n: 2 | 4 | 8): Uint8Array {
  let size = 1;
  let m = Uint8Array.of(0);
  while (size < n) {
    const next = new Uint8Array(4 * size * size);
    const s2 = size * 2;
    for (let y = 0; y < s2; y++) {
      for (let x = 0; x < s2; x++) {
        const quadrant = y < size ? (x < size ? 0 : 2) : x < size ? 3 : 1;
        next[y * s2 + x] = 4 * m[(y % size) * size + (x % size)]! + quadrant;
      }
    }
    m = next;
    size = s2;
  }
  return m;
}

/** xorshift-multiply integer hash; not cryptographic; chosen for determinism across JS engines. Returns 0..1. */
export function hashNoise(x: number, y: number, seed: number): number {
  let h =
    (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed | 0, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/** [dx, dy, weight] per error-diffusion kernel; only forward (unprocessed) neighbours. */
const FLOYD_STEINBERG: readonly (readonly [number, number, number])[] = [
  [1, 0, 7 / 16],
  [-1, 1, 3 / 16],
  [0, 1, 5 / 16],
  [1, 1, 1 / 16],
];
const ATKINSON: readonly (readonly [number, number, number])[] = [
  [1, 0, 1 / 8],
  [2, 0, 1 / 8],
  [-1, 1, 1 / 8],
  [0, 1, 1 / 8],
  [1, 1, 1 / 8],
  [0, 2, 1 / 8],
];

function validate(values: Float32Array, w: number, h: number, levels: number): void {
  if (!Number.isInteger(w) || w < 0) throw new RangeError("w must be a non-negative integer");
  if (!Number.isInteger(h) || h < 0) throw new RangeError("h must be a non-negative integer");
  if (values.length !== w * h) throw new RangeError("values length must equal w*h");
  if (!Number.isInteger(levels) || levels < 2 || levels > 65536) {
    throw new RangeError("levels must be an integer in 2..65536");
  }
}

/** Map a 0..1 field to integer levels 0..levels-1, optionally dithered. */
export function quantize(
  values: Float32Array,
  w: number,
  h: number,
  levels: number,
  dither: Dither,
  strength: number,
  seed: number,
  out?: Uint16Array,
): Uint16Array {
  validate(values, w, h, levels);
  if (!(strength >= 0 && strength <= 1)) throw new RangeError("strength must be a number in 0..1");
  if (!Number.isInteger(seed)) throw new RangeError("seed must be an integer");
  if (out !== undefined && out.length !== w * h) throw new RangeError("out length must equal w*h");
  const res = out ?? new Uint16Array(w * h);
  const n = levels - 1;
  const clamp = (v: number): number => (v < 0 ? 0 : Math.min(v, n));

  switch (dither) {
    case "none":
      for (let i = 0; i < res.length; i++) res[i] = clamp(Math.round(values[i]! * n));
      return res;
    case "bayer2":
    case "bayer4":
    case "bayer8": {
      const k = dither === "bayer2" ? 2 : dither === "bayer4" ? 4 : 8;
      const m = bayerMatrix(k);
      const kk = k * k;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const t = (m[(y % k) * k + (x % k)]! + 0.5) / kk - 0.5;
          const i = y * w + x;
          res[i] = clamp(Math.round(values[i]! * n + t * strength));
        }
      }
      return res;
    }
    case "noise":
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          res[i] = clamp(Math.round(values[i]! * n + (hashNoise(x, y, seed) - 0.5) * strength));
        }
      }
      return res;
    case "floyd-steinberg":
    case "atkinson": {
      const kernel = dither === "atkinson" ? ATKINSON : FLOYD_STEINBERG;
      const scratch = Float32Array.from(values);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const old = scratch[i]!;
          const idx = clamp(Math.round(old * n));
          res[i] = idx;
          const err = (old - idx / n) * strength;
          if (err === 0) continue;
          for (const [dx, dy, wt] of kernel) {
            const tx = x + dx;
            const ty = y + dy;
            if (tx >= 0 && tx < w && ty < h) scratch[ty * w + tx]! += err * wt;
          }
        }
      }
      return res;
    }
    default: {
      const unreachable: never = dither;
      throw new RangeError(`dither must be a known kind, got ${String(unreachable)}`);
    }
  }
}
