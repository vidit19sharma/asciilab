# Animate section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** `docs/superpowers/specs/2026-11-03-asciilab-animate-section.md` (Draft 2026-11-03,
normative). Mockup: `.omo/mock/animate/index.html` (+ `1440-dark.png`, `390-dark.png`, `cards.png`).
Baseline: `64bdae8`.

**Goal:** the GIF chooser dialog becomes an "Animated GIF" section under the workspace on `/convert`
and `/text`: a canvas preview that plays the chosen animation pixel-for-pixel as the GIF will contain
it, the five animations beside it (list ≥ `lg`, snap strip below), Size, Export GIF; the export
bar's "Animated GIF" button and Download → `.gif` scroll to it.

**Architecture:** `apps/web/src/animate/` holds the feature. `reveal.ts` (workspace chunk, tiny)
bumps a runtime `animateRequest` counter and owns the lazy `import("./AnimateSection.tsx")`.
`DeferredAnimate.tsx` (workspace chunk) reserves the box and mounts the chunk at an 800 px
`rootMargin` or on a request. The chunk `AnimateSection-*.js` holds `AnimateSection` (state,
reveal answer, dock flag), `AnimateViewer` (canvas, clock, readout, Pause/Play), `AnimatePanel`
(Size + export slot around the reused `GifChooser`), `player.ts` (pure clock + `PreviewPlayer`:
the exporter's own `composer(job)` → palette words → dirty-box `putImageData`) and
`useOnScreen.ts`. The GIF pipeline (`export/gif/*`, worker, encoder) is unchanged except
`run.ts` exporting `composer` and `copy.ts` gaining the section strings.

**Tech stack:** TypeScript 5.9 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`isolatedDeclarations` → explicit types on every export, `verbatimModuleSyntax`), React 19,
Zustand 5, Tailwind v4, Vitest + happy-dom, Playwright (chromium + webkit), Biome 2.
**No new dependencies.**

---

## Ground rules for every task

1. **No new dependencies.**
2. Commit with explicit `git add <paths>` / `git rm <paths>`; never `git add -A`. `.git/index.lock`
   → `sleep 3`, retry (max 5). No push. Re-read a file right before editing it.
3. Green = `pnpm -C apps/web test`, `pnpm -C apps/web typecheck`, `pnpm biome check apps/web`.
   Single file: `pnpm -C apps/web exec vitest run <path>`. Run `pnpm biome check --write <changed
   files>` first; formatting-only rewrites are expected.
4. `apps/web/src/strings.ts` is **not touched**: the entry label stays `strings.export.gif`; all
   section copy lives in `export/gif/copy.ts` (lazy chunk).
5. `apps/web/src/index.css` is append-only: one block delimited `/* ── animate ── */` …
   `/* ── /animate ── */` at the end of the file.
6. Tool calls that write files stay ≤ 120 lines; split larger files into appends.
7. Tests assert data, roles, attributes, pixels and bytes — never prose. Unit tests read copy from
   `gifCopy`; e2e uses literals.
8. Servers and browsers run under hard timeouts (`timeout 900 pnpm …`). **Never start anything on
   port 4173 yourself**: it belongs to the Playwright `webServer` (`reuseExistingServer` would
   silently test a stale build). Before e2e, `lsof -ti tcp:4173` must print nothing. Lighthouse
   uses its own 4186 (`lighthouserc.json`).
9. Only `pnpm -C apps/web build` (or the Playwright `webServer`) writes `apps/web/dist`.

## Decisions (settled beyond the spec)

- **Files:** everything new lives in `apps/web/src/animate/`; `GifChooser`, `GifPreview`,
  `GifExport` stay in `components/`. The viewer is `AnimateViewer` (spec §5 name); the player is a
  pure module `player.ts` + the clock effect inside `AnimateViewer` (no `usePreviewPlayer` file).
- **Chunk name:** Vite names a lazily imported module's chunk after the module, so the spec's
  `Animate-*.js` is `AnimateSection-*.js` (no `manualChunks` needed).
- **`#animate`** sits on the `DeferredAnimate` slot `div` (always present, so `/convert#animate`
  works before the chunk loads); the `<section aria-labelledby="animate-title">` inside it carries
  no id (ids must be unique).
- **Reveal answered once:** `reveal.ts` keeps a module flag `pending`; `revealAnimate()` sets it and
  bumps `animateRequest`; the section scrolls/focuses only when `takeReveal()` returns true. A
  remount on another route (stale counter > 0) therefore never scrolls.
- **Visibility:** the preview plays while ≥ 25 % of the **well** is on screen (spec §3 #5; the
  brief's 30 % is the dock rule); the phone dock hides while ≥ 30 % of the **section** is on screen
  (runtime `animateInView`, set by the section). Hidden dock = `data-away` (translate 100 %,
  220 ms; reduced motion → fade) + `inert`.
- **Clock:** `frameAt(elapsed) = floor(elapsed / 80) mod frames`. Resume rule: after Pause the held
  frame; after leaving the screen/tab frame 0; a new job (art, look, animation, Size) starts at 0
  when playing, at the middle frame when paused (so reduced motion and a paused user both see a
  representative still).
- **Holds/dirty box:** identical `FrameSpec` → no work; otherwise compose, take `deltaFrame`'s
  rectangle, convert only it to RGBA words, `putImageData(img, 0, 0, x, y, w, h)`.
  `// ponytail:` Shimmer/Glow `ImageBitmap` caching (spec §6 (3)) is skipped: they change at
  4–12 Hz and the full compose is ≈ 2 ms at 69 × 34; add the cache if the gate's perf check
  exceeds 4 ms.
- **Fit:** the canvas has the GIF's pixel size; a `ResizeObserver` on the well sets its CSS size to
  `fitScale(well − padding, gif, 2)`; `image-rendering: pixelated` only when scale > 1.
- **Shimmer seeds:** rendered (dedicated client, `renderVariants`) only while Shimmer is the
  selected animation and there is a source, once per `cells` change; the same array feeds the
  preview job, the strip/list tile (sampled with `previewCells`) and `useGifExport.start({ …,
  variants })`, so Export never re-renders them.
- **Tiles:** static stills at a fixed frame per animation (Develop 8, Shimmer 3 = variant 1,
  Scanline 18, Typewriter 12, Glow 12); `previewCells` samples ≤ 15 cols × 8 rows (mockup's
  `sample(ART, 15, 8)`) so a 6 px tile fits 64 × 48 (list) and full-width × 56 (strip).
- **No art:** `GifChooser` gains `disabled` (every radio `aria-disabled`, tiles in disabled tokens,
  bodies in `text-3`); Export disabled; the well shows `gifCopy.empty.image|text`.
- **Done state:** `useGifExport` gains `kind: "done"` → status `✓ GIF downloaded` (`text-success`
  + `Check`), alongside the existing flash/celebration. `reset()` is deleted (only the dialog used
  it). `gifDialogDeps` → `animateDeps` (spec §11).
- **Phone action row:** the status row stays reserved (min 20 px + 4 px bar) even when idle, so the
  sticky row never changes height when an export starts. It uses the existing `.material-bar`
  class (inherits the reduced-transparency/contrast fallbacks).
- **Spacing:** the slot is the workspace grid's last child (`col-span-full`); `.animate-slot` sets
  `margin-top` 3rem / 72 px at `lg` (one class, shared with `TextWorkspaceSkeleton`'s reservation): 96 px at `lg` on both routes (gap 24 + 72), 64 px on phone `/convert`
  (gap 16 + 48), 72 px on phone `/text` (its grid gap is 24) — accepted, no workspace gap edits.
- **Box reservation:** `.animate-slot` has a `min-height` formula from the well height; the e2e
  "slot reserves the section's box" holds the chunk request and compares slot heights before/after
  at 1440 × 900 and 390 × 844 (± 2 px). The two rem constants are tuned there, and the CLS ≤ 0.01
  Lighthouse assertion guards the page load.
- `Sheet.tsx` is unchanged: its `onOpenAutoFocus` prop loses its only caller but stays (harmless,
  spec scope is the GIF use).

## Spec ↔ code contradictions (and how this plan resolves them)

| Spec | Code | Resolution |
|---|---|---|
| §7 "Too large: still plays (the preview is not capped)" | `buildGifJob` returns `null` when `planGif` fails, and the preview *is* the exporter's job | No preview for an over-cap grid: the well shows `gifCopy.reasons.size`, Export disabled (the panel repeats the reason). Only reachable above 800 cols / 533 rows. |
| §5 `<section id="animate">` + §10 "the placeholder carries the id" | one id cannot sit on both | id on the slot `div` (decision above). |
| §6 "`deltaFrame`'s rectangle" | `deltaFrame` also allocates the box's index array | reused as is (`// ponytail:` the extra copy is ≤ one frame; inline a box scan if the perf check fails). |
| §6 composer reuse | `composer()` in `run.ts` is module-private | exported (one keyword); Rollup tree-shakes `runGifJob`/the encoder out of the section chunk except `deltaFrame`. |
| §3 #7 chunk `Animate-*.js` | Vite names chunks after the module | `AnimateSection-*.js`. |

## File structure

| Path | New/changed | Responsibility |
|---|---|---|
| `apps/web/src/state/store.ts` | changed | runtime `animateRequest: number`, `animateInView: boolean` |
| `apps/web/src/animate/reveal.ts` | new | `revealAnimate`, `takeReveal`, `loadAnimate`, `preloadAnimate` |
| `apps/web/src/animate/player.ts` | new | `FRAME_MS`, `frameAt`, `fitScale`, `PlayerTarget`, `PreviewPlayer` |
| `apps/web/src/animate/useOnScreen.ts` | new | `useOnScreen(ref, ratio)`, `useTabVisible()` |
| `apps/web/src/animate/AnimateViewer.tsx` | new | well, canvas, clock effect, readout, Pause/Play, `viewerDeps` |
| `apps/web/src/animate/AnimatePanel.tsx` | new | `Scale`, Size `Segmented`, status + Export/Cancel slot |
| `apps/web/src/animate/AnimateSection.tsx` | new | the section: choice, seeds, job, reveal answer, dock flag |
| `apps/web/src/animate/DeferredAnimate.tsx` | new | slot + IO (800 px) + `lazy()` |
| `apps/web/src/export/gif/run.ts` | changed | `export function composer` |
| `apps/web/src/export/gif/copy.ts` | changed | section strings, one-line bodies, `gifReadout` |
| `apps/web/src/components/GifChooser.tsx` | changed | `layout`, `disabled`, static stills (`useTick`/`running` gone) |
| `apps/web/src/components/GifPreview.tsx` | changed | 15-col sampling, `className` sizes the tile |
| `apps/web/src/components/GifExport.tsx` | changed | `animateDeps`, `variants` in `start`, `done` state, no `reset` |
| `apps/web/src/components/ExportBar.tsx` | changed | GIF button → `revealAnimate`; dock `data-away` + `inert` |
| `apps/web/src/components/DownloadMenu.tsx` | changed | `onGif(): void`, `preloadAnimate` |
| `apps/web/src/components/GifDialog.tsx`, `useGifDialog.tsx` | deleted | — |
| `apps/web/src/workspaces/ImageWorkspace.tsx`, `TextWorkspace.tsx` | changed | `<DeferredAnimate />` as the grid's last child |
| `apps/web/src/index.css` | changed (append) | `/* ── animate ── */` block |
| `apps/web/test/animate/reveal.test.ts`, `player.test.ts` | new | unit |
| `apps/web/test/components/animateViewer.test.tsx`, `animate.test.tsx` | new | component |
| `apps/web/test/components/gifDialog.test.tsx` | deleted | replaced by `animate.test.tsx` |
| `apps/web/test/components/exportBar.test.tsx` | changed | reveal instead of dialog |
| `apps/web/test/build/animateChunk.test.ts` | new | source scan + dist budget |
| `apps/web/test/export/gif/decodeGif.ts` | changed | exposes the global `palette` |
| `apps/web/e2e/helpers.gif.ts`, `gif.spec.ts` | rewritten | section e2e incl. WYSIWYG |
| `apps/web/e2e/a11y.spec.ts` | changed | section cases replace dialog cases |

## Task 1: Runtime request counter + `reveal.ts`

**Files:** Modify `apps/web/src/state/store.ts`; create `apps/web/src/animate/reveal.ts`,
`apps/web/test/animate/reveal.test.ts`.

- [ ] **Step 1: Write the failing test** — `apps/web/test/animate/reveal.test.ts`:

```ts
import { expect, test } from "vitest";
import { revealAnimate, takeReveal } from "../../src/animate/reveal.ts";
import { appStore } from "../../src/state/store.ts";

test("every reveal bumps the request counter by one", () => {
  const before = appStore.getState().animateRequest;
  revealAnimate();
  revealAnimate();
  expect(appStore.getState().animateRequest).toBe(before + 2);
});

test("a reveal is answered once: a later mount with the same counter does not scroll again", () => {
  revealAnimate();
  expect([takeReveal(), takeReveal()]).toEqual([true, false]);
});
```

- [ ] **Step 2: Run it** — `pnpm -C apps/web exec vitest run test/animate/reveal.test.ts`.
  Expected: FAIL (`Cannot find module …/animate/reveal.ts`).

- [ ] **Step 3: Store fields** — in `apps/web/src/state/store.ts`, in `interface RuntimeState`
  replace

```ts
  /** Bumped on every copy success; the hero plays `done` once per bump. */
  celebrations: number;
```
with
```ts
  /** Bumped on every copy success; the hero plays `done` once per bump. */
  celebrations: number;
  /** Bumped by `revealAnimate()`: mounts the Animate section and asks it to scroll into view. */
  animateRequest: number;
  /** ≥ 30 % of the Animate section is on screen: the phone export dock steps aside. */
  animateInView: boolean;
```
and in `INITIAL_RUNTIME` replace `  celebrations: 0,` with
```ts
  celebrations: 0,
  animateRequest: 0,
  animateInView: false,
```
Then `grep -rn "celebrations: 0" apps/web/src apps/web/test` — any other full `RuntimeState`
literal gets the same two lines (typecheck names it otherwise).

- [ ] **Step 4: `apps/web/src/animate/reveal.ts`** (Task 4 adds the lazy loader):

```ts
import { appStore } from "../state/store.ts";

let pending = false;

/**
 * "Animated GIF" (export bar, dock) and Download → `.gif`: mount the Animate section if needed,
 * scroll its title under the header and focus the chosen animation. A counter, so every click
 * reveals again.
 */
export function revealAnimate(): void {
  pending = true;
  const { animateRequest, setRuntime } = appStore.getState();
  setRuntime({ animateRequest: animateRequest + 1 });
}

/** True once per reveal: the section answers it; a remount with a stale counter does not. */
export function takeReveal(): boolean {
  const answer = pending;
  pending = false;
  return answer;
}
```

- [ ] **Step 5: Run** — `pnpm -C apps/web exec vitest run test/animate/reveal.test.ts && pnpm -C apps/web typecheck`.
  Expected: 2 passed; typecheck clean.

- [ ] **Step 6: Commit**

```bash
pnpm biome check --write apps/web/src/state/store.ts apps/web/src/animate/reveal.ts apps/web/test/animate/reveal.test.ts
git add apps/web/src/state/store.ts apps/web/src/animate/reveal.ts apps/web/test/animate/reveal.test.ts
git commit -m "feat(web): animate reveal request in the runtime store"
```

## Task 2: Player core (`player.ts`) over the exporter's composer

**Files:** Modify `apps/web/src/export/gif/run.ts`; create `apps/web/src/animate/player.ts`,
`apps/web/test/animate/player.test.ts`.

- [ ] **Step 1: Write the failing test** — `apps/web/test/animate/player.test.ts`. happy-dom has no
  2D canvas: the player takes a `PlayerTarget` (what it needs of a 2D context), faked here.

```ts
import { createCellBuffer } from "@asciilab/engine";
import { expect, test } from "vitest";
import { fitScale, frameAt, type PlayerTarget, PreviewPlayer } from "../../src/animate/player.ts";
import { inksFor, monoPalette } from "../../src/export/gif/palette.ts";
import type { GifJob } from "../../src/export/gif/run.ts";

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
});
```

- [ ] **Step 2: Run it** — `pnpm -C apps/web exec vitest run test/animate/player.test.ts`.
  Expected: FAIL (module not found).

- [ ] **Step 3: Export the composer** — `apps/web/src/export/gif/run.ts`: replace
  `function composer(job: GifJob)` with `export function composer(job: GifJob)` and put this doc
  comment above it: `/** The palette and the per-frame index planes of a job (export and preview share it). */`.

- [ ] **Step 4: `apps/web/src/animate/player.ts`**

```ts
import { ANIMATIONS, type FrameSpec } from "../export/gif/animations.ts";
import { deltaFrame, type Size } from "../export/gif/encode.ts";
import type { Rgb } from "../export/gif/palette.ts";
import { GIF_DELAY_CS } from "../export/gif/plan.ts";
import { composer, type GifJob } from "../export/gif/run.ts";

/** One GIF frame: 8 cs. */
export const FRAME_MS: number = GIF_DELAY_CS * 10;

/** Frame at `elapsedMs` into the loop: a slow frame skips ahead, never slows the loop. */
export function frameAt(elapsedMs: number, frames: number): number {
  return Math.floor(Math.max(0, elapsedMs) / FRAME_MS) % frames;
}

/** Contain-fit scale of `art` in `box`; enlarging stops at `max` (nearest-neighbour 2×). */
export function fitScale(box: Size, art: Size, max: number = 2): number {
  return Math.max(0, Math.min(box.w / art.w, box.h / art.h, max));
}

export interface Pixels {
  readonly data: Uint8ClampedArray;
}

/** What the player needs of a 2D context (a `CanvasRenderingContext2D` satisfies it). */
export interface PlayerTarget {
  createImageData(sw: number, sh: number): Pixels;
  putImageData(
    image: Pixels,
    dx: number,
    dy: number,
    dirtyX: number,
    dirtyY: number,
    dirtyWidth: number,
    dirtyHeight: number,
  ): void;
}

const sameSpec = (a: FrameSpec | null, b: FrameSpec): boolean =>
  a !== null &&
  a.variant === b.variant &&
  a.glow === b.glow &&
  a.tones.every((t, i) => t === b.tones[i]);

/** Palette index → RGBA as one little-endian word (every browser we ship to is little-endian). */
const words = (palette: readonly Rgb[]): Uint32Array =>
  Uint32Array.from(palette, ([r, g, b]) => ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0);

/**
 * Draws a GIF job's frames onto a 2D target with the exporter's own composer and palette, so the
 * preview and the file share every pixel. Holds cost nothing; a change converts only its box.
 */
export class PreviewPlayer {
  readonly frames: number;
  /** The frame on the target (−1 before the first draw). */
  frame: number = -1;
  readonly #target: PlayerTarget;
  readonly #job: GifJob;
  readonly #compose: (spec: FrameSpec) => Uint8Array;
  readonly #words: Uint32Array;
  readonly #image: Pixels;
  readonly #view: Uint32Array;
  #plane: Uint8Array | null = null;
  #spec: FrameSpec | null = null;
  #origin = 0;

  constructor(target: PlayerTarget, job: GifJob) {
    const c = composer(job);
    this.frames = ANIMATIONS[job.animation].frames;
    this.#target = target;
    this.#job = job;
    this.#compose = c.compose;
    this.#words = words(c.palette);
    this.#image = target.createImageData(job.plan.width, job.plan.height);
    this.#view = new Uint32Array(this.#image.data.buffer);
  }

  draw(k: number): void {
    this.frame = k;
    const spec = ANIMATIONS[this.#job.animation].frame(this.#job.grid, k);
    if (sameSpec(this.#spec, spec)) return;
    this.#spec = spec;
    const plane = this.#compose(spec);
    const { width: w, height: h } = this.#job.plan;
    // ponytail: deltaFrame also copies the box's indices; inline a box scan if draw passes 4 ms.
    const box = this.#plane === null ? { x: 0, y: 0, w, h } : deltaFrame(this.#plane, plane, { w, h }, 0, 0);
    this.#plane = plane;
    if (box === null) return;
    for (let y = box.y; y < box.y + box.h; y++)
      for (let x = box.x; x < box.x + box.w; x++)
        this.#view[y * w + x] = this.#words[plane[y * w + x] ?? 0] ?? 0;
    this.#target.putImageData(this.#image, 0, 0, box.x, box.y, box.w, box.h);
  }

  /** Starts the clock at `now` showing frame `from`. */
  start(now: number, from: number): void {
    this.#origin = now - from * FRAME_MS;
    this.draw(from);
  }

  tick(now: number): void {
    const k = frameAt(now - this.#origin, this.frames);
    if (k !== this.frame) this.draw(k);
  }
}
```

- [ ] **Step 5: Run** — `pnpm -C apps/web exec vitest run test/animate/player.test.ts test/export/gif && pnpm -C apps/web typecheck`.
  Expected: 6 new tests pass, the GIF suites unchanged; typecheck clean (a `CanvasRenderingContext2D`
  is assignable to `PlayerTarget`: `ImageData` has `data`, method parameters are bivariant).

- [ ] **Step 6: Commit**

```bash
pnpm biome check --write apps/web/src/export/gif/run.ts apps/web/src/animate/player.ts apps/web/test/animate/player.test.ts
git add apps/web/src/export/gif/run.ts apps/web/src/animate/player.ts apps/web/test/animate/player.test.ts
git commit -m "feat(web): preview player over the GIF composer"
```

## Task 3: Copy, visibility hooks and `AnimateViewer`

**Files:** Modify `apps/web/src/export/gif/copy.ts`; create `apps/web/src/animate/useOnScreen.ts`,
`apps/web/src/animate/AnimateViewer.tsx`, `apps/web/test/components/animateViewer.test.tsx`.

- [ ] **Step 1: Copy** — replace `apps/web/src/export/gif/copy.ts` whole (names, reasons and statuses
  unchanged; bodies tightened to one line in the 340 px panel, spec §9):

```ts
/** Animated GIF copy; lives with the lazy Animate chunk so the entry never ships it. */
export const gifCopy = {
  title: "Animated GIF",
  lede: "Pick an animation and watch it play on your art, exactly as the GIF will.",
  animation: "Animation",
  size: "Size",
  export: "Export GIF",
  cancel: "Cancel",
  making: "Making GIF…",
  done: "GIF downloaded",
  cancelled: "Cancelled",
  failed: "Could not make the GIF",
  progress: "GIF progress",
  pause: "Pause",
  play: "Play",
  pauseLabel: "Pause preview",
  playLabel: "Play preview",
  preparing: "Preparing…",
  empty: { image: "Load an image to animate it", text: "Type some text to animate it" },
  reasons: {
    colour: "Only for single-colour art",
    source: "Needs a photo",
    size: "Reduce columns to export this image",
  },
  animations: {
    develop: { name: "Develop", body: "Rows appear top to bottom" },
    shimmer: { name: "Shimmer", body: "Flickers like film grain" },
    scanline: { name: "Scanline", body: "A bright band sweeps down" },
    typewriter: { name: "Typewriter", body: "Typed out like a terminal" },
    glow: { name: "Glow", body: "The art pulses green" },
  },
} as const;

/** The readout under the preview: `483 × 476 px · 3 s loop`. */
export const gifReadout = (w: number, h: number, seconds: number): string =>
  `${w} × ${h} px · ${seconds} s loop`;
```

- [ ] **Step 2: `apps/web/src/animate/useOnScreen.ts`**

```ts
import { type RefObject, useEffect, useState, useSyncExternalStore } from "react";

/** True while at least `ratio` of `el` is on screen; false until the first observation. */
export function useOnScreen(el: RefObject<Element | null>, ratio: number): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (node === null || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries.at(-1);
        if (e !== undefined) setOn(e.isIntersecting && e.intersectionRatio >= ratio);
      },
      { threshold: [0, ratio] },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [el, ratio]);
  return on;
}

const onVisibility = (cb: () => void): (() => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};

/** True while the tab is visible. */
export function useTabVisible(): boolean {
  return useSyncExternalStore(onVisibility, () => document.visibilityState === "visible");
}
```

- [ ] **Step 3: Write the failing test** — `apps/web/test/components/animateViewer.test.tsx`:

```tsx
import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AnimateViewer, viewerDeps } from "../../src/animate/AnimateViewer.tsx";
import { gifCopy, gifReadout } from "../../src/export/gif/copy.ts";
import { inksFor } from "../../src/export/gif/palette.ts";
import type { GifJob } from "../../src/export/gif/run.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** IntersectionObserver stand-in; `show()` reports every observed element fully on screen. */
class FakeIO {
  static all: FakeIO[] = [];
  readonly cb: (es: { isIntersecting: boolean; intersectionRatio: number }[]) => void;
  constructor(cb: FakeIO["cb"]) {
    this.cb = cb;
    FakeIO.all.push(this);
  }
  observe = (): void => undefined;
  disconnect = (): void => undefined;
}
const show = (): void =>
  act(() => {
    for (const io of FakeIO.all) io.cb([{ isIntersecting: true, intersectionRatio: 1 }]);
  });

const realTarget = viewerDeps.target;
let root: Root;
let host: HTMLDivElement;
let puts: number;
let changes: boolean[];

/** Develop on 4 × 3 cells of "#" (8 × 9 px): rows appear at frames 0, 6 and 12. */
const job = (): GifJob => {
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
};

beforeEach(() => {
  puts = 0;
  changes = [];
  FakeIO.all = [];
  vi.stubGlobal("IntersectionObserver", FakeIO);
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  viewerDeps.target = () => ({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {
      puts++;
    },
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  viewerDeps.target = realTarget;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mount(j: GifJob | null, playing: boolean): void {
  act(() =>
    root.render(
      <AnimateViewer
        job={j}
        playing={playing}
        onPlayingChange={(next) => changes.push(next)}
        empty={gifCopy.empty.image}
        preparing={false}
      />,
    ),
  );
}
const toggle = (): HTMLButtonElement | null => host.querySelector("button");
const advance = (ms: number): void =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

test("playing and on screen: frames advance; the readout names the GIF's size and loop", () => {
  mount(job(), true);
  show();
  advance(1100); // past frames 6 and 12
  expect(puts).toBeGreaterThanOrEqual(3);
  expect(host.textContent).toContain(gifReadout(8, 9, 3)); // 36 frames × 8 cs ≈ 3 s
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.pauseLabel);
  act(() => toggle()?.click());
  expect(changes).toEqual([false]);
});

test("off screen nothing ticks after the first frame", () => {
  mount(job(), true);
  advance(2000);
  expect(puts).toBe(1);
});

test("paused (reduced motion's start): one still of the middle frame, Play offered", () => {
  mount(job(), false);
  show();
  advance(2000);
  expect(puts).toBe(1);
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.playLabel);
});

test("no job: the empty message, no canvas, Play/Pause disabled", () => {
  mount(null, true);
  expect(host.querySelector("canvas")).toBeNull();
  expect(host.textContent).toContain(gifCopy.empty.image);
  expect(toggle()?.disabled).toBe(true);
});
```

- [ ] **Step 4: Run it** — `pnpm -C apps/web exec vitest run test/components/animateViewer.test.tsx`.
  Expected: FAIL (module not found).

- [ ] **Step 5: `apps/web/src/animate/AnimateViewer.tsx`** (the `.animate-well` / `.animate-frame`
  classes arrive with the CSS block in Task 5; until then the well is unstyled, tests do not care):

```tsx
import { Pause, Play } from "@phosphor-icons/react";
import { type JSX, useEffect, useRef, useState } from "react";
import { Button } from "../components/ui/Button.tsx";
import { ANIMATIONS } from "../export/gif/animations.ts";
import { gifCopy, gifReadout } from "../export/gif/copy.ts";
import { GIF_DELAY_CS } from "../export/gif/plan.ts";
import type { GifJob } from "../export/gif/run.ts";
import { fitScale, type PlayerTarget, PreviewPlayer } from "./player.ts";
import { useOnScreen, useTabVisible } from "./useOnScreen.ts";

/** Seam replaced in tests: happy-dom has no 2D canvas. */
export const viewerDeps: { target(canvas: HTMLCanvasElement): PlayerTarget | null } = {
  target: (canvas) => canvas.getContext("2d"),
};

export interface AnimateViewerProps {
  /** The GIF to preview; null = nothing to show (`empty` says why). */
  readonly job: GifJob | null;
  /** The user's intent (Pause / Play); visibility gates it further. */
  readonly playing: boolean;
  onPlayingChange(next: boolean): void;
  readonly empty: string;
  /** Shimmer's seeds are rendering: the readout says so. */
  readonly preparing: boolean;
}

/**
 * The preview well: `job` composed onto a canvas at the GIF's pixel size, contain-fitted (≤ 2×).
 * Plays while ≥ 25 % of the well is on screen and the tab is visible; Pause / Play always shown.
 */
export function AnimateViewer(props: AnimateViewerProps): JSX.Element {
  const { job, playing } = props;
  const wellRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [player, setPlayer] = useState<PreviewPlayer | null>(null);
  const [scale, setScale] = useState(1);
  const onScreen = useOnScreen(wellRef, 0.25);
  const tabVisible = useTabVisible();
  const run = playing && onScreen && tabVisible;
  // Where the clock resumes: the held frame after Pause, frame 0 after leaving the screen.
  const resume = useRef(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  // A new job (art, look, animation, Size): a fresh player; paused shows the middle frame.
  useEffect(() => {
    const canvas = canvasRef.current;
    const target = canvas === null ? null : viewerDeps.target(canvas);
    if (job === null || canvas === null || target === null) {
      setPlayer(null);
      return;
    }
    canvas.width = job.plan.width;
    canvas.height = job.plan.height;
    const p = new PreviewPlayer(target, job);
    const from = playingRef.current ? 0 : Math.floor(p.frames / 2);
    p.draw(from);
    resume.current = from;
    setPlayer(p);
  }, [job]);

  useEffect(() => {
    if (player === null || !run) return;
    let raf = 0;
    const tick = (t: number): void => {
      player.tick(t);
      raf = requestAnimationFrame(tick);
    };
    player.start(performance.now(), resume.current);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      resume.current = playingRef.current ? 0 : player.frame;
    };
  }, [player, run]);

  useEffect(() => {
    const well = wellRef.current;
    if (job === null || well === null || typeof ResizeObserver !== "function") return;
    const ro = new ResizeObserver(() => {
      const pad = 2 * Number.parseFloat(getComputedStyle(well).paddingLeft);
      const box = { w: well.clientWidth - pad, h: well.clientHeight - pad };
      setScale(fitScale(box, { w: job.plan.width, h: job.plan.height }));
    });
    ro.observe(well);
    return () => ro.disconnect();
  }, [job]);

  const seconds =
    job === null ? 0 : Math.round((ANIMATIONS[job.animation].frames * GIF_DELAY_CS) / 100);
  return (
    <div className="flex min-w-0 flex-col">
      <div ref={wellRef} className="animate-well">
        {job === null ? (
          <p className="m-0 text-caption text-text-2">{props.empty}</p>
        ) : (
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="animate-frame"
            style={{
              width: job.plan.width * scale,
              height: job.plan.height * scale,
              imageRendering: scale > 1 ? "pixelated" : "auto",
            }}
          />
        )}
      </div>
      <div className="mt-2 flex min-h-9 items-center justify-between gap-3 pr-1 pl-2">
        <span className="text-readout text-text-2">
          {job === null
            ? ""
            : props.preparing
              ? gifCopy.preparing
              : gifReadout(job.plan.width, job.plan.height, seconds)}
        </span>
        <Button
          variant="ghost"
          disabled={job === null}
          aria-label={playing ? gifCopy.pauseLabel : gifCopy.playLabel}
          onClick={() => props.onPlayingChange(!playing)}
        >
          {playing ? (
            <Pause size={16} weight="bold" aria-hidden="true" />
          ) : (
            <Play size={16} weight="bold" aria-hidden="true" />
          )}
          {playing ? gifCopy.pause : gifCopy.play}
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Run** — `pnpm -C apps/web exec vitest run test/components/animateViewer.test.tsx && pnpm -C apps/web typecheck && pnpm biome check apps/web`.
  Expected: 4 passed; clean. (`gifDialog.test.tsx` still passes: no assertion reads a body string.)

- [ ] **Step 7: Commit**

```bash
pnpm biome check --write apps/web/src/export/gif/copy.ts apps/web/src/animate apps/web/test/components/animateViewer.test.tsx
git add apps/web/src/export/gif/copy.ts apps/web/src/animate/useOnScreen.ts apps/web/src/animate/AnimateViewer.tsx apps/web/test/components/animateViewer.test.tsx
git commit -m "feat(web): Animate preview viewer (canvas, clock, Pause/Play)"
```

## Task 4: The section, its panel, the reused chooser/export, and the dialog's retirement

**Files:** Create `apps/web/src/animate/AnimatePanel.tsx`, `apps/web/src/animate/AnimateSection.tsx`,
`apps/web/test/components/animate.test.tsx`. Modify `apps/web/src/animate/reveal.ts`,
`apps/web/src/components/{GifChooser,GifPreview,GifExport,ExportBar,DownloadMenu}.tsx`,
`apps/web/test/components/exportBar.test.tsx`. Delete `apps/web/src/components/GifDialog.tsx`,
`apps/web/src/components/useGifDialog.tsx`, `apps/web/test/components/gifDialog.test.tsx`.

- [ ] **Step 1: Write the failing test** — `apps/web/test/components/animate.test.tsx` (replaces
  `gifDialog.test.tsx`; same fake job/export seams, now `animateDeps`):

```tsx
import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AnimateSection } from "../../src/animate/AnimateSection.tsx";
import { viewerDeps } from "../../src/animate/AnimateViewer.tsx";
import { revealAnimate } from "../../src/animate/reveal.ts";
import * as controller from "../../src/app/controller.ts";
import { animateDeps } from "../../src/components/GifExport.tsx";
import type { GifProgress } from "../../src/export/gif/client.ts";
import { gifCopy, gifReadout } from "../../src/export/gif/copy.ts";
import { inksFor } from "../../src/export/gif/palette.ts";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

class FakeIO {
  static all: FakeIO[] = [];
  readonly cb: (es: { isIntersecting: boolean; intersectionRatio: number }[]) => void;
  constructor(cb: FakeIO["cb"]) {
    this.cb = cb;
    FakeIO.all.push(this);
  }
  observe = (): void => undefined;
  disconnect = (): void => undefined;
}

const real = { ...animateDeps };
const realTarget = viewerDeps.target;
const realMatchMedia = window.matchMedia;
let root: Root;
let host: HTMLDivElement;
let calls: { animation: string; scale: number; signal: AbortSignal; progress(p: GifProgress): void }[];
let downloads: string[];

function media(on: { wide: boolean; reduced: boolean }): void {
  window.matchMedia = (q: string) =>
    ({
      matches: (q.includes("min-width") && on.wide) || (q.includes("reduce") && on.reduced),
      media: q,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
}

beforeEach(() => {
  calls = [];
  downloads = [];
  FakeIO.all = [];
  vi.stubGlobal("IntersectionObserver", FakeIO);
  media({ wide: true, reduced: false });
  animateDeps.hasSource = () => true;
  animateDeps.renderVariants = async () => null;
  animateDeps.download = (_blob, name) => {
    downloads.push(name);
  };
  // The fake job carries the choice: scale in plan.cellW, and a 4·scale × 3 px plate.
  animateDeps.buildJob = (_s, choice) => ({
    animation: choice.animation,
    colorMode: "none",
    grid: { cols: 1, rows: 1 },
    plan: { cellW: choice.scale, cellH: 1, fontPx: 1, width: 4 * choice.scale, height: 3 },
    variants: [createCellBuffer(1, 1)],
    atlas: new Map(),
    inks: inksFor("dark", "light"),
  });
  animateDeps.exportGif = (job, opts) => {
    calls.push({ animation: job.animation, scale: job.plan.cellW, signal: opts.signal, progress: opts.onProgress });
    return new Promise((_, reject) => {
      opts.signal.addEventListener("abort", () => reject(opts.signal.reason));
    });
  };
  viewerDeps.target = () => ({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => undefined,
  });
  const cells = createCellBuffer(30, 10);
  cells.glyphs.fill(0x23);
  appStore.getState().setRuntime({ cells, flash: null, tab: "image" });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(animateDeps, real);
  viewerDeps.target = realTarget;
  window.matchMedia = realMatchMedia;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  appStore.getState().setOptions({ colorMode: "none" });
  appStore.getState().setRuntime({ flash: null, tab: "image" });
});

function mount(colorMode: "none" | "fg" = "none"): void {
  appStore.getState().setOptions({ colorMode });
  act(() => root.render(<AnimateSection />));
}
// Scoped to the chooser: the Size `Segmented` (1×/2×) also renders role="radio".
const radios = (): HTMLElement[] => [
  ...(host
    .querySelector(`[role='radiogroup'][aria-label='${gifCopy.animation}']`)
    ?.querySelectorAll<HTMLElement>("[role='radio']") ?? []),
];
const byName = (name: string): HTMLElement | undefined =>
  radios().find((r) => r.querySelector("[data-name]")?.textContent === name);
const button = (name: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === name);
const describedBy = (el: HTMLElement | undefined): string | null | undefined =>
  document.getElementById(el?.getAttribute("aria-describedby") ?? "")?.textContent;
const status = (): string | null | undefined =>
  host.querySelector("[aria-live='polite']")?.textContent;
const a = gifCopy.animations;

test("a region titled by its h2 with the five animations; Develop is chosen", () => {
  mount();
  const section = host.querySelector("section");
  expect(document.getElementById(section?.getAttribute("aria-labelledby") ?? "")?.tagName).toBe("H2");
  expect(radios().map((r) => r.querySelector("[data-name]")?.textContent)).toEqual(
    [a.develop, a.shimmer, a.scanline, a.typewriter, a.glow].map((x) => x.name),
  );
  expect(byName(a.develop.name)?.getAttribute("aria-checked")).toBe("true");
  expect(host.textContent).toContain(gifReadout(4, 3, 3));
});

test("colour render: Glow is unavailable and says why", () => {
  mount("fg");
  expect(byName(a.glow.name)?.getAttribute("aria-disabled")).toBe("true");
  expect(describedBy(byName(a.glow.name))).toBe(gifCopy.reasons.colour);
});

test("without a source, Shimmer is unavailable and says why", () => {
  animateDeps.hasSource = () => false;
  mount();
  expect(describedBy(byName(a.shimmer.name))).toBe(gifCopy.reasons.source);
});

test("arrow keys move the selection and skip unavailable options", () => {
  mount("fg");
  const typewriter = byName(a.typewriter.name);
  act(() => typewriter?.click());
  act(() =>
    typewriter?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })),
  );
  expect(byName(a.develop.name)?.getAttribute("aria-checked")).toBe("true"); // wrapped past Glow
  expect(document.activeElement).toBe(byName(a.develop.name));
});

test("Export sends animation + Size; Cancel takes the slot and focus, aborts, Export returns", async () => {
  mount();
  act(() => byName(a.scanline.name)?.click());
  act(() => button("2×")?.click());
  await act(async () => button(gifCopy.export)?.click());
  expect(calls.map(({ animation, scale }) => ({ animation, scale }))).toEqual([
    { animation: "scanline", scale: 2 },
  ]);
  act(() => calls[0]?.progress({ done: 9, total: 36 }));
  expect(host.querySelector("[role='progressbar']")?.getAttribute("aria-valuenow")).toBe("25");
  expect([button(gifCopy.export), document.activeElement]).toEqual([undefined, button(gifCopy.cancel)]);
  await act(async () => button(gifCopy.cancel)?.click());
  expect(calls[0]?.signal.aborted).toBe(true);
  expect(status()).toBe(gifCopy.cancelled);
  expect(document.activeElement).toBe(button(gifCopy.export));
});

test("unmount mid-export aborts", async () => {
  mount();
  await act(async () => button(gifCopy.export)?.click());
  act(() => root.unmount());
  expect(calls[0]?.signal.aborted).toBe(true);
  root = createRoot(host);
});

test("a finished GIF downloads as asciilab-<animation>.gif and reports done", async () => {
  animateDeps.exportGif = async () => new Blob([Uint8Array.of(0x47, 0x49, 0x46)]);
  mount();
  act(() => byName(a.typewriter.name)?.click());
  await act(async () => button(gifCopy.export)?.click());
  expect(downloads).toEqual(["asciilab-typewriter.gif"]);
  expect([status(), appStore.getState().flash]).toEqual([gifCopy.done, gifCopy.done]);
});

test("Pause / Play switches the preview's label; reduced motion starts paused", () => {
  mount();
  const toggle = (): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>(
      `[aria-label='${gifCopy.pauseLabel}'], [aria-label='${gifCopy.playLabel}']`,
    );
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.pauseLabel);
  act(() => toggle()?.click());
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.playLabel);
  act(() => root.unmount());
  root = createRoot(host);
  media({ wide: true, reduced: true });
  mount();
  expect(toggle()?.getAttribute("aria-label")).toBe(gifCopy.playLabel);
});

test("no art: the well says what to do, every option and Export are disabled", () => {
  appStore.getState().setRuntime({ cells: null });
  mount();
  expect(host.textContent).toContain(gifCopy.empty.image);
  expect(radios().every((r) => r.getAttribute("aria-disabled") === "true")).toBe(true);
  expect(button(gifCopy.export)?.disabled).toBe(true);
  act(() => appStore.getState().setRuntime({ tab: "text", bannerCells: null }));
  expect(host.textContent).toContain(gifCopy.empty.text);
});

test("a grid too large for a GIF disables Export and says why", () => {
  appStore.getState().setRuntime({ cells: createCellBuffer(320, 640) });
  mount();
  expect(button(gifCopy.export)?.disabled).toBe(true);
  expect(host.textContent).toContain(gifCopy.reasons.size);
});

test("revealAnimate() scrolls the title and focuses the chosen animation", () => {
  const scrolled: Element[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    scrolled.push(this);
  });
  mount();
  act(() => byName(a.scanline.name)?.click());
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  act(() => revealAnimate());
  expect(scrolled.map((el) => el.tagName)).toEqual(["H2"]);
  expect(document.activeElement).toBe(byName(a.scanline.name));
});

test("on screen the section raises the dock flag; unmount lowers it", () => {
  mount();
  act(() => {
    for (const io of FakeIO.all) io.cb([{ isIntersecting: true, intersectionRatio: 1 }]);
  });
  expect(appStore.getState().animateInView).toBe(true);
  act(() => root.unmount());
  root = createRoot(host);
  expect(appStore.getState().animateInView).toBe(false);
});

test("Shimmer's seeds render once and go to Export with the choice", async () => {
  const seeds = [0, 1, 2, 3].map(() => createCellBuffer(30, 10));
  let renders = 0;
  animateDeps.renderVariants = async (_f, _o, cols) => {
    renders++;
    expect(cols).toBe(30);
    return seeds;
  };
  const handed: unknown[] = [];
  const build = animateDeps.buildJob;
  animateDeps.buildJob = (s, c) => {
    handed.push(c.variants);
    return build(s, c);
  };
  vi.spyOn(controller, "getFrame").mockReturnValue({ width: 1, height: 1, data: new Uint8ClampedArray(4) });
  mount();
  await act(async () => byName(a.shimmer.name)?.click());
  await act(async () => button(gifCopy.export)?.click());
  expect(renders).toBe(1);
  expect(handed.at(-1)).toBe(seeds);
});
```

- [ ] **Step 2: Run it** — `pnpm -C apps/web exec vitest run test/components/animate.test.tsx`.
  Expected: FAIL (`AnimateSection.tsx` not found). (happy-dom implements
  `Element.prototype.scrollIntoView` as a no-op, so the reveal test can spy on it.)

- [ ] **Step 3: `GifPreview.tsx`** — three edits:
  1. `const PREVIEW_COLS = 24;` → `const PREVIEW_COLS = 15;` and its doc comment → `/** The preview
     window: ≤ 15 × 8 cells of 6 px mono at line-height 1 (≤ 54 × 48 px). */`
  2. In `GifPreview`'s props add `/** Tile box (size) classes, e.g. "h-12 w-16". */ className: string;`
     after `colour: boolean;`.
  3. In the outer span's `className`, replace `grid h-14 w-24 shrink-0` with
     `` grid ${props.className} shrink-0 `` (template literal already in use).

- [ ] **Step 4: `GifChooser.tsx`** — replace the file whole (same radiogroup and roving focus;
  static stills; two layouts; `disabled`):

```tsx
import type { CellBuffer } from "@asciilab/engine";
import { Check } from "@phosphor-icons/react";
import { type JSX, type KeyboardEvent, useRef } from "react";
import { ANIMATION_IDS, type AnimationId, type Availability } from "../export/gif/animations.ts";
import { gifCopy } from "../export/gif/copy.ts";
import type { Inks } from "../export/gif/palette.ts";
import { GifPreview } from "./GifPreview.tsx";
import { STEP } from "./ui/Segmented.tsx";

/** Each tile's still: the frame that shows what its animation does (spec §5). */
const STILL: Readonly<Record<AnimationId, number>> = {
  develop: 8,
  shimmer: 3, // variant 1
  scanline: 18,
  typewriter: 12,
  glow: 12,
};
const GROUP = {
  list: "flex flex-col gap-1",
  strip:
    "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:-mx-6 md:scroll-px-6 md:px-6",
} as const;
const ROW = {
  list: "flex w-full min-w-0 items-center gap-3 p-1 pr-3",
  strip: "flex w-[148px] flex-none snap-start flex-col items-stretch gap-2 p-1.5 pb-2.5",
} as const;
const TILE = { list: "h-12 w-16", strip: "h-14 w-full" } as const;
const ROW_BASE =
  "rounded-14 text-left transition-[background-color,scale] duration-120 ease-out";
const ROW_ON =
  "hover:bg-surface-2/60 active:scale-[.97] aria-checked:bg-surface-2 aria-checked:ring-1 aria-checked:ring-line-strong aria-checked:ring-inset aria-checked:hover:bg-surface-2";

/** Where `key` moves from `at` among `n` usable options (wrapping); null for keys we ignore. */
function target(key: string, at: number, n: number): number | null {
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  const step = STEP[key];
  return step === undefined ? null : (((at + step) % n) + n) % n;
}

export interface GifChooserProps {
  value: AnimationId;
  onChange(id: AnimationId): void;
  availability(id: AnimationId): Availability;
  /** The current cells at tile size (`previewCells`); null before a render. */
  preview: CellBuffer | null;
  /** Shimmer's seed renders at tile size; its tile shows the plain art until they arrive. */
  variants: readonly CellBuffer[] | null;
  /** The export's plate, ink and accent, so each tile looks like its GIF. */
  inks: Inks;
  /** Colour render: tiles draw each glyph in its cell fg. */
  colour: boolean;
  /** ≥ lg a vertical list in the panel; below, a horizontal snap strip. */
  layout: "list" | "strip";
  /** No art: every option is disabled. */
  disabled: boolean;
}

/**
 * The five animations as one radiogroup: still tile + name + one line (or why it is unavailable).
 * Roving focus; arrows select and skip unavailable options. Tiles never animate.
 */
export function GifChooser(props: GifChooserProps): JSX.Element {
  const refs = useRef(new Map<AnimationId, HTMLButtonElement>());
  const strip = props.layout === "strip";
  const avail = (id: AnimationId): Availability =>
    props.disabled ? { ok: false, reason: "source" } : props.availability(id);
  const usable = ANIMATION_IDS.filter((id) => avail(id).ok);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const to = target(e.key, usable.indexOf(props.value), usable.length);
    const id = to === null ? undefined : usable[to];
    if (id === undefined) return;
    e.preventDefault();
    props.onChange(id);
    refs.current.get(id)?.focus();
  }

  const check = (checked: boolean, where: string): JSX.Element => (
    <Check
      size={strip ? 14 : 16}
      weight="bold"
      aria-hidden="true"
      className={`${where} ${checked ? "" : "invisible"}`}
    />
  );

  return (
    <div
      role="radiogroup"
      aria-label={gifCopy.animation}
      onKeyDown={onKeyDown}
      className={GROUP[props.layout]}
    >
      {ANIMATION_IDS.map((id) => {
        const av = avail(id);
        const copy = gifCopy.animations[id];
        const checked = id === props.value;
        // No art: the plain body (nothing to fix per option); otherwise the reason, if any.
        const line = av.ok || props.disabled ? copy.body : gifCopy.reasons[av.reason];
        return (
          // biome-ignore lint/a11y/useSemanticElements: styled rows; roving focus + aria-checked give native radio semantics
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
            aria-labelledby={`gif-name-${id}`}
            aria-describedby={`gif-desc-${id}`}
            tabIndex={checked ? 0 : -1}
            className={`${ROW[props.layout]} ${ROW_BASE} ${av.ok ? ROW_ON : "cursor-not-allowed"}`}
            onClick={() => {
              if (av.ok) props.onChange(id);
            }}
          >
            <GifPreview
              cells={props.preview}
              variants={props.variants}
              id={id}
              tick={STILL[id]}
              inks={av.ok ? props.inks : null}
              colour={props.colour}
              className={TILE[props.layout]}
            />
            <span className={`flex min-w-0 flex-1 flex-col gap-0.5 ${strip ? "px-1" : ""}`}>
              <span
                id={`gif-name-${id}`}
                data-name
                className={`text-label ${av.ok ? "text-text" : "text-text-3"}`}
              >
                {copy.name}
                {strip && check(checked, "ml-1.5 inline-block align-[-2px]")}
              </span>
              <span
                id={`gif-desc-${id}`}
                className={`text-caption ${av.ok ? "text-text-2" : "text-text-3"} ${strip ? "line-clamp-2" : ""}`}
              >
                {line}
              </span>
            </span>
            {!strip && check(checked, "shrink-0")}
          </button>
        );
      })}
    </div>
  );
}
```

  Strip: the check follows the name (spec §3 #3, never on the tile); the `aria-hidden` svg adds no
  text, so `[data-name]`'s `textContent` stays the name (tests and the accessible name rely on it).

- [ ] **Step 5: `GifExport.tsx`** — edits (re-read the file first):
  1. Rename `gifDialogDeps` → `animateDeps` everywhere in the file (5 occurrences).
  2. Imports: `import { Check, WarningCircle } from "@phosphor-icons/react";` and add
     `import type { CellBuffer } from "@asciilab/engine";`.
  3. Replace the state type, `STATUS` and the `GifExport` interface with:

```ts
export type GifExportState =
  | { readonly kind: "idle" | "done" | "cancelled" | "failed" }
  | { readonly kind: "busy"; readonly pct: number };

const IDLE: GifExportState = { kind: "idle" };
const STATUS: Readonly<Record<GifExportState["kind"], string>> = {
  idle: "",
  busy: gifCopy.making,
  done: gifCopy.done,
  cancelled: gifCopy.cancelled,
  failed: gifCopy.failed,
};

export interface GifStart {
  readonly animation: AnimationId;
  readonly scale: 1 | 2;
  /** Shimmer's seeds when the caller already has them (the section's preview); rendered if not. */
  readonly variants?: readonly CellBuffer[] | null;
}

export interface GifExport {
  readonly state: GifExportState;
  /** Makes and downloads the GIF; true once it downloaded, false if cancelled or failed. */
  start(choice: GifStart): Promise<boolean>;
  /** Stops a running export (its worker is terminated); false when none was running. */
  cancel(): boolean;
}
```
  4. `async function start(choice: Parameters<GifExport["start"]>[0])` → `async function start(choice: GifStart)`;
     replace the `seeds` statement with

```ts
      const seeds =
        choice.variants ??
        (choice.animation === "shimmer" && frame !== null
          ? await animateDeps.renderVariants(frame, opts, opts.cols, ac.signal)
          : null);
```
  5. After the download, replace `setState(IDLE);` (the one following `abortRef.current = null;`
     in the success path) with `setState({ kind: "done" });`.
  6. Delete the `reset()` method from the returned object (no caller after the dialog goes).
  7. In `GifStatus`, the `<p>` class `${state.kind === "failed" ? "text-danger" : "text-text-2"}` becomes
     `${state.kind === "failed" ? "text-danger" : state.kind === "done" ? "text-success" : "text-text-2"}`
     and, next to the `WarningCircle` line, add
     `{state.kind === "done" && <Check size={16} weight="bold" aria-hidden="true" className="shrink-0" />}`.

- [ ] **Step 6: `reveal.ts`** — add the chunk loader above `let pending` and prefetch on reveal:

```ts
/** The Animate section's chunk: DeferredAnimate's `lazy()` and the prefetches share it. */
export const loadAnimate = (): Promise<typeof import("./AnimateSection.tsx")> =>
  import("./AnimateSection.tsx");

/** Hover / focus on an entry point starts the download. */
export const preloadAnimate = (): void => void loadAnimate().catch(() => undefined);
```
  and make `revealAnimate()`'s first line `preloadAnimate();`.

- [ ] **Step 7: `apps/web/src/animate/AnimatePanel.tsx`**

```tsx
import { type JSX, type ReactNode, useEffect, useRef } from "react";
import { type GifExport, GifStatus } from "../components/GifExport.tsx";
import { Button, labelClass } from "../components/ui/Button.tsx";
import { Segmented, type SegmentedOption } from "../components/ui/Segmented.tsx";
import { gifCopy } from "../export/gif/copy.ts";

export type Scale = "1" | "2";
const SCALES: readonly SegmentedOption<Scale>[] = [
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
];

export interface AnimatePanelProps {
  /** ≥ lg the 340 px panel; below, `display: contents` and Size joins the sticky action row. */
  readonly wide: boolean;
  readonly scale: Scale;
  onScale(next: Scale): void;
  readonly gif: GifExport;
  /** There is art and it fits a GIF. */
  readonly ready: boolean;
  /** Why Export is off for this art (too large), or null. */
  readonly note: string | null;
  onExport(): void;
  /** The animation chooser. */
  readonly children: ReactNode;
}

/**
 * Chooser + Size + the export slot (status left, one primary right, the export bar's order).
 * While busy the chooser and Size are inert and Cancel replaces Export in the same slot.
 */
export function AnimatePanel(props: AnimatePanelProps): JSX.Element {
  const busy = props.gif.state.kind === "busy";
  const exportRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wasBusy = useRef(false);
  // The slot's control swaps: focus follows it (Cancel on start, Export after).
  useEffect(() => {
    if (busy === wasBusy.current) return;
    wasBusy.current = busy;
    (busy ? cancelRef : exportRef).current?.focus({ preventScroll: true });
  }, [busy]);

  const size = (
    <Segmented
      hideLabel
      label={gifCopy.size}
      value={props.scale}
      options={SCALES}
      onChange={(v: Scale) => props.onScale(v)}
    />
  );
  const button = props.wide ? "sm" : "md";
  return (
    <div className="animate-panel">
      {props.wide && (
        <span aria-hidden="true" className={labelClass}>
          {gifCopy.animation}
        </span>
      )}
      <div inert={busy} className="flex min-w-0 flex-col gap-4">
        {props.children}
        {props.wide && (
          <div className="flex items-center justify-between gap-4">
            {/* The visible twin of the group's aria-label (`hideLabel`), kept out of the a11y tree. */}
            <span aria-hidden="true" className={labelClass}>
              {gifCopy.size}
            </span>
            <div className="w-36 shrink-0">{size}</div>
          </div>
        )}
        {props.note !== null && <p className="m-0 text-caption text-text-2">{props.note}</p>}
      </div>
      <div className={`animate-actions ${props.wide ? "" : "material-bar"}`}>
        <GifStatus state={props.gif.state} />
        <div className="flex flex-1 items-center gap-3 lg:flex-none">
          {!props.wide && (
            <div inert={busy} className="w-28 shrink-0">
              {size}
            </div>
          )}
          {busy ? (
            <Button ref={cancelRef} size={button} className="flex-1" onClick={() => props.gif.cancel()}>
              {gifCopy.cancel}
            </Button>
          ) : (
            <Button
              ref={exportRef}
              variant="primary"
              size={button}
              className="flex-1"
              disabled={!props.ready}
              onClick={props.onExport}
            >
              {gifCopy.export}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 8: `apps/web/src/animate/AnimateSection.tsx`**

```tsx
import type { CellBuffer } from "@asciilab/engine";
import { type JSX, useEffect, useMemo, useRef, useState } from "react";
import { getFrame } from "../app/controller.ts";
import { useTheme } from "../app/theme.ts";
import { useMediaQuery, WIDE_QUERY } from "../app/useMediaQuery.ts";
import { GifChooser } from "../components/GifChooser.tsx";
import { animateDeps, useGifExport } from "../components/GifExport.tsx";
import { previewCells } from "../components/GifPreview.tsx";
import { ANIMATION_IDS, type AnimationId, availability } from "../export/gif/animations.ts";
import { gifCopy } from "../export/gif/copy.ts";
import { inksFor } from "../export/gif/palette.ts";
import { gifGridFits } from "../export/gif/plan.ts";
import { REDUCED_MOTION } from "../mascot/Mascot.tsx";
import {
  activeCells,
  activeColorMode,
  appStore,
  effectiveOptions,
  useAppStore,
} from "../state/store.ts";
import { AnimatePanel, type Scale } from "./AnimatePanel.tsx";
import { AnimateViewer } from "./AnimateViewer.tsx";
import { takeReveal } from "./reveal.ts";
import { useOnScreen } from "./useOnScreen.ts";

/** Shimmer's four seed renders of the current art while `wanted`; null until they land. */
function useSeeds(wanted: boolean, cells: CellBuffer | null): CellBuffer[] | null {
  const [seeds, setSeeds] = useState<CellBuffer[] | null>(null);
  useEffect(() => {
    setSeeds(null);
    const frame = getFrame();
    if (!wanted || frame === null || cells === null) return;
    const ac = new AbortController();
    animateDeps
      .renderVariants(frame, effectiveOptions(appStore.getState()), cells.cols, ac.signal)
      .then((v) => {
        if (!ac.signal.aborted) setSeeds(v);
      })
      .catch(() => undefined); // preview only: the still stays
    return () => ac.abort();
  }, [wanted, cells]);
  return seeds;
}

/**
 * "Animated GIF": the preview of the chosen animation on the current art, pixel for pixel the GIF,
 * beside the chooser, Size and Export. Answers `revealAnimate()`; raises the dock flag on screen.
 */
export function AnimateSection(): JSX.Element {
  const cells = useAppStore(activeCells);
  const colorMode = useAppStore(activeColorMode);
  const background = useAppStore((s) => effectiveOptions(s).background);
  const font = useAppStore((s) => s.settings.font);
  const fontSize = useAppStore((s) => s.settings.fontSize);
  const tab = useAppStore((s) => s.tab);
  const request = useAppStore((s) => s.animateRequest);
  const theme = useTheme().resolved;
  const wide = useMediaQuery(WIDE_QUERY);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const colour = colorMode !== "none";
  const hasSource = animateDeps.hasSource();
  const avail = (id: AnimationId) => availability(id, { colour, hasSource });
  const [picked, setPicked] = useState<AnimationId>("develop");
  // A pick that became unavailable (colour turned on, no photo) falls back to the first usable.
  const animation = avail(picked).ok
    ? picked
    : (ANIMATION_IDS.find((id) => avail(id).ok) ?? picked);
  const [scale, setScale] = useState<Scale>("1");
  const [playing, setPlaying] = useState(!reduced);
  const seeds = useSeeds(animation === "shimmer" && hasSource, cells);
  const gif = useGifExport();
  const sectionRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const inView = useOnScreen(sectionRef, 0.3);
  const fits = cells === null || gifGridFits({ cols: cells.cols, rows: cells.rows });

  // biome-ignore lint/correctness/useExhaustiveDependencies: buildGifJob reads the look from the store snapshot; these are its rebuild triggers
  const job = useMemo(
    () =>
      cells === null
        ? null
        : animateDeps.buildJob(appStore.getState(), {
            animation,
            scale: scale === "2" ? 2 : 1,
            variants: seeds,
          }),
    [cells, colorMode, background, font, fontSize, theme, animation, scale, seeds],
  );
  const preview = useMemo(() => (cells === null ? null : previewCells(cells)), [cells]);
  const tileSeeds = useMemo(() => seeds?.map((v) => previewCells(v)) ?? null, [seeds]);

  useEffect(() => appStore.getState().setRuntime({ animateInView: inView }), [inView]);
  useEffect(() => () => appStore.getState().setRuntime({ animateInView: false }), []);

  // A reveal: the title under the header (instant under reduced motion), then the choice.
  useEffect(() => {
    if (request === 0 || !takeReveal()) return;
    titleRef.current?.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" });
    sectionRef.current
      ?.querySelector<HTMLElement>(
        `[role='radiogroup'][aria-label='${gifCopy.animation}'] [aria-checked='true']`,
      )
      ?.focus({ preventScroll: true });
  }, [request, reduced]);

  const empty = !fits
    ? gifCopy.reasons.size
    : tab === "text"
      ? gifCopy.empty.text
      : gifCopy.empty.image;
  return (
    <section ref={sectionRef} aria-labelledby="animate-title">
      <h2 ref={titleRef} id="animate-title" className="scroll-mt-20 text-h2">
        {gifCopy.title}
      </h2>
      <p className="mt-2 max-w-[52ch] text-body-lg text-pretty text-text-2">{gifCopy.lede}</p>
      <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <AnimateViewer
          job={job}
          playing={playing}
          onPlayingChange={setPlaying}
          empty={empty}
          preparing={animation === "shimmer" && hasSource && seeds === null}
        />
        <AnimatePanel
          wide={wide}
          scale={scale}
          onScale={setScale}
          gif={gif}
          ready={cells !== null && fits}
          note={fits ? null : gifCopy.reasons.size}
          onExport={() => void gif.start({ animation, scale: scale === "2" ? 2 : 1, variants: seeds })}
        >
          <GifChooser
            layout={wide ? "list" : "strip"}
            disabled={cells === null}
            value={animation}
            onChange={setPicked}
            availability={avail}
            preview={preview}
            variants={tileSeeds}
            inks={inksFor(background, theme)}
            colour={colour}
          />
        </AnimatePanel>
      </div>
    </section>
  );
}
```

- [ ] **Step 9: Entry points** — `ExportBar.tsx`:
  1. Replace `import { preloadGif, useGifDialog } from "./useGifDialog.tsx";` with
     `import { preloadAnimate, revealAnimate } from "../animate/reveal.ts";`.
  2. Delete `const gif = useGifDialog();` and the `{gif.element}` line.
  3. In `gifButton`: `onPointerEnter={preloadAnimate}`, `onFocus={preloadAnimate}`,
     `onClick={revealAnimate}`.
  4. Both `DownloadMenu`s: `onGif={gif.open}` → `onGif={revealAnimate}`.

  `DownloadMenu.tsx`:
  1. `import { preloadGif } from "./useGifDialog.tsx";` → `import { preloadAnimate } from "../animate/reveal.ts";`;
     the two `preloadGif` uses → `preloadAnimate`.
  2. The prop becomes
     `/** \`.gif\` reveals the Animated GIF section (the menu closes first). */ onGif(): void;`
  3. In `pick`, `props.onGif(triggerRef.current);` → `props.onGif();`.

- [ ] **Step 10: Retire the dialog**

```bash
git rm apps/web/src/components/GifDialog.tsx apps/web/src/components/useGifDialog.tsx apps/web/test/components/gifDialog.test.tsx
grep -rn "GifDialog\|useGifDialog\|gifDialogDeps\|preloadGif" apps/web/src apps/web/test
```
  Expected: the grep prints only `apps/web/test/components/exportBar.test.tsx` lines (next step).

- [ ] **Step 11: `exportBar.test.tsx`** — `import { gifDialogDeps } from "../../src/components/GifDialog.tsx";`
  → `import { animateDeps } from "../../src/components/GifExport.tsx";` and rename the three
  `gifDialogDeps` uses. Delete `dialog`, `dialogName`, `settle`, `pressEscape` and the two dialog
  tests ("the button opens…", "Download → .gif opens…"); add:

```tsx
test("the button and Download → .gif reveal the Animate section; no dialog", () => {
  art();
  act(() => root.render(<ExportBar />));
  const before = appStore.getState().animateRequest;
  act(() => gifButton()?.click());
  act(() => downloadTrigger()?.click());
  const gifItem = [...host.querySelectorAll<HTMLButtonElement>("[role='menuitem']")].find(
    (b) => b.textContent === ".gif",
  );
  act(() => gifItem?.click());
  expect(appStore.getState().animateRequest).toBe(before + 2);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(gifButton()?.hasAttribute("aria-haspopup")).toBe(false);
});
```
  (`vi` stays imported only if still used; Biome flags an unused import.)

- [ ] **Step 12: Run**

```bash
pnpm -C apps/web exec vitest run test/components/animate.test.tsx test/components/exportBar.test.tsx test/components/animateViewer.test.tsx
pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web
```
  Expected: the 13 section tests and the export-bar tests pass (the section is not mounted on the page until Task 5: the button only bumps the counter in this commit); whole suite, types, lint clean.

- [ ] **Step 13: Measure** — `for f in apps/web/src/animate/*.ts* apps/web/src/components/Gif*.tsx; do printf '%s ' "$f"; awk '!/^[[:space:]]*$/ && !/^[[:space:]]*(\/\/|#|--)/' "$f" | wc -l; done`
  Expected: every file ≤ 200 pure LOC (`AnimateSection.tsx` ≈ 140, `GifChooser.tsx` ≈ 130).

- [ ] **Step 14: Commit**

```bash
pnpm biome check --write apps/web/src/animate apps/web/src/components/GifChooser.tsx apps/web/src/components/GifPreview.tsx apps/web/src/components/GifExport.tsx apps/web/src/components/ExportBar.tsx apps/web/src/components/DownloadMenu.tsx apps/web/test/components/animate.test.tsx apps/web/test/components/exportBar.test.tsx
git add apps/web/src/animate/reveal.ts apps/web/src/animate/AnimatePanel.tsx apps/web/src/animate/AnimateSection.tsx apps/web/src/components/GifChooser.tsx apps/web/src/components/GifPreview.tsx apps/web/src/components/GifExport.tsx apps/web/src/components/ExportBar.tsx apps/web/src/components/DownloadMenu.tsx apps/web/test/components/animate.test.tsx apps/web/test/components/exportBar.test.tsx
git commit -m "feat(web): Animated GIF section replaces the GIF dialog"
```

## Task 5: Mount, lazy chunk, dock rule and styles

**Files:** Create `apps/web/src/animate/DeferredAnimate.tsx`, `apps/web/test/build/animateChunk.test.ts`.
Modify `apps/web/src/workspaces/ImageWorkspace.tsx`, `apps/web/src/workspaces/TextWorkspace.tsx`,
`apps/web/src/app/App.tsx` (`TextWorkspaceSkeleton` reservation),
`apps/web/src/components/ExportBar.tsx`, `apps/web/test/components/exportBar.test.tsx`,
`apps/web/src/index.css` (append).

- [ ] **Step 1: Write the failing tests** — `apps/web/test/build/animateChunk.test.ts`
  (the `cameraChunk.test.ts` pattern):

```ts
// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";

const SRC = new URL("../../src/", import.meta.url);
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) =>
  /\.tsx?$/.test(f),
);
const read = (f: string): string => readFileSync(new URL(f, SRC), "utf8");

test("AnimateSection is only ever imported dynamically, by reveal.ts", () => {
  const offenders = files.filter((f) =>
    /^import\s+(?!type\s)[^;]*from\s+"[^"]*AnimateSection(\.tsx)?";/m.test(read(f)),
  );
  const dynamic = files.filter((f) => /import\(\s*"[^"]*AnimateSection\.tsx"\s*\)/.test(read(f)));
  expect([offenders, dynamic]).toEqual([[], ["animate/reveal.ts"]]);
});

const ASSETS = new URL("../../dist/assets/", import.meta.url);
const built = existsSync(ASSETS) ? readdirSync(ASSETS) : [];
const LEDE = "watch it play on your art";

test.skipIf(built.length === 0)(
  "built AnimateSection chunk is ≤ 9 kB gz; no dialog chunk; entry and workspaces carry no section copy (needs `pnpm build`)",
  () => {
    const chunk = built.filter((f) => /^AnimateSection-.*\.js$/.test(f));
    expect(chunk).toHaveLength(1);
    expect(gzipSync(readFileSync(new URL(chunk[0] ?? "", ASSETS))).length).toBeLessThanOrEqual(9 * 1024);
    expect(built.filter((f) => /^GifDialog-/.test(f))).toEqual([]);
    const eager = built.filter((f) => /^(index|ImageWorkspace|TextWorkspace)-.*\.js$/.test(f));
    expect(eager.length).toBeGreaterThanOrEqual(3);
    for (const f of eager) expect(readFileSync(new URL(f, ASSETS), "utf8")).not.toContain(LEDE);
  },
);
```

  And in `exportBar.test.tsx` add (docked dock steps aside while the section is on screen):

```tsx
test("docked: the dock steps aside (data-away + inert) while the Animate section is on screen", () => {
  art();
  act(() => root.render(<ExportBar docked dock={<button type="button">Adjust</button>} />));
  const dock = (): Element | null => host.querySelector(".export-dock");
  expect(dock()?.hasAttribute("data-away")).toBe(false);
  act(() => appStore.getState().setRuntime({ animateInView: true }));
  expect([dock()?.hasAttribute("data-away"), dock()?.hasAttribute("inert")]).toEqual([true, true]);
  act(() => appStore.getState().setRuntime({ animateInView: false }));
});
```

- [ ] **Step 2: Run** — `pnpm -C apps/web exec vitest run test/build/animateChunk.test.ts test/components/exportBar.test.tsx`.
  Expected: the source-scan test passes already (reveal.ts is the only importer); the dock test
  FAILS (`data-away` missing). The dist test is skipped without a build.

- [ ] **Step 3: Dock rule** — `ExportBar.tsx`: after `const flash = …` add
  `const away = useAppStore((s) => s.animateInView);` and on the `export-dock` div add
  `data-away={away ? "" : undefined}` and `inert={away}` (the GIF button that revealed the section
  has already handed focus to the chosen radio, so the dock never goes inert under focus).

- [ ] **Step 4: `apps/web/src/animate/DeferredAnimate.tsx`** (workspace chunk; mirrors
  `DeferredLanding` in `App.tsx`):

```tsx
import { type JSX, lazy, Suspense, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "../app/ErrorBoundary.tsx";
import { useAppStore } from "../state/store.ts";
import { loadAnimate } from "./reveal.ts";

const AnimateSection = lazy(() => loadAnimate().then((m) => ({ default: m.AnimateSection })));
/** A failed dynamic import is cached by the browser; a reload refetches it (state is in the URL). */
const reload = (): void => window.location.reload();

/**
 * The Animated GIF section's slot: reserves its box (`.animate-slot`, no layout shift) and mounts
 * the chunk once the slot is within 800 px of the viewport or a reveal asks for it. `#animate` is
 * a real anchor before the chunk arrives.
 */
export function DeferredAnimate(): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const requested = useAppStore((s) => s.animateRequest > 0);
  useEffect(() => {
    const el = ref.current;
    if (near || el === null || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "800px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return (
    <div ref={ref} id="animate" className="animate-slot col-span-full">
      {(near || requested) && (
        <ErrorBoundary onRetry={reload}>
          <Suspense fallback={null}>
            <AnimateSection />
          </Suspense>
        </ErrorBoundary>
      )}
    </div>
  );
}
```

- [ ] **Step 5: Mount it** — `ImageWorkspace.tsx`: import
  `import { DeferredAnimate } from "../animate/DeferredAnimate.tsx";` and add `<DeferredAnimate />`
  as the `Dropzone`'s last child, after the `{wide ? (…) : (…)}` inspector expression.
  `TextWorkspace.tsx`: same import, `<DeferredAnimate />` after `<BannerControls />`.

  `App.tsx` `TextWorkspaceSkeleton()` ("Same grid and stage height as TextWorkspace") gets the
  matching row, or the new tall grid row moves the footer when the workspace chunk swaps in
  (`e2e/text.spec.ts` "the /text skeleton holds the footer in place"). After the inspector stand-in
  (`<div aria-hidden="true" className="h-[786px] self-start lg:h-[778px] …" />`), add as the
  skeleton grid's last child:

```tsx
      {/* The Animated GIF slot's reserved box (index.css `.animate-slot`, shared with DeferredAnimate). */}
      <div aria-hidden="true" className="animate-slot col-span-full" />
```
  Same class, same grid (`gap-6`, `col-span-full`) as the real slot, so the heights match by
  construction; `.animate-slot` lives in the global `index.css`, which the entry already ships.

- [ ] **Step 6: Styles** — append to `apps/web/src/index.css` (after `/* ── /home strip ── */`):

```css
/* ── animate ── */
/* Animated GIF section (spec 2026-11-03). The slot reserves the mounted section's height, so the
   lazy chunk never shifts the page; the rem constants are tuned by the e2e "slot reserves". */
/* The one source of the slot's box: DeferredAnimate's slot and TextWorkspaceSkeleton's reservation
   both use this class, so the /text skeleton → workspace swap moves nothing. */
.animate-slot {
  --animate-well: clamp(22rem, 60svh, 36rem);
  margin-top: 3rem;
  min-height: calc(max(var(--animate-well) + 2.75rem, 30rem) + 8.5rem);
}
@media (width >= 64rem) {
  .animate-slot {
    margin-top: 72px;
  }
}
.animate-well {
  display: grid;
  place-items: center;
  height: var(--animate-well);
  padding: 24px;
  overflow: hidden;
  border-radius: var(--radius-20);
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--line);
}
/* A white plate on the white surface vanished in the mock: light wells use the page tone. */
:root[data-theme="light"] .animate-well {
  background: var(--bg);
}
.animate-frame {
  display: block;
  border-radius: var(--radius-6);
  box-shadow: 0 0 0 1px var(--line);
}
:root[data-theme="light"] .animate-frame {
  box-shadow:
    0 0 0 1px var(--line),
    0 1px 2px rgb(21 21 24 / 0.06);
}
.animate-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-14);
  background: var(--surface);
}
.animate-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
@media (width < 64rem) {
  .animate-slot {
    --animate-well: min(calc(100vw - 2rem), 60svh);
    min-height: calc(var(--animate-well) + 27rem);
  }
  .animate-well {
    height: auto;
    aspect-ratio: 1 / 1;
    max-height: 60svh;
    padding: 12px;
  }
  /* One column: the panel's parts join the section's flow; the action row rides the bottom edge
     with the dock's material while the section is on screen. */
  .animate-panel {
    display: contents;
  }
  .animate-actions {
    position: sticky;
    bottom: 0;
    z-index: 20;
    flex-wrap: wrap;
    gap: 8px 12px;
    margin-inline: -16px;
    padding: 12px 16px max(12px, env(safe-area-inset-bottom));
    border-radius: 20px 20px 0 0;
    box-shadow: inset 0 1px 0 var(--edge-hi);
  }
  .animate-actions > :first-child {
    flex-basis: 100%;
  }
}
@media (width >= 48rem) and (width < 64rem) {
  .animate-slot {
    --animate-well: min(calc(100vw - 3rem), 60svh);
  }
  .animate-actions {
    margin-inline: -24px;
    padding-inline: 24px;
  }
}
.export-dock {
  transition:
    translate 220ms var(--ease-out),
    opacity 220ms var(--ease-out);
}
.export-dock[data-away] {
  translate: 0 100%;
}
@media (prefers-reduced-motion: reduce) {
  .export-dock[data-away] {
    translate: none;
    opacity: 0;
  }
}
/* ── /animate ── */
```

- [ ] **Step 7: Run**

```bash
pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web
timeout 600 pnpm -C apps/web build
pnpm -C apps/web exec vitest run test/build/animateChunk.test.ts test/build/cameraChunk.test.ts test/build/homeChunk.test.ts
ls apps/web/dist/assets | grep -E '^(AnimateSection|GifDialog|gif\.worker)-.*\.js$'
```
  Expected: all green; the dist test now runs and passes; the `ls` prints one `AnimateSection-*.js`
  and one `gif.worker-*.js`, no `GifDialog-*.js`. If the chunk exceeds 9 kB gz, check that
  `run.ts`'s `runGifJob` and the encoder (except `deltaFrame`) were tree-shaken
  (`grep -c gifHeader apps/web/dist/assets/AnimateSection-*.js` → 0); do not raise the budget.

- [ ] **Step 8: Commit**

```bash
pnpm biome check --write apps/web/src/animate/DeferredAnimate.tsx apps/web/src/workspaces apps/web/src/components/ExportBar.tsx apps/web/src/index.css apps/web/test/build/animateChunk.test.ts apps/web/test/components/exportBar.test.tsx
git add apps/web/src/animate/DeferredAnimate.tsx apps/web/src/workspaces/ImageWorkspace.tsx apps/web/src/workspaces/TextWorkspace.tsx apps/web/src/app/App.tsx apps/web/src/components/ExportBar.tsx apps/web/src/index.css apps/web/test/build/animateChunk.test.ts apps/web/test/components/exportBar.test.tsx
git commit -m "feat(web): mount the Animate section lazily under both workspaces"
```

## Task 6: End-to-end (`gif.spec.ts`, `helpers.gif.ts`, `a11y.spec.ts`)

**Files:** Modify `apps/web/test/export/gif/decodeGif.ts`; rewrite `apps/web/e2e/helpers.gif.ts`,
`apps/web/e2e/gif.spec.ts`; modify `apps/web/e2e/a11y.spec.ts`. (`export.spec.ts`'s "Animated GIF"
disabled-without-image case and `render.spec.ts` need no change: neither opens the dialog.
`text.spec.ts` is not edited, but its footer-stability checks — "the /text skeleton holds the footer
in place at 1440/390px" — stay and must pass: they guard Task 5 Step 5's skeleton reservation.)

- [ ] **Step 1: Decoder exposes the palette** — `apps/web/test/export/gif/decodeGif.ts`: add
  `/** Global colour table, flat r,g,b. */ palette: number[];` to `DecodedGif`, and in `decodeGif`
  change the initialiser to
  `const gif: DecodedGif = { width, height, paletteSize, palette: [...bytes.subarray(13, 13 + paletteSize * 3)], loops: false, frames: [], planes: [] };`
  (`pnpm -C apps/web exec vitest run test/export/gif` stays green).

- [ ] **Step 2: `apps/web/e2e/helpers.gif.ts`** — replace whole:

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

export const gifButton = (page: Page): Locator =>
  page.getByRole("button", { name: "Animated GIF" }).first();

export const section = (page: Page): Locator =>
  page.getByRole("region", { name: "Animated GIF" });

/** "Animated GIF" → the section scrolled into view (mounting its chunk). */
export async function revealSection(page: Page): Promise<Locator> {
  await gifButton(page).click();
  await expect(section(page)).toBeInViewport();
  return section(page);
}

export const animationRadio = (where: Locator, name: string): Locator =>
  where.getByRole("radiogroup", { name: "Animation" }).getByRole("radio", { name, exact: true });

export interface GifOut {
  readonly name: string;
  readonly size: number;
  readonly magic: string;
  readonly gif: DecodedGif;
}

export async function gifDownload(
  page: Page,
  animation: string,
  opts: { readonly scale?: "1×" | "2×"; readonly pixels?: boolean } = {},
): Promise<GifOut> {
  const s = await revealSection(page);
  await animationRadio(s, animation).click();
  await s.getByRole("radiogroup", { name: "Size" }).getByRole("radio", { name: opts.scale ?? "1×" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    s.getByRole("button", { name: "Export GIF" }).click(),
  ]);
  const bytes = await downloadBytes(download);
  return {
    name: download.suggestedFilename(),
    size: bytes.length,
    magic: bytes.subarray(0, 6).toString("latin1"),
    gif: decodeGif(new Uint8Array(bytes), opts.pixels === true),
  };
}

/** The composed index plane shown at animation frame `k` (holds are merged into longer delays). */
export function planeAt(gif: DecodedGif, k: number): Uint8Array {
  let end = 0;
  for (const [i, f] of gif.frames.entries()) {
    end += f.delayCs / 8;
    if (k < end) return gif.planes[i] ?? new Uint8Array();
  }
  return gif.planes.at(-1) ?? new Uint8Array();
}
```

- [ ] **Step 3: `apps/web/e2e/gif.spec.ts`** — replace whole (part 1 of 2):

```ts
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  animationRadio,
  gifButton,
  gifDownload,
  loadSample,
  planeAt,
  revealSection,
  section,
} from "./helpers.gif.ts";
import { waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const BUDGET = 2 * 1024 * 1024;
const NAMES = ["Develop", "Shimmer", "Scanline", "Typewriter", "Glow"];

/** The preview canvas's pixels (RGBA) and size. */
const canvasPixels = (s: Locator): Promise<{ w: number; h: number; rgba: number[] }> =>
  s.locator("canvas").evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")?.getImageData(0, 0, c.width, c.height).data;
    return { w: c.width, h: c.height, rgba: d === undefined ? [] : [...d] };
  });
const hash = async (s: Locator): Promise<string> => (await canvasPixels(s)).rgba.join(",");

test("the Animated GIF button scrolls to the section and focuses the chosen animation; no dialog", async ({
  page,
}) => {
  await loadSample(page, "?a=0.5&c=48");
  const s = await revealSection(page);
  await expect(animationRadio(s, "Develop")).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const title = s.getByRole("heading", { name: "Animated GIF", level: 2 });
  // 16 px under the 64 px header (scroll-margin-top 80 px); ± 5 px for sub-pixel header heights.
  await expect.poll(() => title.evaluate((h) => h.getBoundingClientRect().top)).toBeCloseTo(80, -1);
});

test("Download → .gif reveals the same section", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48");
  await page.getByRole("button", { name: "Download" }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: ".gif", exact: true }).click();
  await expect(section(page)).toBeInViewport();
  await expect(animationRadio(section(page), "Develop")).toBeFocused();
});

test("mono render: all five animations are listed and selectable", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48");
  const s = await revealSection(page);
  await expect(s.getByRole("radiogroup", { name: "Animation" }).getByRole("radio")).toHaveCount(5);
  for (const name of NAMES) {
    await animationRadio(s, name).click();
    await expect(animationRadio(s, name)).toHaveAttribute("aria-checked", "true");
  }
});

for (const animation of ["Develop", "Scanline"]) {
  test(`${animation} downloads a looping multi-frame GIF89a under budget`, async ({ page }) => {
    await loadSample(page, "?a=0.5&c=48");
    const out = await gifDownload(page, animation);
    expect(out.name).toBe(`asciilab-${animation.toLowerCase()}.gif`);
    expect(out.magic).toBe("GIF89a");
    expect(out.size).toBeLessThan(BUDGET);
    expect(out.gif.loops).toBe(true);
    expect(out.gif.frames.length).toBeGreaterThanOrEqual(2);
    await expect(section(page).getByText("GIF downloaded")).toBeVisible();
  });
}

test("Shimmer at 120 columns, 2×: under 2 MB and at most 1600 px wide", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=120");
  const out = await gifDownload(page, "Shimmer", { scale: "2×" });
  expect(out.size).toBeLessThan(BUDGET);
  expect(out.gif.width).toBeLessThanOrEqual(1600);
  expect(out.gif.frames.length).toBeGreaterThanOrEqual(4);
});

test("colour render: Glow is unavailable", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48&col=fg");
  const s = await revealSection(page);
  await expect(animationRadio(s, "Glow")).toHaveAttribute("aria-disabled", "true");
  await expect(s.getByText("Only for single-colour art")).toBeVisible();
});

test("/text: Shimmer needs a photo", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await waitForRender(page);
  const s = await revealSection(page);
  await expect(animationRadio(s, "Shimmer")).toHaveAttribute("aria-disabled", "true");
  await expect(s.getByText("Needs a photo")).toBeVisible();
});

test("Pause holds the preview; Play moves it again", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=32");
  const s = await revealSection(page);
  await animationRadio(s, "Scanline").click(); // changes every few frames, no long hold
  await s.getByRole("button", { name: "Pause preview" }).click();
  const held = await hash(s);
  await page.waitForTimeout(500);
  expect(await hash(s)).toBe(held);
  await s.getByRole("button", { name: "Play preview" }).click();
  await expect.poll(() => hash(s), { timeout: 3000 }).not.toBe(held);
});
```

  Part 2 of 2 (append):

```ts
test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("starts paused on the middle frame, which equals that frame of the GIF pixel for pixel", async ({
    page,
  }) => {
    await loadSample(page, "?a=0.5&c=32");
    const s = await revealSection(page);
    await expect(s.getByRole("button", { name: "Play preview" })).toBeVisible();
    const shown = await canvasPixels(s);
    const out = await gifDownload(page, "Develop", { pixels: true }); // 1×, the default
    expect([shown.w, shown.h]).toEqual([out.gif.width, out.gif.height]);
    const plane = planeAt(out.gif, 18); // Develop: 36 frames, paused on frame 18
    let off = 0;
    for (const [p, idx] of plane.entries()) {
      const want = out.gif.palette.slice(idx * 3, idx * 3 + 3);
      const got = shown.rgba.slice(p * 4, p * 4 + 3);
      if (got.some((v, i) => v !== want[i]) || shown.rgba[p * 4 + 3] !== 255) off++;
    }
    expect(off).toBe(0);
  });
});

test("Cancel during encoding terminates the GIF worker; the next export starts a new one", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const records: { url: string; terminated: boolean }[] = [];
    Object.assign(window, { __workers: records });
    const Native = window.Worker;
    window.Worker = class extends Native {
      constructor(url: string | URL, opts?: WorkerOptions) {
        super(url, opts);
        const rec = { url: String(url), terminated: false };
        records.push(rec);
        const stop = this.terminate.bind(this);
        this.terminate = () => {
          rec.terminated = true;
          stop();
        };
      }
    };
  });
  const gifWorkers = () =>
    page.evaluate(() =>
      (window as unknown as { __workers: { url: string; terminated: boolean }[] }).__workers.filter(
        (w) => w.url.includes("gif.worker"),
      ),
    );
  await loadSample(page, "?a=0.5&c=200");
  let downloads = 0;
  page.on("download", () => {
    downloads++;
  });
  const s = await revealSection(page);
  await animationRadio(s, "Shimmer").click();
  await expect(s.getByText("Preparing…")).toBeHidden(); // seeds landed: Export reuses them
  await s.getByRole("radiogroup", { name: "Size" }).getByRole("radio", { name: "2×" }).click();
  await s.getByRole("button", { name: "Export GIF" }).click();
  const cancel = s.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused(); // Cancel took Export's slot
  await cancel.click();
  await expect(s.getByText("Cancelled")).toBeVisible();
  expect(await gifWorkers()).toEqual([expect.objectContaining({ terminated: true })]);
  await page.waitForTimeout(1500); // a finished encode would have downloaded by now
  expect(downloads).toBe(0);
  await s.getByRole("button", { name: "Export GIF" }).click();
  await expect.poll(async () => (await gifWorkers()).length).toBe(2);
});

/**
 * Slot height while the chunk request is held (placeholder) vs once the section is mounted.
 * No `gotoAndSettle`: the 800 px preload fires during the initial load, so the held request would
 * keep `networkidle` from ever arriving and `release()` would never run (the gated-navigation
 * pattern of text.spec's skeleton test). Wait for the slot itself instead.
 */
async function slotHeights(page: Page): Promise<[number, number]> {
  let release = (): void => undefined;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/assets/AnimateSection-*.js", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/convert", { waitUntil: "commit" });
  const slot = page.locator("#animate");
  await expect(slot).toBeAttached(); // the workspace chunk is in; the section chunk is held
  await waitForRender(page);
  await slot.scrollIntoViewIfNeeded();
  await expect(section(page)).toHaveCount(0); // still the placeholder
  const before = await slot.evaluate((el) => el.getBoundingClientRect().height);
  release();
  await expect(section(page)).toBeVisible();
  const after = await slot.evaluate((el) => el.getBoundingClientRect().height);
  return [before, after];
}

test("the slot reserves the section's box (desktop): mounting shifts nothing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const [before, after] = await slotHeights(page);
  expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
});

test.describe("phones", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the slot reserves the section's box (phone)", async ({ page }) => {
    const [before, after] = await slotHeights(page);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
  });

  test("dock GIF fits 360 px; it reveals the section, the dock steps aside, the sticky row holds Export", async ({
    page,
  }) => {
    await gotoAndSettle(page, "/convert");
    await waitForRender(page);
    const dock = page.locator(".export-dock");
    await expect(dock.getByRole("button", { name: "Animated GIF" })).toHaveText("GIF", {
      useInnerText: true,
    });
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await dock.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await gifButton(page).click();
    await expect(section(page)).toBeInViewport();
    await expect(dock).toHaveAttribute("data-away", "");
    await expect(dock).not.toBeInViewport();
    const exportButton = section(page).getByRole("button", { name: "Export GIF" });
    await expect(exportButton).toBeInViewport();
    const box = await exportButton.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);
    await expect(section(page).getByRole("radiogroup", { name: "Size" })).toBeInViewport();
  });
});
```

- [ ] **Step 4: `a11y.spec.ts`** — `import { openGif } from "./helpers.gif.ts";` →
  `import { revealSection } from "./helpers.gif.ts";`; the two dialog tests become:

```ts
    test("/convert with the Animated GIF section mounted has no serious or critical violations", async ({
      page,
    }) => {
      await gotoAndSettle(page, "/convert");
      await waitForRender(page);
      await revealSection(page);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await settleAnimations(page);
      await audit(page, `${theme} animate section`);
    });

    test("/text with the Animated GIF section mounted has no serious or critical violations", async ({
      page,
    }) => {
      await gotoAndSettle(page, "/text");
      await waitForRender(page);
      await revealSection(page);
      await settleAnimations(page);
      await audit(page, `${theme} /text animate section`);
    });
```
  (The comment above `audit` already covers the `[data-preview]` tiles; the canvas is
  `aria-hidden`.)

- [ ] **Step 5: Run** (nothing of yours on 4173; Playwright builds and serves)

```bash
if lsof -ti tcp:4173; then echo "port 4173 busy: stop that server first"; else
  timeout 1200 pnpm -C apps/web test:e2e e2e/gif.spec.ts e2e/a11y.spec.ts e2e/export.spec.ts e2e/text.spec.ts; fi
```
  Expected: all pass on chromium and webkit. Tuning allowed here: the two rem constants in
  `.animate-slot` (`8.5rem`, `27rem`) until both "slot reserves" tests pass — record the final values
  in the commit message. If the WYSIWYG test fails, the preview and the file diverge: that is a
  real bug (compare `buildGifJob` inputs: theme, background, font size), never a tolerance.

- [ ] **Step 6: Commit**

```bash
pnpm biome check --write apps/web/e2e/helpers.gif.ts apps/web/e2e/gif.spec.ts apps/web/e2e/a11y.spec.ts apps/web/test/export/gif/decodeGif.ts apps/web/src/index.css
git add apps/web/e2e/helpers.gif.ts apps/web/e2e/gif.spec.ts apps/web/e2e/a11y.spec.ts apps/web/test/export/gif/decodeGif.ts
git add apps/web/src/index.css   # only if the slot constants were tuned
git commit -m "test(web): e2e for the Animated GIF section (WYSIWYG, reveal, phones, no CLS)"
```

## Task 7: Final gate

- [ ] **Step 1: Unit, types, lint**

```bash
pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web
```
  Expected: all green.

- [ ] **Step 2: Build + chunk checks**

```bash
timeout 600 pnpm -C apps/web build
pnpm -C apps/web exec vitest run test/build
ls apps/web/dist/assets | grep -E '^(AnimateSection|GifDialog)-.*\.js$'
```
  Expected: `test/build` green including the dist case of `animateChunk.test.ts` (≤ 9 kB gz, no
  section copy in `index-*`/`ImageWorkspace-*`/`TextWorkspace-*`); the `ls` prints exactly one
  `AnimateSection-*.js`.

- [ ] **Step 3: Full Playwright** (chromium + webkit)

```bash
if lsof -ti tcp:4173; then echo "port 4173 busy"; else timeout 1800 pnpm -C apps/web test:e2e; fi
```
  Expected: all pass; `visual.spec.ts` baselines unchanged (viewport shots end above the section).

- [ ] **Step 4: Lighthouse** — the configured URLs (`/`, `/convert`, mobile), then `/text`:

```bash
timeout 900 pnpm -C apps/web lighthouse
timeout 900 pnpm -C apps/web exec lhci autorun --collect.url=http://127.0.0.1:4186/text
```
  Expected: every `lighthouserc.json` assertion passes on all three URLs, including
  `cumulative-layout-shift` ≤ 0.01 (the slot reserves the box; the chunk mounts off-screen).

- [ ] **Step 5: Preview cost spot check** (spec §3 #7: ≤ 4 ms/frame at 1×, ≤ 8 ms at 2×). With the
  Step 3 build served by `timeout 600 pnpm -C apps/web preview --host 127.0.0.1 --port 4190
  --strictPort`, open `http://127.0.0.1:4190/convert` in Chrome (default 69-ish columns), scroll to
  the section, record 3 s in DevTools Performance for Develop 1×, Glow 1× and Glow 2×; read the
  `requestAnimationFrame` task durations. Over budget → add the `ImageBitmap` cache named in the
  `// ponytail:` note in `player.ts` (Glow/Shimmer) or the inline box scan (Develop/Typewriter).
  Record the three medians in the final report. Stop the server.

- [ ] **Step 6: Visual QA** — run `/visual-qa` on `/convert` and `/text` against the mockup
  (`.omo/mock/animate/1440-dark.png`, `390-dark.png`, light pairs): 1440 × 900 and 390 × 844, dark
  and light, scrolled to the section, plus mid-export (Cancel in the slot, progress bar) and the
  empty state after "Clear".

- [ ] **Step 7: Measure LOC** — `for f in apps/web/src/animate/*.ts* apps/web/src/components/Gif*.tsx apps/web/src/components/ExportBar.tsx; do printf '%s ' "$f"; awk '!/^[[:space:]]*$/ && !/^[[:space:]]*(\/\/|#|--)/' "$f" | wc -l; done`
  Expected: every file ≤ 200 pure LOC.

- [ ] **Step 8: Commit** only if Steps 1–7 required fixes (`fix(web): …`, explicit paths).

## Self-review

### Spec coverage

| Spec § | Requirement | Task |
|---|---|---|
| 1, 3 #1 | Section below the workspace, same 1440 container and columns, both routes, h2 + lede | 4 (`AnimateSection`), 5 (`DeferredAnimate` in both workspaces, spacing) |
| 3 #2, 6 | Canvas from `buildGifJob` → `composer` → palette; 1×/2× visible; 80 ms clock; holds free; dirty box; contain-fit ≤ 2×, pixelated up | 2 (`player.ts`), 3 (`AnimateViewer`) |
| 3 #3, 4.1, 4.2 | Radiogroup list ≥ lg / snap strip below; still tiles 64 × 48 / full × 56; check placement; `surface-2` + ring selection | 4 (`GifChooser` `layout`, `STILL`, `GifPreview` `className`) |
| 3 #4, 8, 10 | `revealAnimate()`: mount, scroll h2 to 80 px (instant under reduced motion), focus checked radio; `#animate` anchor; button + `.gif` entry; prefetch on hover/focus; dialog deleted | 1, 4 (`reveal.ts`, ExportBar, DownloadMenu, deletions), 5 (slot id), 6 (e2e) |
| 3 #5, 7 | Plays only on screen (≥ 25 %) + tab visible; Pause/Play always; reduced motion paused on middle frame; selecting restarts at 0 | 3 (viewer + tests), 4 (`playing` init), 6 (Pause/Play, reduced-motion e2e) |
| 3 #6, 4.2 | Phones: square well ≤ 60svh, strip 148 px, sticky action row with dock material, dock hides at ≥ 30 % | 4 (`AnimatePanel`), 5 (CSS, `data-away`), 6 (phones e2e) |
| 3 #7 | Lazy chunk at 800 px / on reveal; reserved box (CLS 0); ≤ 9 kB gz; ≤ 4/8 ms per frame | 5 (`DeferredAnimate`, chunk test), 6 (slot e2e), 7 (Lighthouse, perf spot check) |
| 3 #7 | `/text` skeleton → workspace swap stays shift-free with the new slot row (`TextWorkspaceSkeleton` reserves `.animate-slot`); `text.spec` footer checks stay green | 5 Step 5, 6 (text.spec run), 7 |
| 7 | States: empty (image/text), playing, paused, preparing, exporting (inert + Cancel slot), done, cancelled/failed, too large, fallback | 3, 4 (`GifExport` `done`, panel, section tests) |
| 8 | Region + h2, radiogroup semantics, aria-hidden canvas/tiles, Pause/Play label, focus order, polite status, progressbar | 3, 4, 6 (a11y spec) |
| 9 | Copy | 3 Step 1 |
| 11 | Removed / reused | 4 Steps 3–11 |
| 12 | Unit / component / e2e / perf tests | 1–7 |
| 13 | Out of scope respected | — (no speed/timeline/hover previews/share state) |

### Placeholder scan

No "TBD"/"TODO"/"similar to". Two tuned values are named with their tuning test: the
`.animate-slot` rem constants (Task 6 "slot reserves"). Deliberate shortcuts carry `ponytail:`
notes with their upgrade path (`deltaFrame` copy, no `ImageBitmap` cache).

### Type and name consistency

| Name | Defined | Used |
|---|---|---|
| `animateRequest`, `animateInView` | Task 1 (store) | 1, 4, 5 |
| `revealAnimate`, `takeReveal` | Task 1 | 4 (ExportBar, DownloadMenu, section), tests |
| `loadAnimate`, `preloadAnimate` | Task 4 (`reveal.ts`) | 4 (entry points), 5 (`DeferredAnimate`) |
| `composer` | Task 2 (`run.ts` export) | 2 (`player.ts`) |
| `FRAME_MS`, `frameAt`, `fitScale`, `Pixels`, `PlayerTarget`, `PreviewPlayer` | Task 2 | 3 |
| `useOnScreen`, `useTabVisible` | Task 3 | 3, 4 |
| `gifCopy.{lede,pause,play,pauseLabel,playLabel,preparing,empty}`, `gifReadout` | Task 3 | 3, 4, tests |
| `AnimateViewer`, `AnimateViewerProps`, `viewerDeps` | Task 3 | 4, tests |
| `GifChooserProps.layout`/`disabled`, `GifPreview` `className` | Task 4 | 4 |
| `animateDeps`, `GifStart`, `GifExportState` `done` | Task 4 (`GifExport.tsx`) | 4, tests |
| `AnimatePanel`, `AnimatePanelProps`, `Scale` | Task 4 | 4 |
| `AnimateSection` | Task 4 | 4 (`loadAnimate`), 5, tests |
| `DeferredAnimate` | Task 5 | 5 (workspaces) |
| `planeAt`, `revealSection`, `section`, `DecodedGif.palette` | Task 6 | 6 |
