import { createCellBuffer } from "@asciilab/engine";
import { beforeEach, expect, test, vi } from "vitest";
import {
  crisp,
  fitScale,
  frameAt,
  type PlayerTarget,
  PreviewPlayer,
} from "../../src/animate/player.ts";
import { inksFor, monoPalette } from "../../src/export/gif/palette.ts";
import type { GifJob } from "../../src/export/gif/run.ts";

const composes = vi.hoisted(() => ({ n: 0 }));
vi.mock("../../src/export/gif/run.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../src/export/gif/run.ts")>();
  return {
    ...real,
    composer: (j: GifJob) => {
      const c = real.composer(j);
      return {
        palette: c.palette,
        compose: (spec: Parameters<typeof c.compose>[0]) => {
          composes.n++;
          return c.compose(spec);
        },
      };
    },
  };
});
beforeEach(() => {
  composes.n = 0;
});

interface Put {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A 2D-context stand-in that records every dirty-box put. */
function fake(): { target: PlayerTarget; puts: Put[]; pixels(): Uint8ClampedArray } {
  const puts: Put[] = [];
  let data = new Uint8ClampedArray(0);
  const target: PlayerTarget = {
    createImageData(w, h) {
      data = new Uint8ClampedArray(w * h * 4);
      return { data };
    },
    putImageData(_img, _dx, _dy, x, y, w, h) {
      puts.push({ x, y, w, h });
    },
  };
  return { target, puts, pixels: () => data };
}

/** Develop on 4 × 3 cells of "#", 2 × 3 px each (8 × 9 px); every glyph pixel at full ink. */
function job(): GifJob {
  const cells = createCellBuffer(4, 3);
  cells.glyphs.fill(0x23);
  return {
    animation: "develop",
    colorMode: "none",
    grid: { cols: 4, rows: 3 },
    plan: { cellW: 2, cellH: 3, fontPx: 3, width: 8, height: 9 },
    variants: [cells],
    atlas: new Map([[0x23, new Uint8Array(6).fill(3)]]),
    inks: inksFor("dark", "dark"),
  };
}

test("frameAt counts 80 ms frames, wraps, and a late tick skips ahead", () => {
  expect([0, 79, 80, 400, 37 * 80].map((ms) => frameAt(ms, 36))).toEqual([0, 0, 1, 5, 1]);
});

test("the first draw puts the whole frame in the GIF palette's colours", () => {
  const { target, puts, pixels } = fake();
  new PreviewPlayer(target, job()).draw(0);
  expect(puts).toEqual([{ x: 0, y: 0, w: 8, h: 9 }]);
  const pal = monoPalette(inksFor("dark", "dark"), false);
  const rgba = (p: number): number[] => [...pixels().subarray(p * 4, p * 4 + 4)];
  expect(rgba(0)).toEqual([...(pal[3] ?? []), 255]); // Develop frame 0: row 0 inked, level 3
  expect(rgba(3 * 8)).toEqual([...(pal[0] ?? []), 255]); // row 1 still hidden: the plate
});

test("a held frame (same FrameSpec) puts nothing", () => {
  const { target, puts } = fake();
  const p = new PreviewPlayer(target, job());
  p.draw(0);
  p.draw(5); // ceil(3 · 6 / 18) = 1 row, as at frame 0
  expect([puts.length, p.frame]).toEqual([1, 5]);
});

test("a change puts only its dirty box", () => {
  const { target, puts } = fake();
  const p = new PreviewPlayer(target, job());
  p.draw(0);
  p.draw(6); // ceil(3 · 7 / 18) = 2 rows: cell row 1 (pixels y 3–5) appears
  expect(puts.at(-1)).toEqual({ x: 0, y: 3, w: 8, h: 3 });
});

test("start draws `from`; tick follows elapsed time and skips repeats", () => {
  const { target, puts } = fake();
  const p = new PreviewPlayer(target, job());
  p.start(1000, 0);
  p.tick(1000 + 6 * 80);
  p.tick(1000 + 6 * 80 + 10);
  expect([p.frame, puts.length]).toEqual([6, 2]);
});

test("fitScale contains the art and stops enlarging at 2×", () => {
  expect(fitScale({ w: 400, h: 400 }, { w: 100, h: 50 })).toBe(2);
  expect(fitScale({ w: 400, h: 400 }, { w: 800, h: 200 })).toBe(0.5);
  expect(fitScale({ w: 4000, h: 4000 }, { w: 100, h: 50 }, 2, 3)).toBe(2);
});

test("fitScale snaps an enlargement to whole device pixels; a downscale stays smooth", () => {
  expect(fitScale({ w: 980, h: 492 }, { w: 483, h: 476 }, 2, 1)).toBe(1); // was 1.034
  const s = fitScale({ w: 400, h: 1000 }, { w: 280, h: 100 }, 2, 3); // 1.43 → 4 device px
  expect(s * 3).toBeCloseTo(4, 9);
  expect(fitScale({ w: 334, h: 1000 }, { w: 280, h: 100 }, 2, 3) * 3).toBeCloseTo(3, 9);
  expect(fitScale({ w: 400, h: 400 }, { w: 1000, h: 100 }, 2, 1)).toBe(0.4);
  // A downscale on a dense screen keeps its fit (0.5, not 1/3): it is drawn smoothly anyway.
  expect(fitScale({ w: 500, h: 500 }, { w: 1000, h: 1000 }, 2, 3)).toBe(0.5);
});

test("crisp: nearest-neighbour only at a whole device-pixel factor of 2 or more", () => {
  expect([crisp(2, 1), crisp(1, 1), crisp(4 / 3, 3), crisp(1.034, 1), crisp(1, 2)]).toEqual([
    true,
    false,
    true,
    false,
    true,
  ]);
});

/** Plays frames `from`..`to` (inclusive) on `p`. */
const play = (p: PreviewPlayer, from: number, to: number): void => {
  for (let k = from; k <= to; k++) p.draw(k);
};

test("a second loop converts nothing: every distinct frame comes whole from the cache", () => {
  const { target, puts } = fake();
  const p = new PreviewPlayer(target, job());
  play(p, 0, p.frames - 1);
  const first = composes.n;
  const before = puts.length;
  play(p, 0, p.frames - 1);
  expect(composes.n).toBe(first);
  expect(puts.length - before).toBeLessThanOrEqual(first);
  expect(puts.at(-1)).toEqual({ x: 0, y: 0, w: 8, h: 9 });
});

test("the cache stops filling at its byte cap and falls back to dirty-box conversion", () => {
  const { target } = fake();
  const p = new PreviewPlayer(target, job(), { cacheBytes: 8 * 9 * 4 }); // one frame
  play(p, 0, p.frames - 1);
  const first = composes.n;
  play(p, 0, p.frames - 1);
  expect(composes.n - first).toBe(first - 1);
});

test("dispose drops the cache", () => {
  const { target } = fake();
  const p = new PreviewPlayer(target, job());
  play(p, 0, p.frames - 1);
  const first = composes.n;
  p.dispose();
  play(p, 0, p.frames - 1);
  expect(composes.n).toBe(2 * first);
});
