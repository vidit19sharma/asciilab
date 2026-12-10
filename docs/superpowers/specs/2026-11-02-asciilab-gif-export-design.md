# asciilab — animated GIF export design spec

Status: Draft, 2026-11-02 (amended with the plan: palette sizes, Develop formula, streaming encoder API, floor cell sizes). Product owner: "gif option for photo, which can have some predefined
animations in them". Scope: `apps/web` only (the engine is unchanged). Baseline: `61fe17a`.
Measurements: `.omo/scratch/gif/` (gitignored; `measure.mjs`, `lzw.mjs`, `synth.mjs`, `verify.py`,
`measurements*.json`).

## 1. Goal

The Download menu gains **`.gif`**. Picking it opens a small chooser with **five predefined
animations** (Develop, Shimmer, Scanline, Typewriter, Glow), each with a live tiny preview, a 1×/2×
size choice and an **Export GIF** button. The GIF is built from the CURRENT result (the cells and
settings on screen) in a Web Worker, with a determinate progress bar and Cancel. It loops forever,
runs at 12 fps, lasts 2–3 s, and stays ≤ 2 MB at 120 columns. The source photo never goes into the
GIF. Nothing GIF-related loads until the chooser is first opened.

## 2. Current export pipeline (from code)

- `components/DownloadMenu.tsx`: `type Format = "txt" | "ansi" | "html" | "svg" | "png"`,
  `FORMATS` (exported; `test/pages/home/copy.test.ts` asserts `strings.home.exportFormats` equals the
  three copy labels + `FORMATS.map(f => ".${f}")`, and `test/pages/home/Home.test.tsx` counts 8 chips).
  `download(format, png)` reads `appStore` → `activeCells`, `effectiveOptions`, `activeColorMode`,
  `FONT_STACKS[settings.font]`, `settings.fontSize`, `exportFileName(exportBaseName(activeBaseName(s)), ext)`
  and runs an exhaustive `switch`. Popover on ≥ 768 px; a vaul `Sheet` (lazy chunk) on phones. Rows
  are `role="menuitem"`; PNG scale is a `menuitemradio` group; transparent is a `menuitemcheckbox`.
- `export/rasterize.ts`: `planRaster(cols, rows, {cellW, cellH}, scale)` (canvas limits, integer
  multiples of 1×), `rasterizePng` draws on an `OffscreenCanvas` **on the main thread**: page fill from
  `previewColors(background, theme)`, `fg+bg` cell fills (runs, snapped edges, skipping
  `CELL_FLAG_TRANSPARENT`), then `fillText` runs coloured `colorMode === "none" ? colors.text : fg`.
- `export/html.ts`: `PREVIEW_COLORS` — dark `{page:"#000", text:"#e8e8ea"}`, light
  `{page:"#fff", text:"#161618"}`, transparent `{page:null}` with theme-dependent ink.
- `export/filename.ts`, `export/download.ts` (`downloadBlob`).
- `lib/measureFont.ts`: `FONT_STACKS`, `measureCell(ctx, family, px)` (`h = px × 1.2`),
  `getMeasureCtx()`.
- Engine: `CellBuffer {cols, rows, glyphs: Uint32Array, fg/bg: Uint8Array (RGB ×3), flags}`;
  `render(frame, RenderOptions)` with `dither` (incl. `"noise"`), `ditherStrength` ∈ [0,1], integer
  `seed`; noise dither = `hashNoise(x, y, seed)`.
- Workers: `worker/engine.worker.ts` + `EngineClient` (latest-wins, one per consumer; `useThumbnails`
  keeps a dedicated one). Vite `worker: { format: "es" }`. CSP `worker-src 'self'`.
- `app/controller.ts`: `getFrame()` (current source frame or `null`; `null` on `/text`, which has
  banner cells only). `app/useThumbnails.ts`: `shrinkFrame(f, longEdge)`.
- `strings.ts`: `export` group; `strings.home.exportFormats` lists the chips.
- `mascot/Mascot.tsx`: `REDUCED_MOTION` media query constant; `useMediaQuery`.

## 3. UX

### 3.1 Entry

`FORMATS` becomes `["txt","ansi","html","svg","png","gif"]`. The `.gif` row is a `menuitem` like
the others, but instead of downloading it closes the menu and opens the **GIF chooser**. The home
"Export anywhere" chips follow automatically (`strings.home.exportFormats` gains `".gif"`, the chip
count becomes 9). PNG scale/transparent rows stay PNG-only.

### 3.2 Chooser

Radix `Dialog` (already a dependency; same chrome as `CopyFallbackDialog`) on ≥ 768 px; the existing
`Sheet` on phones. Contents, top to bottom:

1. Title `strings.gif.title` ("Animated GIF").
2. **Animation** radiogroup (`role="radiogroup"`, roving focus, arrows select, disabled options
   skipped): five 44 px+ rows, each = a tiny live preview (`<pre aria-hidden="true">`, ≤ 24 columns,
   6 px mono, plays while the chooser is open and reduced motion is off; reduced motion → a
   single representative still) + the name + a one-line description as text. A disabled option keeps
   its row, uses the disabled tokens (`text-3` on `surface-2`) and shows its reason as the description.
3. **Size** `Segmented` (`1×`, `2×`), default 1×.
4. Footer: **Export GIF** (primary) / Cancel. While encoding: a determinate progress bar
   (`role="progressbar"`, `aria-valuenow` 0–100) + Cancel; the chooser controls are `inert`.
   Status text (`aria-live="polite"`) announces only "Making GIF…", "GIF downloaded" and "Cancelled"
   (not every frame).

Done → `downloadBlob(blob, "asciilab-<animation>.gif")`, the dialog closes, focus returns to the
Download trigger. Closing/cancelling/unmounting mid-encode terminates the worker.

### 3.3 Previews

The preview grid = the current cells sampled nearest-neighbour down to ≤ 24 columns (rows scaled by
the same factor), animated with the same pure frame transform as the export (§4) at 12 fps by one
shared `setInterval` (not one per row). Previews are mono ink on the plate colour, except colour
renders show `fg`. Shimmer's preview uses the four seed variants the worker renders at 24 columns
(§5.3) and shows the still (variant 0) until they arrive.

## 4. The five animations

All at **12 fps** (GIF delay 8 cs; GIF delays are centiseconds, so the true rate is 12.5 fps), loop
forever (NETSCAPE2.0, count 0). Consecutive identical frames are **merged** into one GIF frame with
the summed delay, so holds cost one frame. "Ink" = `previewColors(...).text` (mono) or the cell `fg`
(colour); "dim" = ink mixed 45 % from the plate colour toward the ink; "accent" = the brand green
for the plate (dark plate `#7ade52`, light plate `#367b24`).

| Animation | What moves | Frames (raw → merged) | Loop | Palette (mono) | Mono | Colour (`fg`, `fg+bg`) | `/text` banner |
|---|---|---|---|---|---|---|---|
| **Develop** | Rows appear top → bottom: after frame `k` the first `min(rows, ⌈rows·(k+1)/18⌉)` rows are visible; then hold | 18 reveal + 18 hold = 36 → ≤ 19 | 3 s | 8 (shared mono palette) | yes | yes | yes |
| **Shimmer** | Glyphs re-dither: 4 renders with `dither:"noise"`, `ditherStrength:0.5`, seeds `seed…seed+3`, switching every 3 frames (4 Hz) | 24 → 8 | 2 s | 8 | yes | yes | **no** (needs the source image; disabled, reason shown) |
| **Scanline** | Art drawn dim; a 2-row band at full ink sweeps top → bottom (band top = `round(k·(rows+2)/36) − 2`) | 36 → 36 | 3 s | plate, ink×3, dim×3, transparent = 8 | yes | yes (dim = `fg` 45 % toward the cell background) | yes |
| **Typewriter** | Cells appear in reading order, `⌈cells·(k+1)/24⌉` after frame `k`; a full-cell ink block sits on the write head; then hold 1 s | 24 write + 12 hold = 36 → 25 | 3 s | 8 (cursor = ink level 3) | yes | yes (cursor = `fg` of the head cell) | yes |
| **Glow** | Every glyph's ink pulses dim → accent → dim: step `round((0.5 − 0.5·cos(2πk/24))·5)` of a 6-step ramp | 24 → 11 | 2 s | plate, 6 steps × 3 AA, transparent = 20 | yes | **no** (colour renders keep their own colours; disabled, reason shown) | yes |

**Shimmer forces noise dither** for the GIF only, at strength 0.5 whatever the current dither is:
other dithers are deterministic and would not move; 0.5 keeps the image recognisable. The on-screen
render and its settings are untouched.

Glow starts from dim, not from the plate: from plate colour the art would vanish once per loop.

## 5. Rendering pipeline

### 5.1 Why not `rasterizePng` per frame

`rasterizePng` is reused for its **geometry and colour rules**, not its drawing call: 48 ×
`fillText` + `getImageData` + per-frame colour quantisation on a full-size canvas would block the
main thread (fonts are document fonts — a worker's `OffscreenCanvas` cannot see `@fontsource`
faces without re-registering hashed font URLs), and full RGBA frames need a quantiser even for mono.
Instead the main thread draws **each distinct glyph once** into an alpha atlas with the same font and
`textBaseline: "top"` as `rasterizePng`; the worker composes **palette-index planes** directly from
that atlas. Mono palettes are exact (no quantiser); colours follow `rasterizePng` exactly:
`fg+bg` fills opaque cells with `bg`, `CELL_FLAG_TRANSPARENT` cells show the plate, `colorMode
"none"` uses the plate ink.

### 5.2 Modules (`apps/web/src/export/gif/`)

```ts
// animations.ts — pure, shared by previews and the worker
export type AnimationId = "develop" | "shimmer" | "scanline" | "typewriter" | "glow";
export const ANIMATION_IDS: readonly AnimationId[];
export const TONE: { readonly hidden: 0; readonly ink: 1; readonly dim: 2; readonly cursor: 3 };
export type Tone = 0 | 1 | 2 | 3;
export interface Grid { readonly cols: number; readonly rows: number }
export interface FrameSpec {
  /** Which cell buffer to draw: 0 = the current render; Shimmer 0–3 = seed variants. */
  readonly variant: number;
  /** Tone per cell, length cols × rows. */
  readonly tones: Uint8Array;
  /** Glow ramp step 0–5 (0 for every other animation). */
  readonly glow: number;
}
export interface Animation {
  readonly id: AnimationId;
  readonly frames: number;
  /** Cell buffers the animation needs (Shimmer 4, others 1). */
  readonly variants: number;
  readonly colour: boolean;   // usable for colour renders
  readonly needsSource: boolean; // Shimmer: needs a frame to re-render
  frame(grid: Grid, k: number): FrameSpec;
}
export const ANIMATIONS: Readonly<Record<AnimationId, Animation>>;
export function availability(id: AnimationId, ctx: { colour: boolean; hasSource: boolean }):
  { ok: true } | { ok: false; reason: "colour" | "source" };

// plan.ts — pure geometry
export const GIF_FPS_DELAY_CS = 8;
export const GIF_MAX_SIDE = 1600;
export interface GifPlan { cellW: number; cellH: number; fontPx: number; width: number; height: number }
export function planGif(grid: Grid, metrics: { cellW: number; cellH: number },
  opts: { fontSize: number; scale: 1 | 2 }): GifPlan;

// palette.ts — pure
export interface Inks { plate: Rgb; ink: Rgb; accent: Rgb }
export type Rgb = readonly [number, number, number];
export function inksFor(background: Background, theme: ResolvedTheme): Inks;
export function monoPalette(inks: Inks, glow: boolean): Rgb[];   // last entry = transparent slot
export function medianCut(colors: Map<number, number>, max: number): Rgb[]; // rgb24 → count

// atlas.ts — main thread
export type Atlas = ReadonlyMap<number, Uint8Array>; // code point → cellW×cellH levels 0–3
export function buildAtlas(codePoints: Iterable<number>, plan: GifPlan, fontFamily: string): Atlas;

// compose.ts — pure, worker
export function composeMono(job: ComposeJob, spec: FrameSpec): Uint8Array;   // palette indices
export function composeColour(job: ComposeJob, spec: FrameSpec, lut: ColourLut): Uint8Array;

// encode.ts — pure, worker (hand-rolled GIF89a; §6)
export interface GifFrame { x: number; y: number; w: number; h: number; indices: Uint8Array;
  delayCs: number; transparent: number | null }
export function lzw(indices: Uint8Array, minCode: number): Uint8Array;
export function deltaFrame(prev: Uint8Array, cur: Uint8Array, size: { w: number; h: number },
  transparent: number, delayCs: number): GifFrame | null; // null = identical → extend the hold
export function gifHeader(size, palette): Uint8Array; export function gifFrame(f, bits): Uint8Array;
export function encodeGif(size: { w: number; h: number }, palette: readonly Rgb[],
  frames: readonly GifFrame[]): Uint8Array;
```

`gif.worker.ts` receives one `GifJob` (`{ animation, grid, plan, palette | colour inputs, atlas
masks, variants: CellBuffer[] }`, all `ArrayBuffer`s transferred), streams frame by frame (`run.ts`: compose `k` → `deltaFrame` vs the previous plane → identical extends
the pending frame's delay, else the pending frame is encoded), posts `{ type: "progress", done: k + 1,
total }` per frame, and posts `{ type: "done", blob }` (`image/gif`). `gifClient.ts` `exportGif(job, { signal,
onProgress }): Promise<Blob>` owns one `new Worker(new URL("./gif.worker.ts", import.meta.url),
{ type: "module" })` per export and calls `terminate()` on abort, done or error.

### 5.3 Shimmer variants

`variants.ts` renders the four seeds through a **dedicated `EngineClient`** (the `useThumbnails`
pattern; the main client is latest-wins and must not be superseded): `render(getFrame(),
{ ...effectiveOptions(s), dither: "noise", ditherStrength: 0.5, seed: seed + i })`, awaited one at a
time (latest-wins would drop parallel requests), then `render(null, { ...same, cols: previewCols })`
for the preview set. The client is disposed when the chooser closes. No source frame
(`getFrame() === null`, i.e. `/text`) → Shimmer disabled with reason `source`.

### 5.4 Plate, ink, transparency

Plate = `previewColors(background, theme).page`; a **transparent** render uses the plate of the UI
theme (`dark` → `#000`, else `#fff`) and its ink: GIF transparency is 1-bit and would fringe the
anti-aliased glyphs, and a checker would not be the user's art. Every frame after the first is a
sub-rectangle (`disposal 1`, leave in place) whose unchanged pixels use the reserved transparent
index, so no frame ever needs "restore to background".

## 6. Encoder decision: hand-rolled GIF89a (no new dependency)

Measured with `.omo/scratch/gif/measure.mjs` (Node 26, M-series laptop): a synthetic 120 × 60-cell
render (coherent glyph shapes, 4-level anti-aliasing), every animation of §4, encoded three ways:
(a) **`gifenc` 1.0.3** (MIT, no dependencies, 9.1 kB min / 3.9 kB gzip) with the exact indexed
planes; (b) the hand-rolled encoder, full frames; (c) the hand-rolled encoder with **sub-rectangle
delta frames** + transparent index. Colour rows: `fg+bg`, 64 fg colours, palette from `gifenc`'s
`quantize` for all three (only the encoders are compared). `verify.py` decoded every file with
Pillow: valid `GIF89a … 0x3B`, expected frame counts, loop 0, and frames 0 and 20 of the Scanline
GIF **pixel-identical** to the source planes for all three encoders.

Bytes (encode ms), worst realistic case = dense art (`DENSE=1`) at **2×** (1680 × 1680 px):

| Animation | gifenc | hand, full | hand, delta |
|---|---|---|---|
| Develop (mono) | 1 300 564 (311) | 1 235 298 (914) | **157 843 (180)** |
| Typewriter (mono) | 1 691 676 (366) | 1 604 310 (1273) | **171 406 (219)** |
| Shimmer (mono) | 1 444 149 (173) | 1 382 725 (482) | **1 104 502 (538)** |
| Scanline (mono) | **5 654 087** (771) ✗ | 5 386 747 (2255) ✗ | **471 804 (338)** |
| Glow (mono) | 1 712 755 (232) | 1 638 953 (646) | **1 637 553 (754)** |
| Shimmer (colour) | 2 851 711 (226) ✗ | 2 790 105 (636) ✗ | **1 668 361 (592)** |
| Typewriter (colour) | 3 797 229 (531) ✗ | 3 706 332 (1498) ✗ | **348 433 (228)** |

At 1×, dense (840 × 840): hand-delta 46 kB (Develop) … 571 kB (colour Shimmer); `gifenc`
1.38 MB for Scanline. Sparse art is ~3× smaller still (`measurements.json`).

**Decision: (c), in-repo (`export/gif/encode.ts`, ~110 lines).** `gifenc` always writes frames at
(0, 0) full size (its `encodeImageDescriptor` hard-codes the position), so it cannot emit delta
frames; Scanline and colour renders then break the 2 MB budget by 2.7–2.8×. The hand-rolled LZW is
~3× slower per pixel than `gifenc`'s hashed table (it uses a `Map`), but deltas encode a fraction of
the pixels, so every delta row is the fastest or within 2× of `gifenc`, all < 0.8 s, off the main
thread. Colour quantisation is a **median cut over the cell-colour histogram** (`palette.ts`,
~35 lines): colours are known per cell × 4 AA levels (≤ ~4 × cols × rows distinct), so no
pixel-level quantiser is needed; ≤ 255 distinct colours → exact palette, no cut.
`// ponytail:` the `Map`-based LZW; a typed-array hash table if 2× dense exports exceed 1 s.

## 7. Budgets

| What | Budget | Source |
|---|---|---|
| File size, 120 cols, any animation, 1× and 2× | ≤ 2 MB | §6: worst 1.67 MB (colour Shimmer, 2×, dense) |
| Frame size | ≤ 1600 px per side (`GIF_MAX_SIDE`); 2× that would exceed it falls back to the largest fitting scale | `planGif` |
| Encode time, 120 cols, 2× | < 1.5 s in the worker on a laptop | §6 (< 0.8 s in Node) |
| Main thread | atlas only (one `fillText` per distinct glyph) + 4 Shimmer renders in the engine worker | §5 |
| Entry / converter chunks | unchanged: `GifDialog`, `export/gif/*` and `gif.worker` load on first chooser open | Task 8 bundle check |
| Lighthouse | unchanged on `/` and `/convert` | `lighthouserc.json` |

`planGif`: `k = min(scale, GIF_MAX_SIDE / (cols · cellW), GIF_MAX_SIDE / (rows · cellH))`,
`cellW = max(2, floor(metrics.cellW · k))`, `cellH = max(3, floor(metrics.cellH · k))` (floor keeps both sides ≤ the cap),
`fontPx = fontSize · k`. Integer cells (7.2 → 7 px at 12 px) keep every glyph on whole pixels; the
≤ 3 % aspect drift versus the PNG is accepted.

## 8. Copy (`strings.gif`, appended)

```ts
gif: {
  title: "Animated GIF",
  open: ".gif",
  animation: "Animation",
  size: "Size",
  export: "Export GIF",
  cancel: "Cancel",
  close: "Close",
  making: "Making GIF…",
  done: "GIF downloaded",
  cancelled: "Cancelled",
  failed: "Could not make the GIF",
  progress: "GIF progress",
  needsColourOff: "Only for single-colour art",
  needsPhoto: "Needs a photo",
  animations: {
    develop: { name: "Develop", body: "Rows appear from top to bottom" },
    shimmer: { name: "Shimmer", body: "Characters flicker like film grain" },
    scanline: { name: "Scanline", body: "A bright band sweeps down" },
    typewriter: { name: "Typewriter", body: "Typed out character by character" },
    glow: { name: "Glow", body: "The art pulses green" },
  },
},
```

## 9. Accessibility

- Radiogroup with roving tabindex (arrows move + select, disabled skipped, Home/End), each radio
  ≥ 44 px tall, accessible name = animation name, `aria-describedby` = its description (or the
  disabled reason). Previews `aria-hidden="true"`.
- Progress: `role="progressbar"` with `aria-label={strings.gif.progress}` and `aria-valuenow`; a
  separate `aria-live="polite"` status announces start/done/cancelled only.
- Reduced motion: previews show a still; the exported GIF is unaffected (the user asked for it).
- Focus: opening focuses the selected radio; closing returns focus to the Download trigger.
- Disabled options use tokens, never opacity (DESIGN.md).

`strings.home.exportFormats` gains `".gif"` after `".png"` (sanctioned in-place edit; the chip test
derives from `FORMATS`). `exportBody` stays as written ("an image" covers GIF).

## 10. Testing

| Level | File | What it proves |
|---|---|---|
| unit | `test/export/gif/animations.test.ts` | each `frame(grid, k)` is pure (same input → equal output, input untouched); Develop reveals row 0 first and every row by frame 17; Typewriter's cursor sits on the head cell and is gone in the hold; Scanline's band is exactly 2 ink rows, the rest dim; Shimmer cycles variants 0,1,2,3 every 3 frames; Glow's step is 0 at k=0 and 5 at k=12; `availability` disables Glow for colour and Shimmer without a source |
| unit | `test/export/gif/plan.test.ts` | 1×/2× sizes are integer cells; a 2× plan above 1600 px falls back; both sides ≤ 1600 |
| unit | `test/export/gif/palette.test.ts` | `inksFor` per plate/theme (transparent → theme plate); mono palette sizes 8 / 20 with the transparent slot last; `medianCut` returns ≤ max colours, exact when distinct ≤ max |
| unit | `test/export/gif/encode.test.ts` | `encodeGif` output starts `GIF89a`, ends `0x3B`, has the NETSCAPE loop block and N image descriptors; a small hand-written GIF **decoder in the test** (LZW decode ~30 lines) reads every frame back and composes deltas to the original planes; `deltaFrame` crops to the changed box (null when identical); `runGifJob` merges holds (delays sum) |
| unit | `test/export/gif/compose.test.ts` | mono composition writes plate/ink/dim/cursor indices at the right pixels from a 2-glyph atlas; colour composition maps `fg+bg` cells and `CELL_FLAG_TRANSPARENT` like `rasterizePng` |
| component | `test/components/gifDialog.test.tsx` | 5 radios with names; Glow `aria-disabled` for a colour render, Shimmer for no source; arrows skip disabled; Export calls the client with the selected animation and scale; progress bar `aria-valuenow` follows `onProgress`; Cancel aborts the signal and re-enables the controls; unmount aborts |
| component | `test/pages/home/copy.test.ts` (unchanged) | chips = copy labels + `FORMATS` incl. `.gif`; `Home.test.tsx` chip count 8 → 9 |
| e2e | `e2e/gif.spec.ts` | `.gif` opens the chooser; 5 animations selectable (mono render); each of Develop + Scanline downloads `asciilab-<id>.gif`, magic `GIF89a`, size < 2 MB, frame count ≥ 2 (parsed with the same tiny decoder in `e2e/helpers.gif.ts`); colour render (`col=fg`) → Glow disabled; `/text` → Shimmer disabled, Develop downloads; Cancel during encode → no download |
| perf | `pnpm -C apps/web build` + bundle check | no `gif` module in the entry or the converter chunk; `gif.worker-*.js` and `GifDialog-*.js` exist as separate files |
| perf | `pnpm -C apps/web exec lhci autorun` | scores unchanged |

## 11. Out of scope

- A wipe from the source photo into ASCII (the photo never goes into the GIF: privacy and size).
- Custom/user-defined animations, speed or duration controls, per-animation options.
- Live camera recording ("Record 3 s" for the camera source being specced separately) — follow-up;
  it would feed real frames as variants into the same worker/encoder.
- APNG / WebM / MP4 (WebM via `MediaRecorder` + `captureStream` and APNG are the natural future
  options for truecolour or long clips).
- Share-link state for the chosen animation.

## 12. Open questions

None.

## 13. Decisions settled here

1. Hand-rolled GIF89a encoder with delta frames + median-cut palette; **no new dependency** (§6).
2. Glyph atlas on the main thread, index-plane composition in a dedicated `gif.worker.ts`; the engine
   worker is only used (via a dedicated client) for Shimmer's seed variants.
3. Shimmer forces `dither: "noise"`, `ditherStrength: 0.5`, seeds `seed…seed+3`, GIF only.
4. Glow is mono-only; Shimmer needs a source frame (disabled on `/text`).
5. Transparent renders export on the UI theme's plate; no GIF transparency for the art.
6. Integer cell sizes; frames ≤ 1600 px per side; 1× default, 2× option.
7. Filename `asciilab-<animation>.gif` (as requested; the source name is not used).
8. Chooser = Radix `Dialog` (≥ 768 px) / existing `Sheet` (phones), not a new popover dependency.
9. Holds are merged identical frames; GIF delay 8 cs.
