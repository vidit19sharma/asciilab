# asciilab design system — "Instrument panel"

The render is the art; the interface is the chrome of a precision instrument: quiet, exact, tactile.
Apple-grade polish: clarity (type carries hierarchy), deference (content first, monochrome chrome), depth (translucent bars, layered surfaces, concentric corners).

## Typefaces (max two)
- UI + display: Geist Variable (`@fontsource-variable/geist`), `font-sans`.
- Mono: JetBrains Mono Variable (`@fontsource-variable/jetbrains-mono`), `font-mono` — ONLY for the ASCII output, numeric readouts, code/kbd chips, CLI commands and the brand mark `[a.]` (weight 700).
Both self-hosted; `font-display: swap`; never a CDN link (CSP).

## Type scale (desktop / mobile) — Tailwind utilities defined in index.css @theme
- display: 56/44px, 600, tracking -0.03em, leading 1.05   → `text-display`
- h1:      40/32px, 600, -0.02em, 1.1                      → `text-h1`
- h2:      28/24px, 600, -0.015em, 1.2                     → `text-h2`
- h3:      20/18px, 600, -0.01em, 1.3                      → `text-h3`
- body-lg: 19/17px, 400, 1.5                               → `text-body-lg`
- body:    16/17px, 400, 1.5                               → `text-body`
- label:   14/15px, 500, sentence case                     → `text-label`
- caption: 13/15px, 400, text-2                            → `text-caption`
- readout: 13px mono, tabular-nums                         → `text-readout`
Mobile floor: below `md` body/label/caption are 17/15/15px (set in the `@utility` definitions, never per component); fix wraps by layout, never by shrinking type.
Rules: sentence case for every label, button, tab, segment, section title. Uppercase-tracking "eyebrow" labels are allowed at most TWICE on the whole landing page and nowhere in the app chrome. Headings wrap to ≤ 2 lines on desktop. Body measure ≤ 65ch.

## Colour (CSS variables on :root[data-theme="dark"] / :root[data-theme="light"]; no pure black or white)
Dark:  --bg #0a0a0b  --surface #111113  --surface-2 #17171a  --line #232327  --line-strong #2f2f35
       --text #ededf0  --text-2 #a3a3ab  --text-3 #85858e (5.4:1 bg · 5.2:1 surface)
       --accent #7ade52  --accent-ink #0d1a00  --accent-soft rgb(122 222 82 / 0.14)
       --stage #050506 (output surface)  --success #4fd1c5  --danger #ff6b6b  --scrim rgb(0 0 0 / .55)
Light: --bg #f6f6f7  --surface #ffffff  --surface-2 #fafafa  --line #e4e4e8  --line-strong #c9c9cf
       --text #151518  --text-2 #55555e  --text-3 #6b6b74 (4.9:1 bg · 5.3:1 surface)
       --accent #367b24  --accent-ink #ffffff  --accent-soft rgb(54 123 36 / 0.10)
       --stage #fcfcfd  --success #0e7c83  --danger #c92a2a  --scrim rgb(20 20 24 / .35)
Usage rules: the accent appears ONLY on (1) the one primary action per view, (2) active/selected state as a soft wash + accent glyph/text, (3) the focus ring, (4) the brand dot (the `.` of `[a.]`), (5) one decorative exception: the home hero's ASCII render (`--text` under `prefers-contrast: more`). Toolbars, tab bars, menus, section headers stay monochrome. Status uses glyph + colour, never colour alone. All text ≥ 4.5:1, controls/icons ≥ 3:1 in BOTH themes. Placeholders use `text-2`. Disabled = explicit tokens (`text-3` on `surface-2`, `line` edge), never opacity.

## Shape
Radius scale: 6 (chips/kbd) · 10 (inputs, buttons, tiles) · 14 (panels, cards) · 20 (stage, sheets) · full (pills, segmented groups, switches).
Concentric nesting: outer radius = inner radius + padding. 1px hairline borders (`--line`). Shadows: dark theme none except popovers/sheets `0 12px 40px rgb(0 0 0 / .5)`; light theme hairline + `0 1px 2px rgb(21 21 24 / .06)`, popovers `0 12px 32px rgb(21 21 24 / .12)`.

## Materials
- Header (`.material-bar`): translucent `bg/72 + blur 24px`, no bottom border — a 16px scroll-edge fade (`.scroll-edge`) sits beneath it. Pads `env(safe-area-inset-top)`.
- Sheet (`.material-sheet`): heavier — `surface/86 + blur 32px` + 1px bright top edge (`--edge-hi`).
- Scrim: `--scrim` behind every modal (sheets, dialogs).
- `prefers-reduced-transparency` → both materials solid `--surface`, no blur. `prefers-contrast: more` → near-solid surface, `--line-strong` edges.
- Stage (output surface): `--stage` + inset hairline ring + radial vignette (edges 6 % darker); light theme: paper with ring.
- Grain: one fixed, `pointer-events-none`, SVG-noise overlay at 3 % opacity on dark only (`.grain`), never on scrolling containers.

## Spacing & layout
4-pt scale. Page gutter 24px from `md` (16 below) — header, workspace, landing and the showcase rail share it. Section rhythm 96px desktop / 64px mobile. Landing content max-w 1200px; workspace max-w 1440px. Header 64px. Touch targets ≥ 44×44 with ≥ 8px between, or contiguous (header trailing controls: 44×44, gap-0, hit areas touch). One scroll owner per region.

## Motion (Emil Kowalski rules)
Durations: press 120ms · hover/segment indicator 180ms · popover/menu 220ms (origin-aware: scale .96→1 + fade from the trigger side) · sheet 320ms. Exits run the same path at 2/3 the enter duration (`pop-out`/`fade-out`, 147ms), via `data-state="closed"`.
Easing: `--ease-out: cubic-bezier(.23,1,.32,1)`; drawer `cubic-bezier(.32,.72,0,1)`. Animate ONLY transform/opacity; never `transition: all`.
Press feedback: `active:scale-[.97]` on every pressable. Hover only under `@media (hover:hover)`.
Frequent actions never animate (option changes re-render instantly, keyboard shortcuts instant). A render "develops" (rows fade in top→bottom, ~600ms total) ONLY when a NEW source is loaded. Under `prefers-reduced-motion`: transitions are limited to colour/opacity/border/shadow (no transform, translate or scale — segment indicator and switch thumb jump), pop/sheet/develop animations become fades; opacity and colour keep their normal durations.

## Fluid interfaces (Apple WWDC "Designing Fluid Interfaces", translated for the web)
- Response: feedback on pointer-down, never on release; nothing non-essential on the input path (no debounce on option changes, no artificial waits). During a drag or slider the UI tracks 1:1 the whole way, not only at the end.
- Interruptibility: every transition can be grabbed and reversed mid-flight; input is never locked during a transition; new motion starts from the current on-screen value, never the target.
- Springs ONLY where a gesture carries momentum: the mobile controls sheet (drag-to-dismiss, velocity projection `current + (v/1000)·d/(1−d)`, rubber-banding at the edge, damping ≈ 0.8). Use `vaul` for it (built on our Radix Dialog) — never hand-roll gesture physics. Everything else is critically damped: no overshoot, no bounce.
- Spatial consistency: enter and exit along the same path; popovers/menus/sheets originate from their trigger (`transform-origin`); mirrored easing on reversible transitions.
- Reduced motion = gentler, not none: slides/springs → short cross-fades; opacity/colour changes that aid comprehension stay; elastic/overshoot dropped. No slow full-viewport oscillation.
- Theme switches ease (no abrupt brightness jump): `color-scheme` + 180ms colour transition on `html` only.

## Materials & depth (Apple)
- Translucent chrome is a floating layer content scrolls UNDER (header, sheet, floating toolbars), not an opaque strip. Bright 1px top edge on translucent surfaces (`border-top: 1px solid rgb(255 255 255 / .06)` dark · `/ .5` light) = light catching the material.
- Scroll-edge effect instead of a hard divider: where floating chrome meets scrolling content, a short gradient/blur mask (`mask-image`/gradient, 16px) — no permanent 1px line under the header while at scroll-top.
- Material weight encodes hierarchy: heavier (darker, more blur, deeper shadow) for structural regions; lighter for small interactive chips. Never stack two light translucent surfaces.
- Modal task = scrim + background pushed back (scale .98, dimmed); non-blocking panel = translucency and offset without a scrim.
- Vibrancy: text over blur is `--text` at weight 500 with +0.01em tracking, never flat grey.
- Fallbacks: `prefers-reduced-transparency` → solid `--surface`, no blur; `prefers-contrast: more` → near-solid surface + `--line-strong` border on every translucent/filled control.

## Typography details (Apple "The Details of UI Typography")
- Tracking is size-specific: display/h1 negative (−0.03/−0.02em), h2/h3 slightly negative, body 0, caption/readout +0.01em. `font-optical-sizing: auto` everywhere.
- Leading is inverse to size (1.05 display → 1.5 body). Hierarchy = weight + size + leading as a set; emphasise with weight, not size.
- Layout spacing in rem/em so a larger user text size scales the layout rather than breaking it.

## Foundations (Apple "Principles of Great Design")
- Grouping & mapping: a control sits next to what it changes (columns next to the stage, export next to the output, dither hint under the dither select). If a label is needed to explain a control, the mapping is weak.
- Wayfinding: every view answers "where am I / where can I go / how do I get out" (page title, active tab, visible close/back on every sheet and dialog).
- Simplicity ≠ minimalism: common path first (Mode, Columns, Colour, Export), advanced one level deeper (collapsible groups), nothing buried.
- Feedback kinds: status (rendering…), completion (copied ✓ in place), warning (image downscaled), error (next to the object, with the fix). A confirmation dialog only for destructive, irreversible actions — never for routine ones.
- Agency: easy undo (Reset per group, Reset all), choices not forced paths.

## Brand mark `[a.]` (home spec §14)
- `[` `a` `]` in `--text`, the `.` in `--accent`; JetBrains Mono 700 (the second typeface, not a third). Live text in the app (`BrandMark`, `src/brand/BrandMark.tsx`: four `aria-hidden` spans); icons and the OG image draw the same outlines (`scripts/brand-glyphs.ts`), because SVG images cannot load webfonts.
- Spacing is part of the mark: equal 0.125em ink gaps, left bearing cancelled so the bracket ink sits on the text edge, `letter-spacing: 0`, `line-height: 1`, no wrap. Never re-track, stretch or re-space it.
- Lockup `[a.] asciilab` (`BrandLockup`): mark 15px (stems as heavy as the Geist 600 17px wordmark's), dropped 0.057em so the bracket centre sits on the wordmark's x-height centre, 4px after the mark. No trailing dot on the wordmark, ever. Header and footer; the link's accessible name is "asciilab".
- Home hero: the mark alone above the eyebrow, brackets as tall as the h1 capitals (42px from `md` beside the 56px h1, 24px below beside the 32px h1). It types in once (400ms) and its dot blinks every 8s; static under reduced motion. The only place the mark moves.
- Converter hero (`/convert`): the same mark, size and spacing above the display h1, static (no type-in, no blink); it replaces Glyph there (home spec §14.8).
- Do: dot always `--accent`; brackets and `a` always `--text` (both themes, every contrast setting); minimum size 24px wide (12.5px live text, 24px icon tile); below that draw `[.]` (the 16px favicon).
- Don't: recolour the brackets or the `a`, put the mark on an accent fill, outline it, set it in another font or weight, add a second dot, or use Glyph where the brand mark belongs (Glyph is the mascot, not the logo).

## Icons
`@phosphor-icons/react`, weight "regular" at 20px in controls/inspector, "bold" at 16px inside dense toolbars/chips. Every icon-only button has `aria-label` + `title`. One family only; no emoji; no hand-drawn SVG.

## Copy
Sentence case. Action labels are outcome verbs ("Copy text", "Download", "Reset tone"); tab/segment labels are nouns. Errors say what happened and what to do, next to the object. Strings live in `src/strings.ts` (append-only keys; values may be improved).

## Component vocabulary (src/components/ui)
Button (primary · secondary · ghost · icon; sizes sm 36px · md 44px; `aria-disabled` = `disabled` look, still focusable; below `sm` a long label may shorten via `ResponsiveLabel` or go icon-only via `iconOnlyBelowSm`, the full text stays the `aria-label`) · Source strip: the same height in every state (empty, loaded, camera), so loading never shifts the stage; on phones a thumbnail row plus one button row · IconButton · Switch (native checkbox with `role="switch"`) · Slider (Radix; value readout mono) · Select (Radix on desktop; native `<select>` below `md` or on coarse pointers; highlight = `surface-2` wash, no focus ring) · Segmented (pill group, sliding active indicator via transform) · Section (collapsible group: `<details>`, h3 + reset icon button, `data-section`) · Sheet (vaul bottom sheet on mobile; `.material-sheet`, rounded-t-20, grabber, one header row: title · `actions` · Close). Compact overlays (Controls, Download) are sheets, never anchored popovers. · StylePicker (Controls/StylePicker: 3×2 thumbnail radiogroup, roving focus; state = `surface-2` wash + check glyph, never a coloured border; thumbnails `aria-hidden`, static) · Kbd · Chip.
