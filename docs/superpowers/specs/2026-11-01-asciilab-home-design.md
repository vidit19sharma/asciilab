# asciilab — Home page (`/`) and converter at `/convert` design spec

Status: Approved outline, transcribed 2026-11-01. Scope: `apps/web` routing, a new home page at `/`, the image converter moved to `/convert`. Baseline: `d80bf44`.

## 1. Goal

`/` becomes a short, Apple-style home: the demo image **develops into ASCII as you scroll** (real engine output, not a video), a pinned section walks through the five render modes, then privacy, export, CLI/library, and a final call to action. The converter that lives at `/` today moves, unchanged, to `/convert`. Old share links (`/?<query>`) keep working. The converter must not get heavier or slower: converter code never loads on `/`, home code never loads on `/convert`, and Lighthouse performance stays ≥ 0.90 on both URLs.

## 2. Current state (from code)

- `app/router.ts` `matchRoute`: `/` → `{kind:"image"}`, `/text`, `/privacy`, `/about`, else `notFound`. `navigate()` = `pushState` + scroll to top.
- `app/App.tsx` statically imports `ImageWorkspace` (so converter code is in the entry chunk), lazy-loads `TextWorkspace` and `Landing`. The `image` route renders `Workspace` (h1 `strings.image.h1`, lede, `HeroMascot` 64-col at ≥ 1024 px playing `idle`/`done`) + `ImageWorkspace` + `DeferredLanding` (below-the-fold `pages/Landing.tsx`: showcase rail, features, how it works, FAQ + FAQPage JSON-LD, CLI commands; mounted on scroll/intersection, prefetched when idle after the first render).
- `workspaces/ImageWorkspace.tsx`: `useRenderLoop`, `useUrlSync`, `fitDefaultCols`, demo autoload (`loadDemo()` once per page load). It exports `WIDE_QUERY = "(min-width: 1024px)"`, imported by `App.tsx`.
- `app/useShortcuts.ts` (mounted by `Header`): `?` everywhere, all other shortcuts only when `route.kind === "image"`.
- `state/urlState.ts` `useUrlSync`: active only on `kind === "image"`; writes `location.pathname + serializeSettings(...)`, so it is path-agnostic.
- `app/pageMeta.ts` `usePageMeta(title)`: canonical = `siteUrl() + location.pathname`.
- `build/seo.ts` `SITEMAP_PATHS = ["/", "/text", "/privacy", "/about"]`; `robots.txt` = `Allow: /` + sitemap.
- `index.html`: static title/description/OG mirror `strings.image.title` (enforced by `test/build/meta.test.ts`); `<link rel="preload" href="/demo.png" as="fetch" crossorigin>` reused by `controller.loadDemo()`'s `fetch`; inline theme script whose sha256 is in `public/_headers` (`test/build/headers.test.ts`).
- `public/_redirects`: `/* /index.html 200` (SPA fallback; `/convert` needs no server change).
- `lighthouserc.json`: one URL (`/`), mobile, performance ≥ 0.9, a11y/best-practices/SEO = 1. Performance is exactly 0.90 today.
- `worker/client.ts` `EngineClient`: latest-wins, holds the last frame (later `render(null, options)` reuses it), `dispose()`. `useThumbnails.ts` already uses a dedicated second client for the same reason the home page needs one.
- E2E: 40 `gotoAndSettle(page, "/…")` / `goto("/…")` calls for the converter across 11 specs.

**Retired:** nothing. `Landing.tsx`, `samples.ts`, `scene.ts`, `landingCopy.ts` stay exactly as they are, below the converter on `/convert` (they carry the FAQ and its JSON-LD; moving them is a separate decision). The home page reuses copy from `landingCopy.ts` but none of its code (`samples.ts` renders on the main thread and must not enter the home chunk).

## 3. Routing and redirects

### 3.1 Route table

| Path | `Route` | Renders | Title (`usePageMeta`) | Indexable |
|---|---|---|---|---|
| `/` | `{kind:"home"}` (new) | lazy `Home` | `strings.home.title` | yes |
| `/convert` | `{kind:"image"}` (kind name unchanged: `store.tab`, `useShortcuts`, `useUrlSync`, `StatusLine`, `ExportBar` all key on it) | `Workspace` + lazy `ImageWorkspace` + `DeferredLanding` | `strings.image.title` (new value, §8) | yes |
| `/text` | unchanged | unchanged | unchanged | yes |
| `/privacy`, `/about` | unchanged | unchanged | unchanged | yes |
| else | `notFound` | `NotFound` | unchanged | no |

Trailing-slash handling in `matchRoute` is unchanged (`/convert/` → image).

### 3.2 Legacy share links

`router.ts` gains:

```ts
/** `/?<query>` (old share links) → `/convert?<query>`, query and hash preserved byte for byte. */
export function redirectLegacyQuery(
  loc: Pick<Location, "pathname" | "search" | "hash">,
  hist: Pick<History, "replaceState">,
): boolean {
  if (loc.pathname !== "/" || loc.search === "") return false;
  hist.replaceState(null, "", `/convert${loc.search}${loc.hash}`);
  return true;
}
```

Called in `main.tsx` before `createRoot(...)`, i.e. before any route is read, so the first render already sees `/convert` and `useUrlSync` parses the original query. `location.search` is `""` for both `/` and `/?`, so a bare `/?` stays home. `replaceState` (not `pushState`): Back leaves the site instead of bouncing. No server redirect: Cloudflare `_redirects` cannot match on query strings, and the SPA fallback already serves `index.html` for every path.

### 3.3 Links that change

- `Header`: wordmark → `/` (unchanged href, now home); tab "Image" → `navigate("/convert")`. On `/` neither tab is active (`tab` is already `""` for non-workspace routes).
- `Footer`: wordmark → `/`; "Image" link → `/convert`.
- `NotFound`: "Go to the converter" → `/convert`.
- `navigate()` unchanged.

### 3.4 Meta, sitemap, robots

- `index.html` static `<title>`, `description`, `og:title`, `og:description`, `twitter:*` switch to the home values (`strings.home.title`, `strings.home.description`); `canonical` and `og:url` stay `%VITE_SITE_URL%/`. Only `<title>`/`<meta>` lines change; the inline theme `<script>` is not touched, so the CSP hash in `_headers` does not change. `test/build/meta.test.ts` compares against `strings.home.title`.
- Canonical per route stays automatic (`usePageMeta`, pathname only): `/` → `…/`, `/convert` → `…/convert`.
- `SITEMAP_PATHS = ["/", "/convert", "/text", "/privacy", "/about"]`. `robots.txt` unchanged.

## 4. Home page (sections in order)

Container `mx-auto max-w-[1200px] px-4 md:px-6`; section rhythm `pt-24 md:pt-32`. One theme per page (the app theme); the art plates are the render's own dark surface (§5.4) in both themes, exactly like the converter. Exactly two eyebrows on the page (hero and five modes); every heading sentence case.

1. **Hero** (`HomeHero`)
   - Intro row: left = eyebrow, `<h1>` (`text-h1 md:text-display`), sub (`text-body-lg text-text-2`, `max-w-[52ch]`), CTAs (primary "Open the converter" → `/convert`, secondary "Make a text banner" → `/text`). Right, at ≥ 1024 px only: `<Mascot mood="idle" size={64}>` (same mount rule and classes as today's `HeroMascot`: `useMediaQuery(WIDE_QUERY)`, `-mt-10 shrink-0 text-[3.5px]`). Top padding `pt-10 md:pt-12` (same as `Workspace`).
   - Scroll track (`hero-track`): the art plate (§5) pinned while the photo develops into ASCII.
2. **Five modes** (`HomeModes`): eyebrow + `<h2>`, then the pinned stage + five steps (§6).
3. **Private by design** (`HomePrivacy`): `<h2>`, `landing.privacyPromise`, link `landing.privacyLink` → `/privacy` (`prose-link`). Single column, `max-w-[60ch]`. No card.
4. **Export anywhere** (`HomeExport`): `<h2>`, one sentence, then a row of `Chip`s: `Copy text`, `Copy ANSI`, `Copy HTML`, `.txt`, `.ansi`, `.html`, `.svg`, `.png` — exactly the actions in `ExportBar` (copy text / ANSI / HTML) and `DownloadMenu` `FORMATS`. Chips are static labels (`<ul>`/`<li>`), not buttons.
5. **CLI and library** (`HomeDevelopers`): `<h2>`, one sentence, two `<pre><code>` blocks on the page background with `ring-1 ring-line rounded-14`: the CLI line `landing.commands[0].cmd` (`npx asciilab photo.jpg -w 80`) and the 4-line engine snippet (§8). No copy buttons (YAGNI; the converter page keeps them). Side by side at ≥ 768 px (`md:grid-cols-[2fr_3fr]`), stacked below.
6. **Final CTA** (`HomeCta`): `<h2>` + primary CTA "Open the converter" (same label and target as the hero; one intent, one label). Centred, `py-24 md:py-32`.
7. **Footer**: the existing `Footer` (rendered by `App`, unchanged apart from §3.3), which carries the typographic Glyph mark.

Layout families: split intro / pinned scrub / sticky steps / prose / chip row / code pair / centred CTA — no family repeats.

CTA styling: `Link` with the primary/secondary button classes. `Button.tsx` exports a `buttonClass(variant, size)` helper (the existing `base + SIZE + VARIANT` string, refactored out of `Button`) so links and buttons stay identical. CTAs use size `md` (`h-11`, 44 px).

## 5. Hero mechanics

### 5.1 What is rendered

- **Source:** `/demo.png`, fetched with `fetch("/demo.png")` so the existing `as="fetch" crossorigin` preload is reused (no double download, no "preload not used" warning, no `index.html` change). The blob feeds both the `<img>` (`URL.createObjectURL`, kept for the page lifetime; `img-src` already allows `blob:`) and the frame (`ImageSource.fromBlob(blob, "demo.png")`). Image-agnostic: dimensions come from the decoded source (`info.width/height`), never constants.
- **Options:** `{ ...DEFAULT_OPTIONS, ...PRESETS.classic, cols, cellAspect: 0.5 }` — the converter's default render (tone, standard ramp, no dither, no colour). `cellAspect` is fixed at 0.5 because the plate draws with a 0.6 em advance and `leading-[1.2]` (0.6 / 1.2 = 0.5), so the ASCII grid has the photo's aspect without measuring fonts.
- **Columns:** `cols = matchMedia("(min-width: 768px)").matches ? 96 : 48`, read once at render start. Resizes rescale the glyphs (§5.2) and never re-render.
- **Output:** `toText(cells)` into a `<pre aria-hidden="true">`. Monochrome only.

### 5.2 Box and layers (no layout shift)

```
.hero-plate-frame   aspect-ratio: 1 / 1 (fixed), max-w-[880px] mx-auto, grid place-items-center
  .hero-plate       aspect-ratio: var(--ar) (photo w/h, set once decoded; 1 before), max-h/max-w 100%,
                    container-type: inline-size, overflow-hidden, rounded-20, plate surface (§5.4)
    <img>           absolute inset-0 size-full object-cover, alt="" (decorative; §10)
    <pre>           absolute inset-0, font-mono leading-[1.2] m-0,
                    font-size: calc(100cqi / (var(--cols) * 0.6)), plate colours, clip-path (§5.3)
```

The outer frame's square box is reserved from first paint, so neither the photo arriving nor the ASCII arriving moves anything (CLS 0 from the hero). A non-square photo letterboxes inside the frame on the plate surface. Until the blob arrives the plate is the empty surface; until the render arrives only the photo shows. The `<pre>` mounts with `opacity` 0 → 1 over 220 ms `var(--ease-out)` (opacity is allowed under reduced motion).

`<img>`: `decoding="async"`, explicit `width`/`height` attributes from the decoded info. It is the LCP element.

### 5.3 Scroll-scrubbed wipe

- `hero-track`: `position: relative; height: 200svh` on all widths; it contains `.hero-sticky` = `position: sticky; top: 4rem` (header height), `height: calc(100svh - 4rem)`, centring the plate frame (`max-h-full`).
- Wipe = the `<pre>` revealed left to right over the photo: `clip-path: inset(0 calc((1 - var(--p)) * 100%) 0 0)`, `--p` ∈ [0, 1]. No other animated property.
- **Native (when `CSS.supports("animation-timeline: view()")`):** `hero-track { view-timeline: --hero block; view-timeline-inset: 4rem 0 0 0 }`; the `<pre>` runs `@keyframes hero-develop { from { --p: 0 } to { --p: 1 } }` with `animation: hero-develop linear both; animation-timeline: --hero; animation-range: contain 0% contain 100%`. `--p` is registered with `@property --p { syntax: "<number>"; inherits: true; initial-value: 1 }` so it interpolates. The CSS lives in `index.css` inside `@supports (animation-timeline: view())`; the JS check only decides whether to start the fallback.
- **Fallback (no scroll timelines):** `useHeroProgress(trackRef)` — an `IntersectionObserver` on the track starts a `requestAnimationFrame` loop while the track intersects and stops it when it leaves. Each frame reads `track.getBoundingClientRect()` and writes `style.setProperty("--p", …)` only when the value changed. No `scroll` listener, no React state per frame.
- **Progress math** (pure, unit-tested, `pages/home/progress.ts`):

```ts
/** 0 when the track top reaches `inset`, 1 when its bottom reaches the viewport bottom. */
export function heroProgress(top: number, height: number, viewport: number, inset: number): number {
  const span = height - (viewport - inset);
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (inset - top) / span));
}
```

  This is the same range as `contain 0% → contain 100%` with a top inset, so native and fallback agree.

### 5.4 Plate surface

The render's own background, as in the converter's `OutputPane` `SURFACE.dark` (`background: #000; color: #e8e8ea`). `SURFACE` moves from `OutputPane.tsx` to `src/lib/plate.ts` (`export const PLATE_SURFACE`) and both import it, so the home chunk never imports `OutputPane`.

### 5.5 Reduced motion

`prefers-reduced-motion: reduce` → `hero-track` height `auto`, `.hero-sticky` `position: static`, no timeline, no fallback loop, `--p: 1`: the ASCII is shown fully developed as soon as it arrives (220 ms fade). Before the render arrives, the photo shows.

### 5.6 When the engine starts

The home page renders no engine work before the photo has painted: `useHomeRenders` (§9) waits for the `<img>`'s `decode()` promise plus one `requestAnimationFrame`, then creates the dedicated `EngineClient` (worker script download starts here) and renders the hero, then the five modes (§6.3). If `Worker` is missing or blocked, or a render throws, the plate keeps the photo and the stage keeps its fallback (§6.2); no error UI (decorative output, same policy as thumbnails).

## 6. Five-modes mechanics

### 6.1 Modes and options

Base for every mode: `{ ...DEFAULT_OPTIONS, cols: 64, cellAspect: 0.5 }` (all widths; the stage scales glyphs with `cqi` like the hero). Style per mode, taken from `state/presets.ts` so the home page shows exactly what the converter's presets produce:

| Step | Style | Effective engine values |
|---|---|---|
| Tone | `PRESETS.classic` | `mode:"tone"`, standard ramp, `dither:"none"` |
| Edge | `PRESETS.sketch` | `mode:"edge"`, `edgeThreshold` 0.25, `edgeBlend` 0.6 (defaults) |
| Braille | `PRESETS.braille` | `mode:"braille"`, `dither:"atkinson"` |
| Blocks | `PRESETS.blocks` | `mode:"blocks"`, `blockSet:"quadrant"`, `dither:"floyd-steinberg"` |
| Glyph | `{ ...PRESETS.classic, mode: "glyph" }` | `mode:"glyph"`, default `glyphSet`, `workFactor` 0.5 |

All `colorMode:"none"`, output via `toText`.

### 6.2 Layout

One DOM for every width: a grid, `lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]`, steps in the left column, stage in the right.

- **Stage:** `position: sticky`; at ≥ 1024 px `top: 6rem`, `height: min(70svh, 640px)`; below 1024 px it sits above the steps (`order-first`) with `top: 4rem`, `height: 42svh`, `z-10`, the page background behind it (`bg-bg`) so steps scroll underneath cleanly. Inside: a plate (§5.4, `container-type: inline-size`, `aspect-ratio: var(--ar)`, centred, letterboxed like the hero) showing the active mode's `<pre>`; while that mode's render is missing it shows the photo `<img>` (same object URL). Switching is an instant content swap (frequent-action rule: no animation). `aria-live="off"`.
- **Steps:** an `<ol>` of five `<li>`, each `min-h-[70svh]` (≥ 1024 px) / `min-h-[60svh]` (below), content vertically centred: mode name as `<h3>` (`text-h3`) and one sentence (`text-body text-text-2`, `max-w-[40ch]`). The inactive steps' text is `text-text-3`; the active one `text-text` (colour change only, 180 ms).

### 6.3 Rendering and cache

- One home client (§9), sequential awaits, so latest-wins never supersedes anything: hero first (it sends the frame), then tone, edge, braille, blocks, glyph in that order (`render(null, …)`; the worker keeps the frame), each started 150 ms after the previous one settled (same `DELAY_MS` as thumbnails), so the main thread stays free for scrolling.
- **Priority:** before each mode render, the active step's mode is taken first if it is still missing; otherwise the next in order. That is the only "on demand" rule.
- **Cache:** module-level `Map<HomeMode | "hero", string>` of `toText` output (text, not cell buffers). It survives navigating away and back within the page load; on return, missing entries resume. Keyed only by mode: the source and options are constants.
- The client is disposed when `Home` unmounts (the converter has its own); a remount creates a new one only if the cache is incomplete.

### 6.4 Active step

`useActiveStep(listRef)`: one `IntersectionObserver` on the five `<li>` with `rootMargin: "-45% 0px -45% 0px"` and `threshold: 0` (a 10 % band at the viewport centre). The active index is the last entry reported intersecting; initial index 0. Stored in React state (changes at most five times per pass).

### 6.5 Reduced motion

`prefers-reduced-motion: reduce` → the stage is not sticky (`position: static`) and shows the first mode (tone) only; the steps render as a plain list, all `text-text`, no observer, and only the hero + tone renders run.

## 7. Motion and reduced motion

| Element | Motion | Tokens | Reduced motion |
|---|---|---|---|
| Hero wipe | `clip-path` on the `<pre>`, scrubbed 1:1 by scroll (native timeline or rAF fallback) | linear (scrub) | no track, no scrub, `--p: 1` |
| ASCII arrival (hero, stage) | opacity 0 → 1 | 220 ms, `--ease-out` | kept (opacity) |
| Step activation | text colour | 180 ms, `--ease-out` | kept (colour) |
| Stage mode swap | none (instant) | — | first mode only, static |
| Glyph | `idle` frames (mascot spec §4) | — | static frame 0 (existing `Mascot` rule) |
| CTAs | existing button press (`active:scale-[.97]`, 120 ms) | — | existing |

Sticky positioning is layout, not animation. No GSAP, no Motion library, no new dependency. Animated properties: `clip-path`, `opacity`, `color` only. Exactly one animated Glyph on the page.

## 8. Copy (append to `apps/web/src/strings.ts`)

Final strings. Sentence case, no hype. The `— asciilab` title suffix follows the existing title convention (`usePageMeta`, `index.html`).

```ts
  home: {
    title: "Image to ASCII art, in your browser — asciilab",
    description:
      "Turn images into ASCII, braille and block art in your browser. Five render modes, real dithering, nothing uploaded.",
    eyebrow: "Free and open source",
    h1: "Turn any image into ASCII art, right in your browser",
    sub: "Five render modes, real dithering, and exports for terminals, READMEs and the web. Nothing leaves your device.",
    cta: "Open the converter",
    ctaBanner: "Make a text banner",
    heroDescription: "The demo photo, redrawn as ASCII characters.",
    modesEyebrow: "Render modes",
    modesTitle: "One image, five modes",
    modes: {
      tone: { name: "Tone", body: "Brightness becomes a ramp of characters, from dense to sparse." },
      edge: { name: "Edge", body: "Contours are traced into clean line art." },
      braille: { name: "Braille", body: "Each cell packs a 2×4 grid of dots, with Atkinson dithering." },
      blocks: { name: "Blocks", body: "Quadrant blocks and Floyd–Steinberg dithering keep the shading smooth." },
      glyph: { name: "Glyph", body: "Every cell gets the character whose shape fits it best." },
    },
    stageDescription: (mode: string): string => `The demo photo rendered in ${mode} mode`,
    privacyTitle: "Private by design",
    exportTitle: "Export anywhere",
    exportBody: "Copy the result, or download the file your target expects.",
    exportFormatsLabel: "Export formats",
    exportFormats: ["Copy text", "Copy ANSI", "Copy HTML", ".txt", ".ansi", ".html", ".svg", ".png"],
    devTitle: "CLI and library",
    cliLabel: "Command line",
    libraryLabel: "Library",
    librarySnippet: [
      'import { render, toText } from "@asciilab/engine";',
      "// frame = { width, height, data }, e.g. from canvas getImageData",
      'const cells = render(frame, { mode: "braille", cols: 80 });',
      "console.log(toText(cells));",
    ].join("\n"),
    ctaTitle: "Try it on your own image",
  },
```

Changed existing string: `image.title` → `"Image to ASCII converter — asciilab"` (the old value moves to `home.title`; `image.h1` and `image.valueProp` are unchanged). Reused, not duplicated: `landing.privacyPromise`, `landing.privacyLink`, `landing.devBody` (“The same engine runs in your terminal and in your own code.”) and `landing.commands[0].cmd` from `pages/landingCopy.ts` (a plain constant module; importing it pulls no render code). The `exportFormats` list must equal the `ExportBar` copy labels plus `DownloadMenu` `FORMATS` with a leading dot (asserted in a unit test, §12).

## 9. Architecture

### 9.1 Files

| File | Responsibility |
|---|---|
| `src/app/router.ts` | `Route` gains `{kind:"home"}`; `/convert` → `image`; `redirectLegacyQuery` (§3.2). |
| `src/main.tsx` | `redirectLegacyQuery(location, history)`, then `preloadRoute(location.pathname)`, then `createRoot`. |
| `src/app/App.tsx` | `Home` and `ImageWorkspace` become `lazy()`; `export function preloadRoute(path: string): void` starts the matching chunk's `import()` at boot (home → Home, image → ImageWorkspace) so it downloads in parallel with React's first render; `case "home"` renders `<Home />` in `ErrorBoundary` + `Suspense`; converter `Suspense` fallback = `<div role="status" aria-busy="true" className="min-h-dvh" />` (pushes the footer below the fold, so the swap-in shifts nothing visible); `HeroMascot` unchanged. |
| `src/app/useMediaQuery.ts` | Now exports `WIDE_QUERY` (moved from `ImageWorkspace.tsx`, which re-imports it), so `App` no longer needs the converter module. |
| `src/app/Header.tsx`, `Footer.tsx`, `src/pages/NotFound.tsx` | Link targets (§3.3). |
| `src/components/ui/Button.tsx` | Export `buttonClass(variant, size)`; `Button` uses it. |
| `src/lib/plate.ts` | `PLATE_SURFACE` (moved from `OutputPane.tsx`). |
| `src/build/seo.ts`, `index.html`, `lighthouserc.json` | §3.4, §11. |
| `src/pages/home/Home.tsx` | Page: `usePageMeta(strings.home.title)`, owns `active` step state and `useHomeRenders`, composes sections. Named export `Home`. |
| `src/pages/home/HomeHero.tsx` | Intro row, Glyph, hero track, plate, `<img>`, `<pre>`, fallback progress hook. |
| `src/pages/home/HomeModes.tsx` | Steps `<ol>`, sticky stage, `useActiveStep`. |
| `src/pages/home/HomeSections.tsx` | Privacy, export, developers, final CTA (static markup). |
| `src/pages/home/modes.ts` | `HOME_MODES`: ordered `{ id, options }[]` per §6.1; `heroOptions(cols)`. |
| `src/pages/home/progress.ts` | `heroProgress` (§5.3). |
| `src/pages/home/useHomeRenders.ts` | Fetch + decode + object URL, dedicated client, sequential renders, module cache. |
| `src/pages/home/useHeroProgress.ts` | IO + rAF fallback writing `--p`. |
| `src/index.css` | `@property --p`, `hero-develop` keyframes, `.hero-track`/`.hero-sticky` rules inside `@supports (animation-timeline: view())` and `@media (prefers-reduced-motion: reduce)`. |
| `src/strings.ts` | §8. |

Every new file stays under 150 lines.

### 9.2 Hook signatures

```ts
// modes.ts
export type HomeMode = "tone" | "edge" | "braille" | "blocks" | "glyph";
export const HOME_MODES: readonly { readonly id: HomeMode; readonly options: RenderOptions }[];
export const heroOptions: (cols: number) => RenderOptions;

// useHomeRenders.ts
export interface HomeRenders {
  readonly photoUrl: string | null;   // blob: URL of /demo.png
  readonly aspect: number | null;     // width / height of the decoded photo
  readonly hero: string | null;       // toText of the hero render
  readonly modes: Readonly<Partial<Record<HomeMode, string>>>;
}
/** Seams replaced in tests (happy-dom has no worker or image decode). */
export const homeDeps: {
  client(): RenderClient;                         // default: new EngineClient()
  fetch(url: string): Promise<Response>;
  decode(blob: Blob): Promise<{ frame: Frame; width: number; height: number }>; // ImageSource.fromBlob
  painted(url: string): Promise<void>;            // new Image(); img.src = url; await img.decode(); one rAF
  wide(): boolean;                                // matchMedia("(min-width: 768px)").matches
};
export function useHomeRenders(active: HomeMode, reduced: boolean): HomeRenders;

// useHeroProgress.ts — no-op when native timelines are supported or `reduced`.
export function useHeroProgress(track: RefObject<HTMLElement | null>, target: RefObject<HTMLElement | null>, reduced: boolean): void;

// HomeModes.tsx (internal)
function useActiveStep(list: RefObject<HTMLOListElement | null>, onActive: (i: number) => void, enabled: boolean): void;
```

`RenderClient` is imported as a type from `app/controller.ts` (type-only; erased). `useHomeRenders` with `reduced` renders hero + tone only.

### 9.3 Chunking

- Entry: shell (`App`, `Header`, `Footer`, router, store, `Mascot`, `DeferredLanding` glue) — shrinks, because `ImageWorkspace` and everything only it imports leave it.
- `Home-[hash].js`: `pages/home/*`, `landingCopy.ts`, `ImageSource`, `worker/client.ts`, engine `toText` + `DEFAULT_OPTIONS`, `presets.ts`. It must not import (statically or dynamically): `workspaces/*`, `components/*` other than `components/ui/{Button,Chip}.tsx`, `app/controller.ts` (value imports), `app/useRenderLoop.ts`, `app/useThumbnails.ts`, `pages/Landing.tsx`, `pages/samples.ts`, `pages/scene.ts`, engine `render`.
- `ImageWorkspace-[hash].js`: the converter as today. It never imports `pages/home/*`.
- The engine worker is its own file, fetched by whichever page creates a client.

### 9.4 Cross-spec reconciliation

- **Mascot spec §5:** the "Home hero, beside the demo image, 64, `idle`" placement is the `/` hero (always `idle`; the home page has no exports, so it never plays `done` and does not call `useMascotMood`). The "Export / copy success → the hero plays `done`" placement is the converter's header hero on `/convert`, kept unchanged. The two never mount together, so the one-animated-instance rule holds. No other placement changes.
- **Simple/Pro spec:** its scope "`/`" now means `/convert`; nothing in it changes. The home page never reads or writes `appStore` settings, the inspector choice, or thumbnails.
- **CSP:** no inline script is added or edited; the `_headers` hash is unchanged. `blob:` images and the same-origin worker are already allowed.

## 10. Accessibility

- **Headings:** one `<h1>` (hero); `<h2>` for "One image, five modes", "Private by design", "Export anywhere", "CLI and library", "Try it on your own image"; `<h3>` per mode step. Each section is `<section aria-labelledby>`. Footer headings unchanged.
- **Hero art:** the plate is `role="img"` with `aria-label={strings.home.heroDescription}`; the `<img>` has `alt=""` and the `<pre>` `aria-hidden="true"` (one accessible description, no duplicate announcements, no ASCII read out). Glyph stays `aria-hidden` (existing).
- **Stage:** `role="img"`, `aria-label={strings.home.stageDescription(activeName)}`, `aria-live="off"`; its `<pre>`/`<img>` are hidden from AT. The steps are an `<ol>` and carry the meaning without the stage.
- **Focus order:** skip link → header → hero CTAs → section links (`/privacy`) → final CTA → footer. Nothing in the tracks or stage is focusable; scrolling with the keyboard (Space/PageDown) drives the same scroll timeline.
- **Targets:** CTAs `h-11` (44 px); the privacy link gets `pointer-coarse:min-h-11 inline-flex items-center`.
- **Contrast:** all text uses existing AA tokens (`text`, `text-2`, inactive steps `text-3`, which DESIGN.md keeps ≥ 4.5:1 on `bg` in both themes); chips and code blocks use existing tokens; the plate colours are the converter's (`#e8e8ea` on `#000`). axe must report no violations in dark and light.
- **Reduced motion:** §5.5, §6.5, §7.

## 11. Performance budget

| Metric | Budget | Enforced by |
|---|---|---|
| Lighthouse performance (mobile) | ≥ 0.90 on `/` and on `/convert` | `lighthouserc.json` `url: ["http://127.0.0.1:4186/", "http://127.0.0.1:4186/convert"]`, same assertions (a11y, best practices, SEO = 1) for both |
| `Home-*.js` | ≤ 15 kB gzipped | `home.spec.ts` gzips the fetched chunk body |
| Converter code on `/` | none (`ImageWorkspace-*.js` never requested) | `home.spec.ts` |
| Home code on `/convert` | none (`Home-*.js` never requested) | `home.spec.ts` |
| Import boundary | §9.3 | `test/build/homeChunk.test.ts` |
| CLS | ≤ 0.01 on both URLs | Lighthouse audit `cumulative-layout-shift` assertion `maxNumericValue: 0.01` |
| LCP element on `/` | the hero `<img>` | `home.spec.ts` (PerformanceObserver `largest-contentful-paint` entry's `element` is the hero image) |
| Engine work on `/` before the photo paints | none | §5.6; `Home.test.tsx` (no client call before `painted` resolves) |
| Main thread per scroll frame | no React render; fallback writes one custom property | §5.3 design; no scroll listeners |

`/convert` must not regress: the only change on its path is that `ImageWorkspace` arrives as a chunk that `preloadRoute` starts at boot, in parallel with React's first render; the demo preload, worker warm-up and `DeferredLanding` timing are unchanged.

## 12. Testing

### 12.1 Unit and component (Vitest, happy-dom)

- `test/router.test.ts`: `matchRoute("/")` → home; `"/convert"`, `"/convert/"` → image; `redirectLegacyQuery`: `/?m=braille` → `replaceState(null, "", "/convert?m=braille")` and `true`; `/?m=braille&c=80#x` keeps query and hash exactly; `/` and `/text?x=1` → `false`, no call.
- `test/pages/home/progress.test.ts`: `heroProgress` is 0 at `top = inset`, 1 at `top = viewport - height`, 0.5 at the midpoint, clamps outside, returns 1 when `height ≤ viewport - inset`.
- `test/pages/home/Home.test.tsx` (fake `homeDeps`): renders the h1, five `<li>` steps in order, the h2s in §10 order, CTAs with `href="/convert"` and `"/text"`; no client call before `painted` resolves; after it resolves the hero `<pre>` holds the fake client's text and the client was called with `heroOptions(96)` then the modes in order (frame on the first call only); with the active step set to `glyph` before the modes start, glyph renders first; with reduced motion (mocked `matchMedia`) exactly two renders (hero, tone), the stage has no sticky class and the steps no inactive colour; unmount + remount with a full cache makes no new client.
- `test/pages/home/copy.test.ts`: `strings.home.exportFormats` equals the `ExportBar` copy labels plus `DownloadMenu` formats; `strings.home.h1` ≤ 12 words; every `strings.home` string is sentence case (first letter upper, no Title Case words beyond proper nouns checked by a fixed allow-list: `ASCII`, `ANSI`, `HTML`, `CLI`, `READMEs`, `Atkinson`, `Floyd–Steinberg`).
- `test/build/homeChunk.test.ts` (node): reads every file under `src/pages/home/` and fails on any import from the forbidden list in §9.3 (value imports; `import type` allowed), in the style of `sceneChunk.test.ts`.
- `test/build/seo.test.ts`: sitemap lists `/`, `/convert`, `/text`, `/privacy`, `/about`. `test/build/meta.test.ts`: static title/OG equal `strings.home.title`. `test/build/headers.test.ts`: unchanged and still green (proves the CSP hash did not move).
- `test/app/useShortcuts.test.ts`: on `{kind:"home"}`, mode/cols shortcuts do nothing and `?` toggles help.
- `test/App.test.tsx`, `test/app/App.test.tsx`: converter cases move to `/convert`; `/` renders the home page.

### 12.2 E2E (Playwright)

New `e2e/home.spec.ts`:

1. `/`: h1 visible; hero `<img>` loaded (`naturalWidth > 0`); the hero `<pre>` gets non-empty text within 10 s; LCP element is the hero image.
2. Scroll reveal: at `scrollY = 0`, computed `--p` on the hero `<pre>` ≤ 0.05; after scrolling to the end of the hero track ≥ 0.95. Runs in every project (Chromium uses the native timeline; engines without it use the fallback; same assertions).
3. Modes: scrolling each step to the viewport centre sets the stage's `data-mode` to that mode, and its `<pre>` gets non-empty text.
4. CTA: clicking "Open the converter" lands on `/convert`, the converter h1 shows, the demo renders.
5. Legacy link: `/?m=braille` ends on a URL whose path is `/convert` and whose `m` param is `braille`, with the braille style selected; `/?m=braille#top` keeps `#top`.
6. Chunk boundary + budget (§11).
7. Reduced motion (`page.emulateMedia({ reducedMotion: "reduce" })`): after the render, `--p` is 1 at `scrollY = 0`; the stage is `position: static`.
8. Glyph: at 1280 px wide one `pre.mascot` is in the hero; at 390 px none.

Updated: every converter navigation in `errors`, `shell`, `a11y`, `controls`, `mascot`, `text`, `privacy`, `simple`, `keyboard`, `export`, `visual` and `render` specs changes `"/"` → `"/convert"` and `"/?…"` → `"/convert?…"`. `shell.spec.ts` asserts the wordmark goes to `/` and the Image tab to `/convert`. `a11y.spec.ts` adds `/` to its axe loop in both themes. Visual baselines keep their names (converter content is unchanged); no visual baseline for `/` (scroll-driven).

### 12.3 Lighthouse

`lighthouserc.json` audits both URLs (§11). Both must pass before merge.

## 13. Out of scope

- Replacing `demo.png` with the new square image (separate change; this spec is image-agnostic).
- Simple/Pro inspector changes; any converter behaviour change beyond its path.
- A product video, analytics events, new engine features, i18n.
- Moving or rewriting `Landing.tsx` / the FAQ (stays below the converter on `/convert`).
- Copy buttons on the home page's code blocks; a home visual-regression baseline.
- Server-side redirects.
