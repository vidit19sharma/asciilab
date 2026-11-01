# asciilab — Simple / Pro converter design spec

Status: Draft, 2026-11-01. Scope: the image workspace inspector (`/`). Baseline: `2243b5d`.

## 1. Goal

The inspector shows 7 sections / ~20 controls at once. Make the default view **Simple** — a Style picker (6 presets drawn as live thumbnails of the current image), a Size slider, an Invert switch — and keep today's full inspector as **Pro**, one toggle away. Pro is hidden by default, never gated (free OSS: no account, no payment). Every Simple action is an ordinary edit of `settings.options`; Pro shows the exact values a preset set — there is no Simple-only state.

## 2. Current state (from code)

`Controls.tsx` renders, in order (section → control → store key; `setOptions` unless noted):

- **Mode** — Segmented `tone|edge|braille|blocks|glyph` → `options.mode`
- **Size** — Columns slider 8–400 → `options.cols`; Auto aspect checkbox → `settings.aspectAuto` (setSettings); Cell aspect slider 0.3–0.8 (only when auto off) → `options.cellAspect`; Preview font select → `settings.font`
- **Color** — Segmented `none|fg|fg+bg` (fg+bg disabled in tone/edge) → `options.colorMode`; Depth select `16|256|truecolor` → `options.colorDepth`
- **Characters** — Ramp select `standard|long70|blocks|minimal|binary|custom` → `settings.rampPreset` (sets `options.ramp`); Custom ramp input → `options.ramp`; Calibrate to font → `settings.calibrate`
- **Tone** — Invert checkbox → `options.invert`; Brightness, Contrast (−1..1), Gamma (0.2–5) → `options.brightness|contrast|gamma`; Background segmented `dark|light|transparent` → `options.background`
- **Dither** — Dither select (`DITHERS`) → `options.dither`; Strength slider (when ≠ none) → `options.ditherStrength`
- **Mode-specific** — edge: `edgeThreshold`, `edgeBlend`; blocks: `blockSet` `half|quadrant|sextant`; glyph: `workFactor`; tone/braille: nothing

Header: `h2 "Controls"` + Reset all (desktop); on phones the vaul Sheet hosts title + Reset all and `<Controls titled={false} />`. The export bar is not in the inspector (left column, `ExportBar`); it is unchanged. Not in any control: `luma`, `glyphSet`, `seed` (URL: none of them).

URL (`urlState.ts` `ENTRIES`): `m c a r rc cal i b k g d ds col dep bg bs et eb wf f fs`; only non-default values are written (`relevant`).

`/text` (`BannerControls`): text, FIGlet font, layout, width, align — five controls in three short groups, its own panel, no sections.

## 3. Modes

- Store: `inspector: "simple" | "pro"` on `RuntimeState` (not `Settings`: never in the URL, never touched by Reset all). Named `inspector`, not `ui.mode`: the store is flat and `mode` already means render mode.
- Persistence: localStorage key `asciilab.inspector` (sibling of `asciilab.theme`), values `simple|pro`; anything else or storage unavailable → `simple`. Read once at store creation; written only by the user toggling.
- URL rule: no `pro` param — Pro is derived. After `useUrlSync` applies the URL, if `!isSimple(settings, defaultCols)` → `inspector = "pro"` for this session, **not persisted**.
- `isSimple(settings, defaultCols)` ≡ `matchPreset(settings.options) !== null` **and** every key of `serializeSettings(settings, defaultCols)` is in `SIMPLE_URL_KEYS`.
- `SIMPLE_URL_KEYS = { m, rc, d, col, bs, c, i }` — the keys Simple can write (preset keys, Size, Invert). `r` (custom ramp) is not in it: a custom ramp never matches a preset.
- Consequence: a link made in Simple always opens in Simple; a link carrying any Pro-only value (or a style that is no preset, e.g. `?m=edge&rc=long70`) opens in Pro. Values equal to the default are not serialised, so `?b=0` stays Simple.

## 4. Simple panel

Order (also focus order): inspector header (title · Simple|Pro · Reset all) → **Style** → **Size** → **Invert**. Nothing else; export stays in the left column as today.

### 4.1 Presets

A preset assigns **all five** `STYLE_KEYS = ["mode", "ramp", "dither", "colorMode", "blockSet"]` (unused keys get their engine default), so presets are mutually exclusive, re-selecting is idempotent, and A→B→A restores A exactly. Applied with `setOptions(PRESETS[id])` (which also re-derives `rampPreset` via `presetFor`). Values are real engine values (`MODES`, `RAMPS`, `DITHERS`, `COLOR_MODES`, `BLOCK_SETS`).

| id | label | mode | ramp | dither | colorMode | blockSet |
|---|---|---|---|---|---|---|
| `classic` | Classic | `tone` | `RAMPS.standard` | `none` | `none` | `quadrant` |
| `detailed` | Detailed | `tone` | `RAMPS.long70` | `none` | `none` | `quadrant` |
| `braille` | Braille | `braille` | `RAMPS.standard` | `atkinson` | `none` | `quadrant` |
| `blocks` | Blocks | `blocks` | `RAMPS.standard` | `floyd-steinberg` | `none` | `quadrant` |
| `color` | Color | `blocks` | `RAMPS.standard` | `none` | `fg+bg` | `half` |
| `sketch` | Sketch | `edge` | `RAMPS.standard` | `none` | `none` | `quadrant` |

- `classic` equals `DEFAULT_OPTIONS` on these keys: a fresh load shows Classic selected and an empty query string.
- Label is "Color", not "Colour": the app copy is US English (`controls.sections.color = "Color"`).
- Presets never touch: `cols`, `cellAspect`, `invert`, `brightness`, `contrast`, `gamma`, `luma`, `ditherStrength`, `colorDepth`, `background`, `edgeThreshold`, `edgeBlend`, `glyphSet`, `workFactor`, `seed`, nor `aspectAuto`/`calibrate`/`font`/`fontSize`. So Size and Invert compose with any preset; colour is a style (the Color preset), not a separate Simple control.
- `matchPreset(options)`: the first id whose five values all equal `options` (ramp compared as string), else `null`.

### 4.2 Style picker

- 3 columns × 2 rows grid, `gap-2`, inside the 340 px inspector (≈ 96 px tiles; same grid in the phone sheet).
- Tile = button: thumbnail box (`aspect-[4/3]`, `rounded-10`, `bg-bg`, `overflow-hidden`, content centred, `font-mono text-[6px] leading-[1.2]`) with the label below in `text-caption`. Min target 96×88 ≥ 44 px.
- Selected: `aria-checked="true"`; `surface-2` wash on the tile + `Check` (Phosphor, 14 px) beside the label. No coloured border (DESIGN.md: state by wash + glyph; only focus-visible rings are coloured).
- No match (`matchPreset → null`, e.g. mode set via shortcut `2` or in Pro): no tile checked; an existing `Chip` reading "Custom" sits right of the "Style" label.
- Pro-only values active (`isSimple` false but a preset matches): caption under the grid "Some settings are set in Pro." (`text-caption text-text-2`). Reset all clears it.
- Hover: `surface-2` wash at lower alpha, 120 ms ease-out (affordance only). Press: `active:scale-[.97]` like Button.

### 4.3 Size

Existing `Slider` (Radix, 44 px row): label "Size", `options.cols`, min 8, max 400, step 1 (identical to Pro's Columns, so no clamping and no hidden state), readout `"{n} cols"`. Default = `defaultCols` (pane-fitted, unchanged). `]`/`[` shortcuts keep working.

### 4.4 Invert

Existing `Switch` (`role="switch"`, `min-h-11`): label "Invert" → `options.invert`. Pro keeps its Invert checkbox; both bind the same key. `I` shortcut unchanged.

## 5. Thumbnails

- **Worker:** a second, dedicated `EngineClient` (same `engine.worker.ts` chunk, already cached), created lazily on the first batch. `EngineClient` is latest-wins with one pending request, so sharing the main client would supersede main renders; the main loop's "one render in flight" rule is untouched.
- **Source frame:** the current `getFrame()` shrunk on the main thread to a long edge of 128 px by point sampling (`shrinkFrame`; `// ponytail: point sampling, area-average if thumbnails alias`). No source → the procedural `scene(128, 96)` from `pages/samples.ts`, so the picker always previews. Sent once per frame version; the worker keeps it (`options`-only requests after).
- **Options per tile:** `{ ...effectiveOptions(state), ...PRESETS[id], cols: 24 }` — thumbnails show what picking that tile would give, including Invert and any Pro values. `cols` is fixed, so dragging Size never re-renders thumbnails.
- **Scheduling:** a batch starts 150 ms after the main render settles (`status === "idle"`, `cells !== null`, or no source). The six presets render **sequentially** (await each: one thumbnail in flight). A new main render (`status → "rendering"`) or a key change bumps a generation counter; the running batch stops after its current tile.
- **Cache:** batch key = `${frameVersion|"scene"}:${JSON.stringify(thumbBase)}` where `thumbBase` is the tile options minus `STYLE_KEYS`. Same key → keep the six `CellBuffer`s, render nothing. One batch kept (6 buffers × 24 cols ≈ few kB).
- **Display:** monochrome tiles: `toText(cells)` into a `<pre aria-hidden="true">`; `colorMode !== "none"`: `stripPreWrapper(toHtml(cells, { inline: true, colorMode }))` assigned via ref `innerHTML` (as `OutputPane` does). Before the first result a tile is an empty `bg-bg` box (no spinner, no motion).
- **Mount:** only while the Simple panel is mounted (Pro and the closed phone sheet render no thumbnails).

## 6. Pro

- Toggle: existing `Segmented` in the inspector header, options "Simple" | "Pro", accessible label "Controls view" (`hideLabel`), `min-h-11`. Desktop: header row `h2 Controls` · toggle · Reset all. Phone sheet (`titled={false}`): the toggle is the first row of the sheet body (the sheet header has no room).
- Pro renders today's seven sections unchanged.
- Toggling writes `asciilab.inspector`; values are never reset by toggling. Back in Simple only Style/Size/Invert are shown; §4.2 Custom chip / caption make leftover Pro values visible.
- Reset all keeps its current meaning in both views (resets render settings, not `inspector`).
- No analytics event.

## 7. `/text`

Unchanged: no Simple/Pro split. `BannerControls` is already five controls in three short groups with no Pro-grade tuning; a split would hide nothing. The toggle is not shown there (`BannerControls` is a separate component; `inspector` is only read by `Controls`).

## 8. Copy (append to `apps/web/src/strings.ts`)

```ts
  inspector: {
    label: "Controls view",
    simple: "Simple",
    pro: "Pro",
  },
  simple: {
    style: "Style",
    styles: {
      classic: "Classic",
      detailed: "Detailed",
      braille: "Braille",
      blocks: "Blocks",
      color: "Color",
      sketch: "Sketch",
    },
    custom: "Custom",
    proActive: "Some settings are set in Pro.",
    size: "Size",
    sizeValue: (n: number): string => `${n} cols`,
    invert: "Invert",
  },
```

Sentence case throughout; no eyebrow labels (the app chrome allows none).

## 9. Architecture

### 9.1 Files

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/state/presets.ts` | add | `PRESET_IDS`, `PRESETS`, `STYLE_KEYS`, `matchPreset` |
| `apps/web/src/state/inspector.ts` | add | `InspectorMode`, `INSPECTOR_KEY`, `readInspector()`, `writeInspector()` (try/catch like `theme.ts`) |
| `apps/web/src/state/store.ts` | modify | `inspector` runtime field (initial `readInspector()`), `setInspector(mode)` persists |
| `apps/web/src/state/urlState.ts` | modify | `SIMPLE_URL_KEYS`, `isSimple()`; `useUrlSync` forces session Pro after parsing |
| `apps/web/src/app/useThumbnails.ts` | add | thumbnail client, `shrinkFrame`, batch scheduling/cache (§5); returns tiles |
| `apps/web/src/components/Controls/StylePicker.tsx` | add | radiogroup of six tiles, roving focus, Custom chip, Pro caption |
| `apps/web/src/components/Controls/SimplePanel.tsx` | add | StylePicker + Size slider + Invert switch |
| `apps/web/src/components/Controls/Controls.tsx` | modify | header toggle; render `SimplePanel` or the seven sections by `inspector` |
| `apps/web/src/strings.ts` | modify | §8 |
| `apps/web/DESIGN.md` | modify | add "StylePicker (thumbnail radiogroup; state = wash + check)" to Component vocabulary |

`ImageWorkspace`, `OutputPane`, `ExportBar`, `useRenderLoop`, the worker, the engine, `/text` and `mascot/*` are not modified (Glyph hero and stage ghost unaffected).

### 9.2 Types

```ts
// state/presets.ts
export const STYLE_KEYS = ["mode", "ramp", "dither", "colorMode", "blockSet"] as const;
export type StyleKey = (typeof STYLE_KEYS)[number];
export type Style = Pick<RenderOptions, StyleKey>;
export const PRESET_IDS = ["classic", "detailed", "braille", "blocks", "color", "sketch"] as const;
export type PresetId = (typeof PRESET_IDS)[number];
export const PRESETS: Readonly<Record<PresetId, Readonly<Style>>>; // §4.1 table
export function matchPreset(o: Style): PresetId | null;

// state/inspector.ts
export type InspectorMode = "simple" | "pro";
export const INSPECTOR_KEY = "asciilab.inspector";
export function readInspector(): InspectorMode;            // invalid/unavailable → "simple"
export function writeInspector(mode: InspectorMode): void;

// state/store.ts
interface RuntimeState { /* … */ inspector: InspectorMode }
interface AppState { /* … */ setInspector(mode: InspectorMode): void } // set + writeInspector
// URL-forced Pro uses setRuntime({ inspector: "pro" }) — not persisted.

// state/urlState.ts
export const SIMPLE_URL_KEYS: ReadonlySet<string>; // m rc d col bs c i
export function isSimple(s: Settings, defaultCols: number): boolean;

// app/useThumbnails.ts
export function shrinkFrame(f: Frame, longEdge: number): Frame;
export function useThumbnails(): Readonly<Record<PresetId, CellBuffer | null>>;
export const thumbDeps: { client(): RenderClient }; // test seam, like controller `deps`
```

`Style` is `Pick`, not `Partial`: every preset is total over `STYLE_KEYS` (§4.1). It is assignable to `Partial<RenderOptions>` for `setOptions`.

### 9.3 Data flow

Tile click / arrow key → `setOptions(PRESETS[id])` → existing render loop + URL sync (unchanged). Size → `setOptions({ cols })`; Invert → `setOptions({ invert })`. Thumbnails subscribe to `status`, frame version and `effectiveOptions` (minus `cols`/style keys) and run §5.

## 10. Accessibility

- Style: container `role="radiogroup"` `aria-labelledby` the visible "Style" text (a `text-label` span, not a heading). Tiles `role="radio"` buttons, `aria-checked`, accessible name = preset label (thumbnail `aria-hidden`). Roving tabindex: checked tile, else the first, is the single tab stop; Arrow Right/Down = next, Left/Up = previous (wrapping, same `STEP` map as `Segmented`), arrows move **and** select; Home/End first/last; Space/Enter select. Focus-visible ring per DESIGN.md.
- Custom chip is plain text inside the label row (screen readers hear "Style, Custom"); caption is referenced by `aria-describedby` on the radiogroup when shown.
- Size: existing `Slider` (Radix thumb, `aria-label` "Size"; the readout "{n} cols" is visible text — `Slider` is not modified). Invert: native checkbox `role="switch"`.
- Toggle: `Segmented` radiogroup labelled "Controls view".
- Focus order: toggle → Reset all → Style → Size → Invert. Toggling keeps focus on the toggle.
- Targets ≥ 44 px, sentence case, zero eyebrows. Contrast unchanged (existing tokens only). Thumbnail motion: none.

## 11. Testing

Unit (`apps/web/test/state/`):
- `presets.test.ts` — every preset value is a member of `MODES`/`DITHERS`/`COLOR_MODES`/`BLOCK_SETS` and `ramp ∈ Object.values(RAMPS)`; `matchPreset(PRESETS[id]) === id` for all six; `matchPreset(DEFAULT_OPTIONS) === "classic"`; presets differ pairwise. Composition: given `cols: 200, invert: true, gamma: 2`, applying each preset keeps those three and A→B→A yields A's options exactly.
- `inspector.test.ts` — `readInspector` returns `simple` for missing / garbage / throwing storage, `pro` for `"pro"`; `setInspector` writes `asciilab.inspector`; `resetAll` leaves `inspector` unchanged.
- `urlState.test.ts` (extend) — `isSimple` true for defaults and for `?m=braille&d=atkinson&c=90&i=1`; false for `?b=0.3`, `?r=ab`, `?m=edge&rc=long70`, `?bg=light`, `?fs=14`. `urlSync.test.tsx` (extend) — a Pro-only URL sets `inspector: "pro"` and does **not** write storage; a Simple URL leaves the stored value.

Component (`apps/web/test/components/`):
- `simplePanel.test.tsx` — default store: radiogroup "Style" with six radios, Classic checked, Size slider, Invert switch, no Mode/Dither/Tone sections; clicking Sketch sets `mode: "edge"` and checks it; ArrowRight from Classic selects Detailed; setting `mode: "glyph"` shows no checked radio and the "Custom" chip; `gamma: 2` shows the Pro caption; `useThumbnails` with a fake `thumbDeps.client` renders six tiles sequentially and re-renders none when only `cols` changes.
- `controls.test.tsx` (existing) — `beforeEach` sets `inspector: "pro"`; assertions unchanged. New case: toggling Pro reveals the seven sections and shows `mode`/`ramp`/`dither` values the last preset set.

E2E (`apps/web/e2e/`):
- New `simple.spec.ts`: `/` opens in Simple (Style radiogroup visible, no "Dither" select); picking Braille changes the output and the URL gets `m=braille&d=atkinson`; Pro toggle persists across reload; with storage `simple`, a shared `/?b=0.3` opens in Pro and storage stays `simple`, while `/?m=braille&d=atkinson` opens Simple; keyboard: Tab reaches the Style group, arrows change the checked radio and the render; thumbnails show six non-empty tiles after the demo renders.
- Existing specs that drive Pro-only controls (`controls`, `keyboard`, and any test in `render`/`privacy`/`a11y` that touches a Pro control) add `page.addInitScript(() => localStorage.setItem("asciilab.inspector", "pro"))` in `beforeEach` via a shared helper `asPro(page)` in `e2e/helpers.ts`; their assertions do not change. `export`, `mascot`, `text`, `shell`, `errors`, `visual` stay as they are (visual baselines that include the inspector are regenerated once, reviewed).
- `a11y.spec.ts`: axe on `/` in Simple and in Pro, dark and light.

Lighthouse: existing `lighthouserc.json` thresholds (performance ≥ 0.90, others 1) unchanged and passing.

## 12. Performance budget

- No main-render regression: thumbnails never share the main client and start only after the main render settles; first render timing (`renderMs`, LCP) within noise of baseline.
- Thumbnail batch: 6 renders of a ≤ 128 px frame at 24 cols, sequential; target < 30 ms total on desktop; zero work while dragging Size.
- Second worker spawns after first paint (first batch), never on `/text` or in Pro.
- JS: `SimplePanel` + `StylePicker` + `useThumbnails` + `presets` ≤ 3 kB gzip added to the image route chunk; Pro sections stay in the same chunk (no new lazy split).
- Memory: one 128 px frame copy + six small `CellBuffer`s.

## 13. Out of scope

Home page / routing changes (`/convert`), swapping the demo image, new engine features or options, a preset editor or user presets, more than six presets, accounts or payment gating, analytics, any change to `/text`, the export bar, the mascot or keyboard shortcuts.
