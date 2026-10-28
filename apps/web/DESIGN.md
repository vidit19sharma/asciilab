# asciilab design system — "Instrument panel"

The render is the art; the interface is the chrome of a precision instrument: quiet, exact, tactile.
Apple-grade polish: clarity (type carries hierarchy), deference (content first, monochrome chrome), depth (translucent bars, layered surfaces, concentric corners).

## Typefaces (max two)
- UI + display: Geist Variable (`@fontsource-variable/geist`), `font-sans`.
- Mono: JetBrains Mono Variable (`@fontsource-variable/jetbrains-mono`), `font-mono` — ONLY for the ASCII output, numeric readouts, code/kbd chips, CLI commands.
Both self-hosted; `font-display: swap`; never a CDN link (CSP).

## Type scale (desktop / mobile) — Tailwind utilities defined in index.css @theme
- display: 56/44px, 600, tracking -0.03em, leading 1.05   → `text-display`
- h1:      40/32px, 600, -0.02em, 1.1                      → `text-h1`
- h2:      28/24px, 600, -0.015em, 1.2                     → `text-h2`
- h3:      20/18px, 600, -0.01em, 1.3                      → `text-h3`
- body-lg: 19/17px, 400, 1.5                               → `text-body-lg`
- body:    16px, 400, 1.5                                  → `text-body`
- label:   14px, 500, sentence case                        → `text-label`
- caption: 13px, 400, text-2                               → `text-caption`
- readout: 13px mono, tabular-nums                         → `text-readout`
Rules: sentence case for every label, button, tab, segment, section title. Uppercase-tracking "eyebrow" labels are allowed at most TWICE on the whole landing page and nowhere in the app chrome. Headings wrap to ≤ 2 lines on desktop. Body measure ≤ 65ch.

## Colour (CSS variables on :root[data-theme="dark"] / :root[data-theme="light"]; no pure black or white)
Dark:  --bg #0a0a0b  --surface #111113  --surface-2 #17171a  --line #232327  --line-strong #2f2f35
       --text #ededf0  --text-2 #a3a3ab  --text-3 #6f6f78
       --accent #f0b454  --accent-ink #1a1200  --accent-soft rgb(240 180 84 / 0.14)
       --stage #050506 (output surface)  --success #5dd39e  --danger #ff6b6b
Light: --bg #f6f6f7  --surface #ffffff  --surface-2 #fafafa  --line #e4e4e8  --line-strong #c9c9cf
       --text #151518  --text-2 #55555e  --text-3 #85858e
       --accent #9a5f00  --accent-ink #ffffff  --accent-soft rgb(154 95 0 / 0.10)
       --stage #fcfcfd  --success #1f8a5b  --danger #c92a2a
Usage rules: the accent appears ONLY on (1) the one primary action per view, (2) active/selected state as a soft wash + accent glyph/text, (3) the focus ring, (4) the brand dot. Toolbars, tab bars, menus, section headers stay monochrome. Status uses glyph + colour, never colour alone. All text ≥ 4.5:1, controls/icons ≥ 3:1 in BOTH themes.

## Shape
Radius scale: 6 (chips/kbd) · 10 (inputs, buttons, tiles) · 14 (panels, cards) · 20 (stage, sheets) · full (pills, segmented groups, switches).
Concentric nesting: outer radius = inner radius + padding. 1px hairline borders (`--line`). Shadows: dark theme none except popovers/sheets `0 12px 40px rgb(0 0 0 / .5)`; light theme hairline + `0 1px 2px rgb(21 21 24 / .06)`, popovers `0 12px 32px rgb(21 21 24 / .12)`.

## Materials
- Header: translucent `bg/72 + backdrop-blur-xl + hairline`; solid under `prefers-reduced-transparency`.
- Stage (output surface): `--stage` + inset hairline ring + radial vignette (edges 6 % darker); light theme: paper with ring.
- Grain: one fixed, `pointer-events-none`, SVG-noise overlay at 3 % opacity on dark only (`.grain`), never on scrolling containers.

## Spacing & layout
4-pt scale. Page gutter 24px (16 on mobile). Section rhythm 96px desktop / 64px mobile. Landing content max-w 1200px; workspace max-w 1440px. Header 64px. Touch targets ≥ 44×44 with ≥ 8px between. One scroll owner per region.

## Motion (Emil Kowalski rules)
Durations: press 120ms · hover/segment indicator 180ms · popover/menu 220ms (origin-aware: scale .96→1 + fade from the trigger side) · sheet 320ms.
Easing: `--ease-out: cubic-bezier(.23,1,.32,1)`; drawer `cubic-bezier(.32,.72,0,1)`. Animate ONLY transform/opacity; never `transition: all`.
Press feedback: `active:scale-[.97]` on every pressable. Hover only under `@media (hover:hover)`.
Frequent actions never animate (option changes re-render instantly, keyboard shortcuts instant). A render "develops" (rows fade in top→bottom, ~600ms total) ONLY when a NEW source is loaded. Under `prefers-reduced-motion`: positional/scale motion becomes a plain fade; nothing else changes.

## Icons
`@phosphor-icons/react`, weight "regular" at 20px in controls/inspector, "bold" at 16px inside dense toolbars/chips. Every icon-only button has `aria-label` + `title`. One family only; no emoji; no hand-drawn SVG.

## Copy
Sentence case. Action labels are outcome verbs ("Copy text", "Download", "Reset tone"); tab/segment labels are nouns. Errors say what happened and what to do, next to the object. Strings live in `src/strings.ts` (append-only keys; values may be improved).

## Component vocabulary (src/components/ui)
Button (primary · secondary · ghost · icon; sizes sm 36px · md 44px) · IconButton · Switch (native checkbox, role="switch" visual) · Slider (Radix; value readout mono) · Select (Radix; Phosphor caret; origin-aware open) · Segmented (pill group, sliding active indicator via transform) · Section (collapsible group: `<details>`, h3 + reset icon button, `data-section`) · Sheet (Radix Dialog as bottom sheet on mobile; rounded-t-20, grabber, max-h 85dvh) · Kbd · Chip.
