# asciilab — output preview fit

## Goal

"The preview is never scaled properly." The converter stage (`/convert`, and the banner stage on
`/text`) must show the whole render, legibly and centred, at any column count, image shape and
window size — without changing what gets exported.

## Current behaviour (measured, `vite preview`, Playwright chromium + webkit)

Font size is a fixed px value (12, slider 8–24). Columns are fitted to the pane **width** once per
page load (`fitDefaultCols`); height is never considered, and nothing refits afterwards. The
stage height floats between `min-h-[50vh|60vh]` and `max-h-[78vh]`, so it also depends on the art.

| viewport | default demo | c40 | c96 | c160 / c320 | tall 1:4 | wide 4:1 | window resize |
|---|---|---|---|---|---|---|---|
| 1440×900 | overflows ↓ 305 px | 28 % of stage, small | overflows ↓ 89 | overflows → 66/1102, ↓ 549/1686, not centred | overflows ↓ 3054 (5.3× stage) | fits | no refit |
| 1024×768 | fits (barely) | small | overflows → 71 ↓ 192 | overflows both axes | overflows ↓ 1487 | fits | no refit |
| 390×844 | fits | fits | overflows → 297 | overflows → 708/1744 | overflows ↓ 586 | fits | overflows → 83 |
| webkit 1440 | same as chromium | | | | | | |

Root causes:

1. **No height term.** The only fit is cols-to-width at 12 px; portrait images and the 4:3+ demo at
   127 cols are taller than the stage.
2. **Fit is one-shot.** Changing Size (cols), loading another image or resizing the window never
   refits; the font stays at 12 px, so large cols overflow and small cols sit tiny in the middle.
3. **The stage has no definite height** (min/max only), so "fit the stage" has nothing to fit to.

## Target behaviour (decisions)

- The stage has a fixed height (image: `max(22rem, 56svh)`, `lg: max(28rem, 70svh)`; banner:
  `18rem`, `lg: 24rem`) — independent of the art, so renders never shift layout.
- **Fit (default):** `px = min(availW / (cols × advance), availH / (rows × 1.2))`, clamped to
  **[4, 32] px**, recomputed on every cols/rows change, stage resize (ResizeObserver), font choice
  and web-font load. `availW/H` = scroller content box minus the plate padding. `advance` is the
  measured monospace advance ratio (canvas `measureText`, 0.6 fallback). Art is centred both ways.
  At the 4 px floor (e.g. 400 cols on a phone) the stage scrolls rather than going illegible.
- **Zoom** replaces the "Preview font size" slider in the output toolbar: `−` / readout / `+` /
  `Fit`. 100 % = `settings.fontSize` (12 px default; still the export / `fs` size). Steps
  25 · 33 · 50 · 67 · 75 · 90 · 100 · 110 · 125 · 150 · 175 · 200 · 250 · 300 · 400 %; from Fit,
  `+`/`−` step from the current fitted percentage. Remembered per session, per variant (`sessionStorage`
  `asciilab.zoom.image` / `asciilab.zoom.banner`).
  Keyboard: `+`/`=` in, `-` out, `0` Fit (converter only, via the existing shortcuts layer).
- Zoom above fit: the stage scrolls on both axes; the plate is pinned top-left with its padding
  (auto margins collapse to 0 on overflow).
- `fitDefaultCols` keeps choosing new-image cols from the stage width at 100 %; fit then shrinks
  the font to the stage height if needed, so both agree.
- `/text` uses the same OutputPane fit; the banner-only preview size (`banner.fontSize`, 12–40
  slider, `fitBannerFont`) is removed.
- Export / copy are unchanged (they use cols and `settings.fontSize`, never the preview px).
- The LCP element (`#output`) is unchanged; CLS stays ≤ 0.01.

Edge cases: 8 cols (fit caps at 32 px, centred); 400 cols at 390 px (4 px floor, horizontal
scroll); `cellAspect` changes rows → rows are in the formula; plain-text plate uses the same px;
no layout (happy-dom, zero box) → 100 % size.

## Tests

- Unit: pure `fitFontSize({ availW, availH, cols, rows, advance, lineHeight, min, max })` and the
  zoom stepping helpers.
- Component: OutputPane applies the fitted size from a measured box and refits when the
  ResizeObserver reports a new one; Zoom buttons switch to a fixed percentage and back to Fit.
- E2E (`e2e/fit.spec.ts`, chromium + webkit): at Fit, for 1440×900 / 1024×768 / 390×844 ×
  {default, c40, c96, c160, c320, tall, wide}: `pre` within the scroller (+1 px) and centred; zoom
  200 % → scrollable; viewport resize → refits.

Out of scope: engine changes, new dependencies.
