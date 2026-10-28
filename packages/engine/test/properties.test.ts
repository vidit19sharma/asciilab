import fc from "fast-check";
import { expect, test } from "vitest";
import {
  type CellBuffer,
  createCellBuffer,
  type FigFont,
  FONTS,
  type Frame,
  parseFlf,
  RAMP_STANDARD,
  RAMPS,
  render,
  stripAnsi,
  toAnsi,
  toText,
} from "../src/index.ts";

const RUNS = { numRuns: 200 };
// Render properties run 200 fast-check cases under coverage; ~3 s quiet, >5 s on a loaded
// 2-core runner.
const RENDER_TIMEOUT = { timeout: 30_000 };

/** Deterministic xorshift fill — "random pixels" without 256 KB fast-check arrays. */
function noiseFrame(width: number, height: number, seed: number): Frame {
  const data = new Uint8ClampedArray(width * height * 4);
  let s = seed | 1;
  for (let i = 0; i < data.length; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    data[i] = s & 255;
  }
  return { width, height, data };
}

// ≤ 64×64 = 4096 px keeps 200 runs fast while cols (8..400) still exceeds w on most runs.
const frameArb = fc
  .record({
    w: fc.integer({ min: 1, max: 64 }),
    h: fc.integer({ min: 1, max: 64 }),
    seed: fc.integer(),
  })
  .map(({ w, h, seed }) => noiseFrame(w, h, seed));

function rampIndices(cells: CellBuffer, ramp: string): number[] {
  const glyphs = [...ramp];
  return Array.from(cells.glyphs, (cp) => glyphs.indexOf(String.fromCodePoint(cp)));
}

/** ASCII plus braille (BMP) and sextants (astral, two UTF-16 code units). */
const glyphArb = fc.oneof(
  fc.integer({ min: 0x20, max: 0x7e }),
  fc.integer({ min: 0x2800, max: 0x28ff }),
  fc.integer({ min: 0x1fb00, max: 0x1fb3b }),
);

const cellsArb = fc
  .record({ cols: fc.integer({ min: 1, max: 40 }), rows: fc.integer({ min: 1, max: 20 }) })
  .chain(({ cols, rows }) => {
    const n = cols * rows;
    const bytes = fc.uint8Array({ minLength: n * 3, maxLength: n * 3 });
    return fc.record({
      cols: fc.constant(cols),
      rows: fc.constant(rows),
      glyphs: fc.array(glyphArb, { minLength: n, maxLength: n }),
      fg: bytes,
      bg: bytes,
      flags: fc.uint8Array({ minLength: n, maxLength: n, max: 1 }),
    });
  })
  .map((r) => {
    const cells = createCellBuffer(r.cols, r.rows);
    cells.glyphs.set(r.glyphs);
    cells.fg.set(r.fg);
    cells.bg.set(r.bg);
    cells.flags.set(r.flags);
    return cells;
  });

test("output dims are cols × max(1, round(cols · h/w · aspect))", RENDER_TIMEOUT, () => {
  fc.assert(
    fc.property(
      frameArb,
      fc.integer({ min: 8, max: 400 }),
      fc.double({ min: 0.3, max: 0.8, noNaN: true }),
      (frame, cols, cellAspect) => {
        const cells = render(frame, { mode: "tone", dither: "none", cols, cellAspect });
        expect(cells.cols).toBe(cols);
        expect(cells.rows).toBe(
          Math.max(1, Math.round(cols * (frame.height / frame.width) * cellAspect)),
        );
      },
    ),
    RUNS,
  );
});

test("invert is an exact involution on the ramp index (tone, dither none)", RENDER_TIMEOUT, () => {
  const n = [...RAMP_STANDARD].length;
  fc.assert(
    fc.property(frameArb, fc.integer({ min: 8, max: 120 }), (frame, cols) => {
      const base = { mode: "tone", dither: "none", cols } as const;
      const plain = rampIndices(render(frame, base), RAMP_STANDARD);
      const inverted = rampIndices(render(frame, { ...base, invert: true }), RAMP_STANDARD);
      expect(inverted).toEqual(plain.map((i) => n - 1 - i));
    }),
    RUNS,
  );
});

const customRampArb = fc
  .uniqueArray(fc.integer({ min: 0x21, max: 0x7e }), { minLength: 2, maxLength: 12 })
  .map((cps) => String.fromCodePoint(...cps));

const toneArb = fc.record({
  ramp: fc.oneof(fc.constantFrom(...Object.values(RAMPS)), customRampArb),
  contrast: fc.double({ min: -0.9, max: 0.9, noNaN: true }),
  brightness: fc.double({ min: -0.5, max: 0.5, noNaN: true }),
  gamma: fc.double({ min: 0.5, max: 2.5, noNaN: true }),
  luma: fc.constantFrom("rec709", "rec601"),
});

const grayPairArb = fc
  .tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
  .map(([x, y]): readonly [number, number] => (x <= y ? [x, y] : [y, x]));

test("ramp index is monotonic in gray level (reversed under invert)", RENDER_TIMEOUT, () => {
  fc.assert(
    fc.property(grayPairArb, toneArb, ([a, b], tone) => {
      const frame: Frame = {
        width: 2,
        height: 1,
        data: new Uint8ClampedArray([a, a, a, 255, b, b, b, 255]),
      };
      const opts = { ...tone, mode: "tone", dither: "none", cols: 2, cellAspect: 1 } as const;
      const plain = rampIndices(render(frame, opts), tone.ramp);
      const inverted = rampIndices(render(frame, { ...opts, invert: true }), tone.ramp);
      expect(plain).not.toContain(-1);
      expect(plain[0]!).toBeLessThanOrEqual(plain[1]!);
      expect(inverted[0]!).toBeGreaterThanOrEqual(inverted[1]!);
    }),
    RUNS,
  );
});

test("toText has one line per row", () => {
  fc.assert(
    fc.property(cellsArb, (cells) => {
      expect(toText(cells).split("\n").length).toBe(cells.rows);
    }),
    RUNS,
  );
});

test("stripAnsi(toAnsi) equals toText with trailing spaces kept", () => {
  fc.assert(
    fc.property(cellsArb, (cells) => {
      expect(stripAnsi(toAnsi(cells, { depth: "truecolor" }))).toBe(
        toText(cells, { keepTrailing: true }),
      );
    }),
    RUNS,
  );
});

/** Rebuild an flf2a header line from parsed fields. */
function serializeHeader(f: FigFont): string {
  return [
    `flf2a${f.hardblank}`,
    f.height,
    f.baseline,
    f.maxLength,
    f.oldLayout,
    f.commentLines,
    f.printDirection,
    f.fullLayout,
    f.codetagCount,
  ].join(" ");
}

test("FIGlet header survives parse → serialize → parse", () => {
  const src = FONTS.standard;
  const font = parseFlf(src);
  const again = parseFlf(serializeHeader(font) + src.slice(src.indexOf("\n")));
  const { chars: _a, ...head } = font;
  const { chars: _b, ...head2 } = again;
  expect(head2).toEqual(head);
  expect(again.chars.size).toBe(font.chars.size);
});
