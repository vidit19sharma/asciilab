# asciilab — Glyph mascot design spec

**Date:** 2026-11-01
**Status:** Draft
**Owner:** vidit19sharma

## 1. Goal

Give asciilab one mascot, **Glyph**, that works as the brand mark and as an in-product
character. Glyph is made of the product's own output, so it doubles as a demo of the engine.
It ships as precomputed text frames with zero runtime engine cost.

## 2. Identity

- **Name:** Glyph.
- **Role:** brand mark + in-product character.
- **Direction:** "dither spirit". A soft ghost whose body is a radial gradient rendered
  through the engine in tone mode.
- **Restraint rule:** Glyph appears only in the placements listed in §5, and only one animated
  instance is on screen at a time.

### 2.1 Reference implementation

Reference renders and scripts live at `/tmp/mascot/C/` (`render.mjs`, `out.json`, `typo.txt`,
`SUMMARY.md`). They are not in the repo. Port `render.mjs` into `apps/web/scripts/gen-mascot.ts`
(§7); treat `out.json` and `typo.txt` as the expected output.

### 2.2 Source bitmap

- 128 × 168 px RGBA.
- Shape: dome top, 3 soft scallops along the bottom edge.
- Fill: radial gradient, bright centre → dark edge, rim floor luminance 0.18 (the edge never
  goes below 0.18).
- Eyes: two holes punched to alpha 0.
- Outside the silhouette: alpha 0.

### 2.3 Engine parameters (base)

| Option | Value |
|---|---|
| `mode` | `'tone'` |
| `ramp` | `RAMPS.standard` |
| `dither` | `'noise'` |
| `ditherStrength` | `0.7` |
| `gamma` | `0.9` |
| `background` | `'transparent'` |
| `seed` | varies per frame (fixed list, §4) |
| `cols` | per size, §3 |

All other options take engine defaults. The light theme reuses the same text in dark ink.
Never re-render with `background: 'light'` or `invert: true`.

### 2.4 Typographic mark

Hand-set, 5 lines, reproduced verbatim:

```
   .-"""-.
  /  o o  \
 |   .:.   |
 |  :%@%:  |
  \/\/^\/\/
```

## 3. Forms and scale rules

> Glyph is the mascot; the brand mark is `[a.]` (home spec §14). Glyph no longer appears in the home hero, the converter hero (`/convert`, home spec §14.8), the favicon/app icons or the OG image; every other placement in §5 stands.

One ghost, three forms.

1. **Rendered form (character).** Engine render of the bitmap. Only at ≥ 40 columns.
   - Converter empty stage and `/text` placeholder: 40 cols.
   - Loading skeleton: 40 cols.
   - 404: 48 cols.
   - Below 40 cols is forbidden (below ~32 it turns to mush; 40 is the hard floor).
2. **Typographic form (small text mark).** §2.4. CLI `--help` banner, README header, footer
   sign-off.
3. **Source form (icon).** The bitmap itself, rasterized.
   - Favicon / app icons 16–512 px: crisp silhouette + glow + eyes.
   - OG image: 48-col render in amber on dark + wordmark.

Narrative: the icon is the source, the character is the render.

No 2-row micro text mark.

Generated sizes are therefore exactly `40` and `48` (the 64-col hero set left with the hero). The spec's "40–48" range for the empty
stage and `/text` placeholder resolves to 40.

## 4. Moods

Every mood is engine option changes plus small bitmap transforms. Frames are precomputed at
build time. Seeds are fixed, so output is deterministic.

| Mood | Trigger | Motion |
|---|---|---|
| `idle` | default, 404 | Breathe: 3 noise seeds cycle at 5 fps. Blink every 4 s: eyes fill for 150 ms, then the whole body dims for one frame (cursor-blink). |
| `waiting` | empty stage, `/text` placeholder | Breathe + eyes glance toward the drop zone / text area every 6 s (eye holes shift 4 px in the bitmap; 2 px was invisible at 40 cols). |
| `working` | render in flight | `ditherStrength` 0.7 → 1.0, seeds cycle at 10 fps (body "boils"). Returns to base when the frame lands. |
| `done` | export / copy succeeded | One frame at `gamma: 1.6` (body flashes to dense glyphs), eyes become `^ ^` squints (6 px stroke so the cut reads at the 3.5 px hero), held 400 ms, then back to `idle`. |
| `error` | render / load failed | `contrast` drops, bitmap squashed 10 % vertically (deflates), flat-line eyes. Persists until dismissed. |
| `sleeping` | 404 after 10 s idle; `/text` with nothing typed for 30 s | `gamma: 0.6` (dim), eyes closed, two `z` glyphs drift up-right one row per second. |

Decisions on the table:

- "Gamma eases back" in `working` means: on landing, the component drops to `idle` frames. No
  interpolated frames.
- `error` uses `contrast: -0.4` relative to the default. Flat-line eyes = eye holes become a
  6 px high slit (eye width), because ≥ 1.3 cell rows at 40 cols (~4.2 px/row) is needed to read; 1 px averaged away.
- Blink dim frame = the idle frame re-rendered at `gamma: 0.6` (engine gamma < 1 darkens → sparser glyphs, > 1 brightens → denser).
- `sleeping` `z` glyphs are overlaid on the frame strings at generation time, one frame per
  row step (fps 1).
- Timing for blink, glance, and the `done` hold is driven by the component's frame index, not
  separate timers: each mood's `frames` array already encodes the sequence at its `fps`.

Rules:

- `prefers-reduced-motion: reduce` → one static `idle` frame (index 0) everywhere. No
  exceptions, including `working` and `done`.
- An animating Glyph pauses off-screen (IntersectionObserver) and in background tabs
  (`visibilitychange`).
- One animated instance at a time. If two would mount, the later one shows a static frame.

## 5. Placements

Exhaustive. Anything not listed here does not get Glyph.

| Placement | Form | Size | Mood |
|---|---|---|---|
| Converter empty stage | rendered | 40 | `waiting` |
| `/text` placeholder | rendered | 40 | `waiting` → `sleeping` |
| Loading skeleton | rendered | 40 | `working` |
| Export / copy success while the stage ghost shows (in practice: the `/text` placeholder with an empty banner); otherwise reserved | rendered | 40 | `done` |
| Render / load failure (when the stage has no art; with art present the existing status line reports the error) | rendered | 40 | `error` |
| 404 | rendered | 48 | `idle` → `sleeping` |
| CLI `--help` banner | typographic | — | — |
| README header | typographic | — | — |
| Footer sign-off | typographic | — | — |
| Favicon, app icons | source | 16–512 px | — |
| OG image | source + 48-col render | 1200×630 | — |

Icons and OG come from the existing `apps/web/scripts/gen-icons.ts` and `gen-og.ts`, updated to
draw the bitmap from §2.2.

## 6. Theming and typography

- Colour: `--accent` (amber `#f0b454`) on dark; `--text` ink on light. Existing tokens only.
- `@media (prefers-contrast: more)` (existing block in `apps/web/src/index.css`): `--text` in
  both themes.
- Every `<pre>` showing Glyph sets `font-variant-ligatures: none` (JetBrains Mono merges `==`
  and `++` otherwise).
- Line-height: 1.15 for rendered frames, 1 for the typographic mark.
- The typographic mark contains no block glyphs, so line-height 1 is safe.

### 6.1 Known font and engine constraints

- The `@fontsource-variable/jetbrains-mono` subsets in `apps/web` lack block elements
  U+2580–259F, shades, braille U+2800 and sextants. That's a separate product issue, out of
  scope. Glyph's tone frames use only `RAMPS.standard` ASCII characters, so they're unaffected.
- `seed` only affects `dither: 'noise'`.
- `background: 'light'` flips the ramp and composites onto white. Hence §2.3's ban.
- `invert: true` + `background: 'transparent'` keeps alpha < 0.5 cells empty.

## 7. Architecture

No new dependencies.

### 7.1 Files

| File | Purpose |
|---|---|
| `apps/web/scripts/gen-mascot.ts` | Builds the bitmap per mood, renders via `@asciilab/engine`, writes `frames.ts`. Port of `/tmp/mascot/C/render.mjs`. |
| `apps/web/src/mascot/frames.ts` | Generated, committed. Header comment: `// GENERATED by scripts/gen-mascot.ts — do not edit`. |
| `apps/web/src/mascot/Mascot.tsx` | The component. |
| `apps/web/src/mascot/useMascotMood.ts` | Store state → mood. |
| `packages/cli/src/banner.ts` | `export const GLYPH_BANNER: string` (§2.4), printed by `--help`. |

The bitmap generator lives inside `gen-mascot.ts`; it is not a separate module.

### 7.2 Frame data format

```ts
export type Mood = "idle" | "waiting" | "working" | "done" | "error" | "sleeping";
export type MascotSize = 40 | 48;

export interface MoodFrames {
  cols: number;
  fps: number;
  frames: string[]; // each frame is newline-joined rows
}

export const FRAMES: Record<MascotSize, Partial<Record<Mood, MoodFrames>>>;
```

Only the pairs §5 uses are generated, to stay inside the §9 budget: size 48 carries `idle` and
`sleeping`; size 40 carries all six. If a mood is missing at a size,
the component falls back to `idle` at that size.

### 7.3 Component

```ts
interface MascotProps {
  mood: Mood;
  size: MascotSize;
  className?: string;
}
export function Mascot(props: MascotProps): JSX.Element;
```

Renders `<pre aria-hidden="true">`. Decorative only; surrounding copy carries meaning.
Advances `frames` with `requestAnimationFrame` at `fps`; non-looping moods (`done`) fire
no callback and simply hold the last frame until the parent changes `mood`.

### 7.4 Hook

```ts
export function useMascotMood(): Mood;
```

Maps store state: rendering → `working`, error → `error`, otherwise `idle`. Placement-specific
moods (`waiting`, `done`, `sleeping`) are passed directly by the owning page/toast.

### 7.5 Generation

Add a package script to `apps/web/package.json` (`@asciilab/web`), same runner as
`gen:fixtures`:

```json
"gen:mascot": "node scripts/gen-mascot.ts"
```

Run it with:

```bash
pnpm -C apps/web gen:mascot
```

Regeneration is deliberate: run the command, review the diff of `frames.ts`, update the
snapshot (§8). CI does not regenerate.

## 8. Testing

- **Unit:** snapshot of `FRAMES` (and a check that `gen-mascot.ts` output equals the committed
  file). The `test` script is `vitest run`; update snapshots after regenerating with
  `pnpm -C apps/web test -u` (forwards `-u` to `vitest run`).
- **Component:** mood mapping in `useMascotMood`; reduced motion renders `idle` frame 0 and
  never advances.
- **E2E:** stage and 404 Glyph visible; static under emulated reduced motion; axe clean; no Glyph in
  either hero.
- **CLI smoke:** `asciilab --help` output contains `GLYPH_BANNER`.

## 9. Performance and accessibility budgets

- ≈ 40 frames total × ~1.5 KB raw; `frames.ts` < 15 KB gzipped. Enforced by a unit test on the
  gzipped size.
- No engine work at runtime on any page.
- One animated instance at a time; paused off-screen and in hidden tabs.
- `aria-hidden="true"` on every mascot `<pre>`; reduced motion = static.
- Colours meet DESIGN.md contrast (accent and `--text` are existing AA tokens).

## 10. Out of scope

- Home page redesign.
- Simple / Pro mode.
- Demo image swap.
- `/convert` routing.
- Font-coverage fix (§6.1).
- Outfits / skins.
- 2-row micro mark.
- Any runtime engine rendering of the mascot.

## 11. Open questions

None.
