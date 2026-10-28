import fc from "fast-check";
import { describe, expect, test } from "vitest";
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
  rowsFor,
  stripAnsi,
  toAnsi,
  toText,
} from "../src/index.ts";
import { gradient } from "./fixtures.ts";

const RUNS = { numRuns: 200 };
// 200 renders of up to 64k px each; generous for v8 coverage instrumentation.
const SLOW = 60_000;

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

const frameArb = fc
  .integer({ min: 1, max: 512 })
  .chain((w) =>
    fc.record({
      w: fc.constant(w),
      h: fc.integer({ min: 1, max: Math.min(512, Math.floor(65536 / w)) }),
      seed: fc.integer(),
    }),
  )
  .map(({ w, h, seed }) => noiseFrame(w, h, seed));

function rampIndices(cells: CellBuffer, ramp: string): number[] {
  const glyphs = [...ramp];
  return Array.from(cells.glyphs, (cp) => glyphs.indexOf(String.fromCodePoint(cp)));
}

const cellsArb = fc
  .record({ cols: fc.integer({ min: 1, max: 40 }), rows: fc.integer({ min: 1, max: 20 }) })
  .chain(({ cols, rows }) => {
    const n = cols * rows;
    const bytes = fc.uint8Array({ minLength: n * 3, maxLength: n * 3 });
    return fc.record({
      cols: fc.constant(cols),
      rows: fc.constant(rows),
      glyphs: fc.array(fc.integer({ min: 0x20, max: 0x7e }), { minLength: n, maxLength: n }),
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

test(
  "output dims are cols × rowsFor(...)",
  () => {
    fc.assert(
      fc.property(
        frameArb,
        fc.integer({ min: 8, max: 400 }),
        fc.double({ min: 0.3, max: 0.8, noNaN: true }),
        (frame, cols, cellAspect) => {
          const cells = render(frame, { mode: "tone", dither: "none", cols, cellAspect });
          expect(cells.cols).toBe(cols);
          expect(cells.rows).toBe(rowsFor(frame.width, frame.height, cols, cellAspect));
        },
      ),
      RUNS,
    );
  },
  SLOW,
);

test(
  "invert is an exact involution on the ramp index (tone, dither none)",
  () => {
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
  },
  SLOW,
);

describe.each(Object.entries(RAMPS))("ramp %s", (_, ramp) => {
  test("index is non-decreasing across a left→right gradient", () => {
    const g = gradient();
    const row = { width: 256, height: 1, data: g.data.slice(0, 256 * 4) };
    const cells = render(row, { mode: "tone", dither: "none", cols: 64, cellAspect: 1, ramp });
    const idx = rampIndices(cells, ramp);
    expect(idx).not.toContain(-1);
    for (let i = 1; i < idx.length; i++) expect(idx[i]!).toBeGreaterThanOrEqual(idx[i - 1]!);
  });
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
