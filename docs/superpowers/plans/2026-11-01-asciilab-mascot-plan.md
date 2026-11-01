# Glyph mascot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** `docs/superpowers/specs/2026-11-01-asciilab-mascot-design.md` (normative; this plan only
decomposes it and fixes the decisions the spec leaves open — see "Decisions" below).

**Goal:** Ship Glyph — precomputed engine-rendered ghost frames in the web app (hero, stages,
toast, 404), the typographic mark (CLI `--help`, README, footer) and the source bitmap in the
icons and OG image, with zero runtime engine cost.

**Architecture:** `apps/web/scripts/gen-mascot.ts` rasterizes the §2.2 ghost in pure TypeScript
(analytic shape + 4×4 supersampling, no canvas dependency), renders every mood through
`@asciilab/engine` with fixed seeds, and writes the committed `src/mascot/frames.ts`. A tiny
`<Mascot>` component plays those strings with `requestAnimationFrame`; `useMascotMood` maps store
status to a mood. The same script exports `glyphSvg()` so `gen-icons.ts` and `gen-og.ts` draw the
identical silhouette.

**Tech stack:** TypeScript 5.9 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`isolatedDeclarations` → explicit types on every export, `verbatimModuleSyntax`), React 19,
Zustand 5, Tailwind v4, Vitest 5 + happy-dom, Playwright + @axe-core/playwright, Biome 2,
Node ≥ 22.18 (type stripping, `import.meta.main`). **No new dependencies.**

---

## Ground rules for every task

1. **No new dependencies.** `@napi-rs/canvas` is a devDependency of `packages/engine` only, so the
   bitmap is drawn in plain TS (pnpm would not resolve canvas from `apps/web`).
2. Commit with explicit `git add <paths>`; never `git add -A`. If `.git/index.lock` exists,
   `sleep 3` and retry (max 5).
3. Green = `pnpm -C apps/web test`, `pnpm -C apps/web typecheck`, `pnpm biome check apps/web`
   (and the CLI equivalents in Task 7).
4. `apps/web/index.html` is untouched (its inline script hash is in the CSP).
5. `apps/web/src/strings.ts` is append-only. This plan adds **no** strings: every mascot `<pre>`
   is `aria-hidden="true"`, surrounding copy carries meaning (spec §7.3).
6. Never `vite build --outDir apps/web/dist` from scratch previews; only `pnpm build` writes it.
7. `prefers-reduced-motion: reduce` → static `idle` frame 0, always. One animated instance.
8. Do not edit prose to make a test pass; tests assert data and DOM, never sentences.

## Decisions (spec gaps settled here)

| # | Gap | Decision |
|---|---|---|
| D1 | Spec §7.1 says the bitmap lives inside `gen-mascot.ts`, §5 says icons/OG draw it too | `gen-mascot.ts` exports `glyphBitmap()`, `buildFrames()`, `glyphSvg()`; its write step runs only under `import.meta.main`, so `gen-icons.ts`/`gen-og.ts`/tests import it without side effects. No separate module. |
| D2 | Pure-TS raster vs `render.mjs` canvas output | Same geometry/gradient constants as `/tmp/mascot/C/render.mjs` (candidate 1: radial, `cy 0.52`, floor 0.18); output matches `out.json` visually, not byte-for-byte (antialiasing differs). Review by eye in Task 2. |
| D3 | Frame sequences (§4 timing "encoded by frame index") | `idle` 5 fps × 20 (18 breathe, 1 eyes-filled, 1 dim at gamma 0.6); `waiting` 5 fps × 30 (27 breathe, 3 glance +4 px right); `working` 10 fps × 3; `done` 5 fps × 4 (flash at gamma 1.6 + `^ ^`, 2 squint, idle frame 0 — non-looping, holds last); `error` 1 frame; `sleeping` 1 fps × 4 (gamma 0.6, `z` drift; engine gamma < 1 darkens). Duplicate strings are emitted once as `const fN` and referenced, keeping the §7.2 shape. |
| D4 | `done` loops? | Only `done` is non-looping (`ONCE` set in the component). |
| D5 | "Later instance shows a static frame" — which frame | Frame 0 of its own mood (reduced motion still forces `idle` frame 0). Ownership is claimed at mount, released at unmount; no hand-off. |
| D6 | Hero "beside the demo image" without a redesign | Optional `aside` slot on `Workspace` (App.tsx): mascot right of the h1/lede, `hidden lg:block`, 5 px glyphs. |
| D7 | Toast placement for a 40-col frame | **Revised (Task 5 review):** no toast ghost (a 3 px frame was a smudge over the art and never held the lock). Copy / link-copied success bumps runtime `celebrations`; `useMascotMood` returns `done` for 900 ms after a bump and the 64-col hero plays it — size 64 carries `idle` + `done` (≥ 1024 px; nothing below — accepted restraint). |
| D8 | Stage placements | `StageMascot` overlays the OutputPane scroller when the image stage has no cells (mood from store: working / error / waiting) or the `/text` banner text is empty (waiting → sleeping after 30 s); `TextWorkspaceSkeleton` shows `working`. |
| D9 | §8 "snapshot of FRAMES" | Snapshot a compact per-mood digest (`cols`, `fps`, `length`, `frames[0]`) — reviewable; full equality is the regenerate test. |
| D10 | `frames.ts` formatting | The generator runs the repo's Biome binary on the file it writes, so `pnpm lint` stays green and the regenerate test compares data (`toEqual`), not bytes. |
| D11 | Error slit "1 px high", squint stroke | **Resolved:** `SLIT_H = 1` was invisible at 40 cols (Task 2 review), so it is now `SLIT_H = 6` (≥ 1.3 cell rows at ~4.2 px/row; eye width kept; spec §4 amended). Squint stroke is 6 px and the glance 4 px (4 px / 2 px did not read at hero / 40 cols — visual QA). |

---

## File structure

| File | Action | Responsibility |
|---|---|---|
| `apps/web/scripts/gen-mascot.ts` | Create | Ghost bitmap (pure TS), mood frame lists, `frames.ts` emitter, `glyphSvg()`. |
| `apps/web/src/mascot/frames.ts` | Create (generated, committed) | `Mood`, `MascotSize`, `MoodFrames`, `FRAMES`, `GLYPH_MARK`. |
| `apps/web/src/mascot/Mascot.tsx` | Create | `<pre aria-hidden>` frame player: fps, loop/hold, pause, reduced motion, single owner. |
| `apps/web/src/mascot/useMascotMood.ts` | Create | `moodFor(status)`, `useMascotMood()`, `useDozed(ms)`, sleep delays. |
| `apps/web/src/mascot/StageMascot.tsx` | Create | 40-col stage overlay: working / error / waiting / sleeping. |
| `apps/web/src/index.css` | Modify (append) | `.mascot` / `.mascot-mark` colour, ligatures off, line-heights, contrast-more. |
| `apps/web/package.json` | Modify | `gen:mascot` script. |
| `apps/web/src/app/App.tsx` | Modify | Hero `aside` slot + skeleton `working` mascot. |
| `apps/web/src/components/OutputPane.tsx` | Modify | Mount `StageMascot`. |
| `apps/web/src/components/ExportBar.tsx` | Modify | `done` mascot above the success flash. |
| `apps/web/src/pages/NotFound.tsx` | Modify | 48-col `idle` → `sleeping` after 10 s. |
| `apps/web/src/app/Footer.tsx` | Modify | Typographic sign-off. |
| `apps/web/scripts/gen-icons.ts` | Modify | Write `public/favicon.svg` from `glyphSvg()`, then rasterize as today. |
| `apps/web/scripts/gen-og.ts` | Modify | 48-col amber render + ghost mark + wordmark. |
| `apps/web/public/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `og.png` | Regenerate | Brand assets. |
| `packages/cli/src/banner.ts` | Create | `GLYPH_BANNER`. |
| `packages/cli/src/cli.ts` | Modify | Print the banner above `USAGE` on `--help`. |
| `packages/cli/scripts/smoke.sh` | Modify | Assert the packed binary prints the banner. |
| `README.md` | Modify | Typographic header. |
| `apps/web/test/mascot/bitmap.test.ts` | Create | Bitmap shape, floor, eye poses, squash. |
| `apps/web/test/mascot/frames.test.ts` | Create | Regenerate-equals-committed, placements, gzip budget, digest snapshot, README mark. |
| `apps/web/test/mascot/Mascot.test.tsx` | Create | Player behaviour. |
| `apps/web/test/mascot/useMascotMood.test.tsx` | Create | Mood mapping + doze timer. |
| `apps/web/test/mascot/placements.test.tsx` | Create | Stage / 404 / toast wiring. |
| `packages/cli/test/cli.spec.ts` | Modify | `--help` contains `GLYPH_BANNER`; README carries it. |
| `apps/web/e2e/mascot.spec.ts` | Create | Hero visible + animating, static under reduced motion, 404 dozes. |
| `apps/web/e2e/a11y.spec.ts` | Modify | Axe on the 404 page in both themes. |

Visual baselines: `apps/web/e2e/__screenshots__/` is not committed (CI writes them on first Linux
run), so no baseline files change; the CI artifact will carry the new mascot.

---

## Task 1: Ghost bitmap in `gen-mascot.ts`

**Spec:** §2.1, §2.2, §4 (bitmap transforms). **Reference:** `/tmp/mascot/C/render.mjs`
(`ghostPath`, `frame`, candidate 1). If `/tmp/mascot/C/` is gone, the constants below are the port.

**Files:**
- Create: `apps/web/scripts/gen-mascot.ts`
- Test: `apps/web/test/mascot/bitmap.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/test/mascot/bitmap.test.ts
import { describe, expect, test } from "vitest";
import { BASE_POSE, glyphBitmap, H, W } from "../../scripts/gen-mascot.ts";

const alpha = (f: { data: Uint8ClampedArray }, x: number, y: number): number =>
  f.data[(y * W + x) * 4 + 3]!;
const luma = (f: { data: Uint8ClampedArray }, x: number, y: number): number =>
  f.data[(y * W + x) * 4]!;
const firstOpaqueRow = (f: { data: Uint8ClampedArray }, x: number): number => {
  for (let y = 0; y < H; y++) if (alpha(f, x, y) > 0) return y;
  return -1;
};

describe("glyphBitmap", () => {
  const base = glyphBitmap();

  test("is a 128×168 RGBA frame", () => {
    expect([base.width, base.height, base.data.length]).toEqual([128, 168, 128 * 168 * 4]);
  });

  test("outside the silhouette is transparent, the belly opaque and bright", () => {
    expect(alpha(base, 0, 0)).toBe(0);
    expect(alpha(base, 127, 167)).toBe(0);
    expect(alpha(base, 64, 100)).toBe(255);
    expect(luma(base, 64, 88)).toBeGreaterThan(240);
  });

  test("the rim never drops below the 0.18 luminance floor", () => {
    let min = 255;
    for (let i = 0; i < base.data.length; i += 4) {
      if (base.data[i + 3]! > 0) min = Math.min(min, base.data[i]!);
    }
    expect(min).toBeGreaterThanOrEqual(Math.round(255 * 0.18) - 1);
  });

  test("open eyes are punched holes; closed eyes are filled", () => {
    expect(alpha(base, 47, 58)).toBe(0);
    expect(alpha(base, 81, 58)).toBe(0);
    expect(alpha(glyphBitmap({ ...BASE_POSE, eyes: "closed" }), 47, 58)).toBe(255);
  });

  test("a glance shifts the eye holes 2 px right", () => {
    const glance = glyphBitmap({ ...BASE_POSE, eyeShift: 2 });
    expect(alpha(base, 52, 58)).toBe(255);
    expect(alpha(glance, 52, 58)).toBe(0);
  });

  test("squint eyes punch a chevron apex; slit eyes are 1 px high", () => {
    expect(alpha(glyphBitmap({ ...BASE_POSE, eyes: "squint" }), 47, 52)).toBeLessThan(64);
    const slit = glyphBitmap({ ...BASE_POSE, eyes: "slit" });
    expect(alpha(slit, 47, 58)).toBeLessThan(200);
    expect(alpha(slit, 47, 52)).toBe(255);
  });

  test("squash 0.9 deflates the body toward the bottom edge", () => {
    expect(firstOpaqueRow(base, 64)).toBe(8);
    expect(firstOpaqueRow(glyphBitmap({ ...BASE_POSE, squash: 0.9 }), 64)).toBeGreaterThanOrEqual(23);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/mascot/bitmap.test.ts`
Expected: FAIL — `Failed to load url ../../scripts/gen-mascot.ts` (file does not exist).

- [ ] **Step 3: Write the bitmap half of `gen-mascot.ts`**

```ts
// apps/web/scripts/gen-mascot.ts
// Glyph mascot frames — spec docs/superpowers/specs/2026-11-01-asciilab-mascot-design.md.
// Port of /tmp/mascot/C/render.mjs, rasterized in plain TS (no canvas dependency in apps/web).
// Run: pnpm -C apps/web gen:mascot   (needs the engine built: pnpm -C packages/engine build)
import type { Frame } from "@asciilab/engine";

export const W = 128;
export const H = 168;
const L = 14;
const R = W - 14;
const TOP = 8;
const HEM = H - 28;
const RAD = (R - L) / 2;
const DOME_Y = TOP + RAD;
const SCALLOP = (R - L) / 3;
const EYE_X: readonly number[] = [W / 2 - 17, W / 2 + 17];
const EYE_Y = 58;
const EYE_RX = 4.5;
const EYE_RY = 12;
/** Radial glow centred on the belly (candidate 1: cy 0.52), rim floor 0.18. */
const GLOW_CY = H * 0.52;
const GLOW_R0 = 2;
const GLOW_R1 = 84;
const FLOOR = Math.round(255 * 0.18);
/** 4×4 subsamples per pixel stand in for canvas antialiasing. */
const SS = 4;
const SLIT_H = 1;
const SQUINT_W = 4;

export type Eyes = "open" | "closed" | "squint" | "slit";
export interface Pose {
  readonly eyes: Eyes;
  /** Horizontal eye offset in px (glance). */
  readonly eyeShift: number;
  /** Vertical scale about the bottom edge (error deflates to 0.9). */
  readonly squash: number;
}
export const BASE_POSE: Pose = Object.freeze({ eyes: "open", eyeShift: 0, squash: 1 });

const quad = (t: number, a: number, b: number, c: number): number =>
  (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;

/** Hem edge at x: 3 scallops of two quadratics each; their control x sits mid-span, so x is linear in t. */
function hemY(x: number): number {
  const half = SCALLOP / 2;
  const s = (R - x) % SCALLOP;
  return s < half
    ? quad(s / half, HEM, HEM + 30, HEM + 8)
    : quad((s - half) / half, HEM + 8, HEM - 12, HEM);
}

function inGhost(x: number, y: number): boolean {
  if (x < L || x > R || y < TOP) return false;
  if (y < DOME_Y) return (x - W / 2) ** 2 + (y - DOME_Y) ** 2 <= RAD * RAD;
  return y <= hemY(x);
}

/** Distance from (px, py) to the segment a→b. */
function segDist(px: number, py: number, a: readonly [number, number], b: readonly [number, number]): number {
  const [ax, ay] = a;
  const [bx, by] = b;
  const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
}

function inEye(x: number, y: number, pose: Pose): boolean {
  return EYE_X.some((x0) => {
    const cx = x0 + pose.eyeShift;
    switch (pose.eyes) {
      case "open":
        return ((x - cx) / EYE_RX) ** 2 + ((y - EYE_Y) / EYE_RY) ** 2 <= 1;
      case "closed":
        return false;
      case "squint": {
        const apex: [number, number] = [cx, EYE_Y - 6];
        return (
          segDist(x, y, [cx - 5, EYE_Y + 4], apex) <= SQUINT_W / 2 ||
          segDist(x, y, apex, [cx + 5, EYE_Y + 4]) <= SQUINT_W / 2
        );
      }
      case "slit":
        return Math.abs(x - cx) <= EYE_RX && Math.abs(y - EYE_Y) <= SLIT_H / 2;
      default: {
        const unreachable: never = pose.eyes;
        return unreachable;
      }
    }
  });
}

/** Canvas radial gradient: stops 0 → 255, 0.35 → 225, 1 → floor. */
function glow(x: number, y: number): number {
  const d = Math.hypot(x - W / 2, y - GLOW_CY);
  const t = Math.min(1, Math.max(0, (d - GLOW_R0) / (GLOW_R1 - GLOW_R0)));
  return t < 0.35 ? 255 - 30 * (t / 0.35) : 225 + (FLOOR - 225) * ((t - 0.35) / 0.65);
}

/** The §2.2 source bitmap for one pose. Eyes and the outside are alpha 0. */
export function glyphBitmap(pose: Pose = BASE_POSE): Frame {
  const data = new Uint8ClampedArray(W * H * 4);
  // Squash maps a pixel back into the unsquashed shape, anchored at the bottom edge.
  const unsquash = (y: number): number => H - (H - y) / pose.squash;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let covered = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = unsquash(y + (sy + 0.5) / SS);
          if (inGhost(px, py) && !inEye(px, py, pose)) covered++;
        }
      }
      const i = (y * W + x) * 4;
      data.fill(glow(x + 0.5, unsquash(y + 0.5)), i, i + 3);
      data[i + 3] = (covered / (SS * SS)) * 255;
    }
  }
  return { width: W, height: H, data };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm -C apps/web exec vitest run test/mascot/bitmap.test.ts`
Expected: PASS — `7 passed`.

- [ ] **Step 5: Lint, typecheck, commit**

```bash
pnpm biome check --write apps/web/scripts/gen-mascot.ts apps/web/test/mascot/bitmap.test.ts
pnpm -C apps/web typecheck
git add apps/web/scripts/gen-mascot.ts apps/web/test/mascot/bitmap.test.ts
git commit -m "feat(web): Glyph source bitmap generator"
```
Expected: Biome reports no errors (it may reflow long lines); `tsc` exits 0.

---

## Task 2: Mood frames → committed `src/mascot/frames.ts`

**Spec:** §2.3, §2.4, §3 (sizes 40/48/64), §4, §7.2, §7.5, §8 (unit), §9. **Decisions:** D3, D9, D10.

**Files:**
- Modify: `apps/web/scripts/gen-mascot.ts` (append builder + emitter)
- Modify: `apps/web/package.json` (scripts)
- Create (generated): `apps/web/src/mascot/frames.ts`
- Test: `apps/web/test/mascot/frames.test.ts` (+ its `__snapshots__/frames.test.ts.snap`)

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/test/mascot/frames.test.ts
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { RAMPS } from "@asciilab/engine";
import { expect, test } from "vitest";
import { buildFrames, GLYPH_MARK as SCRIPT_MARK } from "../../scripts/gen-mascot.ts";
import { FRAMES, GLYPH_MARK, type MascotSize } from "../../src/mascot/frames.ts";

const SIZES: readonly MascotSize[] = [40, 48, 64];
const ALLOWED = new Set(`${RAMPS.standard} z\n`);

test("the committed frames equal a fresh generation", () => {
  expect(buildFrames()).toEqual(FRAMES);
  expect(GLYPH_MARK).toBe(SCRIPT_MARK);
});

test("only the §5 placements are generated", () => {
  const moods = (s: MascotSize): string[] => Object.keys(FRAMES[s]).sort();
  expect(moods(40)).toEqual(["done", "error", "idle", "sleeping", "waiting", "working"]);
  expect(moods(48)).toEqual(["idle", "sleeping"]);
  expect(moods(64)).toEqual(["done", "idle"]);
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
  for (const f of FRAMES[48].sleeping!.frames) expect(f.match(/z/g)).toHaveLength(2);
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/mascot/frames.test.ts`
Expected: FAIL — `Failed to load url ../../src/mascot/frames.ts` (and `buildFrames` is not exported yet).

- [ ] **Step 3: Extend the imports at the top of `gen-mascot.ts`**

Replace `import type { Frame } from "@asciilab/engine";` with:

```ts
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { type Frame, RAMPS, type RenderOptions, render, toText } from "@asciilab/engine";
```

- [ ] **Step 4: Append the mood builder to `gen-mascot.ts`**

```ts
// ---- Moods (§4): engine option changes + bitmap poses, fixed seeds ------------------------------

export type Mood = "idle" | "waiting" | "working" | "done" | "error" | "sleeping";
export type MascotSize = 40 | 48 | 64;
export interface MoodFrames {
  cols: number;
  fps: number;
  frames: string[];
}
export type FrameSet = Record<MascotSize, Partial<Record<Mood, MoodFrames>>>;

/** §2.3 base options; everything else is the engine default. Never `background: "light"`/`invert`. */
const BASE: Partial<RenderOptions> = Object.freeze({
  mode: "tone",
  ramp: RAMPS.standard,
  dither: "noise",
  ditherStrength: 0.7,
  gamma: 0.9,
  background: "transparent",
});
const SEEDS: readonly number[] = [1, 2, 3];
const seed = (i: number): number => SEEDS[i % SEEDS.length]!;

interface Shot {
  readonly seed: number;
  readonly pose?: Partial<Pose>;
  readonly opts?: Partial<RenderOptions>;
}
interface MoodPlan {
  readonly fps: number;
  readonly shots: readonly Shot[];
  /** Overlay the drifting `z` glyphs (sleeping). */
  readonly zzz?: true;
}

const seq = (n: number, f: (i: number) => Shot): Shot[] => Array.from({ length: n }, (_, i) => f(i));
const SQUINT: Partial<Pose> = { eyes: "squint" };

/** 4 s at 5 fps: breathe, then eyes fill (blink), then one dim frame (cursor-blink). */
function idleShot(i: number): Shot {
  if (i === 18) return { seed: 1, pose: { eyes: "closed" } };
  if (i === 19) return { seed: 1, opts: { gamma: 1.3 } };
  return { seed: seed(i) };
}

const PLANS: Readonly<Record<Mood, MoodPlan>> = {
  idle: { fps: 5, shots: seq(20, idleShot) },
  // 6 s at 5 fps; the last 3 frames glance 2 px toward the drop zone / text field.
  waiting: { fps: 5, shots: seq(30, (i) => (i >= 27 ? { seed: seed(i), pose: { eyeShift: 2 } } : { seed: seed(i) })) },
  working: { fps: 10, shots: seq(3, (i) => ({ seed: seed(i), opts: { ditherStrength: 1 } })) },
  // Flash at gamma 0.6, hold the squint 400 ms, land on idle frame 0 (non-looping).
  done: {
    fps: 5,
    shots: [{ seed: 1, pose: SQUINT, opts: { gamma: 0.6 } }, { seed: 2, pose: SQUINT }, { seed: 3, pose: SQUINT }, { seed: 1 }],
  },
  error: { fps: 1, shots: [{ seed: 1, pose: { eyes: "slit", squash: 0.9 }, opts: { contrast: -0.4 } }] },
  sleeping: { fps: 1, shots: seq(4, () => ({ seed: 1, pose: { eyes: "closed" }, opts: { gamma: 1.3 } })), zzz: true },
};

/** §5: only the pairs a placement uses are generated (§7.2 budget). */
const PLACED: Readonly<Record<MascotSize, readonly Mood[]>> = {
  40: ["idle", "waiting", "working", "done", "error", "sleeping"],
  48: ["idle", "sleeping"],
  64: ["idle", "done"],
};
const SIZES: readonly MascotSize[] = [40, 48, 64];

/** One engine render as `rows` lines, each padded to exactly `cols`. */
function shoot(cols: number, shot: Shot): string {
  const frame = glyphBitmap({ ...BASE_POSE, ...shot.pose });
  const cells = render(frame, { ...BASE, ...shot.opts, cols, seed: shot.seed });
  return toText(cells)
    .split("\n")
    .map((row) => row.padEnd(cols))
    .join("\n");
}

/** Two `z`s on a 4-step up-right diagonal, half a cycle apart, right of the dome. */
function withZ(frame: string, cols: number, step: number): string {
  const rows = frame.split("\n");
  for (const k of [step % 4, (step + 2) % 4]) {
    const r = 4 - k;
    const c = cols - 5 + k;
    const row = rows[r];
    if (row !== undefined) rows[r] = `${row.slice(0, c)}z${row.slice(c + 1)}`;
  }
  return rows.join("\n");
}

function moodFrames(cols: MascotSize, mood: Mood): MoodFrames {
  const plan = PLANS[mood];
  const frames = plan.shots.map((shot, i) => {
    const text = shoot(cols, shot);
    return plan.zzz === true ? withZ(text, cols, i) : text;
  });
  return { cols, fps: plan.fps, frames };
}

export function buildFrames(): FrameSet {
  const forSize = (cols: MascotSize): Partial<Record<Mood, MoodFrames>> => {
    const set: Partial<Record<Mood, MoodFrames>> = {};
    for (const mood of PLACED[cols]) set[mood] = moodFrames(cols, mood);
    return set;
  };
  return { 40: forSize(40), 48: forSize(48), 64: forSize(64) };
}
```

- [ ] **Step 5: Append the typographic mark, the emitter and the guarded write step**

```ts
// ---- Typographic mark (§2.4), emitter, CLI entry -------------------------------------------------

/** Hand-set 5-line mark, verbatim. Also in packages/cli/src/banner.ts and README.md (tests). */
export const GLYPH_MARK: string = [
  '   .-"""-.',
  "  /  o o  \\",
  " |   .:.   |",
  " |  :%@%:  |",
  "  \\/\\/^\\/\\/",
].join("\n");

const HEADER = `// GENERATED by scripts/gen-mascot.ts — do not edit
// Regenerate: pnpm -C apps/web gen:mascot, review this diff, then pnpm -C apps/web test -u

export type Mood = "idle" | "waiting" | "working" | "done" | "error" | "sleeping";
export type MascotSize = 40 | 48 | 64;

export interface MoodFrames {
  cols: number;
  fps: number;
  frames: string[]; // each frame is newline-joined rows
}
`;

/** frames.ts source: each distinct frame string once (`const fN`), referenced by the lists. */
export function emitFramesModule(set: FrameSet): string {
  const ids = new Map<string, string>();
  const ref = (s: string): string => {
    const known = ids.get(s);
    if (known !== undefined) return known;
    const id = `f${ids.size}`;
    ids.set(s, id);
    return id;
  };
  const sizes = SIZES.map((size) => {
    const moods = PLACED[size].map((mood) => {
      const m = set[size][mood]!;
      return `    ${mood}: { cols: ${m.cols}, fps: ${m.fps}, frames: [${m.frames.map(ref).join(", ")}] },`;
    });
    return `  ${size}: {\n${moods.join("\n")}\n  },`;
  });
  const consts = [...ids].map(([text, id]) => `const ${id} = ${JSON.stringify(text)};`);
  return [
    HEADER,
    consts.join("\n"),
    "",
    `export const GLYPH_MARK: string = ${JSON.stringify(GLYPH_MARK)};`,
    "",
    "export const FRAMES: Record<MascotSize, Partial<Record<Mood, MoodFrames>>> = {",
    ...sizes,
    "};",
    "",
  ].join("\n");
}

if (import.meta.main) {
  const out = fileURLToPath(new URL("../src/mascot/frames.ts", import.meta.url));
  const biome = fileURLToPath(new URL("../../../node_modules/.bin/biome", import.meta.url));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, emitFramesModule(buildFrames()));
  execFileSync(biome, ["format", "--write", out], { stdio: "inherit" });
  console.log("wrote src/mascot/frames.ts");
}
```

If `tsc` reports `Property 'main' does not exist on type 'ImportMeta'`, replace the condition with
`process.argv[1] === fileURLToPath(import.meta.url)` (same semantics: true only when run directly).

- [ ] **Step 6: Add the package script**

In `apps/web/package.json` `scripts`, after `"gen:og": "node scripts/gen-og.ts",` add:

```json
    "gen:mascot": "node scripts/gen-mascot.ts",
```

- [ ] **Step 7: Generate and review by eye**

```bash
pnpm -C packages/engine build
pnpm -C apps/web gen:mascot
node --input-type=module -e '
import { FRAMES } from "./apps/web/src/mascot/frames.ts";
for (const [size, set] of Object.entries(FRAMES))
  for (const [mood, m] of Object.entries(set))
    console.log(`--- ${size} ${mood} · ${m.frames.length} @ ${m.fps} fps\n${m.frames[0]}`);'
```
Expected: `wrote src/mascot/frames.ts`, then 9 ghosts. Check against `/tmp/mascot/C/SUMMARY.md`
candidate 1 / `out.json` `breath48`: dome, three scallops, two eye holes in mid-tone, `@` core on
the belly. `error` is visibly shorter with a flat eye line; `done` frame 0 is denser with `^`-like
eye cuts; `sleeping` has two `z`s top-right outside the dome. If the slit or squint does not read,
stop and report a `SPEC NOTE` (D11).

- [ ] **Step 8: Run tests to verify they pass**

Run: `pnpm -C apps/web exec vitest run test/mascot/`
Expected: PASS — `bitmap.test.ts` 7, `frames.test.ts` 6; `1 snapshot written`. Open
`apps/web/test/mascot/__snapshots__/frames.test.ts.snap` and confirm each `first` is a ghost.

- [ ] **Step 9: Lint, typecheck, verify the generator is idempotent, commit**

```bash
pnpm biome check apps/web/scripts/gen-mascot.ts apps/web/src/mascot apps/web/test/mascot
pnpm -C apps/web typecheck
before=$(shasum apps/web/src/mascot/frames.ts) && pnpm -C apps/web gen:mascot && [ "$before" = "$(shasum apps/web/src/mascot/frames.ts)" ] && echo stable
git add apps/web/scripts/gen-mascot.ts apps/web/package.json apps/web/src/mascot/frames.ts \
  apps/web/test/mascot/frames.test.ts apps/web/test/mascot/__snapshots__/frames.test.ts.snap
git commit -m "feat(web): generate Glyph mood frames"
```
Expected: Biome clean, `tsc` exits 0, `stable` printed (regeneration is byte-identical).

---

## Task 3: `<Mascot>` component + styles

**Spec:** §4 rules, §6, §7.3, §9. **Decisions:** D4, D5.

**Files:**
- Create: `apps/web/src/mascot/Mascot.tsx`
- Modify: `apps/web/src/index.css` (append the `.mascot` / `.mascot-mark` block)
- Test: `apps/web/test/mascot/Mascot.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/web/test/mascot/Mascot.test.tsx
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FRAMES } from "../../src/mascot/frames.ts";
import { Mascot } from "../../src/mascot/Mascot.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const realMatchMedia = window.matchMedia;
let host: HTMLDivElement;
let root: Root;

function stubMotion(reduce: boolean): void {
  window.matchMedia = (q: string) =>
    ({
      matches: reduce && q.includes("reduce"),
      media: q,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
}
const mount = (ui: ReactNode): void => act(() => root.render(ui));
const pre = (i = 0): HTMLPreElement => host.querySelectorAll("pre")[i]!;
const advance = (ms: number): void => act(() => vi.advanceTimersByTime(ms));
const idle40 = FRAMES[40].idle!.frames;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["requestAnimationFrame", "cancelAnimationFrame", "setTimeout", "clearTimeout", "performance"],
  });
  vi.stubGlobal("IntersectionObserver", undefined);
  stubMotion(false);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.matchMedia = realMatchMedia;
  Reflect.deleteProperty(document, "visibilityState");
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("renders a decorative pre with frame 0 of the mood", () => {
  mount(<Mascot mood="working" size={40} />);
  expect(pre().getAttribute("aria-hidden")).toBe("true");
  expect(pre().dataset.mascot).toBe("working");
  expect(pre().textContent).toBe(FRAMES[40].working!.frames[0]);
});

test("advances at the mood's fps and loops", () => {
  mount(<Mascot mood="idle" size={40} />);
  advance(1100); // first rAF ≈16 ms, so 1.1 s ≈ frame 5 at 5 fps
  expect(pre().textContent).toBe(idle40[5]);
  advance(3000); // ≈ frame 20 → wraps to 0, not clamped to the dim frame 19
  expect(pre().textContent).toBe(idle40[0]);
});

test("done plays once and holds its last frame", () => {
  const done = FRAMES[40].done!.frames;
  mount(<Mascot mood="done" size={40} />);
  advance(5000);
  expect(pre().textContent).toBe(done.at(-1));
});

test("reduced motion shows idle frame 0 for every mood and never advances", () => {
  stubMotion(true);
  mount(<Mascot mood="working" size={40} />);
  advance(2000);
  expect(pre().textContent).toBe(idle40[0]);
  expect(pre().dataset.mascot).toBe("idle");
  expect(pre().hasAttribute("data-animated")).toBe(false);
});

test("only the first mounted instance animates", () => {
  mount(
    <>
      <Mascot mood="idle" size={40} />
      <Mascot mood="waiting" size={40} />
    </>,
  );
  advance(1100);
  expect(pre(0).hasAttribute("data-animated")).toBe(true);
  expect(pre(1).hasAttribute("data-animated")).toBe(false);
  expect(pre(0).textContent).toBe(idle40[5]);
  expect(pre(1).textContent).toBe(FRAMES[40].waiting!.frames[0]);
});

test("pauses while the tab is hidden", () => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
  mount(<Mascot mood="idle" size={40} />);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  advance(1100);
  expect(pre().textContent).toBe(idle40[0]);
});

test("a mood missing at a size falls back to that size's idle", () => {
  mount(<Mascot mood="error" size={64} />);
  expect(pre().textContent).toBe(FRAMES[64].idle!.frames[0]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/mascot/Mascot.test.tsx`
Expected: FAIL — `Failed to load url ../../src/mascot/Mascot.tsx`.

- [ ] **Step 3: Write `Mascot.tsx`**

```tsx
// apps/web/src/mascot/Mascot.tsx
import { type JSX, useEffect, useRef, useState } from "react";
import { useMediaQuery } from "../app/useMediaQuery.ts";
import { FRAMES, type MascotSize, type Mood, type MoodFrames } from "./frames.ts";

export const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** Moods that play once and hold their last frame; every other mood loops. */
const ONCE: ReadonlySet<Mood> = new Set<Mood>(["done"]);
/** The one animated instance on screen (§2 restraint rule); later mounts stay static. */
let owner: symbol | null = null;

export interface MascotProps {
  mood: Mood;
  size: MascotSize;
  className?: string;
}

/** Every size carries `idle`; a mood not generated at a size falls back to it. */
function framesFor(size: MascotSize, mood: Mood): MoodFrames {
  const set = FRAMES[size];
  return set[mood] ?? set.idle!;
}

/** Glyph as precomputed text frames. Decorative: the surrounding copy carries the meaning. */
export function Mascot(props: MascotProps): JSX.Element {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const mood: Mood = reduced ? "idle" : props.mood;
  const clip = framesFor(props.size, mood);
  const loops = !ONCE.has(mood);
  const ref = useRef<HTMLPreElement>(null);
  const [token] = useState(() => Symbol("mascot"));
  const [lead, setLead] = useState(false);
  const [index, setIndex] = useState(0);
  const animate = lead && !reduced && clip.frames.length > 1;

  useEffect(() => {
    if (owner !== null) return;
    owner = token;
    setLead(true);
    return () => {
      owner = null;
    };
  }, [token]);

  useEffect(() => {
    setIndex(0);
    const el = ref.current;
    if (!animate || el === null) return;
    const { fps, frames } = clip;
    const last = frames.length - 1;
    let raf = 0;
    let start: number | null = null;
    let onScreen = true;
    const tick = (t: number): void => {
      start ??= t;
      const i = Math.floor(((t - start) * fps) / 1000);
      setIndex(loops ? i % frames.length : Math.min(i, last));
      if (loops || i < last) raf = requestAnimationFrame(tick);
    };
    // Paused off-screen and in background tabs.
    const sync = (): void => {
      cancelAnimationFrame(raf);
      if (onScreen && document.visibilityState === "visible") raf = requestAnimationFrame(tick);
    };
    const io =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver((entries) => {
            onScreen = entries.at(-1)?.isIntersecting ?? true;
            sync();
          })
        : null;
    io?.observe(el);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [animate, clip, loops]);

  return (
    <pre
      ref={ref}
      aria-hidden="true"
      data-mascot={mood}
      data-size={props.size}
      data-animated={animate ? "" : undefined}
      className={props.className === undefined ? "mascot" : `mascot ${props.className}`}
    >
      {clip.frames[index] ?? clip.frames[0]}
    </pre>
  );
}
```

- [ ] **Step 4: Styles in `apps/web/src/index.css`**

Append at the end of the file. No `font-size` here: each placement sets it with a Tailwind
utility, and these unlayered rules would otherwise beat Tailwind's layered utilities. The
contrast override is a new `prefers-contrast: more` block placed **after** the base rules: the
existing block (≈ line 222) comes earlier in the file, so a same-specificity rule there would lose
to the `color: var(--accent)` below.

```css
/* Glyph (src/mascot): engine-rendered frames and the hand-set mark. Amber on dark, ink on light. */
.mascot,
.mascot-mark {
  margin: 0;
  font-family: var(--font-mono);
  font-variant-ligatures: none; /* JetBrains Mono would merge == and ++ */
  letter-spacing: 0;
  white-space: pre;
  color: var(--accent);
  user-select: none;
}
.mascot {
  line-height: 1.15;
}
.mascot-mark {
  line-height: 1;
}
:root[data-theme="light"] :is(.mascot, .mascot-mark) {
  color: var(--text);
}
@media (prefers-contrast: more) {
  :is(.mascot, .mascot-mark) {
    color: var(--text);
  }
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm -C apps/web exec vitest run test/mascot/Mascot.test.tsx`
Expected: PASS — `7 passed`.

- [ ] **Step 6: Lint, typecheck, commit**

```bash
pnpm biome check --write apps/web/src/mascot/Mascot.tsx apps/web/src/index.css apps/web/test/mascot/Mascot.test.tsx
pnpm -C apps/web typecheck
git add apps/web/src/mascot/Mascot.tsx apps/web/src/index.css apps/web/test/mascot/Mascot.test.tsx
git commit -m "feat(web): Glyph frame player"
```
Expected: Biome clean, `tsc` exits 0.

---

## Task 4: `useMascotMood()` + doze timer

**Spec:** §4 (sleeping triggers), §7.4, §8 (component: mood mapping).

**Files:**
- Create: `apps/web/src/mascot/useMascotMood.ts`
- Test: `apps/web/test/mascot/useMascotMood.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/web/test/mascot/useMascotMood.test.tsx
import { act, type JSX } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { moodFor, useDozed, useMascotMood } from "../../src/mascot/useMascotMood.ts";
import { appStore, type Status } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  appStore.getState().setRuntime({ status: "idle", tab: "image" });
  vi.useRealTimers();
});

test.each<[Status, string]>([
  ["idle", "idle"],
  ["loading", "working"],
  ["rendering", "working"],
  ["ready", "idle"],
  ["error", "error"],
])("status %s → mood %s", (status, mood) => {
  expect(moodFor(status)).toBe(mood);
});

function MoodProbe(): JSX.Element {
  return <span>{useMascotMood()}</span>;
}

test("useMascotMood follows the image pipeline and ignores it on /text", () => {
  act(() => root.render(<MoodProbe />));
  act(() => appStore.getState().setRuntime({ status: "rendering" }));
  expect(host.textContent).toBe("working");
  act(() => appStore.getState().setRuntime({ status: "error" }));
  expect(host.textContent).toBe("error");
  act(() => appStore.getState().setRuntime({ tab: "text" }));
  expect(host.textContent).toBe("idle");
});

function DozeProbe(): JSX.Element {
  return <span>{String(useDozed(1000))}</span>;
}

test("useDozed flips once the delay has passed since mount", () => {
  vi.useFakeTimers();
  act(() => root.render(<DozeProbe />));
  act(() => vi.advanceTimersByTime(999));
  expect(host.textContent).toBe("false");
  act(() => vi.advanceTimersByTime(1));
  expect(host.textContent).toBe("true");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/mascot/useMascotMood.test.tsx`
Expected: FAIL — `Failed to load url ../../src/mascot/useMascotMood.ts`.

- [ ] **Step 3: Write `useMascotMood.ts`**

```ts
// apps/web/src/mascot/useMascotMood.ts
import { useEffect, useState } from "react";
import { activeStatus, type Status, useAppStore } from "../state/store.ts";
import type { Mood } from "./frames.ts";

/** §4: the 404 dozes off after 10 s idle, the empty /text placeholder after 30 s. */
export const SLEEP_404_MS = 10_000;
export const SLEEP_TEXT_MS = 30_000;

/** Store status → mood. Placement moods (waiting, done, sleeping) are chosen by their owners. */
export function moodFor(status: Status): Mood {
  switch (status) {
    case "loading":
    case "rendering":
      return "working";
    case "error":
      return "error";
    case "idle":
    case "ready":
      return "idle";
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

export function useMascotMood(): Mood {
  return useAppStore((s) => moodFor(activeStatus(s)));
}

/** True once `ms` have passed since mount; owners remount (or unmount) to reset it. */
export function useDozed(ms: number): boolean {
  const [dozed, setDozed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setDozed(true), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return dozed;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm -C apps/web exec vitest run test/mascot/useMascotMood.test.tsx`
Expected: PASS — `7 passed`.

- [ ] **Step 5: Lint, typecheck, commit**

```bash
pnpm biome check --write apps/web/src/mascot/useMascotMood.ts apps/web/test/mascot/useMascotMood.test.tsx
pnpm -C apps/web typecheck
git add apps/web/src/mascot/useMascotMood.ts apps/web/test/mascot/useMascotMood.test.tsx
git commit -m "feat(web): map app status to Glyph moods"
```
Expected: Biome clean, `tsc` exits 0.

---

## Task 5: Wire the rendered placements

**Spec:** §3 (sizes), §5 (rendered rows), §4 triggers. **Decisions:** D6, D7, D8.

**Files:**
- Create: `apps/web/src/mascot/StageMascot.tsx`
- Modify: `apps/web/src/components/OutputPane.tsx`, `apps/web/src/app/App.tsx`,
  `apps/web/src/components/ExportBar.tsx`, `apps/web/src/pages/NotFound.tsx`
- Test: `apps/web/test/mascot/placements.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/web/test/mascot/placements.test.tsx
import { createCellBuffer } from "@asciilab/engine";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App, TextWorkspaceSkeleton } from "../../src/app/App.tsx";
import { clear, deps } from "../../src/app/controller.ts";
import { ExportBar } from "../../src/components/ExportBar.tsx";
import { OutputPane } from "../../src/components/OutputPane.tsx";
import { NotFound } from "../../src/pages/NotFound.tsx";
import { appStore, type RuntimeState } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const realFetch = deps.fetch;
let host: HTMLDivElement;
let root: Root;
const mount = (ui: ReactNode): void => act(() => root.render(ui));
const mascot = (): HTMLPreElement | null => host.querySelector<HTMLPreElement>("pre[data-mascot]");
const runtime = (patch: Partial<RuntimeState>): void =>
  act(() => appStore.getState().setRuntime(patch));
const bannerText = (text: string): void =>
  act(() => {
    const { settings, setSettings } = appStore.getState();
    setSettings({ banner: { ...settings.banner, text } });
  });

beforeEach(() => {
  clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  deps.fetch = realFetch;
  runtime({ status: "idle", tab: "image", flash: null, cells: null, error: null });
  vi.useRealTimers();
});

test("image stage: a 40-col mascot while there is no art, mood from the pipeline", () => {
  mount(<OutputPane />);
  expect(mascot()?.dataset.size).toBe("40");
  expect(mascot()?.dataset.mascot).toBe("waiting");
  runtime({ status: "loading" });
  expect(mascot()?.dataset.mascot).toBe("working");
  runtime({ status: "error", error: "x" });
  expect(mascot()?.dataset.mascot).toBe("error");
  runtime({ status: "ready", error: null, cells: createCellBuffer(3, 2) });
  expect(mascot()).toBeNull();
});

test("/text placeholder: waiting while the text is empty, sleeping after 30 s", () => {
  vi.useFakeTimers();
  runtime({ tab: "text" });
  bannerText("Hi");
  mount(<OutputPane variant="banner" />);
  expect(mascot()).toBeNull();
  bannerText("");
  expect(mascot()?.dataset.mascot).toBe("waiting");
  act(() => vi.advanceTimersByTime(30_000));
  expect(mascot()?.dataset.mascot).toBe("sleeping");
});

test("the /text loading skeleton shows Glyph working", () => {
  mount(<TextWorkspaceSkeleton />);
  expect(mascot()?.dataset.mascot).toBe("working");
});

test("copy success shows done above the toast; other flashes do not", () => {
  runtime({ cells: createCellBuffer(3, 2) });
  mount(<ExportBar />);
  runtime({ flash: strings.shortcuts.pasteHint });
  expect(mascot()).toBeNull();
  runtime({ flash: strings.export.copied });
  expect(mascot()?.dataset.mascot).toBe("done");
});

test("404: 48-col idle, sleeping after 10 s", () => {
  vi.useFakeTimers();
  mount(<NotFound />);
  expect(mascot()?.dataset.size).toBe("48");
  expect(mascot()?.dataset.mascot).toBe("idle");
  act(() => vi.advanceTimersByTime(10_000));
  expect(mascot()?.dataset.mascot).toBe("sleeping");
});

test("home hero carries the 64-col idle mascot", () => {
  window.history.replaceState(null, "", "/");
  deps.fetch = () => new Promise(() => undefined);
  mount(<App />);
  const hero = host.querySelector<HTMLPreElement>('pre[data-mascot][data-size="64"]');
  expect(hero?.dataset.mascot).toBe("idle");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/mascot/placements.test.tsx`
Expected: FAIL — 6 failed (`expected undefined to be '40'` etc.; no placement mounts a mascot yet).

- [ ] **Step 3: Create `StageMascot.tsx`**

```tsx
// apps/web/src/mascot/StageMascot.tsx
import type { JSX } from "react";
import type { Mood } from "./frames.ts";
import { Mascot } from "./Mascot.tsx";
import { SLEEP_TEXT_MS, useDozed, useMascotMood } from "./useMascotMood.ts";

/** §5: the 40-col Glyph centred on an empty or loading stage; /text dozes off after 30 s. */
export function StageMascot(props: { banner: boolean }): JSX.Element {
  const live = useMascotMood();
  const dozed = useDozed(SLEEP_TEXT_MS);
  const resting: Mood = props.banner && dozed ? "sleeping" : "waiting";
  return (
    <Mascot
      mood={live === "idle" ? resting : live}
      size={40}
      className="pointer-events-none absolute inset-0 m-auto h-max w-max text-[6px]"
    />
  );
}
```

- [ ] **Step 4: Stage overlay in `OutputPane.tsx`**

Add the import (Biome sorts it):

```tsx
import { StageMascot } from "../mascot/StageMascot.tsx";
```

After `const setRuntime = useAppStore((s) => s.setRuntime);` add:

```tsx
  // /text placeholder: Glyph waits on an empty banner field.
  const bannerEmpty = useAppStore((s) => isBanner && s.settings.banner.text.trim() === "");
```

Replace `const empty = cells === null && offerDemo;` with:

```tsx
  const empty = cells === null && offerDemo;
  const showMascot = isBanner ? bannerEmpty : cells === null;
```

Replace `{empty && <div aria-hidden="true" className="stage-dots absolute inset-0" />}` with:

```tsx
        {empty && <div aria-hidden="true" className="stage-dots absolute inset-0" />}
        {showMascot && <StageMascot banner={isBanner} />}
```

- [ ] **Step 5: Hero slot and skeleton in `App.tsx`**

Add `import { Mascot } from "../mascot/Mascot.tsx";`. In `TextWorkspaceSkeleton`, after
`<div aria-hidden="true" className="stage-dots absolute inset-0" />` add:

```tsx
          <Mascot
            mood="working"
            size={40}
            className="pointer-events-none absolute inset-0 m-auto h-max w-max text-[6px]"
          />
```

Replace the `Workspace` function with (adds the optional `aside`; layout unchanged without it):

```tsx
function Workspace(props: {
  mount: string;
  title: string;
  h1: string;
  lede: string;
  display?: boolean;
  aside?: ReactNode;
  children?: ReactNode;
}): JSX.Element {
  usePageMeta(props.title);
  return (
    <>
      <div className="mx-auto flex max-w-[1440px] items-end justify-between gap-8 px-4 pt-10 md:px-6 pb-8 md:pt-12">
        <div className="min-w-0">
          <h1 className={`text-h1 text-balance ${props.display === true ? "md:text-display" : ""}`}>
            {props.h1}
          </h1>
          <p className="mt-4 max-w-[52ch] text-body-lg text-pretty text-text-2">{props.lede}</p>
        </div>
        {props.aside}
      </div>
      <div data-mount={props.mount}>{props.children}</div>
    </>
  );
}
```

In `Page`, `case "image":`, add the prop to the image `<Workspace …>` (after `display`):

```tsx
            aside={<Mascot mood="idle" size={64} className="hidden shrink-0 text-[5px] lg:block" />}
```

- [ ] **Step 6: Toast in `ExportBar.tsx`**

Add `import { Mascot } from "../mascot/Mascot.tsx";`. After `const flash = useAppStore((s) => s.flash);` add:

```tsx
  const succeeded = flash === strings.export.copied || flash === strings.export.linkCopied;
```

Replace the flash `<span aria-live="polite" …>…</span>` element with:

```tsx
      <div className="relative flex min-w-0 flex-1">
        {succeeded && (
          <Mascot
            mood="done"
            size={40}
            className="pointer-events-none absolute bottom-full left-0 mb-2 text-[3px]"
          />
        )}
        <span
          aria-live="polite"
          className="inline-flex min-w-0 flex-1 items-center gap-1.5 px-1 text-caption text-success"
        >
          {flash !== null && <Check size={16} weight="bold" aria-hidden="true" />}
          {flash}
        </span>
      </div>
```

- [ ] **Step 7: 404 in `NotFound.tsx`**

Add imports:

```tsx
import { Mascot } from "../mascot/Mascot.tsx";
import { SLEEP_404_MS, useDozed } from "../mascot/useMascotMood.ts";
```

After `usePageMeta(s.title, false);` add `const dozed = useDozed(SLEEP_404_MS);` and, as the first
child of `<article>`, add:

```tsx
      <Mascot mood={dozed ? "sleeping" : "idle"} size={48} className="mb-8 text-[6px]" />
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `pnpm -C apps/web test`
Expected: PASS — all files green, including `placements.test.tsx` 6 passed and the existing
`App.test.tsx`, `outputPane.test.tsx`, `landing.test.tsx`, `text.test.tsx`.

- [ ] **Step 9: Measure, lint, typecheck, commit**

```bash
for f in apps/web/src/components/OutputPane.tsx apps/web/src/app/App.tsx apps/web/src/components/ExportBar.tsx; do
  printf '%s ' "$f"; awk '!/^[[:space:]]*$/ && !/^[[:space:]]*(\/\/|#|--)/' "$f" | wc -l; done
pnpm biome check --write apps/web/src apps/web/test/mascot
pnpm -C apps/web typecheck
git add apps/web/src/mascot/StageMascot.tsx apps/web/src/components/OutputPane.tsx apps/web/src/app/App.tsx \
  apps/web/src/components/ExportBar.tsx apps/web/src/pages/NotFound.tsx apps/web/test/mascot/placements.test.tsx
git commit -m "feat(web): place Glyph on the hero, stages, toast and 404"
```
Expected: each file ≤ 250 pure LOC (OutputPane ≈ 200); Biome clean; `tsc` exits 0.

---

## Task 6: Source form — favicon, app icons, OG image

**Spec:** §3.3, §5 (icons, OG rows), §6 (amber on dark). **Decision:** D1.

**Files:**
- Modify: `apps/web/scripts/gen-mascot.ts` (append `glyphSvg`)
- Modify: `apps/web/scripts/gen-icons.ts`, `apps/web/scripts/gen-og.ts`
- Regenerate: `apps/web/public/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `og.png`
- Test: `apps/web/test/mascot/bitmap.test.ts` (append)

`index.html` already links `/favicon.svg`, `/favicon-32.png`, `/apple-touch-icon.png` and `/og.png`
by those names; it is not touched. The existing 32 and 180 px targets sit inside the spec's
16–512 px range; no new icon files are added (nothing references them).

- [ ] **Step 1: Append the failing test to `bitmap.test.ts`**

Add `glyphSvg` to the import from `../../scripts/gen-mascot.ts`, then append:

```ts
describe("glyphSvg", () => {
  const doc = new DOMParser().parseFromString(glyphSvg(), "image/svg+xml");

  test("is well-formed SVG with the silhouette drawn twice (glow + body)", () => {
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.documentElement.tagName).toBe("svg");
    expect(doc.querySelectorAll("path")).toHaveLength(2);
  });

  test("its eye cut-outs sit on the bitmap's eye holes", () => {
    const eyes = [...doc.querySelectorAll("mask ellipse")];
    expect(eyes).toHaveLength(2);
    const base = glyphBitmap();
    for (const e of eyes) {
      const x = Number(e.getAttribute("cx"));
      const y = Number(e.getAttribute("cy"));
      expect(alpha(base, Math.floor(x), Math.floor(y))).toBe(0);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/mascot/bitmap.test.ts`
Expected: FAIL — `glyphSvg is not a function` (2 failed, 7 passed).

- [ ] **Step 3: Append `glyphSvg` to `gen-mascot.ts`** (place it above the `if (import.meta.main)` block)

```ts
// ---- Source form (§3.3): the same silhouette as SVG for icons and the OG mark --------------------

const n = (v: number): number => Number(v.toFixed(2));

/** Ghost on the dark tile: amber glow (gradient floor 0.18 of the accent), eye holes masked out. */
export function glyphSvg(): string {
  const half = SCALLOP / 2;
  const hem = [0, 1, 2]
    .map((i) => {
      const x0 = R - i * SCALLOP;
      return `Q${n(x0 - half / 2)} ${HEM + 30} ${n(x0 - half)} ${HEM + 8}Q${n(x0 - 1.5 * half)} ${HEM - 12} ${n(x0 - SCALLOP)} ${HEM}`;
    })
    .join("");
  const d = `M${L} ${HEM}L${L} ${DOME_Y}A${RAD} ${RAD} 0 0 1 ${R} ${DOME_Y}L${R} ${HEM}${hem}Z`;
  const eyes = EYE_X.map((x) => `<ellipse cx="${x}" cy="${EYE_Y}" rx="${EYE_RX}" ry="${EYE_RY}"/>`).join("");
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="-20 0 168 168">',
    "<title>asciilab</title>",
    "<defs>",
    `<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="${W / 2}" cy="${n(GLOW_CY)}" r="${GLOW_R1}">`,
    '<stop offset="0" stop-color="#f0b454"/><stop offset="0.35" stop-color="#d39e4a"/><stop offset="1" stop-color="#2b200f"/>',
    "</radialGradient>",
    `<mask id="m"><rect x="-20" width="168" height="168" fill="#fff"/><g fill="#000">${eyes}</g></mask>`,
    '<filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>',
    "</defs>",
    '<rect x="-20" width="168" height="168" rx="24" fill="#0b0b0c"/>',
    `<path d="${d}" fill="#f0b454" opacity="0.45" filter="url(#b)"/>`,
    `<path d="${d}" fill="url(#g)" mask="url(#m)"/>`,
    "</svg>",
  ].join("");
}
```

- [ ] **Step 4: `gen-icons.ts` draws from `glyphSvg()`**

Replace the first 7 lines (header comment, `readFileSync` import, `pub`, `svg`) with:

```ts
// Glyph source form → favicon.svg + favicon-32.png + apple-touch-icon.png via headless Chromium.
// Run: pnpm gen:icons  (imports gen-mascot.ts, so build the engine first: pnpm -C packages/engine build)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { glyphSvg } from "./gen-mascot.ts";

const pub = (name: string): string => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
const svg = glyphSvg();
writeFileSync(pub("favicon.svg"), `${svg}\n`);
console.log("wrote public/favicon.svg");
```

The `targets` list and the Chromium loop below stay as they are.

- [ ] **Step 5: `gen-og.ts` — 48-col amber render + ghost mark + wordmark**

Replace everything from the first line through the end of the `const art = …;` statement with:

```ts
// OG image: Glyph's 48-col idle render in amber on dark, the source-form mark and the wordmark.
// Run: pnpm gen:og  (imports gen-mascot.ts, so build the engine first: pnpm -C packages/engine build)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { FRAMES } from "../src/mascot/frames.ts";
import { glyphSvg } from "./gen-mascot.ts";

const font = (pkg: string, file: string): string =>
  readFileSync(
    new URL(`../node_modules/@fontsource-variable/${pkg}/files/${file}`, import.meta.url),
  ).toString("base64");

// Standard-ramp glyphs only (" .:-=+*#%@"): nothing to HTML-escape.
const art = FRAMES[48].idle!.frames[0]!;
const mark = `data:image/svg+xml;base64,${Buffer.from(glyphSvg()).toString("base64")}`;
```

In the `html` template:
- replace `.mark{font-size:30px;font-weight:600;letter-spacing:-0.02em}` with
  `.mark{display:flex;align-items:center;gap:14px;font-size:30px;font-weight:600;letter-spacing:-0.02em}`;
- replace `pre{font-family:JBM;font-size:12.5px;line-height:1.2;white-space:pre}` with
  `pre{font-family:JBM;font-size:10px;line-height:1.15;white-space:pre;color:#f0b454;font-variant-ligatures:none}`;
- replace `<div><div class="mark">asciilab<span class="dot">.</span></div>` with
  `<div><div class="mark"><img src="${mark}" width="44" height="44" alt="">asciilab<span class="dot">.</span></div>`.

The browser/screenshot block at the bottom is unchanged.

- [ ] **Step 6: Run tests, regenerate assets, review by eye**

```bash
pnpm -C apps/web exec vitest run test/mascot/bitmap.test.ts
pnpm -C packages/engine build
pnpm -C apps/web gen:icons
pnpm -C apps/web gen:og
```
Expected: `9 passed`; then `wrote public/favicon.svg`, `wrote public/favicon-32.png (32×32)`,
`wrote public/apple-touch-icon.png (180×180)`, `wrote public/og.png (1200×630)`.
Open `apps/web/public/favicon-32.png`, `apple-touch-icon.png` and `og.png` (Read tool / Preview):
amber ghost with a soft glow and two dark eyes on the near-black tile; OG shows the mark +
`asciilab.` + headline on the left and a ~48×31 amber ASCII ghost centred in the stage.

- [ ] **Step 7: Lint, typecheck, commit**

```bash
pnpm biome check --write apps/web/scripts apps/web/test/mascot
pnpm -C apps/web typecheck
git add apps/web/scripts/gen-mascot.ts apps/web/scripts/gen-icons.ts apps/web/scripts/gen-og.ts \
  apps/web/test/mascot/bitmap.test.ts apps/web/public/favicon.svg apps/web/public/favicon-32.png \
  apps/web/public/apple-touch-icon.png apps/web/public/og.png
git commit -m "feat(web): Glyph favicon, app icons and OG image"
```
Expected: Biome clean (it may reformat `favicon.svg`? — no: Biome does not format SVG), `tsc` exits 0.

---

## Task 7: Typographic form — CLI `--help`, README header, footer sign-off

**Spec:** §2.4, §3.2, §5 (typographic rows), §6 (line-height 1), §7.1 (`banner.ts`), §8 (CLI smoke).

**Files:**
- Create: `packages/cli/src/banner.ts`
- Modify: `packages/cli/src/cli.ts`, `packages/cli/test/cli.spec.ts`, `packages/cli/scripts/smoke.sh`
- Modify: `README.md`, `apps/web/src/app/Footer.tsx`
- Test: `apps/web/test/mascot/frames.test.ts` (append), `apps/web/test/mascot/placements.test.tsx` (append)

- [ ] **Step 1: Write the failing CLI tests**

In `packages/cli/test/cli.spec.ts` add `import { GLYPH_BANNER } from "../src/banner.ts";` and
replace the `it("--help exits 0", …)` case inside `describe("meta", …)` with:

```ts
  it("--help exits 0 and opens with the Glyph banner", () => {
    const r = cli(["--help"]);
    expect(r.code).toBe(0);
    expect(r.out.startsWith(`${GLYPH_BANNER}\n\n`)).toBe(true);
    expect(r.out).toContain("asciilab <image>");
  });

  it("the README header carries the same mark", () => {
    const readme = readFileSync(fileURLToPath(new URL("../../../README.md", import.meta.url)), "utf8");
    expect(readme).toContain(GLYPH_BANNER);
  });
```

- [ ] **Step 2: Write the failing web tests**

Append to `apps/web/test/mascot/frames.test.ts`:

```ts
test("the README header carries GLYPH_MARK", () => {
  const readme = readFileSync(new URL("../../../../README.md", import.meta.url), "utf8");
  expect(readme).toContain(GLYPH_MARK);
});
```

Append to `apps/web/test/mascot/placements.test.tsx` (add `import { Footer } from "../../src/app/Footer.tsx";`
and `import { GLYPH_MARK } from "../../src/mascot/frames.ts";`):

```tsx
test("the footer signs off with the typographic mark", () => {
  mount(<Footer />);
  const mark = host.querySelector<HTMLPreElement>("pre.mascot-mark");
  expect(mark?.getAttribute("aria-hidden")).toBe("true");
  expect(mark?.textContent).toBe(GLYPH_MARK);
});
```

- [ ] **Step 3: Run tests to verify they fail**

```bash
pnpm -C packages/cli test
pnpm -C apps/web exec vitest run test/mascot/
```
Expected: CLI FAIL — `Failed to load url ../src/banner.ts`; web FAIL — 2 failed (README has no
mark; `mark` is `null`).

- [ ] **Step 4: Create `packages/cli/src/banner.ts`**

```ts
/** Glyph, the asciilab mascot, as the hand-set 5-line mark (mascot spec §2.4). */
export const GLYPH_BANNER: string = [
  '   .-"""-.',
  "  /  o o  \\",
  " |   .:.   |",
  " |  :%@%:  |",
  "  \\/\\/^\\/\\/",
].join("\n");
```

- [ ] **Step 5: Print it on `--help` (`packages/cli/src/cli.ts`)**

Add `import { GLYPH_BANNER } from "./banner.ts";` next to the `./args.ts` import, and in `run`
replace `io.stdout.write(\`${USAGE}\n\`);` (the `case "help":` line) with:

```ts
      io.stdout.write(`${GLYPH_BANNER}\n\n${USAGE}\n`);
```

- [ ] **Step 6: README header**

In `README.md`, directly under the `# asciilab` line, insert (blank line before and after):

````markdown
```text
   .-"""-.
  /  o o  \
 |   .:.   |
 |  :%@%:  |
  \/\/^\/\/
```
````

- [ ] **Step 7: Footer sign-off (`apps/web/src/app/Footer.tsx`)**

Add `import { GLYPH_MARK } from "../mascot/frames.ts";` and, right after
`<p className="max-w-[40ch] text-text-2">{f.promise}</p>`, add:

```tsx
          <pre aria-hidden="true" className="mascot-mark mt-4 text-[11px]">
            {GLYPH_MARK}
          </pre>
```

- [ ] **Step 8: Smoke-test the packed binary (`packages/cli/scripts/smoke.sh`)**

Before the `want="$(node -p …)"` line add:

```bash
help="$(npx --no-install asciilab --help)"
[[ "$help" == *'.-"""-.'* ]] || { echo "SMOKE FAIL: --help has no Glyph banner" >&2; exit 1; }
```

- [ ] **Step 9: Run tests to verify they pass**

```bash
pnpm -C packages/cli test
pnpm -C packages/cli typecheck
pnpm -C apps/web exec vitest run test/mascot/
pnpm build && pnpm -C packages/cli smoke
```
Expected: CLI suites green (incl. the 2 new `meta` cases); web `test/mascot/` green;
smoke ends with `SMOKE OK (… lines × 20 cols, version …)`.

- [ ] **Step 10: Lint, commit**

```bash
pnpm biome check --write packages/cli apps/web/src/app/Footer.tsx apps/web/test/mascot
git add packages/cli/src/banner.ts packages/cli/src/cli.ts packages/cli/test/cli.spec.ts \
  packages/cli/scripts/smoke.sh README.md apps/web/src/app/Footer.tsx \
  apps/web/test/mascot/frames.test.ts apps/web/test/mascot/placements.test.tsx
git commit -m "feat: Glyph typographic mark in CLI help, README and footer"
```
Expected: Biome clean.

A CLI change ships in the published `asciilab` package, so the commit above also carries a
changeset. Before committing, write `.changeset/glyph-cli-banner.md` (non-interactive; do not run
`pnpm changeset`):

```markdown
---
"asciilab": patch
---

Show the Glyph mascot banner at the top of `--help`.
```

and add `.changeset/glyph-cli-banner.md` to the `git add` list.

---

## Task 8: End-to-end — hero, reduced motion, 404, axe

**Spec:** §4 rules, §8 (E2E), §9 (a11y).

**Files:**
- Create: `apps/web/e2e/mascot.spec.ts`
- Modify: `apps/web/e2e/a11y.spec.ts`

- [ ] **Step 1: Write the E2E specs**

```ts
// apps/web/e2e/mascot.spec.ts
import { expect, type Locator, type Page, test } from "@playwright/test";
import { FRAMES } from "../src/mascot/frames.ts";
import { gotoAndSettle } from "./helpers.ts";

const hero = (page: Page): Locator => page.locator('pre[data-mascot][data-size="64"]');

test.describe("home hero", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("is visible, decorative, ligature-free and animating", async ({ page }) => {
    await gotoAndSettle(page, "/");
    await expect(hero(page)).toBeVisible();
    await expect(hero(page)).toHaveAttribute("aria-hidden", "true");
    await expect(hero(page)).toHaveCSS("font-variant-ligatures", "none");
    await expect(hero(page)).toHaveAttribute("data-animated", "");
    const first = await hero(page).textContent();
    await expect.poll(() => hero(page).textContent()).not.toBe(first);
  });

  test("is a static idle frame 0 under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoAndSettle(page, "/");
    await expect(hero(page)).toBeVisible();
    await expect(hero(page)).not.toHaveAttribute("data-animated");
    expect(await hero(page).textContent()).toBe(FRAMES[64].idle!.frames[0]);
  });
});

test("404 shows Glyph at 48 cols and it dozes off after 10 s", async ({ page }) => {
  await page.clock.install();
  await page.goto("/no-such-page");
  const glyph = page.locator('pre[data-mascot][data-size="48"]');
  await expect(glyph).toHaveAttribute("data-mascot", "idle");
  await page.clock.fastForward(10_000);
  await expect(glyph).toHaveAttribute("data-mascot", "sleeping");
});
```

In `apps/web/e2e/a11y.spec.ts`, inside the `for (const theme …)` → `test.describe` block, after
the `/privacy` case, add:

```ts
    test("404 has no serious or critical violations", async ({ page }) => {
      await gotoAndSettle(page, "/no-such-page");
      await expect(page.locator('pre[data-mascot][data-size="48"]')).toBeVisible();
      await audit(page, `${theme} 404`);
    });
```

(`/` is already audited in both themes; at the Desktop projects' 1280 px width it now includes the
hero mascot.)

- [ ] **Step 2: Run them**

Run: `pnpm -C apps/web test:e2e e2e/mascot.spec.ts e2e/a11y.spec.ts`
Expected: the web server builds, then `mascot.spec.ts` 3 × 2 projects = 6 passed and `a11y.spec.ts`
all passed (including 4 new 404 cases). A failure here is a real defect — fix the component, not
the assertion.

- [ ] **Step 3: Commit**

```bash
pnpm biome check --write apps/web/e2e
git add apps/web/e2e/mascot.spec.ts apps/web/e2e/a11y.spec.ts
git commit -m "test(web): Glyph e2e — hero, reduced motion, 404, axe"
```

---

## Task 9: Final gate

**Spec:** §8, §9. No code changes; record each command's last lines in the report.

- [ ] **Step 1: Whole-repo checks**

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm -C packages/cli smoke
```
Expected: Biome `Checked … files … No fixes applied`; every `tsc` exits 0; every package's
Vitest run green (web includes `test/mascot/*` — 5 files); builds succeed; smoke prints `SMOKE OK`.

- [ ] **Step 2: Bundle budget (§9: frames < 15 KB gz, no runtime engine work)**

```bash
gzip -c apps/web/src/mascot/frames.ts | wc -c
for f in apps/web/dist/assets/index-*.js; do printf '%s ' "$f"; gzip -c "$f" | wc -c; done
```
Expected: first number < 15360 (also enforced by `frames.test.ts`). Record the entry chunk's gzip
size in the report; the frames ride in it because the hero, stage and footer are on `/`.
Lighthouse (next step) is the gate on what that costs.

- [ ] **Step 3: Full E2E and Lighthouse**

```bash
pnpm -C apps/web test:e2e
pnpm -C apps/web lighthouse
```
Expected: all Playwright projects green (visual specs skip off Linux); LHCI assertions pass —
performance ≥ 0.9, accessibility / best-practices / SEO = 1 (`apps/web/lighthouserc.json`).
If performance drops below 0.9, stop and report the LHCI JSON from `apps/web/lhci/`; do not remove
or de-animate Glyph to recover points.

- [ ] **Step 4: Manual QA**

`pnpm -C apps/web preview`, then check in a real browser, dark and light theme, 390 px and 1280 px:
hero ghost breathes and blinks every 4 s (1280 only); Clear the image → stage Glyph (static frame:
the hero owns the animation, D5); copy text → `done` ghost above "Copied"; `/text`, clear the field
→ waiting, 30 s later `z`s drift; `/nope` → 404 ghost dozes after 10 s; macOS "Reduce motion" →
every Glyph frozen on idle frame 0; "Increase contrast" → Glyph uses `--text`. Footer shows the mark.

---

## Self-review

### Spec coverage

| Spec section | Requirement | Task |
|---|---|---|
| §1 Goal | precomputed frames, zero runtime engine cost | 2 (generated `frames.ts`), 9 (bundle/LH) |
| §2 Identity / restraint | only §5 placements; one animated instance | 3 (`owner` guard, test), 5 |
| §2.1 Reference impl | port `render.mjs`, `out.json`/`typo.txt` as expected output | 1 (constants), 2 Step 7 (eye review), D2 |
| §2.2 Source bitmap | 128×168, dome, 3 scallops, radial glow, floor 0.18, eye holes, alpha 0 outside | 1 |
| §2.3 Engine params | tone, standard ramp, noise 0.7, gamma 0.9, transparent, fixed seeds, no light/invert | 2 (`BASE`, `SEEDS`) |
| §2.4 Typographic mark | verbatim 5 lines | 2 (`GLYPH_MARK`), 7 (`GLYPH_BANNER`, README test) |
| §3 Forms & scale | sizes exactly 40/48/64; nothing < 40 | 2 (`PLACED`, placements test) |
| §3.2 Typographic uses | CLI help, README, footer | 7 |
| §3.3 Source form | favicon/app icons, OG 48-col amber + wordmark | 6 |
| §4 Moods | idle, waiting, working, done, error, sleeping + listed decisions | 2 (`PLANS`), 3 (loop/hold), 4–5 (triggers) |
| §4 Rules | reduced motion → idle frame 0; pause off-screen + hidden tab; one instance | 3 (tests), 8 (e2e) |
| §5 Placements | every row of the table | 5 (rendered), 6 (icons/OG), 7 (typographic) |
| §6 Theming | accent on dark, `--text` on light and under `prefers-contrast: more`; ligatures off; line-heights 1.15 / 1 | 3 Step 4, 8 (ligature CSS check) |
| §6.1 Font constraints | standard-ramp ASCII only | 2 (`ALLOWED` glyph test) |
| §7.1 Files | gen-mascot.ts, frames.ts, Mascot.tsx, useMascotMood.ts, banner.ts | 1–4, 7 (+ `StageMascot.tsx`, D8) |
| §7.2 Data format | `Mood`, `MascotSize`, `MoodFrames`, `FRAMES`, idle fallback | 2 (emitter), 3 (`framesFor`) |
| §7.3 Component | props, `<pre aria-hidden>`, rAF at fps, `done` holds | 3 |
| §7.4 Hook | rendering → working, error → error, else idle | 4 |
| §7.5 Generation | `gen:mascot` script; deliberate regen; CI does not regenerate | 2 Steps 6–9 |
| §8 Testing | unit snapshot + regen equality, component, E2E, CLI smoke | 2, 3, 4, 5, 7, 8 |
| §9 Budgets | < 15 KB gz test; no runtime engine; aria-hidden; reduced = static; AA tokens | 2, 3, 8, 9 |
| §10 Out of scope | no home redesign, no font fix, no runtime render | respected (D6 only adds a slot) |

### Placeholder scan

Searched the plan for `TBD`, `TODO`, `implement later`, `similar to Task`, `add tests`,
`appropriate error handling`: none. Every code step carries the code; every run step carries the
command and the expected result.

### Type and name consistency

- `Mood`, `MascotSize`, `MoodFrames` — defined in `gen-mascot.ts` (Task 2 Step 4) and emitted
  verbatim into `frames.ts` (`HEADER`); consumers import them from `src/mascot/frames.ts` only.
- `FrameSet` (script) ≡ the declared type of `FRAMES`; `buildFrames(): FrameSet` is compared with
  `toEqual(FRAMES)`.
- `Pose`, `BASE_POSE`, `Eyes`, `glyphBitmap`, `glyphSvg`, `W`, `H` — Task 1/6, used by tests with the
  same names.
- `GLYPH_MARK` (web, generated) and `GLYPH_BANNER` (CLI) hold the same text; both are checked
  against `README.md`.
- `moodFor`, `useMascotMood`, `useDozed`, `SLEEP_404_MS`, `SLEEP_TEXT_MS` — Task 4; used in Task 5
  with the same signatures. `Mascot` props `{ mood, size, className? }` match spec §7.3.
- DOM contract used by tests and e2e: `pre[data-mascot=<mood>][data-size=<size>]`, `data-animated`
  present only while the rAF loop may run, `pre.mascot-mark` for the typographic mark.
