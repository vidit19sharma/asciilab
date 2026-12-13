# asciilab — Animate section design spec

Status: Draft, 2026-11-03. Product owner: "separate section with better preview, take help of
design skills for it". Bar: Apple-grade. Scope: `apps/web` only; the GIF pipeline
(`export/gif/*`, `gif.worker.ts`, the encoder) is reused unchanged. Baseline: `4eaf51a`.
Supersedes the chooser UX of `2026-11-02-asciilab-gif-export-design.md` §3 (its §4–§7
animations, pipeline, encoder and budgets stand). Mockup: `.omo/mock/animate/index.html`
(+ `1440-{dark,light}.png` full page, `390-{dark,light}.png` = the phone viewport after "Animated GIF",
`390-*-full.png`, `cards.png`).

## 1. Goal

The animated GIF gets its own section on the page, directly below the workspace, on `/convert`
and `/text`: a **large preview that plays the chosen animation on the actual art, pixel for
pixel what the GIF will contain**, the five animations beside it, Size, and Export GIF. The
dialog is retired; the export bar's "Animated GIF" button and the Download menu's `.gif` scroll
to the section.

## 2. Current state (from code)

- `ExportBar.tsx`: "Animated GIF" button (`FilmStrip`, `preloadGif` on hover/focus) and
  `DownloadMenu onGif` both call `useGifDialog().open(trigger)`.
- `useGifDialog.tsx` → lazy `GifDialog.tsx` (chunk `GifDialog-*.js`, 6.3 kB gzip): Radix `Dialog`
  ≥ 768 px, vaul `Sheet` on phones. Body = `GifChooser` (radiogroup, roving focus, five rows,
  each a live 96 × 56 `GifPreview` tile: ≤ 24 cols nearest-sampled, 6 px mono, all five ticking
  at 12 fps) + Size `Segmented` + `GifStatus` + Cancel / Export GIF.
- `GifExport.tsx`: `useGifExport()` (start / cancel / reset, progress, download, flash),
  `GifStatus` (polite status + reserved progress row), `gifDialogDeps` (test seams).
- `export/gif/`: `animations.ts` (pure `frame(grid, k)` → `FrameSpec`), `atlas.ts` (main thread,
  one `fillText` per distinct glyph), `compose.ts` (pure index planes), `palette.ts`, `plan.ts`
  (`planGif`, 1600 px cap), `job.ts` (`buildGifJob`, `sampleCells`), `variants.ts` (Shimmer seeds
  via a dedicated `EngineClient`), `client.ts` + `gif.worker.ts` + `run.ts` + `encode.ts`.
- Page: `App.tsx` `Workspace` = hero (h1 + lede) → workspace grid (`max-w-[1440px]`, gutter
  16/24, `lg:grid-cols-[minmax(0,1fr)_340px]`: source strip, stage, status line, export bar |
  sticky inspector) → on `/convert` the deferred `Landing` (`max-w-1200`, top hairline).
  Phones: the export bar docks to the bottom edge (`export-dock`, 72 px + safe area).

## 3. Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Placement | A section **after the workspace grid, inside the same 1440 px workspace container and gutter** (not the 1200 px landing column), so its two columns sit exactly under the stage column and the inspector column. Rendered by `ImageWorkspace` and `TextWorkspace` (before the deferred Landing on `/convert`; last before the footer on `/text`). 96 px above (64 px below `md`); `h2` "Animated GIF" + one-line lede; no eyebrow, no top hairline. Rejected: inside the inspector (340 px: the preview would be ~300 px, no better than the dialog). |
| 2 | Preview | **(a) `<canvas>` fed by the exporter's own `buildGifJob` → `compose*` → palette**, at the selected Size (1× or 2×). Pixel-exact with the file, and Size becomes visible (2× is sharper). Rejected (b) DOM `<pre>`: crisper than the GIF (over-promises), cannot show 1× vs 2×, and colour dim / `fg+bg` / Glow ramps need span approximations. Details §6. |
| 3 | Chooser | Same radiogroup (`GifChooser`), two layouts — the macOS/iOS Photos filter idiom: **≥ `lg` a vertical list in a 340 px panel beside the preview; below `lg` a horizontal snap strip under it**. Each option: a **static** still tile of the current art at that animation's characteristic frame (64 × 48 in the list, full card width × 56 in the strip) + name + one-line body (or the disabled reason); the check trails the row in the list and follows the name in the strip (never on the tile). Selected = `surface-2` wash + `line-strong` inset ring + check glyph (StylePicker idiom; never a coloured border). Rejected: a five-card row under a full-width preview on desktop — square-ish art leaves most of a 1392 px plate empty and pushes Export below the fold at 1440 × 900. |
| 4 | Entry points | "Animated GIF" (export bar, dock) and `.gif` (Download menu) call `revealAnimate()`: mount the chunk if needed, scroll the h2 to 16 px under the header (`scroll-margin-top: 80px` on the h2, not on the padded section; smooth, instant under reduced motion), then focus the checked radio with `preventScroll`. The dialog, `useGifDialog` and the GIF `Sheet` variant are deleted — one UI, not two. |
| 5 | Motion | Only the preview moves. It plays while ≥ 25 % of it is on screen and the tab is visible (IntersectionObserver + `visibilitychange`; rAF stops otherwise). A **Pause / Play** button is always present (WCAG 2.2.2: the loop runs > 5 s). Reduced motion → starts paused on the animation's middle frame with "Play" (user-initiated motion is fine). Thumbnails never animate; hover never swaps the preview; selecting restarts the loop at frame 0, instantly. |
| 6 | Phones (< `lg`) | Preview full width in a square well capped at 60svh; caption row; the strip (cards 148 px wide, ≥ 44 px tall targets, `scroll-snap-type: x mandatory`, third card peeks). **One action row — `[1× \| 2×]` + Export GIF (`md`, fills the rest) — is `position: sticky; bottom: 0` with the dock's material** (the panel is `display: contents` below `lg`, so the row sticks across the whole section): on arrival Export sits on the bottom edge even when the strip is below the fold (390 × 664 svh), and it lands in place at the section's end. While any of the viewer/panel grid (the sticky row's containing block) is on screen the fixed export dock slides away — it leaves exactly when the row can stick (translateY 100 %, 220 ms; reduced motion = fade): one primary per view, no stacked bars. No text inputs → no keyboard overlap. |
| 7 | Performance | `Animate-*.js` loads when the placeholder is within 800 px of the viewport (IO `rootMargin`) or on `revealAnimate()`; never on the critical path. The placeholder reserves the exact box (fixed well heights, §4) → CLS 0. Preview ≤ 4 ms/frame main thread at 69 × 34 cells 1× (≤ 8 ms at 2×), 0 ms while paused/off-screen. Chunk ≤ 9.5 kB gzip (was 9 kB; the frame cache and device-pixel snap cost ≈ 0.25 kB). |
| 8 | Copy | §9 — reuses `gifCopy` names, reasons and statuses; tightens the five bodies to one line; adds the lede, readout, Pause/Play, Preparing and empty states. |

## 4. Layout

### 4.1 1440 (≥ `lg`): mirrors the workspace grid above

```
 24 ┌──────────────── stage column (1fr = 1028) ───────────────┐ 24 ┌─ inspector (340) ─┐ 24
    │ … stage, status line, export bar  [Animated GIF] …        │    │ Controls (sticky) │
    └───────────────────────────────────────────────────────────┘    └───────────────────┘
                                   96 px
    Animated GIF                                                        ← h2 (28/600)
    Pick an animation and watch it play on your art, exactly as the…    ← lede, body-lg text-2, ≤ 52ch
                                   24 px
    ┌─ viewer well (rounded-20, surface, line) ────────────────┐    ┌─ panel (rounded-14) ──┐
    │                                                           │    │ Animation             │
    │              ┌─ GIF frame (true plate) ─┐                 │    │ ▣ Develop          ✓  │
    │              │   ascii art, playing     │  height:        │    │   Rows appear from…   │
    │              │   (canvas, 483 × 476 at  │  clamp(22rem,   │    │ ▣ Shimmer             │
    │              │    1×, contain-fitted)   │  60svh, 36rem)  │    │ ▣ Scanline            │
    │              └──────────────────────────┘                 │    │ ▣ Typewriter          │
    │                                                           │    │ ▣ Glow                │
    └───────────────────────────────────────────────────────────┘    │ Size        [1× | 2×] │
    483 × 476 px · 3 s loop                             [⏸ Pause]    │ status…  [Export GIF] │
                                                                      └───────────────────────┘
```

- Grid `lg:grid-cols-[minmax(0,1fr)_340px] gap-6`, same as the workspace; header spans both.
- Well: `surface` (dark) / `bg` (light — a white plate on the white `surface` vanished in the mock) + 1 px `line` ring, radius 20 (stage radius); padding 24; the GIF frame is
  centred, radius 6, 1 px `line` ring (light theme + hairline shadow), filled with the GIF's
  true plate. Fixed height `clamp(22rem, 60svh, 36rem)` whatever the art (no CLS, calm rhythm).
- Caption row under the well (not on it — no overlays on the art): readout left (`text-readout
  text-text-2`), Pause/Play right (ghost `sm`, icon 16 bold + label).
- Panel: `rounded-14 border-line bg-surface p-4`, `self-start` (as tall as its content, ≈ 480 px; the well is ≈ 540 px at 900 px tall).
  Order: "Animation" label → list (rows ≥ 56 px: 64 × 48 tile, name `text-label`, one-line body
  `text-caption text-2`, check; a 96 px tile wrapped every body to two ragged lines) → Size row (label left, `Segmented` w-36 right) → export row
  (status / progress flex-1 left, primary trailing: the export bar's own order).

### 4.2 390 (< `lg`)

```
 16 ┌──────────── 358 ────────────┐ 16
    Animated GIF                       h2 24/600
    Pick an animation and watch…       lede 17
    ┌─ well, aspect 1 / 1, ≤ 60svh ┐
    │   ┌── GIF frame ──┐          │    padding 12; 1× frame shrinks to fit (smooth)
    │   │   playing     │          │
    │   └───────────────┘          │
    └──────────────────────────────┘
    483 × 476 px · 3 s     [⏸ Pause]  44 px target on coarse pointers
    ┌─────────┐┌─────────┐┌──────     strip: 148 px cards, gap 8, snap start,
    │ ▣ tile  ││ ▣ tile  ││ ▣ ti      scroll-padding 16, bleeds to the screen edge
    │Develop ✓││ Shimmer ││ Scan      check follows the name
    │ Rows ap…││ Flicker…││ A br      body clamps to 2 lines
    └─────────┘└─────────┘└──────
  ╭──────────────────────────────────╮ sticky bottom: 0, dock material, safe-area pad
  │ status / progress (when present) │
  │ [1× | 2×]  [    Export GIF     ] │ md 44 px
  ╰──────────────────────────────────╯
```

## 5. Components

```
ImageWorkspace / TextWorkspace
└─ <DeferredAnimate />                      workspace chunk; placeholder box + IO + lazy()
   └─ <AnimateSection />                    Animate-*.js; <section id="animate" aria-labelledby>
      ├─ <h2 id="animate-title"> + <p> lede
      ├─ <AnimateViewer />                  canvas + readout + Pause/Play
      └─ <AnimatePanel>                     div on lg, flat stack below
         ├─ <GifChooser layout="list" | "strip" />   (static tiles)
         ├─ Size <Segmented />
         └─ <GifStatus /> + Export GIF | Cancel      (useGifExport)
```

```ts
// AnimateSection.tsx — owns the choice; reads the store; one export at a time.
export function AnimateSection(): JSX.Element;
// AnimateViewer.tsx
interface AnimateViewerProps {
  job: GifJob | null;            // buildGifJob(state, { animation, scale, variants }); null = no art
  playing: boolean;              // user intent (Pause/Play); visibility gates it further
  onPlayingChange(next: boolean): void;
  reducedMotion: boolean;        // start paused on the middle frame
}
// usePreviewPlayer.ts — the clock + incremental compositor (§6); returns the canvas ref.
export function usePreviewPlayer(job: GifJob | null, run: boolean): RefObject<HTMLCanvasElement>;
// GifChooser.tsx — existing props minus `running`, plus:
interface GifChooserProps { layout: "list" | "strip"; /* tiles are stills */ }
// reveal.ts (workspace chunk, tiny): bumps appStore runtime `animateRequest`.
export function revealAnimate(): void;
```

`DeferredAnimate` mounts the chunk on IO or when `animateRequest` changes; `AnimateSection`
reacts to a new `animateRequest` by scrolling + focusing (§7). `GifChooser` tiles take a fixed
`tick` per animation (Develop 8, Shimmer variant 1, Scanline 18, Typewriter 12, Glow 12) instead
of the shared 12 fps counter (`useTick` is deleted).

## 6. Preview rendering

**Decision (a): a canvas composed by the exporter's own code.** `buildGifJob(state, { animation,
scale, variants })` (already used by Export; atlas on the main thread) gives the `GifJob`; each
tick runs the same `ANIMATIONS[id].frame(grid, k)` → `composeMono` / `composeColour` → the job's
palette, so the preview and the file share every pixel. The job is rebuilt when cells, colour
settings, theme (plate/ink), animation or Size change; never per frame.

| | (a) canvas + `compose` — chosen | (b) DOM `<pre>` swapped per frame |
|---|---|---|
| Fidelity | identical to the GIF: integer cells, 4-level AA, palette, plate | browser text at screen resolution: sharper than the file |
| Size 1× / 2× | visible (2× composes 24 px glyphs) | invisible |
| Colour / dim / Glow | free (same palette code) | spans per run; `fg+bg` dim and the Glow ramp approximated |
| Cost | compose + `putImageData` (≈ 230 k px at 69 × 34, 1×) | layout of 2.4 k chars/frame, cheap |
| Code | ~80 lines (`usePreviewPlayer`) | ~120 lines + a second set of colour rules to keep in sync |

**Clock.** Frame period = the GIF's 8 cs (80 ms; 12.5 fps), `k = floor(elapsed / 80) mod
frames`, driven by `requestAnimationFrame`. A slow frame skips ahead, never slows the loop.

**Budget.** ≤ 4 ms/frame on the main thread at 69 × 34 cells 1× (≈ 2 ms measured class: compose
≈ 1 ms, palette → RGBA + `putImageData` ≈ 1 ms); ≤ 8 ms at 2×. Held by: (1) holds are free — if
`FrameSpec` (tones, variant, glow) equals the previous one, nothing is composed; (2) only the
changed box is converted and put (`deltaFrame`'s rectangle, `putImageData(…, dirty)`), so
Develop / Typewriter / Scanline touch a few rows; (3) every distinct converted frame is cached
as `ImageData` (keyed by its `FrameSpec`) while the cache stays ≤ 16 MB, so a replayed frame is
one `putImageData`. Measured (69 × 34, steady state, p95): 1× all animations ≤ 3.5 ms — met. At
2× a frame is 3.8 MB, so the cap holds 4 frames: Shimmer and Develop stay ≤ 4 ms, Scanline /
Typewriter / Glow reach 10–16 ms at p95 on uncached frames (0 long tasks, cadence unaffected at
12.5 fps). Accepted for v1; the lever if it matters is caching index planes (1 B/px) instead of
RGBA, which would hold Glow entirely and half of Scanline.
Display: the canvas has the GIF's pixel size and is CSS-fitted (`contain`) into the well, at
most 2×. An enlargement snaps down to a whole number of device pixels per GIF pixel (uneven
nearest-neighbour duplication showed as jagged glyphs) and uses `image-rendering: pixelated`
only at a whole factor ≥ 2; a downscale keeps its exact fit and is drawn smoothly.
Shimmer's seeds come from `renderVariants(frame, opts, opts.cols)` once per art change and are
handed to Export, so Export no longer re-renders them.

## 7. States

| State | Viewer | Panel |
|---|---|---|
| No art (`/convert` after Clear) | empty well, centred `text-caption text-2` "Load an image to animate it" | options disabled (tiles in disabled tokens), Export disabled |
| No art (`/text`, empty input) | "Type some text to animate it" | same |
| Idle / playing | frame plays; readout `483 × 476 px · 3 s loop`; "Pause" | selected option checked; Export enabled |
| Paused | frame held where paused; "Play" | unchanged |
| Reduced motion | middle frame, "Play"; Play runs the loop (user-initiated) | unchanged |
| Off-screen / tab hidden | clock stopped, canvas keeps the last frame; resumes at frame 0 | — |
| Preparing Shimmer | current art as a still; readout replaced by "Preparing…" | Export enabled (it awaits the same seeds) |
| Exporting | keeps playing | list + Size `inert`; primary slot = **Cancel** (focused); status "Making GIF…"; progress bar fills under it |
| Done | — | status `✓ GIF downloaded` (`text-success`, glyph), Export back; celebrations +1 (existing flash) |
| Cancelled / failed | — | "Cancelled" / `⚠ Could not make the GIF` (`text-danger`), Export back |
| Too large (`!gifGridFits`) | still plays (the preview is not capped) | caption "Reduce columns to export this image"; Export disabled |
| Selected option became unavailable (colour on, no photo) | switches to the first usable (existing fallback) | that option shows its reason |

## 8. Accessibility

- `<section id="animate" aria-labelledby="animate-title">`; h2 is the page's next heading level
  after the h1 (the landing's h2s follow it).
- Radiogroup "Animation": roving tabindex, arrows/Home/End select and skip disabled options
  (existing `GifChooser`), each radio named by its animation and described by its body or
  reason; disabled = `aria-disabled` + tokens, never opacity. Tiles and the canvas are
  `aria-hidden`; the canvas has no role (decorative duplicate of the selection + readout).
- Pause/Play: one plain `button` whose label switches ("Pause preview" / "Play preview"; no
  `aria-pressed`, the label carries the state); focus stays on it.
- Focus order: Pause/Play → radios (one tab stop) → Size → Export GIF. Lede and readout are text.
- Live region: the existing `GifStatus` (`aria-live="polite"`; start, done, cancelled, failed
  only). "Preparing…" is not announced. `role="progressbar"` with `aria-valuenow`.
- Targets: list rows ≥ 56 px, strip cards ≥ 44 px, buttons `sm` grow to 44 px on coarse pointers.
- `revealAnimate()` focuses the checked radio (`focus({ preventScroll: true })` after starting
  the scroll), so screen readers land on the choice, not on the h2.
- Contrast: every string ≥ 4.5:1 in both themes (tokens); the GIF plate inside the well is the
  user's art, outside the token rules.

## 9. Copy (`gifCopy`, appended; sentence case)

| Key | Text |
|---|---|
| `title` (h2, unchanged) | Animated GIF |
| `lede` | Pick an animation and watch it play on your art, exactly as the GIF will. (two lines at 390) |
| `readout` | `{w} × {h} px · {s} s loop` (mono) |
| `pause` / `play` | Pause / Play (`aria-label`: Pause preview / Play preview) |
| `preparing` | Preparing… |
| `empty.image` / `empty.text` | Load an image to animate it / Type some text to animate it |
| bodies (one line in the 340 px panel) | Develop "Rows appear top to bottom" · Shimmer "Flickers like film grain" · Scanline "A bright band sweeps down" · Typewriter "Typed out like a terminal" · Glow "The art pulses green" |
| names, reasons, statuses | unchanged (`gifCopy.animations[*].name`, `reasons`, `making`, `done`, `cancelled`, `failed`) |

`strings.export.gif` ("Animated GIF") stays the entry label, so the button and the section it
scrolls to carry the same name.

## 10. Entry points

- `ExportBar`: the GIF button (inline and docked) calls `revealAnimate()`; `onPointerEnter` /
  `onFocus` prefetch `Animate-*.js` (replaces `preloadGif`). No `aria-haspopup`.
- `DownloadMenu`: `onGif(trigger)` → `onGif()`; the `.gif` row closes the menu, then reveals.
- `#animate` is a real anchor (the placeholder carries the id), so `/convert#animate` works.
- Phones: the dock's GIF button reveals the section; the dock then hides (§3 #6).

## 11. Removed / reused

Removed: `GifDialog.tsx`, `useGifDialog.tsx` (`preloadGif`, the shared dialog instance), the GIF
use of `Sheet`, `GifChooser`'s `useTick` + `running`, the `GifDialog-*.js` chunk.
Reused unchanged: `useGifExport`, `GifStatus`, `gifDialogDeps` (renamed `animateDeps`, same
seams), `animations.ts`, `atlas.ts`, `compose.ts`, `palette.ts`, `plan.ts`, `job.ts`,
`variants.ts`, `client.ts`, `gif.worker.ts`, `run.ts`, `encode.ts`. Reused with a prop:
`GifChooser` (`layout`), `GifPreview` (fixed tick).

## 12. Tests

| Level | File | Change |
|---|---|---|
| component | `test/components/gifDialog.test.tsx` → `animate.test.tsx` | section has h2 + 5 radios; Glow / Shimmer reasons; arrows skip disabled; Export → `exportGif` with animation + scale; progress `aria-valuenow`; Cancel aborts and restores Export; unmount aborts; Pause/Play toggles the label; reduced motion starts paused; empty states; `revealAnimate()` focuses the checked radio |
| unit | `test/components/usePreviewPlayer.test.ts` (new) | `k` from elapsed time at 80 ms; identical `FrameSpec` skips compose; dirty box = `deltaFrame` box; stops when not visible |
| component | `exportBar` tests | GIF button and `.gif` call `revealAnimate` (runtime `animateRequest` +1); no dialog in the DOM |
| a11y | dialog cases → section cases | axe on `/convert` and `/text` with the section mounted; no `role="dialog"` |
| e2e | `e2e/gif.spec.ts`, `helpers.gif.ts` | the button scrolls the section into view and focuses the radio; Develop + Scanline download from the section (magic, < 2 MB, ≥ 2 frames); **WYSIWYG: frame `k` of the downloaded GIF (decoded by `helpers.gif.ts`) equals the preview canvas at a paused frame `k`**; colour → Glow disabled; `/text` → Shimmer disabled; Cancel → no download |
| perf | build + bundle check | `Animate-*.js` exists, not in the entry or workspace chunks; no `GifDialog-*.js`; ≤ 9.5 kB gzip |
| perf | lhci | `/convert` and `/text` unchanged (CLS 0) |

## 13. Out of scope

Speed, duration or per-animation options; a timeline/scrubber; hover previews; share-link state
for the animation; recording the camera; APNG/WebM/MP4; a photo-to-ASCII wipe.
