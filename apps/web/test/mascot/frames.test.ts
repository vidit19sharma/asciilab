// @vitest-environment node
// apps/web/test/mascot/frames.test.ts
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { RAMPS } from "@asciilab/engine";
import { expect, test } from "vitest";
import { buildFrames, GLYPH_MARK as SCRIPT_MARK } from "../../scripts/gen-mascot.ts";
import { FRAMES, GLYPH_MARK, type MascotSize } from "../../src/mascot/frames.ts";

const SIZES: readonly MascotSize[] = [40, 48];
const ALLOWED = new Set(`${RAMPS.standard} z\n`);

// Regenerates every frame through the engine; exceeds the 5 s default under full-suite load.
test("the committed frames equal a fresh generation", { timeout: 20_000 }, () => {
  expect(buildFrames()).toEqual(FRAMES);
  expect(GLYPH_MARK).toBe(SCRIPT_MARK);
});

test("only the §5 placements are generated", () => {
  const moods = (s: MascotSize): string[] => Object.keys(FRAMES[s]).sort();
  expect(Object.keys(FRAMES)).toEqual(["40", "48"]);
  expect(moods(40)).toEqual(["done", "error", "idle", "sleeping", "waiting", "working"]);
  expect(moods(48)).toEqual(["idle", "sleeping"]);
});

test("every frame is a cols-wide grid of standard-ramp glyphs with a fixed row count", () => {
  for (const size of SIZES) {
    for (const m of Object.values(FRAMES[size])) {
      if (m === undefined) continue;
      expect(m.cols).toBe(size);
      const grids = m.frames.map((f) => f.split("\n"));
      expect(new Set(grids.map((rows) => rows.length)).size).toBe(1);
      for (const rows of grids) for (const row of rows) expect(row.length).toBe(size);
      for (const f of m.frames) expect([...f].every((ch) => ALLOWED.has(ch))).toBe(true);
    }
  }
});

test("sequences encode breathing, blink, the done hold and the sleeping z's", () => {
  const idle = FRAMES[40].idle!.frames;
  expect(idle).toHaveLength(20);
  expect(idle[1]).not.toBe(idle[0]);
  expect(idle[18]).not.toBe(idle[0]);
  expect(FRAMES[40].done!.frames.at(-1)).toBe(idle[0]);
  for (const s of [40, 48] as const) {
    for (const f of FRAMES[s].sleeping!.frames) expect(f.match(/z/g)).toHaveLength(2);
  }
});

test("frames.ts stays under 15 KB gzipped", () => {
  const src = readFileSync(new URL("../../src/mascot/frames.ts", import.meta.url));
  expect(gzipSync(src).length).toBeLessThan(15 * 1024);
});

test("frame digest", () => {
  const digest = SIZES.map((size) =>
    Object.entries(FRAMES[size]).map(([mood, m]) => ({
      size,
      mood,
      cols: m?.cols,
      fps: m?.fps,
      length: m?.frames.length,
      first: m?.frames[0],
    })),
  );
  expect(digest).toMatchSnapshot();
});

test("the README header carries GLYPH_MARK", () => {
  const readme = readFileSync(new URL("../../../../README.md", import.meta.url), "utf8");
  expect(readme).toContain(GLYPH_MARK);
});
