# Animated GIF export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** `docs/superpowers/specs/2026-11-02-asciilab-gif-export-design.md` (Draft 2026-11-02,
normative). Baseline: `61fe17a`. Measurements: `.omo/scratch/gif/measurements*.json`. The Task 1–2
code (`animations.ts`, `plan.ts`, `encode.ts`, `decodeGif.ts`) was extracted from this file and
smoke-run under Node 26 type stripping (`.omo/scratch/gif/ts/smoke.ts`): test expectations hold and
Pillow decodes the encoder's delta GIF.

**Goal:** a `.gif` entry in the Download menu opens a chooser with five predefined animations
(Develop, Shimmer, Scanline, Typewriter, Glow) with live tiny previews, 1×/2× size, progress and
Cancel, and downloads `asciilab-<animation>.gif` built from the current cells in a Web Worker.

**Architecture:** pure modules in `apps/web/src/export/gif/` — `animations.ts` (frame transforms:
`frame(grid, k) → FrameSpec` of per-cell tones), `plan.ts` (integer cell geometry, 1600 px cap),
`palette.ts` (plate/ink/accent, mono palettes, median cut, colour tables), `compose.ts` (atlas →
palette-index planes), `encode.ts` (hand-rolled GIF89a: LZW, sub-rectangle delta frames, hold
merging), `run.ts` (streams frames → GIF `Blob`). Main thread: `atlas.ts` (one `fillText` per
distinct glyph), `job.ts` (store → `GifJob`), `variants.ts` (Shimmer's 4 seed renders via a dedicated
`EngineClient`). `gif.worker.ts` + `client.ts` run `run.ts` off-thread with progress and
`terminate()` on cancel. UI: `components/GifDialog.tsx` + `components/GifChooser.tsx`, lazy-loaded
from `DownloadMenu.tsx`.

**Tech stack:** TypeScript 5.9 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`isolatedDeclarations` → explicit types on every export, `verbatimModuleSyntax`), React 19, Zustand 5,
Radix Dialog, vaul (existing `Sheet`), Tailwind v4, Vitest + happy-dom, Playwright, Biome 2.
**No new dependencies** (spec §6: `gifenc` cannot write delta frames; measured 2.8× over budget).

**Review note:** Tasks 1–5 were smoke-run by the reviewer in a scratch copy (unit tests pass as written). Four fixes came from that run: chooser-scoped `radios()` (Task 6 test), `const prev` spread in `run.ts` (TS2698), explicit `(v: Scale)` on the Size `Segmented` `onChange`, and the `biome-ignore` on `GifChooser`'s `role="radio"` button.

---

## Ground rules for every task

1. **No new dependencies.**
2. Commit with explicit `git add <paths>`; never `git add -A`. `.git/index.lock` → `sleep 3`,
   retry (max 5). No push. Other agents edit `apps/web` concurrently: re-read a file right before
   editing it and keep edits to the lines named here.
3. Green = `pnpm -C apps/web test`, `pnpm -C apps/web typecheck`, `pnpm biome check apps/web`.
   Single file: `pnpm -C apps/web exec vitest run <path>`. Run `pnpm biome check --write <changed
   files>` first; formatting-only rewrites are expected.
4. `apps/web/src/strings.ts`: append the `gif` group after `zoom`; the only in-place edit is
   `home.exportFormats` gaining `".gif"`.
5. Tool calls that write files stay ≤ 120 lines; split larger files into appends.
6. Tests assert data, roles, attributes and bytes — never prose. Unit tests read copy from
   `strings.ts`; e2e uses literals.
7. Only `pnpm -C apps/web build` (or the Playwright `webServer`) writes `apps/web/dist`.
8. `DownloadMenu.tsx` is already > 250 pure LOC; this plan adds ~15 lines and moves all GIF UI into
   new files. Splitting `DownloadMenu.tsx` is a separate refactor, out of scope here.

## Decisions (settled beyond the spec)

- **Streaming encode** (`run.ts`): only the previous plane and one pending frame are alive at a time,
  so a 2× 1680² export holds ~3 planes, not 36. Spec §5.2's `toDeltas`/`mergeHolds` become
  `deltaFrame(prev, cur, …)` + hold merging inside the stream (same behaviour; the spec is updated in
  this plan's commit).
- Mono palettes: **8 entries** for every animation but Glow (plate, ink ×3, dim ×3, transparent),
  **20** for Glow; Glow step 0 equals dim so `composeMono` needs no animation switch (base index
  `1 + 3·glow`, dim base `4`).
- Previews play while the chooser is open (all rows are visible in it); reduced motion → still frame
  `frames / 2`. Shimmer preview variants: 4 renders at 24 cols from the same dedicated client.
- `hasSource = s.tab !== "text" && hasFrame()`; `colour = activeColorMode(s) !== "none"`.
- Worker messages are checked by a small type guard; the job is posted without transfer (cells and
  atlas are cloned; the store keeps its buffers).
- Test seams: `gifDeps` in `export/gif/client.ts` (worker factory), `variantDeps` in `variants.ts`
  (client factory), `gifDialogDeps` in `GifDialog.tsx` (`exportGif`, `renderVariants`, `buildJob`).

## File structure

| Path | New/changed | Responsibility |
|---|---|---|
| `apps/web/src/export/gif/animations.ts` | new | ids, tones, the 5 frame transforms, availability |
| `apps/web/src/export/gif/plan.ts` | new | `planGif`, `GIF_DELAY_CS`, `GIF_MAX_SIDE` |
| `apps/web/src/export/gif/palette.ts` | new | `inksFor`, `mix`, `monoPalette`, `medianCut`, `colourTables` |
| `apps/web/src/export/gif/encode.ts` | new | `lzw`, `gifHeader`, `gifFrame`, `deltaFrame`, `encodeGif` |
| `apps/web/src/export/gif/compose.ts` | new | `composeMono`, `composeColour` |
| `apps/web/src/export/gif/run.ts` | new | `GifJob`, `runGifJob` (stream → `Blob`) |
| `apps/web/src/export/gif/gif.worker.ts` | new | worker shell around `runGifJob` |
| `apps/web/src/export/gif/client.ts` | new | `exportGif(job, {signal, onProgress})` |
| `apps/web/src/export/gif/atlas.ts` | new | `buildAtlas` (main thread, `OffscreenCanvas`) |
| `apps/web/src/export/gif/variants.ts` | new | `renderVariants`, `shimmerOptions` |
| `apps/web/src/export/gif/job.ts` | new | `buildGifJob(state, choice)`, `gifFileName`, `sampleCells` |
| `apps/web/src/components/GifChooser.tsx` | new | radiogroup + animated previews |
| `apps/web/src/components/GifDialog.tsx` | new | dialog/sheet shell, size, export, progress, cancel |
| `apps/web/src/components/DownloadMenu.tsx` | changed | `"gif"` in `FORMATS`, opens the lazy dialog |
| `apps/web/src/strings.ts` | changed | `gif` group; `home.exportFormats` + `".gif"` |
| `apps/web/test/export/gif/*.test.ts`, `decodeGif.ts` | new | unit tests + test GIF decoder |
| `apps/web/test/components/gifDialog.test.tsx` | new | component tests |
| `apps/web/test/pages/home/Home.test.tsx` | changed | chip count 8 → 9 |
| `apps/web/e2e/gif.spec.ts`, `apps/web/e2e/helpers.gif.ts` | new | e2e |
| `docs/…/2026-11-02-asciilab-gif-export-design.md` | changed | §4 Develop formula wording, palette sizes, §5.2 stream API, §3.3 preview visibility |

## Task 1: Frame transforms (`animations.ts`) + geometry (`plan.ts`)

**Files:** Create `apps/web/src/export/gif/animations.ts`, `apps/web/src/export/gif/plan.ts`,
`apps/web/test/export/gif/animations.test.ts`, `apps/web/test/export/gif/plan.test.ts`.

- [ ] **Step 1: Write the failing tests** — `apps/web/test/export/gif/animations.test.ts`:

```ts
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
    TONE.dim, TONE.dim, TONE.ink, TONE.ink, TONE.dim, TONE.dim,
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
  expect(availability("glow", { colour: true, hasSource: true })).toEqual({ ok: false, reason: "colour" });
  expect(availability("shimmer", { colour: false, hasSource: false })).toEqual({ ok: false, reason: "source" });
  expect(availability("develop", { colour: true, hasSource: false })).toEqual({ ok: true });
});
```

`apps/web/test/export/gif/plan.test.ts`:

```ts
import { expect, test } from "vitest";
import { GIF_MAX_SIDE, planGif } from "../../../src/export/gif/plan.ts";

const M = { cellW: 7.2, cellH: 14.4 };

test("1× and 2× use integer cells", () => {
  expect(planGif({ cols: 120, rows: 60 }, M, { fontSize: 12, scale: 1 })).toEqual({
    cellW: 7, cellH: 14, fontPx: 12, width: 840, height: 840,
  });
  expect(planGif({ cols: 100, rows: 50 }, M, { fontSize: 12, scale: 2 })).toMatchObject({
    cellW: 14, cellH: 28, width: 1400, height: 1400,
  });
});

test("a plan over the cap shrinks until both sides fit", () => {
  const p = planGif({ cols: 120, rows: 60 }, M, { fontSize: 12, scale: 2 });
  expect(p.width).toBeLessThanOrEqual(GIF_MAX_SIDE);
  expect(p.height).toBeLessThanOrEqual(GIF_MAX_SIDE);
  expect(p.cellW).toBeGreaterThanOrEqual(7);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm -C apps/web exec vitest run test/export/gif/animations.test.ts test/export/gif/plan.test.ts`
Expected: FAIL — `Failed to resolve import "../../../src/export/gif/animations.ts"`.

- [ ] **Step 3: Implement** — `apps/web/src/export/gif/animations.ts`:

```ts
export type AnimationId = "develop" | "shimmer" | "scanline" | "typewriter" | "glow";
export const ANIMATION_IDS: readonly AnimationId[] = [
  "develop",
  "shimmer",
  "scanline",
  "typewriter",
  "glow",
];

export const TONE: { readonly hidden: 0; readonly ink: 1; readonly dim: 2; readonly cursor: 3 } = {
  hidden: 0,
  ink: 1,
  dim: 2,
  cursor: 3,
};
export type Tone = (typeof TONE)[keyof typeof TONE];
export const GLOW_STEPS = 6;

export interface Grid {
  readonly cols: number;
  readonly rows: number;
}

export interface FrameSpec {
  /** Which cell buffer to draw: 0 = the current render; Shimmer 0–3 = seed variants. */
  readonly variant: number;
  /** Tone per cell, length cols × rows. */
  readonly tones: Uint8Array;
  /** Glow ramp step 0 to GLOW_STEPS − 1 (0 for every other animation). */
  readonly glow: number;
}

export interface Animation {
  readonly id: AnimationId;
  readonly frames: number;
  readonly variants: number;
  /** Usable for colour renders. */
  readonly colour: boolean;
  /** Needs the source frame (re-renders it). */
  readonly needsSource: boolean;
  frame(grid: Grid, k: number): FrameSpec;
}

const REVEAL = 18;
const WRITE = 24;
const SWEEP = 36;
const tones = (g: Grid, tone: Tone): Uint8Array => new Uint8Array(g.cols * g.rows).fill(tone);
const plain = (t: Uint8Array): FrameSpec => ({ variant: 0, tones: t, glow: 0 });

export const ANIMATIONS: Readonly<Record<AnimationId, Animation>> = {
  develop: {
    id: "develop",
    frames: 2 * REVEAL,
    variants: 1,
    colour: true,
    needsSource: false,
    frame(g, k) {
      const rows = Math.min(g.rows, Math.ceil((g.rows * (k + 1)) / REVEAL));
      return plain(tones(g, TONE.hidden).fill(TONE.ink, 0, rows * g.cols));
    },
  },
  shimmer: {
    id: "shimmer",
    frames: 24,
    variants: 4,
    colour: true,
    needsSource: true,
    frame: (g, k) => ({ variant: Math.floor(k / 3) % 4, tones: tones(g, TONE.ink), glow: 0 }),
  },
  scanline: {
    id: "scanline",
    frames: SWEEP,
    variants: 1,
    colour: true,
    needsSource: false,
    frame(g, k) {
      const top = Math.round((k * (g.rows + 2)) / SWEEP) - 2;
      const start = Math.max(0, top) * g.cols;
      const end = Math.max(0, Math.min(g.rows, top + 2)) * g.cols;
      return plain(tones(g, TONE.dim).fill(TONE.ink, start, Math.max(start, end)));
    },
  },
  typewriter: {
    id: "typewriter",
    frames: WRITE + 12,
    variants: 1,
    colour: true,
    needsSource: false,
    frame(g, k) {
      const n = g.cols * g.rows;
      const head = Math.min(n, Math.ceil((n * (k + 1)) / WRITE));
      const t = tones(g, TONE.hidden).fill(TONE.ink, 0, head);
      if (head < n) t[head] = TONE.cursor;
      return plain(t);
    },
  },
  glow: {
    id: "glow",
    frames: 24,
    variants: 1,
    colour: false,
    needsSource: false,
    frame: (g, k) => ({
      variant: 0,
      tones: tones(g, TONE.ink),
      glow: Math.round((0.5 - 0.5 * Math.cos((2 * Math.PI * k) / 24)) * (GLOW_STEPS - 1)),
    }),
  },
};

export type Availability = { readonly ok: true } | { readonly ok: false; readonly reason: "colour" | "source" };

export function availability(
  id: AnimationId,
  ctx: { readonly colour: boolean; readonly hasSource: boolean },
): Availability {
  const a = ANIMATIONS[id];
  if (ctx.colour && !a.colour) return { ok: false, reason: "colour" };
  if (a.needsSource && !ctx.hasSource) return { ok: false, reason: "source" };
  return { ok: true };
}
```

`apps/web/src/export/gif/plan.ts`:

```ts
import type { Grid } from "./animations.ts";

/** 8 cs per frame: GIF delays are centiseconds, so "12 fps" plays at 12.5 fps. */
export const GIF_DELAY_CS = 8;
export const GIF_MAX_SIDE = 1600;

export interface GifPlan {
  readonly cellW: number;
  readonly cellH: number;
  readonly fontPx: number;
  readonly width: number;
  readonly height: number;
}

/** Integer cells (floor keeps both sides ≤ the cap); the scale shrinks until both sides fit. */
export function planGif(
  grid: Grid,
  metrics: { readonly cellW: number; readonly cellH: number },
  opts: { readonly fontSize: number; readonly scale: 1 | 2 },
): GifPlan {
  const k = Math.min(
    opts.scale,
    GIF_MAX_SIDE / (grid.cols * metrics.cellW),
    GIF_MAX_SIDE / (grid.rows * metrics.cellH),
  );
  const cellW = Math.max(2, Math.floor(metrics.cellW * k + 1e-6));
  const cellH = Math.max(3, Math.floor(metrics.cellH * k + 1e-6));
  return { cellW, cellH, fontPx: opts.fontSize * k, width: grid.cols * cellW, height: grid.rows * cellH };
}
```

- [ ] **Step 4: Run to verify they pass** — same command. Expected: PASS (9 tests).
- [ ] **Step 5: Commit**

```bash
git add apps/web/src/export/gif/animations.ts apps/web/src/export/gif/plan.ts apps/web/test/export/gif/animations.test.ts apps/web/test/export/gif/plan.test.ts
git commit -m "feat(web): GIF frame transforms and geometry"
```

## Task 2: GIF89a encoder (`encode.ts`) + test decoder

**Files:** Create `apps/web/src/export/gif/encode.ts`, `apps/web/test/export/gif/decodeGif.ts`,
`apps/web/test/export/gif/encode.test.ts`. Reference implementation (verified with Pillow):
`.omo/scratch/gif/lzw.mjs`.

- [ ] **Step 1: Write the test decoder** — `apps/web/test/export/gif/decodeGif.ts` (test-only; also
  imported by `e2e/helpers.gif.ts`):

```ts
/** Minimal GIF89a reader for tests: global palette, frame rects, delays, composed index planes. */
export interface DecodedFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  delayCs: number;
  transparent: number | null;
}
export interface DecodedGif {
  width: number;
  height: number;
  paletteSize: number;
  loops: boolean;
  frames: DecodedFrame[];
  /** Full-canvas index planes after composing each frame (only when `pixels` is requested). */
  planes: Uint8Array[];
}

const u16 = (b: Uint8Array, i: number): number => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);

function unlzw(data: Uint8Array, minCode: number, n: number): Uint8Array {
  const clear = 1 << minCode;
  const out = new Uint8Array(n);
  let dict: number[][] = [];
  let size = minCode + 1;
  const reset = (): void => {
    dict = Array.from({ length: clear + 2 }, (_, i) => [i]);
    size = minCode + 1;
  };
  reset();
  let prev: number[] | null = null;
  let bit = 0;
  let at = 0;
  while (at < n && bit + size <= data.length * 8) {
    let code = 0;
    for (let b = 0; b < size; b++, bit++) code |= (((data[bit >> 3] ?? 0) >> (bit & 7)) & 1) << b;
    if (code === clear) {
      reset();
      prev = null;
      continue;
    }
    if (code === clear + 1) break;
    const known = dict[code];
    const entry: number[] = known ?? (prev === null ? [] : [...prev, prev[0] ?? 0]);
    if (prev !== null && dict.length < 4096) dict.push([...prev, entry[0] ?? 0]);
    for (const v of entry) out[at++] = v;
    prev = entry;
    if (dict.length === 1 << size && size < 12) size++;
  }
  return out;
}

export function decodeGif(bytes: Uint8Array, pixels = false): DecodedGif {
  if (String.fromCharCode(...bytes.subarray(0, 6)) !== "GIF89a") throw new Error("not GIF89a");
  const width = u16(bytes, 6);
  const height = u16(bytes, 8);
  const flags = bytes[10] ?? 0;
  const paletteSize = flags & 0x80 ? 2 << (flags & 7) : 0;
  let i = 13 + paletteSize * 3;
  const gif: DecodedGif = { width, height, paletteSize, loops: false, frames: [], planes: [] };
  const canvas = new Uint8Array(width * height);
  let delayCs = 0;
  let transparent: number | null = null;
  const blocks = (): Uint8Array => {
    const parts: number[] = [];
    for (let len = bytes[i++] ?? 0; len > 0; len = bytes[i++] ?? 0) {
      for (const b of bytes.subarray(i, i + len)) parts.push(b);
      i += len;
    }
    return Uint8Array.from(parts);
  };
  for (;;) {
    const tag = bytes[i++];
    if (tag === 0x3b) return gif;
    if (tag === 0x21) {
      const label = bytes[i++];
      const body = blocks();
      if (label === 0xf9) {
        delayCs = u16(body, 1);
        transparent = (body[0] ?? 0) & 1 ? (body[3] ?? 0) : null;
      }
      if (label === 0xff && String.fromCharCode(...body.subarray(0, 11)) === "NETSCAPE2.0") gif.loops = true;
      continue;
    }
    if (tag !== 0x2c) throw new Error(`bad block 0x${(tag ?? 0).toString(16)} at ${i - 1}`);
    const f: DecodedFrame = { x: u16(bytes, i), y: u16(bytes, i + 2), w: u16(bytes, i + 4), h: u16(bytes, i + 6), delayCs, transparent };
    i += 9; // rect + packed (no local palette)
    const minCode = bytes[i++] ?? 2;
    const data = blocks();
    gif.frames.push(f);
    if (!pixels) continue;
    const idx = unlzw(data, minCode, f.w * f.h);
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const v = idx[y * f.w + x] ?? 0;
        if (v !== f.transparent) canvas[(f.y + y) * width + f.x + x] = v;
      }
    gif.planes.push(canvas.slice());
  }
}
```

- [ ] **Step 2: Write the failing test** — `apps/web/test/export/gif/encode.test.ts`:

```ts
import { expect, test } from "vitest";
import { deltaFrame, encodeGif, type GifFrame, lzw } from "../../../src/export/gif/encode.ts";
import type { Rgb } from "../../../src/export/gif/palette.ts";
import { decodeGif } from "./decodeGif.ts";

const PAL: Rgb[] = [[0, 0, 0], [80, 80, 80], [160, 160, 160], [255, 255, 255], [255, 0, 255]];
const W = 256;
const H = 160;
/** Deterministic busy plane: > 4096 LZW codes, so the dictionary reset path runs. */
const plane = (seed: number): Uint8Array =>
  Uint8Array.from({ length: W * H }, (_, i) => ((i * 2654435761 + seed * 97) >>> 29) % 4);
const full = (p: Uint8Array, delayCs = 8): GifFrame => ({ x: 0, y: 0, w: W, h: H, indices: p, delayCs, transparent: null });

test("header, loop block, frames and trailer round-trip through a decoder", () => {
  const a = plane(1);
  const b = plane(2);
  const bytes = encodeGif({ w: W, h: H }, PAL, [full(a), full(b, 24)]);
  expect(String.fromCharCode(...bytes.subarray(0, 6))).toBe("GIF89a");
  expect(bytes.at(-1)).toBe(0x3b);
  const gif = decodeGif(bytes, true);
  expect([gif.width, gif.height, gif.paletteSize, gif.loops]).toEqual([W, H, 8, true]);
  expect(gif.frames.map((f) => f.delayCs)).toEqual([8, 24]);
  expect(gif.planes).toEqual([a, b]);
});

test("deltaFrame crops to the changed box and marks unchanged pixels transparent", () => {
  const a = new Uint8Array(W * H);
  const b = a.slice();
  b[5 * W + 10] = 3;
  b[7 * W + 12] = 2;
  b[6 * W + 11] = 0; // unchanged inside the box
  const d = deltaFrame(a, b, { w: W, h: H }, 4, 8);
  expect(d).toMatchObject({ x: 10, y: 5, w: 3, h: 3, transparent: 4 });
  expect(d?.indices[0]).toBe(3);
  expect(d?.indices[4]).toBe(4);
  expect(deltaFrame(a, a.slice(), { w: W, h: H }, 4, 8)).toBeNull();
});

test("delta frames compose back to the full planes", () => {
  const a = plane(1);
  const b = a.slice().fill(3, 300, 900);
  const d = deltaFrame(a, b, { w: W, h: H }, 4, 8);
  if (d === null) throw new Error("expected a delta");
  const gif = decodeGif(encodeGif({ w: W, h: H }, PAL, [full(a), d]), true);
  expect(gif.planes[1]).toEqual(b);
});

test("lzw emits a clear code first and an end code last", () => {
  const out = lzw(new Uint8Array([0, 0, 0, 1]), 2);
  expect((out[0] ?? 0) & 0b111).toBe(4); // clear = 1 << 2, 3 bits
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/export/gif/encode.test.ts`
Expected: FAIL — cannot resolve `src/export/gif/encode.ts`.

- [ ] **Step 4: Implement** — `apps/web/src/export/gif/encode.ts` (needs the `Rgb` type; create
  `palette.ts` with just this line now, Task 3 fills it in: `export type Rgb = readonly [number,
  number, number];`):

```ts
import type { Rgb } from "./palette.ts";

export interface GifFrame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly indices: Uint8Array;
  readonly delayCs: number;
  readonly transparent: number | null;
}

export interface Size {
  readonly w: number;
  readonly h: number;
}

/** Bits per index for `n` palette entries (GIF minimum 1). */
export function paletteBits(n: number): number {
  let bits = 1;
  while (1 << bits < n) bits++;
  return bits;
}

/** GIF variable-width LZW of `indices` at `minCode` bits; returns the packed code stream. */
// ponytail: Map-keyed dictionary (~3× slower than a typed hash table); swap if 2× exports pass 1 s.
export function lzw(indices: Uint8Array, minCode: number): Uint8Array<ArrayBuffer> {
  const clear = 1 << minCode;
  const out: number[] = [];
  let cur = 0;
  let bits = 0;
  let size = minCode + 1;
  let next = clear + 2;
  let dict = new Map<number, number>();
  const emit = (code: number): void => {
    cur |= code << bits;
    bits += size;
    while (bits >= 8) {
      out.push(cur & 0xff);
      cur >>>= 8;
      bits -= 8;
    }
  };
  emit(clear);
  let prefix = indices[0] ?? 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i] ?? 0;
    const key = (prefix << 8) | k;
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
      continue;
    }
    emit(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      emit(clear);
      dict = new Map();
      size = minCode + 1;
      next = clear + 2;
    }
    prefix = k;
  }
  emit(prefix);
  emit(clear + 1);
  if (bits > 0) out.push(cur & 0xff);
  return Uint8Array.from(out);
}

const u16 = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff];

/** Header + logical screen + global palette (padded to a power of two) + loop-forever block. */
export function gifHeader(size: Size, palette: readonly Rgb[]): Uint8Array<ArrayBuffer> {
  const bits = paletteBits(palette.length);
  const head = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, ...u16(size.w), ...u16(size.h)];
  head.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) head.push(...(palette[i] ?? [0, 0, 0]));
  const netscape = [0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30];
  head.push(0x21, 0xff, 0x0b, ...netscape, 3, 1, 0, 0, 0);
  return Uint8Array.from(head);
}

/** One frame: graphic control (disposal 1 = leave in place) + descriptor + LZW sub-blocks. */
export function gifFrame(f: GifFrame, bits: number): Uint8Array<ArrayBuffer> {
  const t = f.transparent;
  const out = [0x21, 0xf9, 4, (1 << 2) | (t === null ? 0 : 1), ...u16(f.delayCs), t ?? 0, 0];
  out.push(0x2c, ...u16(f.x), ...u16(f.y), ...u16(f.w), ...u16(f.h), 0);
  const minCode = Math.max(2, bits);
  out.push(minCode);
  const data = lzw(f.indices, minCode);
  for (let i = 0; i < data.length; i += 255) {
    const n = Math.min(255, data.length - i);
    out.push(n);
    for (let j = 0; j < n; j++) out.push(data[i + j] ?? 0);
  }
  out.push(0);
  return Uint8Array.from(out);
}

export const GIF_TRAILER: Uint8Array<ArrayBuffer> = Uint8Array.of(0x3b);

/** `cur` cropped to its changed box vs `prev`, unchanged pixels → `transparent`; null = identical. */
export function deltaFrame(
  prev: Uint8Array,
  cur: Uint8Array,
  size: Size,
  transparent: number,
  delayCs: number,
): GifFrame | null {
  let x0 = size.w;
  let y0 = size.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < size.h; y++)
    for (let x = 0; x < size.w; x++)
      if (prev[y * size.w + x] !== cur[y * size.w + x]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const indices = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (y0 + y) * size.w + x0 + x;
      indices[y * w + x] = cur[s] === prev[s] ? transparent : (cur[s] ?? 0);
    }
  return { x: x0, y: y0, w, h, indices, delayCs, transparent };
}

/** `<ArrayBuffer>` return types make the parts valid `BlobPart`s (TS 5.7+ typed-array generics). */
/** Whole file in one buffer (tests; `run.ts` streams the same parts into a Blob). */
export function encodeGif(
  size: Size,
  palette: readonly Rgb[],
  frames: readonly GifFrame[],
): Uint8Array<ArrayBuffer> {
  const bits = paletteBits(palette.length);
  const parts = [gifHeader(size, palette), ...frames.map((f) => gifFrame(f, bits)), GIF_TRAILER];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
```

- [ ] **Step 5: Run to verify it passes** — same command. Expected: PASS (4 tests).
- [ ] **Step 6: Commit**

```bash
git add apps/web/src/export/gif/encode.ts apps/web/src/export/gif/palette.ts apps/web/test/export/gif/decodeGif.ts apps/web/test/export/gif/encode.test.ts
git commit -m "feat(web): hand-rolled GIF89a encoder with delta frames"
```

## Task 3: Palettes (`palette.ts`) + composition (`compose.ts`)

**Files:** Modify `apps/web/src/export/gif/palette.ts` (stub from Task 2); create
`apps/web/src/export/gif/compose.ts`, `apps/web/test/export/gif/palette.test.ts`,
`apps/web/test/export/gif/compose.test.ts`.

- [ ] **Step 1: Write the failing tests** — `apps/web/test/export/gif/palette.test.ts`:

```ts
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
  expect(inksFor("dark", "light")).toEqual({ plate: [0, 0, 0], ink: [232, 232, 234], accent: [122, 222, 82] });
  expect(inksFor("transparent", "dark").plate).toEqual([0, 0, 0]);
  expect(inksFor("transparent", "light")).toEqual({ plate: [255, 255, 255], ink: [22, 22, 24], accent: [54, 123, 36] });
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
  const few = new Map([[0xff0000, 3], [0x00ff00, 1], [0x0000ff, 9]]);
  expect(new Set(medianCut(few, 255).map((c) => c.join()))).toEqual(new Set(["255,0,0", "0,255,0", "0,0,255"]));
  const many = new Map(Array.from({ length: 1000 }, (_, i) => [i * 16_777, 1] as const));
  expect(medianCut(many, 16)).toHaveLength(16);
});
```

`apps/web/test/export/gif/compose.test.ts`:

```ts
import { CELL_FLAG_TRANSPARENT, createCellBuffer } from "@asciilab/engine";
import { expect, test } from "vitest";
import { TONE } from "../../../src/export/gif/animations.ts";
import { type ComposeJob, composeColour, composeMono } from "../../../src/export/gif/compose.ts";
import { colourTables, inksFor } from "../../../src/export/gif/palette.ts";

/** 2×1 cells of 2×2 px; glyph "A" = levels [3, 0 / 0, 1]. */
function job(): ComposeJob {
  const cells = createCellBuffer(2, 1);
  cells.glyphs.set([0x41, 0x41]);
  return {
    plan: { cellW: 2, cellH: 2, fontPx: 2, width: 4, height: 2 },
    variants: [cells],
    atlas: new Map([[0x41, Uint8Array.of(3, 0, 0, 1)]]),
  };
}
const spec = (tones: number[], glow = 0) => ({ variant: 0, tones: Uint8Array.from(tones), glow });

test("mono: ink base 1, dim base 4, level offsets, plate 0", () => {
  expect([...composeMono(job(), spec([TONE.ink, TONE.dim]))]).toEqual([3, 0, 6, 0, 0, 1, 0, 4]);
});

test("mono: cursor fills its cell at full ink; hidden stays plate", () => {
  expect([...composeMono(job(), spec([TONE.cursor, TONE.hidden]))]).toEqual([3, 3, 0, 0, 3, 3, 0, 0]);
});

test("mono: Glow shifts the ink base by 3 per step", () => {
  expect([...composeMono(job(), spec([TONE.ink, TONE.ink], 2))].slice(0, 2)).toEqual([9, 0]);
});

test("colour fg+bg: opaque cells fill bg, transparent-flagged cells show the plate", () => {
  const j = job();
  const c = j.variants[0];
  if (c === undefined) throw new Error("no cells");
  c.fg.set([255, 255, 255, 255, 255, 255]);
  c.bg.set([200, 0, 0, 0, 0, 200]);
  c.flags[1] = CELL_FLAG_TRANSPARENT;
  const t = colourTables(j.variants, inksFor("dark", "light"), "fg+bg");
  const px = [...composeColour(j, spec([TONE.ink, TONE.ink]), t)].map((i) => t.palette[i]?.join());
  expect([px[0], px[1], px[3]]).toEqual(["255,255,255", "200,0,0", "0,0,0"]);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm -C apps/web exec vitest run test/export/gif/palette.test.ts test/export/gif/compose.test.ts`
Expected: FAIL — `inksFor` / `compose.ts` not found.

- [ ] **Step 3: Implement** — replace `apps/web/src/export/gif/palette.ts` with:

```ts
import { type Background, CELL_FLAG_TRANSPARENT, type CellBuffer, type ColorMode } from "@asciilab/engine";
import type { ResolvedTheme } from "../../app/theme.ts";
import { PREVIEW_COLORS } from "../html.ts";
import { GLOW_STEPS } from "./animations.ts";

export type Rgb = readonly [number, number, number];
export interface Inks {
  readonly plate: Rgb;
  readonly ink: Rgb;
  readonly accent: Rgb;
}
/** Dim ink = 45 % of the way from the plate to the ink. */
export const DIM = 0.45;
/** Reserved last palette entry, only ever used as the transparent index. */
export const TRANSPARENT_SLOT: Rgb = [255, 0, 255];
/** DESIGN.md accent per plate (dark plate = dark theme accent). */
const ACCENT = { dark: "#7ade52", light: "#367b24" } as const;

export function hexRgb(hex: string): Rgb {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join("") : hex.slice(1);
  const at = (i: number): number => Number.parseInt(h.slice(i, i + 2), 16);
  return [at(0), at(2), at(4)];
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

/** Plate, ink and accent of the export; a transparent render uses the UI theme's plate (spec §5.4). */
export function inksFor(background: Background, theme: ResolvedTheme): Inks {
  const plate = background === "transparent" ? (theme === "dark" ? "dark" : "light") : background;
  const c = PREVIEW_COLORS[plate];
  return { plate: hexRgb(c.page ?? "#fff"), ink: hexRgb(c.text), accent: hexRgb(ACCENT[plate]) };
}

/** Anti-aliasing levels 1–3 of `ink` over `base`. */
const aa = (base: Rgb, ink: Rgb): Rgb[] => [1, 2, 3].map((l) => mix(base, ink, l / 3));

/** [plate, ink×3, dim×3, slot], or for Glow [plate, GLOW_STEPS ramp steps × 3, slot]. */
export function monoPalette(inks: Inks, glow: boolean): Rgb[] {
  const dim = mix(inks.plate, inks.ink, DIM);
  const body = glow
    ? Array.from({ length: GLOW_STEPS }, (_, s) =>
        aa(inks.plate, mix(dim, inks.accent, s / (GLOW_STEPS - 1))),
      ).flat()
    : [...aa(inks.plate, inks.ink), ...aa(inks.plate, dim)];
  return [inks.plate, ...body, TRANSPARENT_SLOT];
}

const pack = (c: Rgb): number => (c[0] << 16) | (c[1] << 8) | c[2];
const channel = (n: number, k: number): number => (n >> (16 - 8 * k)) & 255;

/** Weighted median cut over a `rgb24 → count` histogram; exact when ≤ `max` colours. */
export function medianCut(hist: ReadonlyMap<number, number>, max: number): Rgb[] {
  const weight = (c: number): number => hist.get(c) ?? 0;
  const boxes: number[][] = [[...hist.keys()]];
  while (boxes.length < max) {
    let pick = -1;
    let axis = 0;
    let widest = 0;
    boxes.forEach((box, i) => {
      for (let k = 0; k < 3; k++) {
        let lo = 255;
        let hi = 0;
        for (const c of box) {
          lo = Math.min(lo, channel(c, k));
          hi = Math.max(hi, channel(c, k));
        }
        if (hi - lo > widest) [widest, pick, axis] = [hi - lo, i, k];
      }
    });
    const box = boxes[pick];
    if (box === undefined) break; // every box is a single colour
    box.sort((a, b) => channel(a, axis) - channel(b, axis));
    const total = box.reduce((n, c) => n + weight(c), 0);
    let cut = 1;
    for (let acc = weight(box[0] ?? 0); cut < box.length - 1 && acc * 2 < total; cut++) {
      acc += weight(box[cut] ?? 0);
    }
    boxes.splice(pick, 1, box.slice(0, cut), box.slice(cut));
  }
  return boxes.map((box) => {
    const sum = [0, 0, 0];
    let w = 0;
    for (const c of box) {
      const n = weight(c);
      w += n;
      for (let k = 0; k < 3; k++) sum[k] = (sum[k] ?? 0) + channel(c, k) * n;
    }
    const avg = (k: number): number => Math.round((sum[k] ?? 0) / Math.max(1, w));
    return [avg(0), avg(1), avg(2)] as const;
  });
}

export interface ColourTables {
  /** ≤ 255 colours + TRANSPARENT_SLOT. */
  readonly palette: Rgb[];
  /** Palette index of the plate. */
  readonly plate: number;
  /** Per variant, per cell: 8 indices = ink levels 0–3, then dim levels 0–3. */
  readonly tables: Uint8Array[];
}

const rgbAt = (a: Uint8Array, i: number): Rgb => [a[i * 3] ?? 0, a[i * 3 + 1] ?? 0, a[i * 3 + 2] ?? 0];

/** The 8 colours a cell can show; background rules mirror `rasterizePng`. */
function cellColours(c: CellBuffer, i: number, plate: Rgb, colorMode: ColorMode): Rgb[] {
  const opaque = ((c.flags[i] ?? 0) & CELL_FLAG_TRANSPARENT) === 0;
  const bg = colorMode === "fg+bg" && opaque ? rgbAt(c.bg, i) : plate;
  const fg = rgbAt(c.fg, i);
  const dim = mix(bg, fg, DIM);
  const levels = [0, 1, 2, 3];
  return [...levels.map((l) => mix(bg, fg, l / 3)), ...levels.map((l) => mix(bg, dim, l / 3))];
}

export function colourTables(
  variants: readonly CellBuffer[],
  inks: Inks,
  colorMode: ColorMode,
): ColourTables {
  const hist = new Map<number, number>([[pack(inks.plate), 1]]);
  for (const v of variants)
    for (let i = 0; i < v.cols * v.rows; i++)
      for (const c of cellColours(v, i, inks.plate, colorMode)) hist.set(pack(c), (hist.get(pack(c)) ?? 0) + 1);
  const palette = medianCut(hist, 255);
  const memo = new Map<number, number>();
  const nearest = (c: Rgb): number => {
    const key = pack(c);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let best = 0;
    let bestD = Number.POSITIVE_INFINITY;
    palette.forEach((p, j) => {
      const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
      if (d < bestD) [best, bestD] = [j, d];
    });
    memo.set(key, best);
    return best;
  };
  const tables = variants.map((v) => {
    const t = new Uint8Array(v.cols * v.rows * 8);
    for (let i = 0; i < v.cols * v.rows; i++)
      cellColours(v, i, inks.plate, colorMode).forEach((c, j) => {
        t[i * 8 + j] = nearest(c);
      });
    return t;
  });
  return { palette: [...palette, TRANSPARENT_SLOT], plate: nearest(inks.plate), tables };
}
```

`apps/web/src/export/gif/compose.ts`:

```ts
import type { CellBuffer } from "@asciilab/engine";
import { type FrameSpec, TONE } from "./animations.ts";
import type { ColourTables } from "./palette.ts";
import type { GifPlan } from "./plan.ts";

/** Code point → cellW × cellH coverage levels 0–3 (space has no entry). */
export type Atlas = ReadonlyMap<number, Uint8Array>;

export interface ComposeJob {
  readonly plan: GifPlan;
  readonly variants: readonly CellBuffer[];
  readonly atlas: Atlas;
}

/** Calls `paint(level, px)` for every pixel of cell `i` (level 0 = no ink). */
function eachPixel(
  job: ComposeJob,
  cells: CellBuffer,
  i: number,
  paint: (level: number, px: number) => void,
): void {
  const { cellW, cellH, width } = job.plan;
  const x0 = (i % cells.cols) * cellW;
  const y0 = Math.floor(i / cells.cols) * cellH;
  const mask = job.atlas.get(cells.glyphs[i] ?? 0x20);
  for (let y = 0; y < cellH; y++)
    for (let x = 0; x < cellW; x++) paint(mask?.[y * cellW + x] ?? 0, (y0 + y) * width + x0 + x);
}

/** Mono layout (palette.ts): 0 plate; ink base 1 + 3·glow; dim base 4; cursor = ink level 3. */
export function composeMono(job: ComposeJob, spec: FrameSpec): Uint8Array {
  const out = new Uint8Array(job.plan.width * job.plan.height);
  const cells = job.variants[spec.variant] ?? job.variants[0];
  if (cells === undefined) return out;
  const inkBase = 1 + 3 * spec.glow;
  for (let i = 0; i < cells.cols * cells.rows; i++) {
    const tone = spec.tones[i];
    if (tone === TONE.hidden) continue;
    const base = tone === TONE.dim ? 4 : inkBase;
    eachPixel(job, cells, i, (level, px) => {
      if (tone === TONE.cursor) out[px] = inkBase + 2;
      else if (level > 0) out[px] = base + level - 1;
    });
  }
  return out;
}

/** Colour: every visible cell paints its bg (level 0) and ink levels from its table row. */
export function composeColour(job: ComposeJob, spec: FrameSpec, t: ColourTables): Uint8Array {
  const out = new Uint8Array(job.plan.width * job.plan.height).fill(t.plate);
  const cells = job.variants[spec.variant] ?? job.variants[0];
  const table = t.tables[spec.variant] ?? t.tables[0];
  if (cells === undefined || table === undefined) return out;
  for (let i = 0; i < cells.cols * cells.rows; i++) {
    const tone = spec.tones[i];
    if (tone === TONE.hidden) continue;
    const row = i * 8 + (tone === TONE.dim ? 4 : 0);
    eachPixel(job, cells, i, (level, px) => {
      out[px] = table[tone === TONE.cursor ? i * 8 + 3 : row + level] ?? t.plate;
    });
  }
  return out;
}
```

- [ ] **Step 4: Run to verify they pass** — same command as Step 2. Expected: PASS (7 tests).
- [ ] **Step 5: Commit**

```bash
git add apps/web/src/export/gif/palette.ts apps/web/src/export/gif/compose.ts apps/web/test/export/gif/palette.test.ts apps/web/test/export/gif/compose.test.ts
git commit -m "feat(web): GIF palettes and frame composition"
```

## Task 4: Streaming job runner (`run.ts`), worker and client

**Files:** Create `apps/web/src/export/gif/run.ts`, `apps/web/src/export/gif/gif.worker.ts`,
`apps/web/src/export/gif/client.ts`, `apps/web/test/export/gif/run.test.ts`,
`apps/web/test/export/gif/client.test.ts`.

- [ ] **Step 1: Write the failing tests** — `apps/web/test/export/gif/run.test.ts`:

```ts
import { createCellBuffer } from "@asciilab/engine";
import { expect, test } from "vitest";
import { ANIMATIONS } from "../../../src/export/gif/animations.ts";
import { inksFor } from "../../../src/export/gif/palette.ts";
import { type GifJob, runGifJob } from "../../../src/export/gif/run.ts";
import { decodeGif } from "./decodeGif.ts";

function job(animation: GifJob["animation"], colorMode: GifJob["colorMode"] = "none"): GifJob {
  const cells = createCellBuffer(6, 4);
  cells.glyphs.fill(0x41);
  cells.fg.fill(180);
  return {
    animation,
    colorMode,
    grid: { cols: 6, rows: 4 },
    plan: { cellW: 2, cellH: 2, fontPx: 2, width: 12, height: 8 },
    variants: Array.from({ length: ANIMATIONS[animation].variants }, () => cells),
    atlas: new Map([[0x41, Uint8Array.of(3, 1, 2, 0)]]),
    inks: inksFor("dark", "light"),
  };
}

async function bytesOf(j: GifJob, progress: number[] = []): Promise<Uint8Array> {
  const blob = runGifJob(j, (done) => progress.push(done));
  expect(blob.type).toBe("image/gif");
  return new Uint8Array(await blob.arrayBuffer());
}

test("Develop: merged holds, looping, every frame reported once", async () => {
  const progress: number[] = [];
  const gif = decodeGif(await bytesOf(job("develop"), progress));
  expect(progress).toEqual(Array.from({ length: 36 }, (_, k) => k + 1));
  expect(gif.loops).toBe(true);
  expect(gif.frames.length).toBeLessThan(36);
  expect(gif.frames.reduce((n, f) => n + f.delayCs, 0)).toBe(36 * 8);
});

test("every animation encodes mono; colour encodes all but Glow", async () => {
  for (const id of Object.keys(ANIMATIONS) as GifJob["animation"][]) {
    expect(decodeGif(await bytesOf(job(id))).frames.length).toBeGreaterThan(0);
  }
  const colour = decodeGif(await bytesOf(job("scanline", "fg+bg")), true);
  expect(colour.paletteSize).toBeLessThanOrEqual(256);
  expect(colour.planes.length).toBe(colour.frames.length);
});
```

`apps/web/test/export/gif/client.test.ts`:

```ts
import { createCellBuffer } from "@asciilab/engine";
import { afterEach, expect, test } from "vitest";
import { exportGif, gifDeps } from "../../../src/export/gif/client.ts";
import { inksFor } from "../../../src/export/gif/palette.ts";
import type { GifJob } from "../../../src/export/gif/run.ts";
import type { WorkerLike } from "../../../src/worker/client.ts";

const real = gifDeps.worker;
afterEach(() => {
  gifDeps.worker = real;
});

type FakeWorker = WorkerLike & { reply(data: unknown): void; terminated: boolean };

function fakeWorker(): FakeWorker {
  const w: FakeWorker = {
    onmessage: null,
    onerror: null,
    terminated: false,
    postMessage() {},
    terminate() {
      w.terminated = true;
    },
    reply(data) {
      w.onmessage?.(new MessageEvent("message", { data }));
    },
  };
  return w;
}

/** The client only posts the job; any valid job will do. */
const JOB: GifJob = {
  animation: "develop",
  colorMode: "none",
  grid: { cols: 1, rows: 1 },
  plan: { cellW: 1, cellH: 1, fontPx: 1, width: 1, height: 1 },
  variants: [createCellBuffer(1, 1)],
  atlas: new Map(),
  inks: inksFor("dark", "light"),
};

test("forwards progress, resolves the blob and terminates the worker", async () => {
  const w = fakeWorker();
  gifDeps.worker = () => w;
  const seen: number[] = [];
  const p = exportGif(JOB, { signal: new AbortController().signal, onProgress: (e) => seen.push(e.done) });
  w.reply({ type: "progress", done: 1, total: 2 });
  w.reply({ type: "done", blob: new Blob(["x"], { type: "image/gif" }) });
  expect((await p).type).toBe("image/gif");
  expect([seen, w.terminated]).toEqual([[1], true]);
});

test("abort terminates the worker and rejects with the abort reason", async () => {
  const w = fakeWorker();
  gifDeps.worker = () => w;
  const ac = new AbortController();
  const p = exportGif(JOB, { signal: ac.signal, onProgress: () => {} });
  ac.abort();
  await expect(p).rejects.toMatchObject({ name: "AbortError" });
  expect(w.terminated).toBe(true);
});

test("a worker error message rejects", async () => {
  const w = fakeWorker();
  gifDeps.worker = () => w;
  const p = exportGif(JOB, { signal: new AbortController().signal, onProgress: () => {} });
  w.reply({ type: "error", message: "boom" });
  await expect(p).rejects.toThrow("boom");
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm -C apps/web exec vitest run test/export/gif/run.test.ts test/export/gif/client.test.ts`
Expected: FAIL — `run.ts` / `client.ts` not found.

- [ ] **Step 3: Implement** — `apps/web/src/export/gif/run.ts`:

```ts
import type { CellBuffer, ColorMode } from "@asciilab/engine";
import { ANIMATIONS, type AnimationId, type FrameSpec, type Grid } from "./animations.ts";
import { type Atlas, composeColour, composeMono } from "./compose.ts";
import { deltaFrame, GIF_TRAILER, type GifFrame, gifFrame, gifHeader, paletteBits } from "./encode.ts";
import { colourTables, type Inks, monoPalette, type Rgb } from "./palette.ts";
import { GIF_DELAY_CS, type GifPlan } from "./plan.ts";

export interface GifJob {
  readonly animation: AnimationId;
  readonly colorMode: ColorMode;
  readonly grid: Grid;
  readonly plan: GifPlan;
  readonly variants: readonly CellBuffer[];
  readonly atlas: Atlas;
  readonly inks: Inks;
}

export type FromGifWorker =
  | { readonly type: "progress"; readonly done: number; readonly total: number }
  | { readonly type: "done"; readonly blob: Blob }
  | { readonly type: "error"; readonly message: string };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;

/** Shape check at the worker boundary (the job comes from our own main thread). */
export function isGifJob(x: unknown): x is GifJob {
  return (
    isRecord(x) &&
    typeof x.animation === "string" &&
    Object.hasOwn(ANIMATIONS, x.animation) &&
    isRecord(x.plan) &&
    isRecord(x.grid) &&
    Array.isArray(x.variants) &&
    x.variants.length > 0 &&
    x.atlas instanceof Map
  );
}

export function isFromGifWorker(x: unknown): x is FromGifWorker {
  if (!isRecord(x)) return false;
  if (x.type === "progress") return typeof x.done === "number" && typeof x.total === "number";
  if (x.type === "done") return x.blob instanceof Blob;
  return x.type === "error" && typeof x.message === "string";
}

function composer(job: GifJob): { palette: Rgb[]; compose(spec: FrameSpec): Uint8Array } {
  if (job.colorMode === "none") {
    return {
      palette: monoPalette(job.inks, job.animation === "glow"),
      compose: (spec) => composeMono(job, spec),
    };
  }
  const t = colourTables(job.variants, job.inks, job.colorMode);
  return { palette: t.palette, compose: (spec) => composeColour(job, spec, t) };
}

/**
 * Compose → delta → encode one frame at a time: only the previous plane and one pending frame stay
 * alive. Identical consecutive frames extend the pending frame's delay (holds cost nothing).
 */
export function runGifJob(job: GifJob, onProgress: (done: number, total: number) => void): Blob {
  const anim = ANIMATIONS[job.animation];
  const { palette, compose } = composer(job);
  const size = { w: job.plan.width, h: job.plan.height };
  const bits = paletteBits(palette.length);
  const parts: Uint8Array<ArrayBuffer>[] = [gifHeader(size, palette)];
  let prev: Uint8Array | null = null;
  let pending: GifFrame | null = null;
  for (let k = 0; k < anim.frames; k++) {
    const plane = compose(anim.frame(job.grid, k));
    const next: GifFrame | null =
      prev === null
        ? { x: 0, y: 0, w: size.w, h: size.h, indices: plane, delayCs: GIF_DELAY_CS, transparent: null }
        : deltaFrame(prev, plane, size, palette.length - 1, GIF_DELAY_CS);
    if (next === null) {
      // Spread a const, not the mutable binding (TS2698: flow analysis collapses `pending`).
      const prev = pending;
      if (prev !== null) pending = { ...prev, delayCs: prev.delayCs + GIF_DELAY_CS };
    } else {
      if (pending !== null) parts.push(gifFrame(pending, bits));
      pending = next;
      prev = plane;
    }
    onProgress(k + 1, anim.frames);
  }
  if (pending !== null) parts.push(gifFrame(pending, bits));
  parts.push(GIF_TRAILER);
  return new Blob(parts, { type: "image/gif" });
}
```

`apps/web/src/export/gif/gif.worker.ts`:

```ts
import { type FromGifWorker, isGifJob, runGifJob } from "./run.ts";

/** The slice of DedicatedWorkerGlobalScope we use (same pattern as worker/engine.worker.ts). */
interface WorkerScope {
  onmessage: ((e: MessageEvent<unknown>) => void) | null;
  postMessage(msg: FromGifWorker): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  if (!isGifJob(e.data)) {
    scope.postMessage({ type: "error", message: "invalid GIF job" });
    return;
  }
  try {
    const blob = runGifJob(e.data, (done, total) => scope.postMessage({ type: "progress", done, total }));
    scope.postMessage({ type: "done", blob });
  } catch (err) {
    scope.postMessage({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
```

`apps/web/src/export/gif/client.ts`:

```ts
import type { WorkerLike } from "../../worker/client.ts";
import { type GifJob, isFromGifWorker } from "./run.ts";

/** Seam replaced in tests. One worker per export; `terminate()` is the cancel. */
export const gifDeps: { worker(): WorkerLike } = {
  worker: () => new Worker(new URL("./gif.worker.ts", import.meta.url), { type: "module" }),
};

export interface GifProgress {
  readonly done: number;
  readonly total: number;
}

export function exportGif(
  job: GifJob,
  opts: { readonly signal: AbortSignal; onProgress(p: GifProgress): void },
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (opts.signal.aborted) {
      reject(opts.signal.reason);
      return;
    }
    const worker = gifDeps.worker();
    const finish = (): void => {
      worker.terminate();
      opts.signal.removeEventListener("abort", onAbort);
    };
    const onAbort = (): void => {
      finish();
      reject(opts.signal.reason);
    };
    opts.signal.addEventListener("abort", onAbort, { once: true });
    worker.onerror = () => {
      finish();
      reject(new Error("GIF worker crashed"));
    };
    worker.onmessage = (e) => {
      const m: unknown = e.data;
      if (!isFromGifWorker(m)) return;
      switch (m.type) {
        case "progress":
          opts.onProgress(m);
          return;
        case "done":
          finish();
          resolve(m.blob);
          return;
        case "error":
          finish();
          reject(new Error(m.message));
          return;
        default: {
          const unreachable: never = m;
          throw new Error(`unknown message ${String(unreachable)}`);
        }
      }
    };
    worker.postMessage(job);
  });
}
```

- [ ] **Step 4: Run to verify they pass** — same command. Expected: PASS (5 tests).
- [ ] **Step 5: Commit**

```bash
git add apps/web/src/export/gif/run.ts apps/web/src/export/gif/gif.worker.ts apps/web/src/export/gif/client.ts apps/web/test/export/gif/run.test.ts apps/web/test/export/gif/client.test.ts
git commit -m "feat(web): GIF worker with streaming encode, progress and cancel"
```

## Task 5: Main-thread job assembly (`atlas.ts`, `variants.ts`, `job.ts`)

**Files:** Create `apps/web/src/export/gif/atlas.ts`, `apps/web/src/export/gif/variants.ts`,
`apps/web/src/export/gif/job.ts`, `apps/web/test/export/gif/job.test.ts`.

- [ ] **Step 1: Write the failing test** — `apps/web/test/export/gif/job.test.ts` (atlas drawing
  needs a real canvas → covered by e2e in Task 7; here: sampling, file name, variant options and the
  variants loop):

```ts
import { createCellBuffer, DEFAULT_OPTIONS, type RenderOptions } from "@asciilab/engine";
import { afterEach, expect, test } from "vitest";
import { gifFileName, sampleCells } from "../../../src/export/gif/job.ts";
import { renderVariants, shimmerOptions, variantDeps } from "../../../src/export/gif/variants.ts";

const real = variantDeps.client;
afterEach(() => {
  variantDeps.client = real;
});

test("sampleCells shrinks to ≤ 24 columns keeping the aspect, copying glyph and colour", () => {
  const c = createCellBuffer(96, 40);
  c.glyphs.fill(0x2e);
  c.glyphs[0] = 0x40;
  c.fg.set([9, 8, 7]);
  const s = sampleCells(c, 24);
  expect([s.cols, s.rows, s.glyphs[0], s.glyphs[1], [...s.fg.subarray(0, 3)]]).toEqual([24, 10, 0x40, 0x2e, [9, 8, 7]]);
  expect(sampleCells(createCellBuffer(10, 4), 24).cols).toBe(10);
});

test("file name is asciilab-<animation>.gif", () => {
  expect(gifFileName("scanline")).toBe("asciilab-scanline.gif");
});

test("Shimmer forces noise dither at 0.5 and walks four seeds", async () => {
  expect(shimmerOptions({ ...DEFAULT_OPTIONS, seed: 7, dither: "atkinson" }, 2)).toMatchObject({
    dither: "noise",
    ditherStrength: 0.5,
    seed: 9,
  });
  const calls: Pick<RenderOptions, "seed" | "cols">[] = [];
  let disposed = false;
  variantDeps.client = () => ({
    render: async (_frame, o) => {
      calls.push({ seed: o.seed, cols: o.cols });
      return createCellBuffer(o.cols, 2);
    },
    dispose: () => {
      disposed = true;
    },
  });
  const frame = { width: 1, height: 1, data: new Uint8ClampedArray(4) };
  const out = await renderVariants(frame, { ...DEFAULT_OPTIONS, seed: 3 }, 24);
  expect(out?.map((c) => c.cols)).toEqual([24, 24, 24, 24]);
  expect(calls.map((c) => c.seed)).toEqual([3, 4, 5, 6]);
  expect(disposed).toBe(true);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/export/gif/job.test.ts`
Expected: FAIL — `job.ts` / `variants.ts` not found.

- [ ] **Step 3: Implement** — `apps/web/src/export/gif/atlas.ts`:

```ts
import type { Atlas } from "./compose.ts";
import type { GifPlan } from "./plan.ts";

/**
 * One `fillText` per distinct glyph, same font and baseline as `rasterizePng`, quantised to coverage
 * levels 0–3. Main thread only: document fonts are invisible to a worker's OffscreenCanvas.
 */
export function buildAtlas(codePoints: Iterable<number>, plan: GifPlan, fontFamily: string): Atlas {
  const { cellW, cellH } = plan;
  const ctx = new OffscreenCanvas(cellW, cellH).getContext("2d", { willReadFrequently: true });
  if (ctx === null) throw new Error("2D canvas unavailable");
  ctx.font = `${plan.fontPx}px ${fontFamily}`;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#000";
  const atlas = new Map<number, Uint8Array>();
  for (const cp of codePoints) {
    if (cp === 0x20 || atlas.has(cp)) continue;
    ctx.clearRect(0, 0, cellW, cellH);
    ctx.fillText(String.fromCodePoint(cp), 0, 0, cellW);
    const { data } = ctx.getImageData(0, 0, cellW, cellH);
    const mask = new Uint8Array(cellW * cellH);
    for (let p = 0; p < mask.length; p++) mask[p] = Math.round(((data[p * 4 + 3] ?? 0) / 255) * 3);
    atlas.set(cp, mask);
  }
  return atlas;
}
```

`apps/web/src/export/gif/variants.ts`:

```ts
import type { CellBuffer, Frame, RenderOptions } from "@asciilab/engine";
import type { RenderClient } from "../../app/controller.ts";
import { EngineClient } from "../../worker/client.ts";

export const SHIMMER_SEEDS = 4;

/** Spec §4: Shimmer re-dithers with noise at 0.5, seeds seed…seed+3, for the GIF only. */
export function shimmerOptions(o: RenderOptions, i: number): RenderOptions {
  return { ...o, dither: "noise", ditherStrength: 0.5, seed: o.seed + i };
}

/** Seam replaced in tests. A dedicated client: the main one is latest-wins (useThumbnails pattern). */
export const variantDeps: { client(): RenderClient & { dispose(): void } } = {
  client: () => new EngineClient(),
};

/** The four seed renders at `cols`, one at a time; null if a render was superseded. */
export async function renderVariants(
  frame: Frame,
  options: RenderOptions,
  cols: number,
): Promise<CellBuffer[] | null> {
  const client = variantDeps.client();
  try {
    const out: CellBuffer[] = [];
    for (let i = 0; i < SHIMMER_SEEDS; i++) {
      const cells = await client.render(i === 0 ? frame : null, { ...shimmerOptions(options, i), cols });
      if (cells === null) return null;
      out.push(cells);
    }
    return out;
  } finally {
    client.dispose();
  }
}
```

`apps/web/src/export/gif/job.ts`:

```ts
import { type CellBuffer, createCellBuffer } from "@asciilab/engine";
import { currentTheme } from "../../app/theme.ts";
import { FONT_STACKS, getMeasureCtx, measureCell } from "../../lib/measureFont.ts";
import { type AppState, activeCells, activeColorMode, effectiveOptions } from "../../state/store.ts";
import { ANIMATIONS, type AnimationId } from "./animations.ts";
import { buildAtlas } from "./atlas.ts";
import { inksFor } from "./palette.ts";
import { planGif } from "./plan.ts";
import type { GifJob } from "./run.ts";

export interface GifChoice {
  readonly animation: AnimationId;
  readonly scale: 1 | 2;
  /** Shimmer's seed renders; the current cells are used otherwise (or if they are missing). */
  readonly variants: readonly CellBuffer[] | null;
}

export const gifFileName = (id: AnimationId): string => `asciilab-${id}.gif`;

/** Everything the worker needs, from the store's current result; null without cells or canvas. */
export function buildGifJob(s: AppState, choice: GifChoice): GifJob | null {
  const cells = activeCells(s);
  const ctx = getMeasureCtx();
  if (cells === null || ctx === null) return null;
  const fontFamily = FONT_STACKS[s.settings.font];
  const { fontSize } = s.settings;
  const m = measureCell(ctx, fontFamily, fontSize);
  const grid = { cols: cells.cols, rows: cells.rows };
  const plan = planGif(grid, { cellW: m.w, cellH: m.h }, { fontSize, scale: choice.scale });
  const variants =
    ANIMATIONS[choice.animation].variants > 1 && choice.variants !== null ? choice.variants : [cells];
  const glyphs = new Set<number>();
  for (const v of variants) for (const g of v.glyphs) glyphs.add(g);
  return {
    animation: choice.animation,
    colorMode: activeColorMode(s),
    grid,
    plan,
    variants,
    atlas: buildAtlas(glyphs, plan, fontFamily),
    inks: inksFor(effectiveOptions(s).background, currentTheme()),
  };
}

/** Nearest-cell downsample to ≤ `maxCols` columns (aspect kept) for the chooser's previews. */
export function sampleCells(c: CellBuffer, maxCols: number): CellBuffer {
  if (c.cols <= maxCols) return c;
  const rows = Math.max(1, Math.round((c.rows * maxCols) / c.cols));
  const out = createCellBuffer(maxCols, rows);
  for (let r = 0; r < rows; r++)
    for (let col = 0; col < maxCols; col++) {
      const src = Math.floor((r * c.rows) / rows) * c.cols + Math.floor((col * c.cols) / maxCols);
      const dst = r * maxCols + col;
      out.glyphs[dst] = c.glyphs[src] ?? 0x20;
      out.fg.set(c.fg.subarray(src * 3, src * 3 + 3), dst * 3);
      out.bg.set(c.bg.subarray(src * 3, src * 3 + 3), dst * 3);
      out.flags[dst] = c.flags[src] ?? 0;
    }
  return out;
}
```

- [ ] **Step 4: Run to verify it passes** — same command. Expected: PASS (3 tests).
- [ ] **Step 5: Commit**

```bash
git add apps/web/src/export/gif/atlas.ts apps/web/src/export/gif/variants.ts apps/web/src/export/gif/job.ts apps/web/test/export/gif/job.test.ts
git commit -m "feat(web): assemble GIF jobs from the current result"
```

## Task 6: Copy, Download-menu entry, chooser and dialog

**Files:** Modify `apps/web/src/strings.ts`, `apps/web/src/components/DownloadMenu.tsx`,
`apps/web/test/pages/home/Home.test.tsx`; create `apps/web/src/components/GifChooser.tsx`,
`apps/web/src/components/GifDialog.tsx`, `apps/web/test/components/gifDialog.test.tsx`.

- [ ] **Step 1: Copy** — in `apps/web/src/strings.ts`, add `".gif",` after `".png",` in
  `home.exportFormats`, and append this group after `zoom` (before `} as const;`):

```ts
  gif: {
    title: "Animated GIF",
    animation: "Animation",
    size: "Size",
    export: "Export GIF",
    cancel: "Cancel",
    making: "Making GIF…",
    done: "GIF downloaded",
    cancelled: "Cancelled",
    failed: "Could not make the GIF",
    progress: "GIF progress",
    reasons: { colour: "Only for single-colour art", source: "Needs a photo" },
    animations: {
      develop: { name: "Develop", body: "Rows appear from top to bottom" },
      shimmer: { name: "Shimmer", body: "Characters flicker like film grain" },
      scanline: { name: "Scanline", body: "A bright band sweeps down" },
      typewriter: { name: "Typewriter", body: "Typed out character by character" },
      glow: { name: "Glow", body: "The art pulses green" },
    },
  },
```

In `apps/web/test/pages/home/Home.test.tsx` change the chip count `toHaveLength(8)` →
`toHaveLength(9)` (`copy.test.ts` already derives the list from `FORMATS`).

- [ ] **Step 2: Write the failing component test** — `apps/web/test/components/gifDialog.test.tsx`:

```tsx
import { createCellBuffer } from "@asciilab/engine";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { GifDialog, gifDialogDeps } from "../../src/components/GifDialog.tsx";
import type { GifProgress } from "../../src/export/gif/client.ts";
import { inksFor } from "../../src/export/gif/palette.ts";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...gifDialogDeps };
let root: Root;
let host: HTMLDivElement;
let calls: { animation: string; scale: number; signal: AbortSignal; progress(p: GifProgress): void }[];

beforeEach(() => {
  calls = [];
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  gifDialogDeps.hasSource = () => true;
  gifDialogDeps.renderVariants = async () => null;
  // The fake job carries the choice: animation as is, scale in plan.cellW.
  gifDialogDeps.buildJob = (_s, choice) => ({
    animation: choice.animation,
    colorMode: "none",
    grid: { cols: 1, rows: 1 },
    plan: { cellW: choice.scale, cellH: 1, fontPx: 1, width: 1, height: 1 },
    variants: [createCellBuffer(1, 1)],
    atlas: new Map(),
    inks: inksFor("dark", "light"),
  });
  gifDialogDeps.exportGif = (job, opts) => {
    calls.push({ animation: job.animation, scale: job.plan.cellW, signal: opts.signal, progress: opts.onProgress });
    return new Promise((_, reject) => {
      opts.signal.addEventListener("abort", () => reject(opts.signal.reason));
    });
  };
  appStore.getState().setRuntime({ cells: createCellBuffer(30, 10) });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(gifDialogDeps, real);
  appStore.getState().setOptions({ colorMode: "none" });
});

function mount(colorMode: "none" | "fg"): void {
  appStore.getState().setOptions({ colorMode });
  act(() => root.render(<GifDialog open compact={false} onOpenChange={() => {}} returnFocus={createRef()} />));
}
// Scoped to the chooser: the Size `Segmented` (1×/2×) also renders role="radio".
const radios = (): HTMLElement[] => [
  ...(document
    .querySelector(`[role='radiogroup'][aria-label='${strings.gif.animation}']`)
    ?.querySelectorAll<HTMLElement>("[role='radio']") ?? []),
];
const byName = (name: string): HTMLElement | undefined => radios().find((r) => r.textContent?.includes(name));
const button = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name);

test("five animations; Glow is unavailable for a colour render", () => {
  mount("fg");
  const a = strings.gif.animations;
  expect(radios().map((r) => r.querySelector("[data-name]")?.textContent)).toEqual(
    [a.develop, a.shimmer, a.scanline, a.typewriter, a.glow].map((x) => x.name),
  );
  expect(byName(a.glow.name)?.getAttribute("aria-disabled")).toBe("true");
  expect(byName(a.develop.name)?.getAttribute("aria-checked")).toBe("true");
});

test("arrow keys move the selection and skip unavailable options", () => {
  mount("fg");
  const a = strings.gif.animations;
  const typewriter = byName(a.typewriter.name);
  act(() => typewriter?.click());
  act(() => typewriter?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
  expect(byName(a.develop.name)?.getAttribute("aria-checked")).toBe("true"); // wrapped past Glow
});

test("export sends the choice, shows determinate progress, cancel aborts and re-enables", async () => {
  mount("none");
  act(() => byName(strings.gif.animations.scanline.name)?.click());
  await act(async () => button(strings.gif.export)?.click());
  expect(calls.map(({ animation, scale }) => ({ animation, scale }))).toEqual([{ animation: "scanline", scale: 1 }]);
  act(() => calls[0]?.progress({ done: 9, total: 36 }));
  expect(document.querySelector("[role='progressbar']")?.getAttribute("aria-valuenow")).toBe("25");
  await act(async () => button(strings.gif.cancel)?.click());
  expect(calls[0]?.signal.aborted).toBe(true);
  expect(document.querySelector("[role='progressbar']")).toBeNull();
  expect(document.querySelector("[aria-live='polite']")?.textContent).toBe(strings.gif.cancelled);
});

test("unmount mid-export aborts", async () => {
  mount("none");
  await act(async () => button(strings.gif.export)?.click());
  act(() => root.unmount());
  expect(calls[0]?.signal.aborted).toBe(true);
  root = createRoot(host);
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/components/gifDialog.test.tsx`
Expected: FAIL — cannot resolve `src/components/GifDialog.tsx`.

- [ ] **Step 4: Implement the chooser** — `apps/web/src/components/GifChooser.tsx`:

```tsx
import type { CellBuffer } from "@asciilab/engine";
import { type JSX, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useMediaQuery } from "../app/useMediaQuery.ts";
import {
  ANIMATION_IDS,
  ANIMATIONS,
  type AnimationId,
  type Availability,
  GLOW_STEPS,
  TONE,
} from "../export/gif/animations.ts";
import { REDUCED_MOTION } from "../mascot/Mascot.tsx";
import { strings } from "../strings.ts";
import { STEP } from "./ui/Segmented.tsx";

const ROW =
  "flex min-h-11 w-full items-center gap-3 rounded-10 px-2.5 py-1.5 text-left text-text outline-none transition-[background-color] duration-120 ease-out hover:bg-line-strong focus-visible:bg-line-strong aria-checked:bg-accent-soft aria-disabled:bg-surface-2 aria-disabled:text-text-3";

interface PreviewRow {
  readonly text: string;
  readonly dim: boolean;
}

/** Preview of `id` at tick `k`: hidden → space, cursor → █; a row is dim when its cells are. */
export function previewRows(
  cells: CellBuffer,
  variants: readonly CellBuffer[] | null,
  id: AnimationId,
  k: number,
): { rows: PreviewRow[]; glow: number } {
  const a = ANIMATIONS[id];
  const grid = a.variants > 1 ? (variants?.[0] ?? cells) : cells;
  const spec = a.frame(grid, k % a.frames);
  const src = a.variants > 1 ? (variants?.[spec.variant] ?? cells) : cells;
  const rows: PreviewRow[] = [];
  for (let r = 0; r < grid.rows; r++) {
    let text = "";
    for (let c = 0; c < grid.cols; c++) {
      const i = r * grid.cols + c;
      const tone = spec.tones[i];
      text +=
        tone === TONE.hidden ? " " : tone === TONE.cursor ? "█" : String.fromCodePoint(src.glyphs[i] ?? 0x20);
    }
    rows.push({ text, dim: spec.tones[r * grid.cols] === TONE.dim });
  }
  return { rows, glow: spec.glow };
}

/** One 12 fps counter shared by every preview row. */
function useTick(running: boolean): number {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setK((n) => n + 1), 1000 / 12);
    return () => clearInterval(id);
  }, [running]);
  return k;
}

export function GifChooser(props: {
  value: AnimationId;
  onChange(id: AnimationId): void;
  availability(id: AnimationId): Availability;
  preview: CellBuffer | null;
  variants: readonly CellBuffer[] | null;
  running: boolean;
}): JSX.Element {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const k = useTick(props.running && !reduced);
  const refs = useRef(new Map<AnimationId, HTMLButtonElement>());
  const usable = ANIMATION_IDS.filter((id) => props.availability(id).ok);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const at = usable.indexOf(props.value);
    const step = STEP[e.key];
    const to =
      e.key === "Home" ? 0 : e.key === "End" ? usable.length - 1 : step === undefined ? null : at + step;
    if (to === null) return;
    e.preventDefault();
    const id = usable[(to + usable.length) % usable.length];
    if (id === undefined) return;
    props.onChange(id);
    refs.current.get(id)?.focus();
  }

  return (
    <div role="radiogroup" aria-label={strings.gif.animation} onKeyDown={onKeyDown} className="flex flex-col gap-1">
      {ANIMATION_IDS.map((id) => {
        const av = props.availability(id);
        const copy = strings.gif.animations[id];
        const checked = id === props.value;
        const tick = reduced ? Math.floor(ANIMATIONS[id].frames / 2) : k;
        const pv = props.preview === null ? null : previewRows(props.preview, props.variants, id, tick);
        return (
          // biome-ignore lint/a11y/useSemanticElements: styled segmented buttons; roving focus + aria-checked give native radio semantics
          <button
            key={id}
            ref={(el) => {
              if (el === null) refs.current.delete(id);
              else refs.current.set(id, el);
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={av.ok ? undefined : true}
            aria-describedby={`gif-desc-${id}`}
            tabIndex={checked ? 0 : -1}
            className={ROW}
            onClick={() => {
              if (av.ok) props.onChange(id);
            }}
          >
            {pv !== null && (
              <pre
                aria-hidden="true"
                className="m-0 shrink-0 font-mono text-[6px] leading-[1.2] text-text"
                style={
                  pv.glow > 0
                    ? { color: `color-mix(in srgb, var(--accent) ${(pv.glow * 100) / (GLOW_STEPS - 1)}%, var(--text-3))` }
                    : undefined
                }
              >
                {pv.rows.map((r, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional and fixed per grid
                  <span key={i} className={r.dim ? "text-text-3" : undefined}>
                    {r.text}
                    {"\n"}
                  </span>
                ))}
              </pre>
            )}
            <span className="flex min-w-0 flex-col">
              <span data-name className="text-label">
                {copy.name}
              </span>
              <span id={`gif-desc-${id}`} className="text-caption text-text-2">
                {av.ok ? copy.body : strings.gif.reasons[av.reason]}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 5: Implement the dialog** — `apps/web/src/components/GifDialog.tsx`:

```tsx
import type { CellBuffer } from "@asciilab/engine";
import * as Dialog from "@radix-ui/react-dialog";
import { type JSX, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { getFrame, hasFrame } from "../app/controller.ts";
import { downloadBlob } from "../export/download.ts";
import { ANIMATION_IDS, type AnimationId, availability } from "../export/gif/animations.ts";
import { exportGif } from "../export/gif/client.ts";
import { buildGifJob, gifFileName, sampleCells } from "../export/gif/job.ts";
import { renderVariants } from "../export/gif/variants.ts";
import { activeCells, activeColorMode, appStore, effectiveOptions, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { GifChooser } from "./GifChooser.tsx";
import { Button } from "./ui/Button.tsx";
import { Segmented, type SegmentedOption } from "./ui/Segmented.tsx";
import { Sheet } from "./ui/Sheet.tsx";

const PREVIEW_COLS = 24;
type Scale = "1" | "2";
const SCALES: readonly SegmentedOption<Scale>[] = [
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
];

/** Seams replaced in tests (happy-dom has no worker, canvas or engine). */
export const gifDialogDeps: {
  hasSource(): boolean;
  renderVariants: typeof renderVariants;
  buildJob: typeof buildGifJob;
  exportGif: typeof exportGif;
} = {
  hasSource: () => appStore.getState().tab !== "text" && hasFrame(),
  renderVariants,
  buildJob: buildGifJob,
  exportGif,
};

export function GifDialog(props: {
  open: boolean;
  compact: boolean;
  onOpenChange(open: boolean): void;
  returnFocus: RefObject<HTMLButtonElement | null>;
}): JSX.Element {
  const cells = useAppStore(activeCells);
  const colour = useAppStore((s) => activeColorMode(s) !== "none");
  const [hasSource] = useState(gifDialogDeps.hasSource);
  const avail = (id: AnimationId) => availability(id, { colour, hasSource });
  const [animation, setAnimation] = useState<AnimationId>(
    () => ANIMATION_IDS.find((id) => avail(id).ok) ?? "develop",
  );
  const [scale, setScale] = useState<Scale>("1");
  const [pct, setPct] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [previewVariants, setPreviewVariants] = useState<CellBuffer[] | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const preview = useMemo(() => (cells === null ? null : sampleCells(cells, PREVIEW_COLS)), [cells]);

  // Shimmer's preview needs real seed renders; the still (variant 0) shows until they land.
  useEffect(() => {
    const frame = getFrame();
    if (!hasSource || frame === null || preview === null) return;
    let live = true;
    gifDialogDeps
      .renderVariants(frame, effectiveOptions(appStore.getState()), preview.cols)
      .then((v) => {
        if (live) setPreviewVariants(v);
      })
      .catch(() => undefined); // preview only: the still stays
    return () => {
      live = false;
    };
  }, [hasSource, preview]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function run(): Promise<void> {
    const ac = new AbortController();
    abortRef.current = ac;
    setPct(0);
    setStatus(strings.gif.making);
    try {
      const s = appStore.getState();
      const frame = getFrame();
      const opts = effectiveOptions(s);
      const variants =
        animation === "shimmer" && frame !== null
          ? await gifDialogDeps.renderVariants(frame, opts, opts.cols)
          : null;
      ac.signal.throwIfAborted();
      const job = gifDialogDeps.buildJob(s, { animation, scale: scale === "2" ? 2 : 1, variants });
      if (job === null) throw new Error("nothing to export");
      const blob = await gifDialogDeps.exportGif(job, {
        signal: ac.signal,
        onProgress: (p) => setPct(Math.round((p.done / p.total) * 100)),
      });
      downloadBlob(blob, gifFileName(animation));
      setStatus(strings.gif.done);
      props.onOpenChange(false);
    } catch (err) {
      setStatus(ac.signal.aborted ? strings.gif.cancelled : strings.gif.failed);
      if (!ac.signal.aborted && import.meta.env.DEV) console.error(err);
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
      setPct(null);
    }
  }

  const busy = pct !== null;
  const body = (
    <div className="flex flex-col gap-4">
      <div inert={busy} className="flex flex-col gap-4">
        <GifChooser
          value={animation}
          onChange={setAnimation}
          availability={avail}
          preview={preview}
          variants={previewVariants}
          running={props.open && !busy}
        />
        <Segmented label={strings.gif.size} value={scale} options={SCALES} onChange={(v: Scale) => setScale(v)} />
      </div>
      {busy && (
        <div
          role="progressbar"
          aria-label={strings.gif.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-2 overflow-hidden rounded-full bg-line"
        >
          <div
            className="h-full origin-left bg-accent transition-transform duration-120 ease-out"
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        </div>
      )}
      <p aria-live="polite" className="m-0 min-h-5 text-caption text-text-2">
        {status}
      </p>
      <div className="flex justify-end gap-2">
        <Button onClick={() => (busy ? abortRef.current?.abort() : props.onOpenChange(false))}>
          {strings.gif.cancel}
        </Button>
        {!busy && (
          <Button variant="primary" onClick={() => void run()}>
            {strings.gif.export}
          </Button>
        )}
      </div>
    </div>
  );
  const restoreFocus = (e: Event): void => {
    e.preventDefault();
    props.returnFocus.current?.focus();
  };

  if (props.compact) {
    return (
      <Sheet open={props.open} onOpenChange={props.onOpenChange} title={strings.gif.title} snapPoints={null} onCloseAutoFocus={restoreFocus}>
        <div className="px-3 pb-3">{body}</div>
      </Sheet>
    );
  }
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-fade fixed inset-0 z-40 bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={restoreFocus}
          className="anim-pop fixed top-1/2 left-1/2 z-50 flex w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-20 border border-line bg-surface p-5 text-text shadow-popover"
        >
          <Dialog.Title className="text-h3">{strings.gif.title}</Dialog.Title>
          {body}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
```

- [ ] **Step 6: Wire the menu** — in `apps/web/src/components/DownloadMenu.tsx` (re-read first):

```ts
// line 30–31
export type Format = "txt" | "ansi" | "html" | "svg" | "png" | "gif";
export const FORMATS: readonly Format[] = ["txt", "ansi", "html", "svg", "png", "gif"];
```

```ts
// next to the lazy Sheet (line 39)
const GifDialog = lazy(() => import("./GifDialog.tsx").then((m) => ({ default: m.GifDialog })));
```

```ts
// download(): the GIF never goes through it
async function download(
  format: Exclude<Format, "gif">,
  png: { scale: PngScale; transparent: boolean },
): Promise<void> {
```

```ts
// in DownloadMenu(), after `const [transparent, setTransparent] = useState(false);`
  const [gifOpen, setGifOpen] = useState(false);
```

```ts
// pick(): .gif opens the chooser instead of downloading
  function pick(format: Format): void {
    close();
    if (format === "gif") {
      setGifOpen(true);
      return;
    }
    download(format, { scale, transparent }).catch((err: unknown) => {
      if (import.meta.env.DEV) console.error(err);
    });
  }
```

```tsx
{/* after the `{compact && (…Sheet…)}` block, before the closing </div> */}
      {gifOpen && (
        <Suspense fallback={null}>
          <GifDialog open={gifOpen} compact={compact} onOpenChange={setGifOpen} returnFocus={triggerRef} />
        </Suspense>
      )}
```

- [ ] **Step 7: Run to verify** — `pnpm -C apps/web exec vitest run test/components/gifDialog.test.tsx test/pages/home`
  Expected: PASS (4 + home tests). Then the green check (ground rule 3).
- [ ] **Step 8: Commit**

```bash
git add apps/web/src/strings.ts apps/web/src/components/DownloadMenu.tsx apps/web/src/components/GifChooser.tsx apps/web/src/components/GifDialog.tsx apps/web/test/components/gifDialog.test.tsx apps/web/test/pages/home/Home.test.tsx
git commit -m "feat(web): animated GIF export with five predefined animations"
```

## Task 7: End-to-end (`e2e/gif.spec.ts`)

**Files:** Create `apps/web/e2e/helpers.gif.ts`, `apps/web/e2e/gif.spec.ts`.

- [ ] **Step 1: Helper** — `apps/web/e2e/helpers.gif.ts`:

```ts
import { expect, type Locator, type Page } from "@playwright/test";
import { type DecodedGif, decodeGif } from "../test/export/gif/decodeGif.ts";
import { downloadBytes } from "./helpers.export.ts";
import { uploadFixture, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

export async function loadSample(page: Page, query: string): Promise<void> {
  await gotoAndSettle(page, `/convert${query}`);
  const seq = await waitForRender(page);
  await uploadFixture(page, "sample.png");
  await waitForRender(page, seq);
  await expect(page.getByText("sample.png")).toBeVisible();
}

export async function openGif(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Download" }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: ".gif", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Animated GIF" });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function gifDownload(
  page: Page,
  animation: string,
  scale: "1×" | "2×" = "1×",
): Promise<{ name: string; size: number; gif: DecodedGif; magic: string }> {
  const dialog = await openGif(page);
  await dialog.getByRole("radio", { name: animation }).click();
  await dialog.getByRole("radio", { name: scale, exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 20_000 }),
    dialog.getByRole("button", { name: "Export GIF" }).click(),
  ]);
  const bytes = await downloadBytes(download);
  return {
    name: download.suggestedFilename(),
    size: bytes.length,
    gif: decodeGif(new Uint8Array(bytes)),
    magic: bytes.subarray(0, 6).toString("latin1"),
  };
}
```

- [ ] **Step 2: Spec** — `apps/web/e2e/gif.spec.ts`:

```ts
import { expect, test } from "@playwright/test";
import { gifDownload, loadSample, openGif } from "./helpers.gif.ts";
import { waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const BUDGET = 2 * 1024 * 1024;
const NAMES = ["Develop", "Shimmer", "Scanline", "Typewriter", "Glow"];

test("mono render: all five animations are selectable", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48");
  const dialog = await openGif(page);
  for (const name of NAMES) {
    const radio = dialog.getByRole("radio", { name });
    await radio.click();
    await expect(radio).toHaveAttribute("aria-checked", "true");
  }
});

for (const animation of ["Develop", "Scanline", "Glow"]) {
  test(`${animation} downloads a looping GIF89a under budget`, async ({ page }) => {
    await loadSample(page, "?a=0.5&c=48");
    const out = await gifDownload(page, animation);
    expect(out.name).toBe(`asciilab-${animation.toLowerCase()}.gif`);
    expect(out.magic).toBe("GIF89a");
    expect(out.size).toBeLessThan(BUDGET);
    expect(out.gif.loops).toBe(true);
    expect(out.gif.frames.length).toBeGreaterThanOrEqual(2);
  });
}

test("Shimmer at 120 columns, 2×: under 2 MB and at most 1600 px wide", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=120");
  const out = await gifDownload(page, "Shimmer", "2×");
  expect(out.size).toBeLessThan(BUDGET);
  expect(out.gif.width).toBeLessThanOrEqual(1600);
  expect(out.gif.frames.length).toBeGreaterThanOrEqual(4);
});

test("colour render: Glow is unavailable", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48&col=fg");
  const dialog = await openGif(page);
  await expect(dialog.getByRole("radio", { name: "Glow" })).toHaveAttribute("aria-disabled", "true");
  await expect(dialog.getByRole("radio", { name: "Develop" })).toHaveAttribute("aria-checked", "true");
});

test("/text: Shimmer needs a photo; Develop downloads the banner", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await waitForRender(page);
  const dialog = await openGif(page);
  await expect(dialog.getByRole("radio", { name: "Shimmer" })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  const out = await gifDownload(page, "Develop");
  expect(out.magic).toBe("GIF89a");
});

test("Cancel during encoding stops the export", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=200");
  let downloads = 0;
  page.on("download", () => {
    downloads++;
  });
  const dialog = await openGif(page);
  await dialog.getByRole("radio", { name: "Shimmer" }).click();
  await dialog.getByRole("radio", { name: "2×", exact: true }).click();
  await dialog.getByRole("button", { name: "Export GIF" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByText("Cancelled")).toBeVisible();
  await page.waitForTimeout(1500); // a finished encode would have downloaded by now
  expect(downloads).toBe(0);
});
```

- [ ] **Step 3: Run** — `pnpm -C apps/web test:e2e e2e/gif.spec.ts` (builds via the Playwright
  `webServer`). Expected: all pass on chromium and webkit. If WebKit's `OffscreenCanvas` 2D context
  is missing, `buildGifJob` returns null and the status shows "Could not make the GIF": the test
  then fails — that is a real bug; fall back to `document.createElement("canvas")` in `atlas.ts`.
- [ ] **Step 4: Commit**

```bash
git add apps/web/e2e/helpers.gif.ts apps/web/e2e/gif.spec.ts
git commit -m "test(web): e2e for GIF export"
```

## Task 8: Final gate

- [ ] **Step 1: Unit, types, lint**

```bash
pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web
```
Expected: all green.

- [ ] **Step 2: Build + bundle check** (GIF code must not reach the entry or converter chunks)

```bash
pnpm -C apps/web build
ls apps/web/dist/assets | grep -E '^(gif\.worker|GifDialog)-.*\.js$'
grep -l -E 'gif-desc-|GIF worker crashed' apps/web/dist/assets/index-*.js apps/web/dist/assets/ImageWorkspace-*.js
```
Expected: the `ls` prints one `gif.worker-*.js` and one `GifDialog-*.js`; the `grep -l` prints
nothing (exit 1).

- [ ] **Step 3: e2e** — `pnpm -C apps/web test:e2e e2e/gif.spec.ts e2e/export.spec.ts e2e/home.spec.ts e2e/a11y.spec.ts`
  Expected: all pass (export and home are unchanged apart from the extra `.gif` row/chip).
- [ ] **Step 4: Lighthouse** — `pnpm -C apps/web lighthouse`. Expected: the `lighthouserc.json`
  assertions pass with the same scores as before (nothing GIF-related loads on page load).
- [ ] **Step 5: Measure-LOC** — `for f in apps/web/src/export/gif/*.ts apps/web/src/components/Gif*.tsx; do printf '%s ' "$f"; awk '!/^[[:space:]]*$/ && !/^[[:space:]]*(\/\/|#|--)/' "$f" | wc -l; done`
  Expected: every new file ≤ 200 pure LOC.
- [ ] **Step 6: Commit** only if Steps 1–5 required fixes (`fix(web): …` with explicit paths).

## Self-review

### Spec coverage

| Spec § | Requirement | Task |
|---|---|---|
| 3.1 | `.gif` in `FORMATS`, opens the chooser; home chips follow | 6 (strings, `FORMATS`, `pick`, Home count) |
| 3.2 | Radix Dialog / Sheet, radiogroup, size 1×/2×, Export, progress, Cancel, live status | 6 (`GifDialog`, `GifChooser`) |
| 3.3 | ≤ 24-col previews, one shared 12 fps tick, reduced-motion still, Shimmer preview variants | 5 (`sampleCells`), 6 (`useTick`, `previewRows`, preview `renderVariants`) |
| 4 | Five animations: frames, timing, palettes, availability | 1 (`ANIMATIONS`, `availability`), 3 (`monoPalette`) |
| 4 | Shimmer forces noise 0.5, seeds seed…seed+3 | 5 (`shimmerOptions`, `renderVariants`) |
| 5.1–5.2 | Atlas on main thread, index planes in a worker, `rasterizePng` colour rules | 3 (`compose`, `colourTables`), 4 (worker), 5 (`buildAtlas`) |
| 5.3 | Dedicated `EngineClient`, sequential seed renders, disposed | 5 |
| 5.4 | Theme plate for transparent renders; delta frames with disposal 1 | 3 (`inksFor`), 2 (`gifFrame`, `deltaFrame`) |
| 6 | Hand-rolled encoder, no dependency, median cut | 2, 3 |
| 7 | ≤ 2 MB @120 cols, ≤ 1600 px, lazy chunks, Lighthouse unchanged | 1 (`planGif`), 7 (budget e2e), 8 (bundle + LH) |
| 8 | Copy | 6 Step 1 |
| 9 | Radiogroup a11y, progressbar, polite live region, focus return | 6 (component test), 7 (a11y spec run) |
| 10 | Unit / component / e2e / perf tests | 1–8 |
| 11 | Out of scope respected | — (no camera, no APNG/WebM, no photo frames) |

### Placeholder scan

No "TBD"/"TODO"/"similar to"; every code step carries full code. The only deliberate shortcut is the
`// ponytail:` `Map`-based LZW (ceiling and upgrade path stated).

### Type and name consistency

| Name | Defined | Used |
|---|---|---|
| `AnimationId`, `ANIMATIONS`, `ANIMATION_IDS`, `TONE`, `GLOW_STEPS`, `Grid`, `FrameSpec`, `availability`, `Availability` | Task 1 | 3, 4, 5, 6 |
| `GifPlan`, `planGif`, `GIF_DELAY_CS`, `GIF_MAX_SIDE` | Task 1 | 3, 4, 5 |
| `Rgb`, `Inks`, `inksFor`, `mix`, `DIM`, `monoPalette`, `medianCut`, `colourTables`, `ColourTables`, `TRANSPARENT_SLOT` | Task 2 (`Rgb` stub) / 3 | 2, 4, 6 tests |
| `GifFrame`, `lzw`, `gifHeader`, `gifFrame`, `deltaFrame`, `encodeGif`, `paletteBits`, `GIF_TRAILER` | Task 2 | 4 |
| `Atlas`, `ComposeJob`, `composeMono`, `composeColour` | Task 3 | 4, 5 |
| `GifJob`, `runGifJob`, `FromGifWorker`, `isGifJob`, `isFromGifWorker` | Task 4 | 4, 5, 6 |
| `exportGif`, `gifDeps`, `GifProgress` | Task 4 | 6 |
| `buildAtlas`, `renderVariants`, `shimmerOptions`, `variantDeps`, `buildGifJob`, `GifChoice`, `gifFileName`, `sampleCells` | Task 5 | 6 |
| `GifChooser`, `previewRows`, `GifDialog`, `gifDialogDeps` | Task 6 | 6 tests, `DownloadMenu` |
