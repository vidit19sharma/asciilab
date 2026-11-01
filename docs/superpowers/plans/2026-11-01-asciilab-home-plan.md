# Home page (`/`) and converter at `/convert` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** `docs/superpowers/specs/2026-11-01-asciilab-home-design.md` (Draft v3: marquee modes strip,
showcase removed from `/convert`; normative; this plan only decomposes it and settles the gaps listed
under "Decisions"). Baseline: `8616887` (converter demo look = `DEMO_LOOK`
`{ background: "transparent", invert: true }`).

**Goal:** `/` becomes a short home page whose demo character develops into real engine ASCII as you
scroll, followed by a slow, pausable film strip of the five render modes, privacy, export,
CLI/library and a final CTA; today's converter moves to `/convert` (minus the outdated "One image,
five ways" showcase below it), old `/?<query>` links keep working.

**Architecture:** `router.ts` gains `{kind:"home"}` and `redirectLegacyQuery` (run in `main.tsx`
before `createRoot`); `App.tsx` lazy-loads both `Home` and `ImageWorkspace` and `preloadRoute(path)`
starts the right chunk at boot. The home page lives in `src/pages/home/*`: a hero `<img>` (the LCP)
under a `<pre>` revealed by complementary `clip-path`s driven by a registered `--p` (CSS scroll
timeline, IO + rAF fallback), and a CSS-only marquee strip of five 48-col tiles (rendered twice for a
seamless loop; paused on hover, focus, off-screen, Pause, reduced motion), both fed by one dedicated
`EngineClient` that renders the hero, then the five modes in fixed order (150 ms apart) into a
module-level text cache.

**Tech stack:** TypeScript 5.9 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`isolatedDeclarations` → explicit types on every export, `verbatimModuleSyntax`), React 19, Zustand 5,
Tailwind v4, Vitest 5 + happy-dom 21, Playwright (chromium + webkit) + @axe-core/playwright, Biome 2,
@lhci/cli. **No new dependencies.**

---

## Ground rules for every task

1. **No new dependencies.** Everything used is already in `apps/web/package.json`.
2. Commit with explicit `git add <paths>` (own paths only); never `git add -A`. If
   `.git/index.lock` exists, `sleep 3` and retry (max 5). No push.
3. Green = `pnpm -C apps/web test`, `pnpm -C apps/web typecheck`, `pnpm biome check apps/web`.
   Single file: `pnpm -C apps/web exec vitest run <path>`. Run `pnpm biome check --write <changed files>`
   before the green check; formatting-only rewrites of the code shown here are expected.
4. **`apps/web/index.html`: only `<meta>` description lines change (Task 6). The inline theme
   `<script>` is never touched** — its sha256 is in `public/_headers`, guarded by
   `test/build/headers.test.ts`, which must stay green unmodified.
5. `apps/web/src/strings.ts` is append-only (the `home` group goes after `simple`). The one
   sanctioned in-place edit is `image.title` (spec §8, Task 6).
6. Tool calls that write files stay ≤ 120 lines; split larger files into several appends.
7. Only `pnpm -C apps/web build` (or the Playwright `webServer`, which runs `pnpm build`) writes
   `apps/web/dist`. Scratch builds use `pnpm -C apps/web exec vite build --outDir /tmp/asciilab-dist`.
8. Tests assert data, roles, attributes and DOM state — never prose. Strings come from `strings.ts`
   in unit tests and as literals in e2e (as the existing specs do).
9. Exactly **one animated Glyph** on any page: the home hero `<Mascot mood="idle" size={64}>` mounts
   only at ≥ 1024 px (`useMediaQuery(WIDE_QUERY)`), never CSS-hidden.
10. Motion: only `clip-path`, `opacity`, `color` animate, plus `transform` on the modes strip track
    (compositor-only); no scroll listeners; no GSAP/Motion.
11. Every new file under `src/pages/home/` stays < 150 lines.

## Decisions (spec gaps settled here)

| # | Gap | Decision |
|---|---|---|
| D1 | Task order | Pages first, wiring last: `matchRoute("/") → home` needs a `Home` to render, and a placeholder branch would break e2e mid-plan. Order: foundations → copy/modes → renders hook → hero → modes/sections/page → routing + build tests → e2e → gate. |
| D2 | `homeDeps.client()` returns `RenderClient`, which has no `dispose` | `export type HomeClient = RenderClient & { dispose(): void }` (`EngineClient` satisfies it); `homeDeps.client(): HomeClient`. |
| D3 | 150 ms gap in tests | `homeDeps` gains `wait(ms): Promise<void>` (default `setTimeout`); tests pass `async () => {}`. |
| D4 | `toText` trims trailing spaces, so the text alone cannot give the grid width that sizes the font | Cache `toText(cells, { keepTrailing: true })`; `colsOf(text)` (first line's code points) sets `--cols`. `HomeRenders` keeps the spec's `string` fields. |
| D5 | Cache keyed only by mode, but with storage disabled a remount may pick another pose | Module cache also remembers its `src` and aspect; a different `src` clears it. |
| D6 | What a strip tile shows before its render lands | The demo `<img>` (same `src`, already cached) at `opacity-40`, per §6.2; on arrival the `<pre>` replaces it with the 220 ms fade. The tile frame's size comes only from `--ar` and the fixed height, so the swap shifts nothing. |
| D7 | `view-timeline-inset: 4rem 0 0 0` is not valid (the property takes `start end`) | `view-timeline-inset: 4rem 0`. Same range as `heroProgress(top, height, innerHeight, 64)`. |
| D8 | `--p` before the first fallback tick / engines without `@property` | `.hero-art { --p: 0 }` base declaration (the animation overrides it); reduced motion sets `--p: 1`. |
| D9 | Letterboxing a non-square image inside a square frame | `.art-frame` (`container-type: size`) holds `.art-box` with `width: min(100cqw, 100cqh * var(--ar, 1)); aspect-ratio: var(--ar, 1)`; hero and strip tiles share these classes. |
| D10 | Chunk naming for the e2e size assertion | Rollup's default: a dynamic import is named after its module → `assets/Home-<hash>.js`, `assets/ImageWorkspace-<hash>.js`. No `manualChunks`. Task 6 Step 11 verifies the names in a scratch build; e2e matches `/assets/Home-[\w-]+\.js`. Budget = `gzipSync(body).length ≤ 15_000` bytes. |
| D11 | Hero `gamma`/`contrast` nudge | **Ship the spec values** (`heroOptions` = `DEFAULT_OPTIONS` + `PRESETS.classic` + look). A hero-only nudge is allowed only if the Task 2 Step 7 scratch render shows the face region (rows 25–50 %, cols 35–65 % of the 96-col grid) with < 4 distinct non-space glyphs at spec values **and** ≥ 4 with `contrast: 0.15` (engine default 0, range −1…1), on at least 3 of the 4 poses. Then add `contrast: 0.15` to `heroOptions` only (never the strip tiles) and put the counts in the commit body. |
| D12 | Spec e2e "`/?m=braille#top` keeps `#top`" | `redirectLegacyQuery` keeps the hash (unit-tested, Task 6). The converter's existing `useUrlSync` write (`pathname + qs`) drops hashes on `/convert` too; changing that is out of scope (§13). e2e asserts path + query. |
| D13 | Spec e2e "`/?m=braille` … braille style selected" | Braille preset = braille + Atkinson, so `?m=braille` alone shows Custom. e2e uses `/?m=braille&d=atkinson` (as `simple.spec.ts` does) and also asserts the bare `?m=braille` redirect keeps `m`. |
| D14 | Where axe runs for `/` | `a11y.spec.ts` theme loop (spec §12.2), which owns `audit()`. `home.spec.ts` holds the 8 functional cases. |
| D15 | `exportFormats` test needs `DownloadMenu`'s private `FORMATS` | Export `Format` and `FORMATS` from `components/DownloadMenu.tsx` (keyword only). |
| D16 | Custom properties in `style` (`--ar`, `--cols`) without `as` | `src/cssVars.d.ts` augments `react`'s `CSSProperties` with `"--ar"?: number; "--cols"?: number`. |
| D17 | Long code lines would overflow at 390 px; a scroll region needs `tabindex` (axe), which §10 rules out | Code blocks wrap: `whitespace-pre-wrap [overflow-wrap:anywhere]`. |
| D18 | `shell.spec.ts` theme-toggle and CSP-header tests | Stay on `/`: they are page-agnostic, and the spec's `afterEach` CSP check then also covers the home page. Every converter-specific navigation moves to `/convert`. |
| D19 | `preloadRoute` failure | `loadX().catch(() => undefined)`; the `lazy()` import retries and the `ErrorBoundary` reports. |
| D20 | Redirect vs analytics order in `main.tsx` | `redirectLegacyQuery` → `preloadRoute` → `installAnalytics` → `createRoot`, so the beacon sees `/convert`. |
| D21 | Eyebrow style (DESIGN.md: uppercase-tracking eyebrows ≤ 2 per landing) | `eyebrowClass = "text-caption font-medium uppercase tracking-[0.14em] text-text-2"`, exported from `HomeHero.tsx` (Task 4; `HomeModes` imports it), used exactly twice (hero, modes). |
| D22 | Render order now that there is no active step | Fixed: hero, then `HOME_MODES` order. `useHomeRenders(img)` takes no `active`/`reduced` arguments: every tile is visible with or without reduced motion, so all six renders always run. |
| D24 | Pause/Play semantics (brief: `aria-pressed` + Pause/Play labels) | The visible text **is** the accessible name and swaps Pause ↔ Play; **no `aria-pressed`**. WAI-ARIA APG: a toggle's label must not change while `aria-pressed` reports state, and a constant name with a swapped visible word would break WCAG 2.5.3 (label in name). State is exposed by the label; tests assert `data-paused` on the strip. |
| D25 | Strip duration | `80s` literal in CSS (16 s × 5 tiles, comment says so). No `--tiles` variable: the tile count is a constant. Tile spacing is `padding-inline-end` on each `<li>` (not `gap`) so −50 % is exactly one copy. |
| D26 | Duplicates under reduced motion | Not rendered (`useMediaQuery(REDUCED_MOTION)`, synchronous), plus the spec's `[data-dup] { display: none }` CSS backstop in the reduced-motion block. Pause button not rendered either (nothing moves). |
| D27 | Strip keyboard access | Viewport = named `<section>` (implicit region) + `tabIndex={0}` (biome-ignore like the old rail): focus pauses it under motion (`:focus-within`), arrow keys scroll it under reduced motion (axe `scrollable-region-focusable`). |
| D28 | Old landing after the showcase removal (Task 6) | `Capabilities`, `How`, `Faq` (+ JSON-LD), `Developers` stay byte-for-byte; they duplicate the home and are pruned in a later phase. `scene.ts` stays (Simple-mode thumbnail fallback in `useThumbnails`). |
| D23 | `/` render cost in unit tests of `App` | `App.test.tsx` mounts `/` and waits with `vi.dynamicImportSettled()`; happy-dom has no `createImageBitmap`, so `homeDeps.frame` rejects and no client is created (decorative failure path). |

---
## File structure

| File | Action | Responsibility | Task |
|---|---|---|---|
| `apps/web/src/pages/home/progress.ts` | Create | `heroProgress()` (pure) | 1 |
| `apps/web/src/sources/ImageSource.ts` | Modify | `static fromImage(img, name)`; `fromUrl` calls it | 1 |
| `apps/web/src/app/demoPick.ts` | Modify | `export function sessionStore()` (moved from `controller.ts`) | 1 |
| `apps/web/src/app/controller.ts` | Modify | import `sessionStore` from `demoPick.ts` | 1 |
| `apps/web/src/components/ui/Button.tsx` | Modify | `export function buttonClass(variant, size)`; `Button` uses it | 1 |
| `apps/web/src/app/useMediaQuery.ts` | Modify | `export const WIDE_QUERY` (moved from `ImageWorkspace.tsx`) | 1 |
| `apps/web/src/workspaces/ImageWorkspace.tsx` | Modify | import `WIDE_QUERY` instead of exporting it | 1 |
| `apps/web/src/app/App.tsx` | Modify | Task 1: `WIDE_QUERY` import; Task 6: lazy `Home`/`ImageWorkspace`, `preloadRoute`, home case, fallback | 1, 6 |
| `apps/web/src/components/DownloadMenu.tsx` | Modify | `export type Format`, `export const FORMATS` (D15) | 2 |
| `apps/web/src/strings.ts` | Modify | append `home` (§8); Task 6: `image.title` value | 2, 6 |
| `apps/web/src/pages/home/modes.ts` | Create | `HomeMode`, `HOME_MODES`, `heroOptions`, `STRIP_COLS`, `colsOf` | 2 |
| `apps/web/src/pages/home/useHomeRenders.ts` | Create | `HomeClient`, `HomeRenders`, `homeDeps`, `resetHomeRenders`, `useHomeRenders` | 3 |
| `apps/web/src/cssVars.d.ts` | Create | `CSSProperties` gains `--ar`, `--cols` (D16) | 4 |
| `apps/web/src/index.css` | Modify | Task 4: `@property --p`, `hero-develop`, `.art-frame/.art-box/.hero-*` rules, timeline + reduced-motion blocks; Task 5: `home-marquee`, `.home-strip*`, `.home-tile-frame`; Task 6: delete `.rail` rules | 4, 5, 6 |
| `apps/web/src/pages/home/useHeroProgress.ts` | Create | `nativeTimeline()`, `useHeroProgress()` (IO + rAF fallback) | 4 |
| `apps/web/src/pages/home/HomeHero.tsx` | Create | `eyebrowClass`, intro row, Glyph, hero track, art box | 4 |
| `apps/web/src/pages/home/HomeSections.tsx` | Create | Privacy, export, developers, final CTA | 5 |
| `apps/web/src/pages/home/HomeModes.tsx` | Create | Header + Pause/Play, marquee viewport (`useInView`), tiles + duplicates | 5 |
| `apps/web/src/pages/home/Home.tsx` | Create | Page: meta, renders hook, composition | 5 |
| `apps/web/src/pages/Landing.tsx`, `src/pages/landingCopy.ts`, `src/pages/samples.ts` | Modify | remove the showcase section, its copy, `getShowcase` (spec §3.5) | 6 |
| `apps/web/src/app/App.tsx` (comment) | Modify | `DeferredLanding` comment: "5 modes + dither" → "dither sample" | 6 |
| `apps/web/src/app/router.ts` | Modify | `{kind:"home"}`, `/convert`, `redirectLegacyQuery` | 6 |
| `apps/web/src/main.tsx` | Modify | redirect → preload → analytics → render | 6 |
| `apps/web/src/app/Header.tsx`, `Footer.tsx`, `src/pages/NotFound.tsx` | Modify | Image tab / footer Image link / 404 link → `/convert` | 6 |
| `apps/web/index.html` | Modify | description / og / twitter description → `strings.home.description` (title text is already the home title) | 6 |
| `apps/web/src/build/seo.ts` | Modify | `SITEMAP_PATHS` adds `/convert` | 6 |
| `apps/web/lighthouserc.json` | Modify | both URLs, CLS ≤ 0.01 | 7 |
| `apps/web/test/pages/home/progress.test.ts` | Create | `heroProgress` | 1 |
| `apps/web/test/sources/ImageSource.test.ts` | Modify | `fromImage` | 1 |
| `apps/web/test/app/demoPick.test.ts` | Modify | `sessionStore` null on throw | 1 |
| `apps/web/test/components/button.test.tsx` | Create | `Button` uses `buttonClass` | 1 |
| `apps/web/test/pages/home/copy.test.ts` | Create | export list, h1 length, sentence case | 2 |
| `apps/web/test/pages/home/modes.test.ts` | Create | each tile's engine mode, 48 cols + look | 2 |
| `apps/web/test/pages/home/useHomeRenders.test.tsx` | Create | fake client: order, gating, cache, failure | 3 |
| `apps/web/test/pages/home/useHeroProgress.test.tsx` | Create | fallback writes `--p`; native → no observer | 4 |
| `apps/web/test/pages/home/Home.test.tsx` | Create | page structure, links, strip tiles, pause, off-screen, reduced motion | 5 |
| `apps/web/test/pages/landing.test.tsx` | Modify | drop showcase assertions | 6 |
| `apps/web/e2e/a11y.spec.ts` (`mountLanding`) | Modify | wait for "What it does" instead of the removed showcase heading | 6 |
| `apps/web/test/router.test.ts` | Modify | routes + `redirectLegacyQuery` | 6 |
| `apps/web/test/build/{meta,seo}.test.ts` | Modify | home title/description; sitemap | 6 |
| `apps/web/test/build/homeChunk.test.ts` | Create | static import boundary (§9.3) | 6 |
| `apps/web/test/App.test.tsx`, `test/mascot/placements.test.tsx`, `test/app/useShortcuts.test.ts` | Modify | converter at `/convert`; `/` = home; home route ignores shortcuts | 6 |
| `apps/web/e2e/home.spec.ts` | Create | 8 cases (§12.2) | 7 |
| `apps/web/e2e/{a11y,controls,errors,export,keyboard,mascot,privacy,render,shell,simple,text,visual}.spec.ts` | Modify | converter navigations → `/convert`; shell link test; axe on `/` | 7 |

Not modified: `scene.ts`, `useThumbnails.ts`, `useUrlSync`, `store.ts`, the worker, the engine,
`public/_headers`, `public/_redirects`, `DESIGN.md`.

---
## Task 1: Foundations — `heroProgress`, `fromImage`, `sessionStore`, `buttonClass`, `WIDE_QUERY`

**Spec:** §4 (CTA styling), §5.1, §5.3, §9.1. **Files:** Create `src/pages/home/progress.ts`,
`test/pages/home/progress.test.ts`, `test/components/button.test.tsx`; Modify
`src/sources/ImageSource.ts`, `src/app/demoPick.ts`, `src/app/controller.ts`,
`src/components/ui/Button.tsx`, `src/app/useMediaQuery.ts`, `src/workspaces/ImageWorkspace.tsx`,
`src/app/App.tsx`, `test/sources/ImageSource.test.ts`, `test/app/demoPick.test.ts`. All paths below
are relative to `apps/web/`.

- [ ] **Step 0: Record the bundle baseline** (for Task 8's report)

Run: `pnpm -C apps/web exec vite build --outDir /tmp/asciilab-dist-base 2>&1 | grep -E "\.js " > /tmp/asciilab-bundle-base.txt; cat /tmp/asciilab-bundle-base.txt`
Expected: lines like `/tmp/asciilab-dist-base/assets/index-XXXX.js  … │ gzip: NN.NN kB`.

- [ ] **Step 1: Write the failing test** — `test/pages/home/progress.test.ts`

```ts
import { expect, test } from "vitest";
import { heroProgress } from "../../../src/pages/home/progress.ts";

const INSET = 64;
const VIEW = 800;
const H = 1600; // span = 1600 - (800 - 64) = 864

test("0 when the track top reaches the inset, 1 when its bottom reaches the viewport bottom", () => {
  expect(heroProgress(INSET, H, VIEW, INSET)).toBe(0);
  expect(heroProgress(VIEW - H, H, VIEW, INSET)).toBe(1);
});

test("linear in between", () => {
  expect(heroProgress(INSET - 432, H, VIEW, INSET)).toBe(0.5);
});

test("clamps outside the range", () => {
  expect(heroProgress(300, H, VIEW, INSET)).toBe(0);
  expect(heroProgress(-5000, H, VIEW, INSET)).toBe(1);
});

test("a track no taller than the visible area is fully developed", () => {
  expect(heroProgress(100, VIEW - INSET, VIEW, INSET)).toBe(1);
  expect(heroProgress(100, 300, VIEW, INSET)).toBe(1);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/pages/home/progress.test.ts`
Expected: FAIL — `Failed to resolve import "../../../src/pages/home/progress.ts"`.

- [ ] **Step 3: Implement** — `src/pages/home/progress.ts`

```ts
/** 0 when the track top reaches `inset`, 1 when its bottom reaches the viewport bottom. */
export function heroProgress(top: number, height: number, viewport: number, inset: number): number {
  const span = height - (viewport - inset);
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (inset - top) / span));
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm -C apps/web exec vitest run test/pages/home/progress.test.ts` — Expected: 4 passed.

- [ ] **Step 5: `ImageSource.fromImage` — failing test** (append to `test/sources/ImageSource.test.ts`)

```ts
test("fromImage: draws the already-loaded element, no second load", async () => {
  const img = document.createElement("img");
  dom.loadImage = () => Promise.reject(new Error("must not load"));
  dom.createImageBitmap = async (input) => {
    expect(input).toBe(img);
    return fakeBitmap(4, 2);
  };
  dom.makeCanvas = fakeCanvas;
  const src = await ImageSource.fromImage(img, "demo");
  expect(src.info.name).toBe("demo");
  expect(src.current().width).toBe(4);
  expect(src.current().height).toBe(2);
  expect(src.current().data).toHaveLength(4 * 2 * 4);
});
```

Run: `pnpm -C apps/web exec vitest run test/sources/ImageSource.test.ts`
Expected: FAIL — `ImageSource.fromImage is not a function`.

- [ ] **Step 6: Implement** — in `src/sources/ImageSource.ts` replace the `fromUrl` method with:

```ts
  /** An already-decoded same-origin `<img>`: nothing is requested twice (home hero, spec §5.1). */
  static async fromImage(img: HTMLImageElement, name: string): Promise<ImageSource> {
    return fromBitmap(await dom.createImageBitmap(img), name);
  }

  static async fromUrl(url: string): Promise<ImageSource> {
    try {
      return await ImageSource.fromImage(await dom.loadImage(url), nameFromUrl(url));
    } catch (err) {
      // Load failure, CORS refusal, or a tainted canvas (SecurityError on getImageData).
      throw postDecodeError(err, () => new SourceError("url", strings.errors.url));
    }
  }
```

Run: `pnpm -C apps/web exec vitest run test/sources/ImageSource.test.ts`
Expected: all pass (the existing `fromUrl: load failure is a url SourceError…`,
`fromUrl: names the source…` and `fromUrl: allocation failure…` cases prove the refactor kept the
error mapping).

- [ ] **Step 7: `sessionStore` moves to `demoPick.ts` — failing test** (append to `test/app/demoPick.test.ts`; add `sessionStore` to its import from `../../src/app/demoPick.ts` and `vi` to the vitest import)

```ts
test("sessionStore returns null when storage access throws", () => {
  const denied = vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new DOMException("denied", "SecurityError");
  });
  expect(sessionStore()).toBeNull();
  denied.mockRestore();
  expect(sessionStore()).toBe(window.sessionStorage);
});
```

Run: `pnpm -C apps/web exec vitest run test/app/demoPick.test.ts`
Expected: FAIL — `does not provide an export named 'sessionStore'`.

- [ ] **Step 8: Implement** — append to `src/app/demoPick.ts`:

```ts
/** `sessionStorage`, or null where access throws (disabled storage): a fresh pose per load. */
export function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
```

In `src/app/controller.ts`: delete the private `function sessionStore(): Storage | null { … }`
(7 lines under `const LANDING_SEARCH = window.location.search;`) and change the import to
`import { type DemoPick, pickDemo, sessionStore } from "./demoPick.ts";`.

Run: `pnpm -C apps/web exec vitest run test/app/demoPick.test.ts test/app/controller.test.ts`
Expected: all pass.

- [ ] **Step 9: `buttonClass` — failing test** — `test/components/button.test.tsx`

```tsx
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { Button, buttonClass } from "../../src/components/ui/Button.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("Button renders exactly buttonClass(variant, size), so link CTAs look identical", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() =>
    root.render(
      <Button variant="primary" size="md" className="extra">
        Go
      </Button>,
    ),
  );
  expect(host.querySelector("button")?.className).toBe(`${buttonClass("primary", "md")} extra`);
  expect(buttonClass("primary", "md")).not.toBe(buttonClass("secondary", "md"));
  act(() => root.unmount());
});
```

Run: `pnpm -C apps/web exec vitest run test/components/button.test.tsx`
Expected: FAIL — `does not provide an export named 'buttonClass'`.

- [ ] **Step 10: Implement** — in `src/components/ui/Button.tsx`, insert after the `base` constant
(and its comment line):

```ts
/** `Button`'s classes, for links that must look identical to it (home CTAs). */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "sm"): string {
  const box = variant === "icon" ? SQUARE[size] : SIZE[size];
  return `${base} ${box} ${VARIANT[variant]}`;
}
```

and replace the body of `Button` with:

```tsx
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
```

Run: `pnpm -C apps/web exec vitest run test/components/button.test.tsx` — Expected: 1 passed.

- [ ] **Step 11: Move `WIDE_QUERY`** (no behaviour change; App must stop importing the converter module)

In `src/app/useMediaQuery.ts` append:

```ts
/** Inspector beside the stage, and the hero Glyph, from here up. */
export const WIDE_QUERY = "(min-width: 1024px)";
```

In `src/workspaces/ImageWorkspace.tsx`: delete the two lines
`/** Inspector beside the stage from here up; below it the controls live in a bottom sheet. */` and
`export const WIDE_QUERY = "(min-width: 1024px)";`, and change
`import { useMediaQuery } from "../app/useMediaQuery.ts";` to
`import { useMediaQuery, WIDE_QUERY } from "../app/useMediaQuery.ts";`.

In `src/app/App.tsx`: change `import { ImageWorkspace, WIDE_QUERY } from "../workspaces/ImageWorkspace.tsx";`
to `import { ImageWorkspace } from "../workspaces/ImageWorkspace.tsx";` and
`import { useMediaQuery } from "./useMediaQuery.ts";` to
`import { useMediaQuery, WIDE_QUERY } from "./useMediaQuery.ts";`.

Run: `grep -rn "WIDE_QUERY" apps/web/src apps/web/test`
Expected: the definition in `useMediaQuery.ts`, imports/uses in `ImageWorkspace.tsx` and `App.tsx` only.

- [ ] **Step 12: Green + commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`
Expected: all pass, no diagnostics.

```bash
git add apps/web/src/pages/home/progress.ts apps/web/src/sources/ImageSource.ts \
  apps/web/src/app/demoPick.ts apps/web/src/app/controller.ts apps/web/src/components/ui/Button.tsx \
  apps/web/src/app/useMediaQuery.ts apps/web/src/workspaces/ImageWorkspace.tsx apps/web/src/app/App.tsx \
  apps/web/test/pages/home/progress.test.ts apps/web/test/sources/ImageSource.test.ts \
  apps/web/test/app/demoPick.test.ts apps/web/test/components/button.test.tsx
git commit -m "feat(web): home foundations — heroProgress, fromImage, buttonClass, shared sessionStore/WIDE_QUERY"
```

---
## Task 2: Copy (`strings.home`) + mode table (`modes.ts`)

**Spec:** §5.1 Options, §6.1, §8. **Files:** Modify `src/strings.ts`,
`src/components/DownloadMenu.tsx`; Create `src/pages/home/modes.ts`,
`test/pages/home/copy.test.ts`, `test/pages/home/modes.test.ts`.

- [ ] **Step 1: Write the failing tests** — `test/pages/home/copy.test.ts`

```ts
import { expect, test } from "vitest";
import { FORMATS } from "../../../src/components/DownloadMenu.tsx";
import { strings } from "../../../src/strings.ts";

test("export chips are exactly the converter's copy actions plus its download formats", () => {
  const e = strings.export;
  expect(strings.home.exportFormats).toEqual([
    e.copyText,
    e.copyAnsi,
    e.copyHtml,
    ...FORMATS.map((f) => `.${f}`),
  ]);
});

test("the h1 stays within 12 words", () => {
  expect(strings.home.h1.split(/\s+/).length).toBeLessThanOrEqual(12);
});

const PROPER: ReadonlySet<string> = new Set([
  "ASCII",
  "ANSI",
  "HTML",
  "CLI",
  "READMEs",
  "Atkinson",
  "Floyd–Steinberg",
]);
const prose = (v: unknown): string[] => {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(prose);
  if (typeof v === "object" && v !== null) return Object.values(v).flatMap(prose);
  return []; // numbers, booleans, functions: no prose
};

test("every home string is sentence case (code snippet excepted)", () => {
  const copy = Object.entries(strings.home).filter(([k]) => k !== "librarySnippet");
  for (const s of prose(copy.map(([, v]) => v))) {
    if (/^\p{L}/u.test(s)) expect(s[0], s).toBe(s[0]?.toUpperCase());
    const words = s.split(/\s+/);
    for (const [i, w] of words.entries()) {
      const bare = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      const sentenceStart = i === 0 || /[.!?]$/.test(words[i - 1] ?? "");
      if (bare === "" || sentenceStart || PROPER.has(bare)) continue;
      expect(bare[0], `${w} in "${s}"`).toBe(bare[0]?.toLowerCase());
    }
  }
});
```

`test/pages/home/modes.test.ts`

```ts
import { DEFAULT_OPTIONS } from "@asciilab/engine";
import { expect, test } from "vitest";
import { colsOf, HOME_MODES, heroOptions, STRIP_COLS } from "../../../src/pages/home/modes.ts";

test("the five strip tiles render their own engine mode, in strip order, at 48 cols with the hero look", () => {
  expect(STRIP_COLS).toBe(48);
  expect(HOME_MODES.map((m) => m.id)).toEqual(["tone", "edge", "braille", "blocks", "glyph"]);
  for (const { id, options } of HOME_MODES) {
    expect(options.mode).toBe(id);
    expect(options).toMatchObject({
      cols: STRIP_COLS,
      cellAspect: 0.5,
      background: "transparent",
      invert: true,
      colorMode: "none",
    });
  }
});

test("tile styles come from the converter presets", () => {
  const by = Object.fromEntries(HOME_MODES.map((m) => [m.id, m.options]));
  expect(by.braille?.dither).toBe("atkinson");
  expect(by.blocks).toMatchObject({ dither: "floyd-steinberg", blockSet: "quadrant" });
  expect(by.tone?.dither).toBe("none");
});

test("the hero is the engine defaults plus cols and the look, nothing else (D11)", () => {
  expect(heroOptions(48)).toEqual({
    ...DEFAULT_OPTIONS,
    cols: 48,
    cellAspect: 0.5,
    background: "transparent",
    invert: true,
  });
});

test("colsOf counts code points in the first row", () => {
  expect(colsOf("ab \nc")).toBe(3);
  expect(colsOf("⣿⣿\n⣿")).toBe(2);
  expect(colsOf("")).toBe(0);
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm -C apps/web exec vitest run test/pages/home/copy.test.ts test/pages/home/modes.test.ts`
Expected: FAIL — `does not provide an export named 'FORMATS'` and
`Failed to resolve import "../../../src/pages/home/modes.ts"`.

- [ ] **Step 3: Export the download formats** — in `src/components/DownloadMenu.tsx` change
`type Format = …` to `export type Format = "txt" | "ansi" | "html" | "svg" | "png";` and
`const FORMATS: readonly Format[] = …` to
`export const FORMATS: readonly Format[] = ["txt", "ansi", "html", "svg", "png"];` (D15).

- [ ] **Step 4: Append the copy** — in `src/strings.ts`, replace the closing lines

```ts
    invert: "Invert",
  },
} as const;
```

with (the `home` block is spec §8 verbatim):

```ts
    invert: "Invert",
  },
  home: {
    title: "Image to ASCII art, in your browser — asciilab",
    description:
      "Turn images into ASCII, braille and block art in your browser. Five render modes, real dithering, nothing uploaded.",
    eyebrow: "Free and open source",
    h1: "Turn any image into ASCII art, right in your browser",
    sub: "Five render modes, real dithering, and exports for terminals, READMEs and the web. Nothing leaves your device.",
    cta: "Open the converter",
    ctaBanner: "Make a text banner",
    heroDescription: "The demo character, drawn in ASCII as you scroll.",
    modesEyebrow: "Render modes",
    modesTitle: "One image, five modes",
    modes: {
      tone: { name: "Tone", body: "Brightness becomes a ramp of characters, from dense to sparse." },
      edge: { name: "Edge", body: "Contours are traced into clean line art." },
      braille: { name: "Braille", body: "Each cell packs a 2×4 grid of dots, with Atkinson dithering." },
      blocks: { name: "Blocks", body: "Quadrant blocks and Floyd–Steinberg dithering keep the shading smooth." },
      glyph: { name: "Glyph", body: "Every cell gets the character whose shape fits it best." },
    },
    modesStrip: "The demo character in each render mode",
    pause: "Pause",
    play: "Play",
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
} as const;
```

(`pnpm biome check --write apps/web/src/strings.ts` re-wraps the long `modes` lines; content is unchanged.)

- [ ] **Step 5: Implement** — `src/pages/home/modes.ts`

```ts
import { DEFAULT_OPTIONS, type RenderOptions } from "@asciilab/engine";
import { PRESETS } from "../../state/presets.ts";

export type HomeMode = "tone" | "edge" | "braille" | "blocks" | "glyph";

/** Strip tile grid width at every viewport (tiles are strip-height); glyphs scale with the box (`cqi`). */
export const STRIP_COLS = 48;

/**
 * The hero look (spec §5.4): no plate; transparent cells blank; `invert` gives dark pixels
 * (hair, hoodie) dense glyphs. 0.5 = the 0.6 em advance over `leading-[1.2]`.
 */
const LOOK = { cellAspect: 0.5, background: "transparent", invert: true } as const;

export function heroOptions(cols: number): RenderOptions {
  return { ...DEFAULT_OPTIONS, ...PRESETS.classic, cols, ...LOOK };
}

const tile = (style: Partial<RenderOptions>): RenderOptions => ({
  ...DEFAULT_OPTIONS,
  ...style,
  cols: STRIP_COLS,
  ...LOOK,
});

/** Tiles in strip order. Styles are the converter's presets, so both pages show the same output. */
export const HOME_MODES: readonly { readonly id: HomeMode; readonly options: RenderOptions }[] = [
  { id: "tone", options: tile(PRESETS.classic) },
  { id: "edge", options: tile(PRESETS.sketch) },
  { id: "braille", options: tile(PRESETS.braille) },
  { id: "blocks", options: tile(PRESETS.blocks) },
  { id: "glyph", options: tile({ ...PRESETS.classic, mode: "glyph" }) },
];

/** Grid width of a `toText(…, { keepTrailing: true })` block: code points in its first row (D4). */
export function colsOf(text: string): number {
  return [...(text.split("\n", 1)[0] ?? "")].length;
}
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `pnpm -C apps/web exec vitest run test/pages/home/copy.test.ts test/pages/home/modes.test.ts`
Expected: 7 passed.

- [ ] **Step 7: Hero look check (scratch, never committed — D11)**

Run: `pnpm -C packages/engine build` (the script imports the built engine, like `gen-mascot.ts`), then
create `apps/web/scripts/hero-look.scratch.ts`:

```ts
import { readFileSync } from "node:fs";
import { DEFAULT_OPTIONS, type RenderOptions, render, toText } from "@asciilab/engine";
import { PNG } from "pngjs";

const COLS = 96;
const LOOK: RenderOptions = {
  ...DEFAULT_OPTIONS,
  cols: COLS,
  cellAspect: 0.5,
  background: "transparent",
  invert: true,
};

/** Distinct non-space glyphs in the face box: rows 25–50 %, cols 35–65 %. */
function face(text: string): number {
  const rows = text.split("\n");
  const band = rows.slice(Math.floor(rows.length * 0.25), Math.ceil(rows.length * 0.5));
  const seen = new Set<string>();
  for (const row of band) {
    for (const ch of [...row].slice(Math.floor(COLS * 0.35), Math.ceil(COLS * 0.65))) {
      if (ch !== " ") seen.add(ch);
    }
  }
  return seen.size;
}

for (const n of [1, 2, 3, 4]) {
  const png = PNG.sync.read(readFileSync(new URL(`../public/demo/${n}.png`, import.meta.url)));
  const frame = { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) };
  const spec = face(toText(render(frame, LOOK), { keepTrailing: true }));
  const nudged = face(toText(render(frame, { ...LOOK, contrast: 0.15 }), { keepTrailing: true }));
  console.log(`pose ${n}: spec ${spec}, contrast 0.15 ${nudged}`);
}
```

Run: `node apps/web/scripts/hero-look.scratch.ts && rm apps/web/scripts/hero-look.scratch.ts`
Expected: four `pose N: spec A, contrast 0.15 B` lines. Apply D11: unless ≥ 3 poses have `A < 4`
and `B ≥ 4`, change nothing (the expected outcome — the spec's render test already found the face
legible). If the rule fires, add `contrast: 0.15` after `...LOOK` in `heroOptions` only, update the
`modes.test.ts` hero expectation to include it, and paste the four lines into the commit body.

- [ ] **Step 8: Green + commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`
Expected: all pass. `git status --short` shows no `hero-look.scratch.ts`.

```bash
git add apps/web/src/strings.ts apps/web/src/components/DownloadMenu.tsx \
  apps/web/src/pages/home/modes.ts apps/web/test/pages/home/copy.test.ts \
  apps/web/test/pages/home/modes.test.ts
git commit -m "feat(web): home copy and render-mode table"
```

---
## Task 3: `useHomeRenders` — frame from the hero `<img>`, dedicated client, sequential queue, cache

**Spec:** §5.1, §5.6, §6.3, §9.2. **Files:** Create `src/pages/home/useHomeRenders.ts`,
`test/pages/home/useHomeRenders.test.tsx`.

- [ ] **Step 1: Write the failing test** — `test/pages/home/useHomeRenders.test.tsx` (part 1 of 2)

```tsx
import {
  type CellBuffer,
  createCellBuffer,
  type Frame,
  type RenderOptions,
} from "@asciilab/engine";
import { act, type JSX, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { heroOptions, STRIP_COLS } from "../../../src/pages/home/modes.ts";
import {
  type HomeClient,
  type HomeRenders,
  homeDeps,
  resetHomeRenders,
  useHomeRenders,
} from "../../../src/pages/home/useHomeRenders.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...homeDeps };
const FRAME: Frame = { width: 4, height: 2, data: new Uint8ClampedArray(32) };

/**
 * One row filled with a tag letter: `h` for the hero, else the mode's first letter. Tiles are told
 * apart by `STRIP_COLS`, so tests that inspect tags keep `wide: true` (hero at 96 cols).
 */
function cellsFor(o: RenderOptions): CellBuffer {
  const cells = createCellBuffer(o.cols, 1);
  const tag = o.cols === STRIP_COLS ? o.mode : "hero";
  cells.glyphs.fill(tag.codePointAt(0) ?? 32);
  return cells;
}

interface Call {
  readonly frame: Frame | null;
  readonly options: RenderOptions;
}
let calls: Call[] = [];
let clients = 0;
let disposed = 0;
function fakeClient(): HomeClient {
  clients++;
  return {
    render: async (frame, options) => {
      calls.push({ frame, options });
      return cellsFor(options);
    },
    dispose: () => {
      disposed++;
    },
  };
}
const order = (): string[] =>
  calls.map((c) => (c.options.cols === STRIP_COLS ? c.options.mode : "hero"));

let latest: HomeRenders | null = null;
function Probe(): JSX.Element {
  const img = useRef<HTMLImageElement>(null);
  latest = useHomeRenders(img);
  return <img ref={img} src={latest.src} alt="" />;
}

let host: HTMLDivElement;
let root: Root;
const mount = (): void => act(() => root.render(<Probe />));
/** A macrotask: every microtask of the render chain (instant `wait`) has run by then. */
const settle = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

beforeEach(() => {
  resetHomeRenders();
  calls = [];
  clients = 0;
  disposed = 0;
  latest = null;
  Object.assign(homeDeps, {
    client: fakeClient,
    pick: () => 3,
    frame: async () => FRAME,
    wide: () => true,
    wait: async () => undefined,
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(homeDeps, real);
});
```

`test/pages/home/useHomeRenders.test.tsx` (part 2 of 2 — append)

```tsx
test("the picked pose is the <img> src in the first render", () => {
  mount();
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/demo/3.png");
});

test("no engine work before the frame resolves; then hero and the five modes, in order", async () => {
  let release: (f: Frame) => void = () => undefined;
  homeDeps.frame = () =>
    new Promise<Frame>((resolve) => {
      release = resolve;
    });
  mount();
  await settle();
  expect(clients).toBe(0);
  await act(async () => release(FRAME));
  await settle();
  expect(clients).toBe(1);
  expect(order()).toEqual(["hero", "tone", "edge", "braille", "blocks", "glyph"]);
  expect(calls[0]?.options).toEqual(heroOptions(96));
  expect(calls[0]?.options).toMatchObject({ background: "transparent", invert: true });
  expect(calls.map((c) => c.frame)).toEqual([FRAME, null, null, null, null, null]);
  expect(latest?.hero).toBe("h".repeat(96));
  expect(latest?.modes.glyph).toBe("g".repeat(STRIP_COLS));
  expect(latest?.aspect).toBe(2);
});

test("below 768 px the hero renders at 48 columns; the tiles still follow", async () => {
  homeDeps.wide = () => false;
  mount();
  await settle();
  expect(calls[0]?.options).toEqual(heroOptions(48));
  expect(calls.slice(1).map((c) => c.options.mode)).toEqual(["tone", "edge", "braille", "blocks", "glyph"]);
});

test("unmount disposes the client; a remount with a full cache shows text at once, no client", async () => {
  mount();
  await settle();
  act(() => root.unmount());
  expect(disposed).toBe(1);
  root = createRoot(host);
  mount();
  expect(latest?.modes.edge).toBe("e".repeat(STRIP_COLS));
  expect(latest?.aspect).toBe(2);
  await settle();
  expect(clients).toBe(1);
});

test("unmounting mid-queue stops the queue", async () => {
  homeDeps.wait = () => new Promise<void>(() => undefined);
  mount();
  await settle();
  expect(order()).toEqual(["hero"]);
  act(() => root.unmount());
  root = createRoot(host);
  expect(disposed).toBe(1);
});

test("a failed decode or a missing Worker leaves the image alone", async () => {
  homeDeps.frame = () => Promise.reject(new Error("decode"));
  mount();
  await settle();
  expect(clients).toBe(0);
  expect(latest?.hero).toBeNull();
  act(() => root.unmount());
  root = createRoot(host);
  homeDeps.frame = async () => FRAME;
  homeDeps.client = () => {
    throw new Error("Worker blocked");
  };
  mount();
  await settle();
  expect(latest?.hero).toBeNull();
  expect(latest?.modes).toEqual({});
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/pages/home/useHomeRenders.test.tsx`
Expected: FAIL — `Failed to resolve import "../../../src/pages/home/useHomeRenders.ts"`.

- [ ] **Step 3: Implement** — `src/pages/home/useHomeRenders.ts`

```ts
import { type Frame, type RenderOptions, toText } from "@asciilab/engine";
import { type RefObject, useEffect, useState } from "react";
import type { RenderClient } from "../../app/controller.ts";
import { type DemoPick, pickDemo, sessionStore } from "../../app/demoPick.ts";
import { ImageSource } from "../../sources/ImageSource.ts";
import { EngineClient } from "../../worker/client.ts";
import { HOME_MODES, type HomeMode, heroOptions } from "./modes.ts";

/** The home page's own client: the converter's is latest-wins and belongs to `/convert` (D2). */
export type HomeClient = RenderClient & { dispose(): void };

export interface HomeRenders {
  /** `/demo/${pick}.png`, fixed for the mount. */
  readonly src: string;
  /** naturalWidth / naturalHeight once decoded. */
  readonly aspect: number | null;
  readonly hero: string | null;
  readonly modes: Readonly<Partial<Record<HomeMode, string>>>;
}

type Key = HomeMode | "hero";
const DELAY_MS = 150;

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Seams replaced in tests (happy-dom has no worker or image decode). */
export const homeDeps: {
  client(): HomeClient;
  pick(): DemoPick;
  frame(img: HTMLImageElement): Promise<Frame>;
  wide(): boolean;
  wait(ms: number): Promise<void>;
} = {
  client: () => new EngineClient(),
  pick: () => pickDemo(window.location.search, sessionStore(), Math.random),
  frame: async (img) => {
    await img.decode();
    await nextFrame(); // the image has painted before any engine work (§5.6)
    const source = await ImageSource.fromImage(img, "demo");
    const frame = source.current();
    source.dispose(); // revokes the unused thumbnail URL; the frame stays valid
    return frame;
  },
  wide: () => window.matchMedia("(min-width: 768px)").matches,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** `toText` per key for this page load: survives navigating away and back (§6.3, D5). */
const cache = new Map<Key, string>();
let cacheSrc: string | null = null;
let cacheAspect: number | null = null;

/** Test-only: forget every cached render. */
export function resetHomeRenders(): void {
  cache.clear();
  cacheSrc = null;
  cacheAspect = null;
}

function snapshot(): Pick<HomeRenders, "hero" | "modes"> {
  const modes: Partial<Record<HomeMode, string>> = {};
  for (const { id } of HOME_MODES) {
    const text = cache.get(id);
    if (text !== undefined) modes[id] = text;
  }
  return { hero: cache.get("hero") ?? null, modes };
}

const optionsFor = (key: Key, heroCols: number): RenderOptions | undefined =>
  key === "hero" ? heroOptions(heroCols) : HOME_MODES.find((m) => m.id === key)?.options;

/** Hero first (it sends the frame), then the strip tiles in order (§6.3). */
const ORDER: readonly Key[] = ["hero", ...HOME_MODES.map((m) => m.id)];

/** `img` is the hero `<img>`; engine work starts only after `homeDeps.frame` resolves (§5.6). */
export function useHomeRenders(img: RefObject<HTMLImageElement | null>): HomeRenders {
  const [src] = useState(() => {
    const next = `/demo/${homeDeps.pick()}.png`;
    if (next !== cacheSrc) resetHomeRenders();
    cacheSrc = next;
    return next;
  });
  const [aspect, setAspect] = useState(cacheAspect);
  const [texts, setTexts] = useState(snapshot);

  useEffect(() => {
    const el = img.current;
    const next = (): Key | undefined => ORDER.find((k) => !cache.has(k));
    if (el === null || next() === undefined) return;
    let live = true;
    let client: HomeClient | null = null;
    const run = async (): Promise<void> => {
      const frame = await homeDeps.frame(el);
      if (!live) return;
      cacheAspect = frame.width / frame.height;
      setAspect(cacheAspect);
      const c = homeDeps.client(); // throws where Worker is missing or blocked
      client = c;
      const heroCols = homeDeps.wide() ? 96 : 48; // read once; resizes rescale glyphs only
      let sent = false;
      while (live) {
        if (sent) await homeDeps.wait(DELAY_MS);
        const key = live ? next() : undefined;
        const options = key === undefined ? undefined : optionsFor(key, heroCols);
        if (key === undefined || options === undefined) return;
        const cells = await c.render(sent ? null : frame, options); // the worker keeps the frame
        sent = true;
        if (cells === null || !live) return;
        cache.set(key, toText(cells, { keepTrailing: true }));
        setTexts(snapshot());
      }
    };
    // Decorative output (§5.6): on any failure the image stays and every tile keeps its dimmed image.
    run().catch(() => undefined);
    return () => {
      live = false;
      client?.dispose();
    };
  }, [img]);

  return { src, aspect, ...texts };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm -C apps/web exec vitest run test/pages/home/useHomeRenders.test.tsx`
Expected: 6 passed.

- [ ] **Step 5: Green + commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`
Expected: all pass.

```bash
git add apps/web/src/pages/home/useHomeRenders.ts apps/web/test/pages/home/useHomeRenders.test.tsx
git commit -m "feat(web): home render queue on a dedicated engine client"
```

---
## Task 4: Hero — art-box CSS, scroll-scrubbed wipe, `useHeroProgress`, `HomeHero`

**Spec:** §4.1, §5.2–§5.5, §7, §10. **Files:** Create `src/cssVars.d.ts`,
`src/pages/home/useHeroProgress.ts`, `src/pages/home/HomeHero.tsx`,
`test/pages/home/useHeroProgress.test.tsx`; Modify `src/index.css`.

- [ ] **Step 1: Type the custom properties** — `src/cssVars.d.ts` (D16)

```ts
import "react";

declare module "react" {
  interface CSSProperties {
    /** Art box aspect ratio (natural width / height). */
    "--ar"?: number;
    /** Grid columns of the `<pre>` inside an art box; sizes its glyphs. */
    "--cols"?: number;
  }
}
```

- [ ] **Step 2: Add the CSS** — append to `src/index.css` (part 1 of 2)

```css
/* Home (src/pages/home): unplated ASCII art boxes and the scroll-developed hero (spec §5, §6.2). */
@property --p {
  syntax: "<number>";
  inherits: true;
  initial-value: 1;
}
@keyframes hero-develop {
  from {
    --p: 0;
  }
  to {
    --p: 1;
  }
}
@layer components {
  /* A size container, so the art box letterboxes any aspect inside it (D9). */
  .art-frame {
    container-type: size;
    display: grid;
    place-items: center;
  }
  .art-box {
    position: relative;
    width: min(100cqw, 100cqh * var(--ar, 1));
    aspect-ratio: var(--ar, 1);
    container-type: inline-size;
  }
  .art-box > img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  /* --text ink on the page background in both themes: the body-text AA pair (§5.4). */
  .art-box > pre {
    position: absolute;
    inset: 0;
    margin: 0;
    overflow: hidden;
    font-family: var(--font-mono);
    font-variant-ligatures: none;
    font-size: calc(100cqi / (var(--cols, 64) * 0.6));
    line-height: 1.2;
    letter-spacing: 0;
    white-space: pre;
    color: var(--text);
    user-select: none;
    animation: fade-in 220ms var(--ease-out);
  }
  .hero-track {
    position: relative;
    height: 200svh;
  }
  .hero-sticky {
    position: sticky;
    top: 4rem;
    height: calc(100svh - 4rem);
    display: grid;
    place-items: center;
  }
  .hero-frame {
    width: min(100%, 880px, calc(100svh - 6rem));
    aspect-ratio: 1;
  }
  /* 0 until the timeline (or the fallback) drives it (D8); complementary clips, never overlapping. */
  .hero-art {
    --p: 0;
  }
  .hero-art[data-art] > img {
    clip-path: inset(0 0 0 calc(var(--p) * 100%));
  }
  .hero-art > pre {
    clip-path: inset(0 calc((1 - var(--p)) * 100%) 0 0);
  }
}
```

`src/index.css` (part 2 of 2 — append)

```css
/* Native scroll timeline: --p follows the track, 0 at top = header bottom, 1 at bottom = viewport bottom. */
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .hero-track {
      view-timeline: --hero block;
      view-timeline-inset: 4rem 0; /* start end (D7) */
    }
    .hero-art {
      animation: hero-develop linear both;
      animation-timeline: --hero;
      animation-range: contain 0% contain 100%;
    }
  }
}
/* No track, no scrub: the ASCII is fully developed as soon as it arrives (§5.5). */
@media (prefers-reduced-motion: reduce) {
  .hero-track {
    height: auto;
  }
  .hero-sticky {
    position: static;
    height: auto;
    padding-block: 2rem;
  }
  .hero-art {
    --p: 1;
  }
}
```

- [ ] **Step 3: Write the failing test** — `test/pages/home/useHeroProgress.test.tsx`

```tsx
import { act, type JSX, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useHeroProgress } from "../../../src/pages/home/useHeroProgress.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let onIntersect: IntersectionObserverCallback | null = null;
let observed = 0;
class FakeObserver {
  constructor(cb: IntersectionObserverCallback) {
    onIntersect = cb;
  }
  observe(): void {
    observed++;
  }
  disconnect(): void {}
}
let frames: FrameRequestCallback[] = [];

function Probe(props: { reduced: boolean }): JSX.Element {
  const track = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  useHeroProgress(track, art, props.reduced);
  return (
    <div ref={track} data-track="">
      <div ref={art} data-art="" />
    </div>
  );
}

let host: HTMLDivElement;
let root: Root;
const mount = (reduced: boolean): void => act(() => root.render(<Probe reduced={reduced} />));
const stubNative = (native: boolean): void => {
  vi.stubGlobal("CSS", { supports: () => native });
};

beforeEach(() => {
  onIntersect = null;
  observed = 0;
  frames = [];
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("innerHeight", 800);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

test("fallback: while the track intersects, each frame writes --p from its rect", () => {
  stubNative(false);
  mount(false);
  const track = host.querySelector<HTMLElement>("[data-track]");
  if (track === null) throw new Error("no track");
  // inset 64, viewport 800, height 1600 → span 864; top 64 - 432 is the midpoint.
  track.getBoundingClientRect = () => ({ top: -368, height: 1600 }) as DOMRect;
  onIntersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  frames.shift()?.(0);
  expect(host.querySelector<HTMLElement>("[data-art]")?.style.getPropertyValue("--p")).toBe("0.5");
});

test("native scroll timelines and reduced motion start no observer", () => {
  stubNative(true);
  mount(false);
  expect(observed).toBe(0);
  stubNative(false);
  mount(true);
  expect(observed).toBe(0);
});
```

- [ ] **Step 4: Run it to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/pages/home/useHeroProgress.test.tsx`
Expected: FAIL — `Failed to resolve import "../../../src/pages/home/useHeroProgress.ts"`.

- [ ] **Step 5: Implement** — `src/pages/home/useHeroProgress.ts`

```ts
import { type RefObject, useEffect } from "react";
import { heroProgress } from "./progress.ts";

/** Header height: the sticky offset and the timeline's start inset (§5.3). */
const INSET_PX = 64;

export const nativeTimeline = (): boolean =>
  typeof CSS !== "undefined" && CSS.supports("animation-timeline: view()");

/**
 * Fallback for engines without scroll timelines: while the track intersects, one rAF loop writes
 * `--p` on `target` when it changes. No scroll listener, no React state per frame.
 */
export function useHeroProgress(
  track: RefObject<HTMLElement | null>,
  target: RefObject<HTMLElement | null>,
  reduced: boolean,
): void {
  useEffect(() => {
    const t = track.current;
    const el = target.current;
    if (reduced || t === null || el === null || nativeTimeline()) return;
    let raf = 0;
    let last = Number.NaN;
    const tick = (): void => {
      const r = t.getBoundingClientRect();
      const p = heroProgress(r.top, r.height, window.innerHeight, INSET_PX);
      if (p !== last) el.style.setProperty("--p", String(p));
      last = p;
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      cancelAnimationFrame(raf);
      if (entries.some((e) => e.isIntersecting)) raf = requestAnimationFrame(tick);
    });
    io.observe(t);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [track, target, reduced]);
}
```

Run: `pnpm -C apps/web exec vitest run test/pages/home/useHeroProgress.test.tsx` — Expected: 2 passed.

- [ ] **Step 6: Implement** — `src/pages/home/HomeHero.tsx`

```tsx
import { type JSX, type RefObject, useRef } from "react";
import { Link } from "../../app/Link.tsx";
import { useMediaQuery, WIDE_QUERY } from "../../app/useMediaQuery.ts";
import { buttonClass } from "../../components/ui/Button.tsx";
import { Mascot } from "../../mascot/Mascot.tsx";
import { strings } from "../../strings.ts";
import { colsOf } from "./modes.ts";
import { useHeroProgress } from "./useHeroProgress.ts";
import type { HomeRenders } from "./useHomeRenders.ts";

/** DESIGN.md allows two uppercase eyebrows per landing: this hero and the modes section (D21). */
export const eyebrowClass = "text-caption font-medium uppercase tracking-[0.14em] text-text-2";

export function HomeHero(props: {
  renders: HomeRenders;
  imgRef: RefObject<HTMLImageElement | null>;
  reduced: boolean;
}): JSX.Element {
  const h = strings.home;
  const { src, aspect, hero } = props.renders;
  const wide = useMediaQuery(WIDE_QUERY);
  const track = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  useHeroProgress(track, art, props.reduced);
  return (
    <section aria-labelledby="home-h1" className="mx-auto max-w-[1200px] px-4 md:px-6">
      <div className="flex items-end justify-start gap-10 pt-10 md:pt-12">
        <div className="min-w-0">
          <p className={eyebrowClass}>{h.eyebrow}</p>
          <h1 id="home-h1" className="mt-3 text-h1 text-balance md:text-display">
            {h.h1}
          </h1>
          <p className="mt-4 max-w-[52ch] text-body-lg text-pretty text-text-2">{h.sub}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/convert" className={buttonClass("primary", "md")}>
              {h.cta}
            </Link>
            <Link href="/text" className={buttonClass("secondary", "md")}>
              {h.ctaBanner}
            </Link>
          </div>
        </div>
        {/* Mounted only at lg+: a CSS-hidden instance would still claim the one animation lock. */}
        {wide ? <Mascot mood="idle" size={64} className="-mt-10 shrink-0 text-[3.5px]" /> : null}
      </div>
      <div ref={track} className="hero-track">
        <div className="hero-sticky">
          <div className="art-frame hero-frame">
            <div
              ref={art}
              role="img"
              aria-label={h.heroDescription}
              data-art={hero === null ? undefined : ""}
              className="art-box hero-art"
              style={{ "--ar": aspect ?? 1, "--cols": hero === null ? 96 : colsOf(hero) }}
            >
              {/* The LCP element; the square frame reserves its box from first paint (§5.2). */}
              <img ref={props.imgRef} src={src} alt="" decoding="async" fetchPriority="high" />
              {hero === null ? null : <pre aria-hidden="true">{hero}</pre>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
```

- [ ] **Step 7: Green + commit** (the page that mounts `HomeHero` and its test come in Task 5)

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`
Expected: all pass.

```bash
git add apps/web/src/cssVars.d.ts apps/web/src/index.css apps/web/src/pages/home/useHeroProgress.ts \
  apps/web/src/pages/home/HomeHero.tsx apps/web/test/pages/home/useHeroProgress.test.tsx
git commit -m "feat(web): home hero — scroll-developed ASCII over the demo image"
```

---
## Task 5: Five-modes marquee strip, closing sections, `Home` page

**Spec:** §4 (sections 2–6), §6.2, §6.4, §6.5, §7, §10. **Files:** Create
`src/pages/home/HomeSections.tsx`, `src/pages/home/HomeModes.tsx`, `src/pages/home/Home.tsx`,
`test/pages/home/Home.test.tsx`; Modify `src/index.css`. (Tests come in Step 5: `Home.test.tsx`
needs all three modules.) The marquee is CSS only; hover / focus-within pausing and the transform
itself are not observable in happy-dom and are covered by `e2e/home.spec.ts` case 3 (Task 7).

- [ ] **Step 1: Implement** — `src/pages/home/HomeSections.tsx`

```tsx
import type { JSX } from "react";
import { Link } from "../../app/Link.tsx";
import { buttonClass } from "../../components/ui/Button.tsx";
import { Chip } from "../../components/ui/Chip.tsx";
import { strings } from "../../strings.ts";
import { landing } from "../landingCopy.ts";

const SECTION = "mx-auto max-w-[1200px] px-4 pt-24 md:px-6 md:pt-32";
/** Wraps instead of scrolling: a scroll region would need a tab stop (D17). */
const CODE =
  "mt-2 whitespace-pre-wrap rounded-14 p-4 font-mono text-[13px] leading-relaxed ring-1 ring-line [overflow-wrap:anywhere]";

/** Private by design, export anywhere, CLI and library, final CTA: static markup (§4.3–4.6). */
export function HomeSections(): JSX.Element {
  const h = strings.home;
  return (
    <>
      <section aria-labelledby="home-privacy" className={SECTION}>
        <div className="max-w-[60ch]">
          <h2 id="home-privacy" className="text-h2 text-balance">
            {h.privacyTitle}
          </h2>
          <p className="mt-4 text-body-lg text-pretty text-text-2">{landing.privacyPromise}</p>
          <p className="mt-4">
            <Link
              href="/privacy"
              className="prose-link inline-flex items-center text-label pointer-coarse:min-h-11"
            >
              {landing.privacyLink}
            </Link>
          </p>
        </div>
      </section>
      <section aria-labelledby="home-export" className={SECTION}>
        <h2 id="home-export" className="text-h2 text-balance">
          {h.exportTitle}
        </h2>
        <p className="mt-4 max-w-[60ch] text-body-lg text-pretty text-text-2">{h.exportBody}</p>
        <ul aria-label={h.exportFormatsLabel} className="mt-6 flex flex-wrap gap-2">
          {h.exportFormats.map((f) => (
            <li key={f}>
              <Chip>{f}</Chip>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="home-dev" className={SECTION}>
        <h2 id="home-dev" className="text-h2 text-balance">
          {h.devTitle}
        </h2>
        <p className="mt-4 max-w-[60ch] text-body-lg text-pretty text-text-2">{landing.devBody}</p>
        <div className="mt-8 grid gap-6 md:grid-cols-[2fr_3fr]">
          <div className="min-w-0">
            <p className="text-label text-text-2">{h.cliLabel}</p>
            <pre className={CODE}>
              <code>{landing.commands[0].cmd}</code>
            </pre>
          </div>
          <div className="min-w-0">
            <p className="text-label text-text-2">{h.libraryLabel}</p>
            <pre className={CODE}>
              <code>{h.librarySnippet}</code>
            </pre>
          </div>
        </div>
      </section>
      <section
        aria-labelledby="home-cta"
        className="mx-auto max-w-[1200px] px-4 py-24 text-center md:px-6 md:py-32"
      >
        <h2 id="home-cta" className="text-h2 text-balance">
          {h.ctaTitle}
        </h2>
        <div className="mt-8">
          <Link href="/convert" className={buttonClass("primary", "md")}>
            {h.cta}
          </Link>
        </div>
      </section>
    </>
  );
}
```

- [ ] **Step 2: Add the strip CSS** — append to `src/index.css` (after the Task 4 blocks)

```css
/* Home modes strip (spec §6.2, §6.4, §6.5): a CSS-only marquee of strip-height tiles. */
@keyframes home-marquee {
  to {
    transform: translateX(-50%);
  }
}
@layer components {
  .home-strip {
    overflow: hidden;
    padding: 2px 1rem 4px;
    -webkit-mask-image: linear-gradient(
      to right,
      transparent,
      #000 1.5rem,
      #000 calc(100% - 1.5rem),
      transparent
    );
    mask-image: linear-gradient(to right, transparent, #000 1.5rem, #000 calc(100% - 1.5rem), transparent);
  }
  .home-strip:focus-visible {
    outline-offset: -2px;
    border-radius: 14px;
  }
  .home-strip-track {
    display: flex;
    width: max-content;
    /* 16 s × 5 tiles (D25). */
    animation: home-marquee 80s linear infinite;
    will-change: transform;
  }
  /* Per-tile spacing, not `gap`: −50 % is then exactly one copy of the five tiles (D25). */
  .home-strip-track > li {
    padding-inline-end: 1.5rem;
  }
  .home-strip:hover .home-strip-track,
  .home-strip:focus-within .home-strip-track,
  .home-strip[data-paused] .home-strip-track,
  .home-strip:not([data-visible]) .home-strip-track {
    animation-play-state: paused;
  }
  /* Fixed tile box: height is a constant, width follows the demo's aspect; the render never resizes it. */
  .home-tile-frame {
    --tile-h: 220px;
    height: var(--tile-h);
    width: calc(var(--tile-h) * var(--ar, 1));
  }
  @media (width >= 48rem) {
    .home-strip {
      padding-inline: 1.5rem;
    }
    .home-tile-frame {
      --tile-h: 280px;
    }
  }
}
/* Static, scrollable, one copy (§6.5). Unlayered, so it beats the layered rules above. */
@media (prefers-reduced-motion: reduce) {
  .home-strip {
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
  }
  .home-strip-track {
    animation: none;
  }
  .home-strip-track > li {
    scroll-snap-align: start;
  }
  .home-strip-track > [data-dup] {
    display: none;
  }
}
```

- [ ] **Step 3: Implement** — `src/pages/home/HomeModes.tsx` (part 1 of 2)

```tsx
import { Pause, Play } from "@phosphor-icons/react";
import { type JSX, type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button.tsx";
import { strings } from "../../strings.ts";
import { eyebrowClass } from "./HomeHero.tsx";
import { colsOf, HOME_MODES, type HomeMode, STRIP_COLS } from "./modes.ts";
import type { HomeRenders } from "./useHomeRenders.ts";

/** True while `el` intersects the viewport; false until the first entry, so the strip starts paused. */
function useInView(el: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (node === null) return;
    const io = new IntersectionObserver((entries) => {
      const last = entries.at(-1);
      if (last !== undefined) setInView(last.isIntersecting);
    });
    io.observe(node);
    return () => io.disconnect();
  }, [el]);
  return inView;
}

/** One strip tile: dimmed demo image until its render lands, then the ASCII; caption below (§6.2). */
function Tile(props: { id: HomeMode; renders: HomeRenders; dup: boolean }): JSX.Element {
  const copy = strings.home.modes[props.id];
  const text = props.renders.modes[props.id];
  return (
    <li
      data-mode={props.id}
      data-dup={props.dup ? "" : undefined}
      aria-hidden={props.dup ? true : undefined}
      className="shrink-0"
    >
      <figure>
        <div className="art-frame home-tile-frame" style={{ "--ar": props.renders.aspect ?? 1 }}>
          <div
            className="art-box"
            style={{ "--cols": text === undefined ? STRIP_COLS : colsOf(text) }}
          >
            {text === undefined ? (
              <img src={props.renders.src} alt="" decoding="async" className="opacity-40" />
            ) : (
              <pre aria-hidden="true">{text}</pre>
            )}
          </div>
        </div>
        <figcaption className="mt-3 flex w-0 min-w-full flex-col gap-0.5">
          <span className="text-label text-text">{copy.name}</span>
          <span className="text-caption text-pretty text-text-2">{copy.body}</span>
        </figcaption>
      </figure>
    </li>
  );
}
```
`src/pages/home/HomeModes.tsx` (part 2 of 2 — append)

```tsx
/** Five modes as a slow, pausable film strip (spec §6). */
export function HomeModes(props: { renders: HomeRenders; reduced: boolean }): JSX.Element {
  const h = strings.home;
  const strip = useRef<HTMLElement>(null);
  const visible = useInView(strip);
  const [paused, setPaused] = useState(false);
  // Under motion the five tiles render twice for a seamless −50 % loop; reduced motion: one copy (D26).
  const copies = props.reduced ? [false] : [false, true];
  return (
    <section aria-labelledby="home-modes" className="pt-24 md:pt-32">
      <div className="mx-auto flex max-w-[1200px] items-end justify-between gap-6 px-4 md:px-6">
        <div className="min-w-0">
          <p className={eyebrowClass}>{h.modesEyebrow}</p>
          <h2 id="home-modes" className="mt-3 text-h2 text-balance">
            {h.modesTitle}
          </h2>
        </div>
        {/* WCAG 2.2.2: the page's only auto-moving content gets a pause control (D24: no aria-pressed). */}
        {props.reduced ? null : (
          <Button size="md" className="shrink-0" onClick={() => setPaused((p) => !p)}>
            {paused ? (
              <Play size={16} weight="bold" aria-hidden="true" />
            ) : (
              <Pause size={16} weight="bold" aria-hidden="true" />
            )}
            {paused ? h.play : h.pause}
          </Button>
        )}
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: focus pauses the strip; under reduced motion it is the keyboard scroller (D27) */}
      <section
        ref={strip}
        aria-label={h.modesStrip}
        tabIndex={0}
        data-strip=""
        data-visible={visible ? "" : undefined}
        data-paused={paused ? "" : undefined}
        className="home-strip mt-10"
      >
        <ul className="home-strip-track">
          {copies.flatMap((dup) =>
            HOME_MODES.map((m) => (
              <Tile key={dup ? `${m.id}-dup` : m.id} id={m.id} renders={props.renders} dup={dup} />
            )),
          )}
        </ul>
      </section>
    </section>
  );
}
```

The viewport is a named `<section>` (implicit `role="region"`, spec §6.2/§10), so Biome's
`useSemanticElements` has nothing to flag; only the tab stop needs the ignore, as on the old rail.

- [ ] **Step 4: Implement** — `src/pages/home/Home.tsx`

```tsx
import { type JSX, useRef } from "react";
import { usePageMeta } from "../../app/pageMeta.ts";
import { useMediaQuery } from "../../app/useMediaQuery.ts";
import { REDUCED_MOTION } from "../../mascot/Mascot.tsx";
import { strings } from "../../strings.ts";
import { HomeHero } from "./HomeHero.tsx";
import { HomeModes } from "./HomeModes.tsx";
import { HomeSections } from "./HomeSections.tsx";
import { useHomeRenders } from "./useHomeRenders.ts";

/** `/`: hero that develops into ASCII, five-modes strip, privacy, export, developers, CTA (spec §4). */
export function Home(): JSX.Element {
  usePageMeta(strings.home.title);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const img = useRef<HTMLImageElement>(null);
  const renders = useHomeRenders(img);
  return (
    <>
      <HomeHero renders={renders} imgRef={img} reduced={reduced} />
      <HomeModes renders={renders} reduced={reduced} />
      <HomeSections />
    </>
  );
}
```
- [ ] **Step 5: Write the page test** — `test/pages/home/Home.test.tsx` (part 1 of 2)

```tsx
import { type CellBuffer, createCellBuffer, type Frame, type RenderOptions } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Home } from "../../../src/pages/home/Home.tsx";
import { HOME_MODES, STRIP_COLS } from "../../../src/pages/home/modes.ts";
import {
  type HomeClient,
  homeDeps,
  resetHomeRenders,
} from "../../../src/pages/home/useHomeRenders.ts";
import { strings } from "../../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const h = strings.home;
const real = { ...homeDeps };
const FRAME: Frame = { width: 4, height: 4, data: new Uint8ClampedArray(64) };
const MODES = HOME_MODES.map((m) => m.id);
let renders = 0;
let release: () => void = () => undefined;

/** Hero (96 cols, `wide: true`) → `h…`; tiles (48) → the mode's first letter. */
function cellsFor(o: RenderOptions): CellBuffer {
  const cells = createCellBuffer(o.cols, 1);
  cells.glyphs.fill((o.cols === STRIP_COLS ? o.mode : "hero").codePointAt(0) ?? 32);
  return cells;
}
const fakeClient = (): HomeClient => ({
  render: async (_frame, options) => {
    renders++;
    return cellsFor(options);
  },
  dispose: () => undefined,
});

const observers: FakeObserver[] = [];
class FakeObserver {
  readonly targets: Element[] = [];
  readonly cb: IntersectionObserverCallback;
  constructor(cb: IntersectionObserverCallback) {
    this.cb = cb;
    observers.push(this);
  }
  observe(el: Element): void {
    this.targets.push(el);
  }
  disconnect(): void {}
}
/** Report `el` entering (or leaving) the viewport to whichever observer watches it. */
const intersect = (el: Element, isIntersecting: boolean): void => {
  const entry = { isIntersecting, target: el } as unknown as IntersectionObserverEntry;
  act(() => observers.find((o) => o.targets.includes(el))?.cb([entry], {} as IntersectionObserver));
};

function stubMedia(opts: { wide: boolean; reduced: boolean }): void {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: (opts.wide && q.includes("min-width")) || (opts.reduced && q.includes("reduce")),
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

let host: HTMLDivElement;
let root: Root;
const q = (sel: string): HTMLElement | null => host.querySelector<HTMLElement>(sel);
const all = (sel: string): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(sel)];
const tiles = (): HTMLElement[] => all("[data-strip] li");
const pauseButton = (): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === h.pause || b.textContent === h.play);
const mount = (): void => act(() => root.render(<Home />));
const settle = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const decode = async (): Promise<void> => {
  await act(async () => release());
  await settle();
};

beforeEach(() => {
  resetHomeRenders();
  renders = 0;
  observers.length = 0;
  Object.assign(homeDeps, {
    client: fakeClient,
    pick: () => 2,
    frame: () =>
      new Promise<Frame>((resolve) => {
        release = () => resolve(FRAME);
      }),
    wide: () => true,
    wait: async () => undefined,
  });
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  stubMedia({ wide: false, reduced: false });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  Object.assign(homeDeps, real);
});
```
`test/pages/home/Home.test.tsx` (part 2 of 2 — append)

```tsx
test("first render: picked pose, headings, CTA targets, ten tiles (five + hidden copy), captions, title", () => {
  mount();
  expect(q(".hero-art img")?.getAttribute("src")).toBe("/demo/2.png");
  expect(host.querySelectorAll("h1")).toHaveLength(1);
  expect(q("h1")?.textContent).toBe(h.h1);
  expect(all("h2").map((e) => e.textContent)).toEqual([
    h.modesTitle,
    h.privacyTitle,
    h.exportTitle,
    h.devTitle,
    h.ctaTitle,
  ]);
  expect(tiles().map((e) => e.dataset.mode)).toEqual([...MODES, ...MODES]);
  expect(tiles().map((e) => e.getAttribute("aria-hidden"))).toEqual([
    ...MODES.map(() => null),
    ...MODES.map(() => "true"),
  ]);
  for (const [i, id] of MODES.entries()) {
    const caption = tiles()[i]?.querySelector("figcaption");
    expect([...(caption?.children ?? [])].map((e) => e.textContent)).toEqual([
      h.modes[id].name,
      h.modes[id].body,
    ]);
  }
  expect(q("[data-strip]")?.getAttribute("aria-label")).toBe(h.modesStrip);
  const hrefs = (label: string): (string | null)[] =>
    all("a")
      .filter((a) => a.textContent === label)
      .map((a) => a.getAttribute("href"));
  expect(hrefs(h.cta)).toEqual(["/convert", "/convert"]);
  expect(hrefs(h.ctaBanner)).toEqual(["/text"]);
  expect(host.querySelectorAll(`[aria-label="${h.exportFormatsLabel}"] li`)).toHaveLength(8);
  expect(q("pre[data-mascot]")).toBeNull();
  expect(document.title).toBe(h.title);
});

test("no engine work until the image decodes; then the hero and every tile fill in", async () => {
  mount();
  await settle();
  expect(renders).toBe(0);
  expect(q(".hero-art")?.hasAttribute("data-art")).toBe(false);
  expect(tiles().map((t) => t.querySelector("img")?.getAttribute("src"))).toEqual(
    tiles().map(() => "/demo/2.png"),
  );
  await decode();
  expect(renders).toBe(6);
  expect(q(".hero-art pre")?.textContent).toBe("h".repeat(96));
  expect(q(".hero-art")?.hasAttribute("data-art")).toBe(true);
  expect(tiles().map((t) => t.querySelector("pre")?.textContent)).toEqual(
    [...MODES, ...MODES].map((id) => id[0]?.repeat(STRIP_COLS)),
  );
  expect(all("[data-strip] img")).toHaveLength(0);
});

test("Pause stops the strip and becomes Play; Play resumes it", () => {
  mount();
  const strip = q("[data-strip]");
  expect(strip?.hasAttribute("data-paused")).toBe(false);
  act(() => pauseButton()?.click());
  expect(strip?.hasAttribute("data-paused")).toBe(true);
  expect(pauseButton()?.textContent).toBe(h.play);
  act(() => pauseButton()?.click());
  expect(strip?.hasAttribute("data-paused")).toBe(false);
  expect(pauseButton()?.textContent).toBe(h.pause);
});

test("the strip runs only while it is on screen", () => {
  mount();
  const strip = q("[data-strip]");
  if (strip === null) throw new Error("no strip");
  expect(strip.hasAttribute("data-visible")).toBe(false);
  intersect(strip, true);
  expect(strip.hasAttribute("data-visible")).toBe(true);
  intersect(strip, false);
  expect(strip.hasAttribute("data-visible")).toBe(false);
});

test("reduced motion: five tiles, no hidden copy, no Pause button, all renders still run", async () => {
  stubMedia({ wide: false, reduced: true });
  mount();
  await decode();
  expect(tiles().map((e) => e.dataset.mode)).toEqual(MODES);
  expect(all("[data-strip] [data-dup]")).toHaveLength(0);
  expect(pauseButton()).toBeUndefined();
  expect(renders).toBe(6);
});

test("wide screens get exactly one Glyph, 64 cols, in the hero", () => {
  stubMedia({ wide: true, reduced: false });
  mount();
  expect(host.querySelectorAll("pre[data-mascot]")).toHaveLength(1);
  expect(q('section[aria-labelledby="home-h1"] pre[data-mascot]')?.dataset.size).toBe("64");
});
```

- [ ] **Step 6: Run it**

Run: `pnpm -C apps/web exec vitest run test/pages/home/Home.test.tsx`
Expected: 6 passed.

- [ ] **Step 7: Prove the reduced-motion case can fail** — temporarily change the `copies` line in
`HomeModes.tsx` to `const copies = [false, true];`, rerun Step 6:
Expected: 1 failed (`reduced motion: …`, ten tiles instead of five). Revert the line; rerun: 6 passed.

- [ ] **Step 8: Size check, green, commit**

Run: `wc -l apps/web/src/pages/home/*.ts apps/web/src/pages/home/*.tsx`
Expected: every file < 150 lines.

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`
Expected: all pass.

```bash
git add apps/web/src/index.css apps/web/src/pages/home/HomeSections.tsx \
  apps/web/src/pages/home/HomeModes.tsx apps/web/src/pages/home/Home.tsx \
  apps/web/test/pages/home/Home.test.tsx
git commit -m "feat(web): home page — five-modes marquee strip, privacy, export, developers, CTA"
```

---
## Task 6: Routing — `/` home, `/convert` converter, legacy redirect, lazy chunks, links, meta, sitemap

**Spec:** §3 (incl. §3.5), §9.1, §9.3, §11, §12.1. **Files:** Modify `src/app/router.ts`, `src/main.tsx`,
`src/app/App.tsx`, `src/app/Header.tsx`, `src/app/Footer.tsx`, `src/pages/NotFound.tsx`,
`src/strings.ts`, `index.html`, `src/build/seo.ts`, `test/router.test.ts`,
`test/build/meta.test.ts`, `test/build/seo.test.ts`, `test/App.test.tsx`,
`test/mascot/placements.test.tsx`, `test/app/useShortcuts.test.ts`, `src/pages/Landing.tsx`,
`src/pages/landingCopy.ts`, `src/pages/samples.ts`, `src/index.css`, `test/pages/landing.test.tsx`,
`e2e/a11y.spec.ts` (Step 10 only); Create `test/build/homeChunk.test.ts`.

- [ ] **Step 1: Write the failing router tests** — replace `test/router.test.ts` with:

```ts
import { expect, test, vi } from "vitest";
import { matchRoute, type Route, redirectLegacyQuery } from "../src/app/router.ts";

const cases: ReadonlyArray<readonly [string, Route]> = [
  ["/", { kind: "home" }],
  ["/convert", { kind: "image" }],
  ["/convert/", { kind: "image" }],
  ["/text", { kind: "text" }],
  ["/text/", { kind: "text" }],
  ["/privacy", { kind: "privacy" }],
  ["/about/", { kind: "about" }],
  ["/TEXT", { kind: "notFound", path: "/TEXT" }],
  ["/x", { kind: "notFound", path: "/x" }],
  ["/text/extra", { kind: "notFound", path: "/text/extra" }],
];

test.each(cases)("matchRoute(%s)", (path, expected) => {
  expect(matchRoute(path)).toEqual(expected);
});

function redirect(url: string): { moved: boolean; calls: unknown[][] } {
  const u = new URL(url, "https://asciilab.test");
  const replaceState = vi.fn();
  const moved = redirectLegacyQuery(
    { pathname: u.pathname, search: u.search, hash: u.hash },
    { replaceState },
  );
  return { moved, calls: replaceState.mock.calls };
}

test.each([
  ["/?m=braille", "/convert?m=braille"],
  ["/?m=braille&c=80#x", "/convert?m=braille&c=80#x"],
  ["/?m=braille&demo=2", "/convert?m=braille&demo=2"],
  ["/?unknown=1", "/convert?unknown=1"],
])("redirectLegacyQuery(%s) → %s, query and hash byte for byte", (from, to) => {
  expect(redirect(from)).toEqual({ moved: true, calls: [[null, "", to]] });
});

test.each(["/", "/?", "/?demo=2", "/text?x=1", "/convert?m=braille"])(
  "redirectLegacyQuery(%s) leaves the URL alone",
  (from) => {
    expect(redirect(from)).toEqual({ moved: false, calls: [] });
  },
);
```

Run: `pnpm -C apps/web exec vitest run test/router.test.ts`
Expected: FAIL — `redirectLegacyQuery` is not exported; `matchRoute("/")` is `{ kind: "image" }`.

- [ ] **Step 2: Implement** — in `src/app/router.ts`:

Replace the `Route` type's first member line `  | { kind: "image" }` with
`  | { kind: "home" }` + newline + `  | { kind: "image" }`, and in `matchRoute` replace

```ts
    case "/":
      return { kind: "image" };
```

with

```ts
    case "/":
      return { kind: "home" };
    case "/convert":
      return { kind: "image" };
```

Then insert after `matchRoute` (spec §3.2 verbatim):

```ts
/** `/?<query>` (old share links) → `/convert?<query>`, query and hash preserved byte for byte. */
export function redirectLegacyQuery(
  loc: Pick<Location, "pathname" | "search" | "hash">,
  hist: Pick<History, "replaceState">,
): boolean {
  if (loc.pathname !== "/") return false;
  const keys = [...new URLSearchParams(loc.search).keys()];
  if (keys.every((k) => k === "demo")) return false; // bare `/`, `/?`, or the `?demo=N` QA override
  // ponytail: any non-`demo` key redirects, even unknown ones; useUrlSync ignores what it can't parse
  hist.replaceState(null, "", `/convert${loc.search}${loc.hash}`);
  return true;
}
```

Run: `pnpm -C apps/web exec vitest run test/router.test.ts` — Expected: all pass.
`pnpm -C apps/web typecheck` now fails in `App.tsx` (`Page` does not handle `"home"`) — fixed in Step 4.

- [ ] **Step 3: Boot order** — replace the body of `src/main.tsx` after the imports, and add the
two imports (D20):

```tsx
import { App, preloadRoute } from "./app/App.tsx";
import { installAnalytics } from "./app/analytics.ts";
import { redirectLegacyQuery } from "./app/router.ts";

const root = document.getElementById("root");
if (root === null) throw new Error("#root element missing from index.html");

// Before any route is read: old `/?<query>` share links become `/convert?<query>` (spec §3.2).
redirectLegacyQuery(window.location, window.history);
preloadRoute(window.location.pathname);
installAnalytics(import.meta.env, document);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

(The `import { App } from "./app/App.tsx";` and `installAnalytics` lines it replaces are removed; the
font, CSS, `StrictMode` and `createRoot` imports stay.)

- [ ] **Step 4: Lazy pages + `preloadRoute`** — in `src/app/App.tsx`:

1. Delete `import { ImageWorkspace } from "../workspaces/ImageWorkspace.tsx";` and change
   `import { type Route, useRoute } from "./router.ts";` to
   `import { matchRoute, type Route, useRoute } from "./router.ts";`.
2. Insert after `const TextWorkspace = lazy(loadText);`:

```tsx
// Each page is its own chunk: converter code never loads on `/`, home code never on `/convert`.
const loadHome = () => import("../pages/home/Home.tsx");
const Home = lazy(() => loadHome().then((m) => ({ default: m.Home })));
const loadImage = () => import("../workspaces/ImageWorkspace.tsx");
const ImageWorkspace = lazy(() => loadImage().then((m) => ({ default: m.ImageWorkspace })));

/** Starts the current route's chunk at boot, in parallel with React's first render (§9.1). */
export function preloadRoute(path: string): void {
  switch (matchRoute(path).kind) {
    case "home":
      loadHome().catch(() => undefined); // lazy() retries; the ErrorBoundary reports (D19)
      return;
    case "image":
      loadImage().catch(() => undefined);
      return;
    case "text":
    case "privacy":
    case "about":
    case "notFound":
      return;
  }
}

/** One viewport tall: the footer stays below the fold until the page swaps in (no visible shift). */
function RouteFallback(): JSX.Element {
  return (
    <div role="status" aria-busy="true" className="min-h-dvh">
      <span className="sr-only">{strings.status.loading}</span>
    </div>
  );
}
```

3. In `Page`, add before `case "image":`

```tsx
    case "home":
      return (
        <ErrorBoundary onRetry={reload}>
          <Suspense fallback={<RouteFallback />}>
            <Home />
          </Suspense>
        </ErrorBoundary>
      );
```

and inside the `image` case replace `<ImageWorkspace />` with

```tsx
            <ErrorBoundary onRetry={reload}>
              <Suspense fallback={<RouteFallback />}>
                <ImageWorkspace />
              </Suspense>
            </ErrorBoundary>
```

(`HeroMascot`, `DeferredLanding` and the `route.kind === "image"` dock spacer are unchanged.)

- [ ] **Step 5: Links** (spec §3.3)

- `src/app/Header.tsx`: in the Image `Tabs.Trigger`, `onClick={() => navigate("/")}` →
  `onClick={() => navigate("/convert")}`. The wordmark `Link href="/"` stays (now home).
- `src/app/Footer.tsx`: `<Link className={linkClass} href="/">` (the Image link) →
  `<Link className={linkClass} href="/convert">`. The wordmark `href="/"` stays.
- `src/pages/NotFound.tsx`: `<Link href="/" className="prose-link text-label">` →
  `<Link href="/convert" className="prose-link text-label">` ("Go to the converter").

- [ ] **Step 6: Titles, meta, sitemap — failing tests first**

In `test/build/meta.test.ts` replace the first two tests with:

```ts
test("static <title> and description match the home page (/) so crawlers and the tab agree", () => {
  expect(head.querySelector("title")?.textContent).toBe(strings.home.title);
  expect(meta("name", "description")).toBe(strings.home.description);
});

test("social cards: Open Graph and Twitter tags for a 1200×630 large image", () => {
  expect(meta("property", "og:title")).toBe(strings.home.title);
  expect(meta("property", "og:description")).toBe(strings.home.description);
  expect(meta("name", "twitter:title")).toBe(strings.home.title);
  expect(meta("name", "twitter:description")).toBe(strings.home.description);
  expect(meta("property", "og:image")).toBe("%VITE_SITE_URL%/og.png");
  expect(meta("property", "og:image:width")).toBe("1200");
  expect(meta("property", "og:image:height")).toBe("630");
  expect(meta("name", "twitter:card")).toBe("summary_large_image");
  expect(meta("name", "twitter:image")).toBe("%VITE_SITE_URL%/og.png");
});
```

In `test/build/seo.test.ts` change the expected `locs` to
`["https://example.test/", "https://example.test/convert", "https://example.test/text", "https://example.test/privacy", "https://example.test/about"]`
and `toHaveLength(4)` to `toHaveLength(5)`.

Run: `pnpm -C apps/web exec vitest run test/build/meta.test.ts test/build/seo.test.ts`
Expected: FAIL — description mismatch (3 assertions) and the sitemap list.

- [ ] **Step 7: Implement**

- `src/strings.ts`, inside the `image` group only:
  `title: "Image to ASCII art, in your browser — asciilab",` →
  `title: "Image to ASCII converter — asciilab",` (ground rule 5's sanctioned edit; `home.title`
  keeps the old value).
- `apps/web/index.html`: the three `content="Convert images and text to ASCII, ANSI, braille and block art — entirely in your browser. Nothing is uploaded."`
  values (`description`, `og:description`, `twitter:description`) become
  `content="Turn images into ASCII, braille and block art in your browser. Five render modes, real dithering, nothing uploaded."`.
  `<title>`, `og:title`, `twitter:title` already equal `strings.home.title`; canonical/`og:url`
  stay `%VITE_SITE_URL%/`. **Do not touch the `<script>` block.**
- `src/build/seo.ts`: `SITEMAP_PATHS: readonly string[] = ["/", "/convert", "/text", "/privacy", "/about"];`

Run: `pnpm -C apps/web exec vitest run test/build/` — Expected: all pass, **including the unmodified
`headers.test.ts`** (proves the CSP hash did not move).

- [ ] **Step 8: Import boundary test** — `test/build/homeChunk.test.ts` (§9.3; style of `sceneChunk.test.ts`)

```ts
// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const DIR = new URL("../../src/pages/home/", import.meta.url);
const FILES = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f));

/** Converter-only modules (value imports). `import type` is erased and allowed. */
const FORBIDDEN: readonly RegExp[] = [
  /(^|\/)workspaces\//,
  /(^|\/)components\/(?!ui\/(?:Button|Chip)\.tsx$)/,
  /(^|\/)app\/(?:controller|useRenderLoop|useThumbnails)\.ts$/,
  /(^|\/)pages\/(?:Landing\.tsx|samples\.ts|scene\.ts)$/,
  /^\.\.\/(?:Landing\.tsx|samples\.ts|scene\.ts)$/,
];

test("the home page has its modules to check", () => {
  expect(FILES).toEqual(expect.arrayContaining(["Home.tsx", "useHomeRenders.ts", "modes.ts"]));
});

test.each(FILES)("%s imports no converter code and not the engine renderer", (file) => {
  const src = readFileSync(new URL(file, DIR), "utf8");
  const statics = [...src.matchAll(/^import\s+(type\s+)?([\s\S]*?)\s+from\s+"([^"]+)";/gm)];
  const values = statics.filter((m) => m[1] === undefined);
  const dynamic = [...src.matchAll(/import\(\s*"([^"]+)"\s*\)/g)].map((m) => m[1] ?? "");
  const specifiers = [...values.map((m) => m[3] ?? ""), ...dynamic];
  expect(specifiers.filter((s) => FORBIDDEN.some((r) => r.test(s)))).toEqual([]);
  const engineNames = values
    .filter((m) => m[3] === "@asciilab/engine")
    .flatMap((m) => (m[2] ?? "").replace(/[{}]/g, "").split(","))
    .map((s) => s.trim())
    .filter((s) => s !== "" && !s.startsWith("type "));
  expect(engineNames).not.toContain("render");
});
```

Run: `pnpm -C apps/web exec vitest run test/build/homeChunk.test.ts`
Expected: all pass (one row per file in `src/pages/home/`). Prove it can fail: temporarily add
`import { getClient } from "../../app/controller.ts";` to `modes.ts`, rerun → `modes.ts` FAILS with
`["../../app/controller.ts"]`; remove the line.

- [ ] **Step 9: App-level tests follow the move**

- `test/App.test.tsx`: rename the test to `"renders the wordmark and image workspace at /convert"`
  and change its `replaceState(null, "", "/")` to `replaceState(null, "", "/convert")`; add
  `vi` to the vitest import and `import { strings } from "../src/strings.ts";`, then append:

```tsx
test("/ renders the home page from its own chunk, without the converter", async () => {
  window.history.replaceState(null, "", "/");
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(<App />));
  await act(async () => {
    await vi.dynamicImportSettled();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(container.querySelector("h1")?.textContent).toBe(strings.home.h1);
  expect(container.querySelector('[data-mount="image-workspace"]')).toBeNull();
  act(() => root.unmount());
});
```

- `test/mascot/placements.test.tsx`: the three converter-hero tests
  (`home hero carries …`, `home hero is not mounted below lg …`, `the desktop hero plays done …`)
  render the converter: run
  `sed -i '' 's#replaceState(null, "", "/")#replaceState(null, "", "/convert")#' apps/web/test/mascot/placements.test.tsx`
  and rename `home hero` → `converter hero` in the first two test names.
- `test/app/useShortcuts.test.ts` append:

```ts
test("on the home page only ? works", () => {
  mount({ kind: "home" });
  press("2");
  expect(appStore.getState().settings.options.mode).toBe(DEFAULT_SETTINGS.options.mode);
  press("?");
  expect(appStore.getState().helpOpen).toBe(true);
});
```

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`
Expected: all pass. (`D23`: on `/` happy-dom has no `createImageBitmap`, so the home render chain
stops quietly before creating a client.)

- [ ] **Step 10: Drop the outdated showcase from `/convert`** (spec §3.5, D28)

The landing below the converter opens with "One image, five ways": the procedural `scene()` in five
modes. The home strip replaces it with the real demo pose, so it goes; everything else in the landing
(Capabilities, How, FAQ + JSON-LD, Developers) stays byte-for-byte.

1. `src/pages/Landing.tsx`: change `import { exportFormats, getSamples, getShowcase } from "./samples.ts";`
   to `import { exportFormats, getSamples } from "./samples.ts";`; delete the whole
   `function Showcase(): JSX.Element { … }` (from its signature through its closing `}`, the block
   that renders `<section aria-labelledby="showcase">` with the `ul.rail`); in `Landing()` delete the
   `<Showcase />` line. `Chip`, `IconButton`, `Link` stay imported (Capabilities and Developers use them).
2. `src/pages/landingCopy.ts`: delete the keys `showcaseHeading`, `showcaseBody`, `showcaseRail`,
   `showcase` (the five-entry object) and `showcaseLabel` — the first 12 lines inside `landing = {`,
   so the object now starts with `featuresHeading: "What it does",`.
3. `src/pages/samples.ts`: change `import { hue, scene } from "./scene.ts";` to
   `import { hue } from "./scene.ts";`, and delete everything from `export interface ShowcaseTile {`
   to the end of the file (`ShowcaseTile`, `sceneCache`, `getShowcase`). `sphere`, `getSamples` and
   `exportFormats` stay. `scene.ts` is untouched (`useThumbnails` uses `scene()`).
4. `src/index.css`: delete the comment `/* Showcase rail: starts on the 1200px content edge, fades at both scroll edges, no scrollbar. */`
   and the rules `.rail { … }`, `.rail::-webkit-scrollbar { … }`, the `@media (width >= 48rem) { .rail { … } }`
   block and `.rail:focus-visible { … }` (no other user). The `/* D2 */` marker and `.prose-link` stay.
5. `src/app/App.tsx`: in the comment above `const loadLanding`, change
   `renders its engine samples (5 modes + dither) on the main` to
   `renders its engine dither sample on the main`.
6. `test/pages/landing.test.tsx`:
   - change the import to `import { getSamples } from "../../src/pages/samples.ts";`;
   - delete the test `"the showcase rail is a keyboard-scrollable list of five labelled engine renders"`;
   - in `"the colour samples are real colour output, not monochrome text"`, rename it to
     `"the colour sample is real colour output, not monochrome text"` and delete its last two
     assertions block (`const glyph = container.querySelector('[aria-label$="Glyph mode"]');` and the
     `expect(glyph?.querySelectorAll("span[style]").length)…` line);
   - in `"samples render once and are reused across calls"` delete
     `expect(getShowcase()).toBe(getShowcase());`.
7. `e2e/a11y.spec.ts` `mountLanding` (line 9): `{ name: /one image, five ways/i }` →
   `{ name: /what it does/i }` (the landing's first remaining heading; same line count, so the Task 7
   line table still holds).

Run: `pnpm -C apps/web exec vitest run test/pages/landing.test.tsx test/build/sceneChunk.test.ts test/app/thumbnails.test.tsx`
Expected: all pass; `landing.test.tsx` reports 3 passed (FAQ JSON-LD, colour sample, reuse).

Run: `grep -rnE "getShowcase|ShowcaseTile|showcase|\.rail\b|five ways" apps/web/src apps/web/test apps/web/e2e`
Expected: no output.

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`
Expected: all pass. (The a11y e2e change is exercised in Task 7 Step 5 with the other repointed specs.)

- [ ] **Step 11: Verify the split in a scratch build** (ground rule 7)

Run: `pnpm -C apps/web exec vite build --outDir /tmp/asciilab-dist 2>&1 | grep -E "/(index|Home|ImageWorkspace|Landing)-[^ ]+\.js"`
Expected: one line each for `index-*.js`, `Home-*.js` (gzip column ≤ 15.00 kB), `ImageWorkspace-*.js`,
`Landing-*.js`; the `index-*.js` gzip size is below the Task 1 baseline in `/tmp/asciilab-bundle-base.txt`.
Then: `grep -c "hero-art" /tmp/asciilab-dist/assets/Home-*.js /tmp/asciilab-dist/assets/ImageWorkspace-*.js`
Expected: `Home-…js:1` (or more) and `ImageWorkspace-…js:0` — the home markup lives only in its own chunk. If the chunk is not called `Home-*.js`, stop and fix D10 before Task 7.

- [ ] **Step 12: Commit**

```bash
git add apps/web/src/app/router.ts apps/web/src/main.tsx apps/web/src/app/App.tsx \
  apps/web/src/app/Header.tsx apps/web/src/app/Footer.tsx apps/web/src/pages/NotFound.tsx \
  apps/web/src/strings.ts apps/web/index.html apps/web/src/build/seo.ts \
  apps/web/test/router.test.ts apps/web/test/build/meta.test.ts apps/web/test/build/seo.test.ts \
  apps/web/test/build/homeChunk.test.ts apps/web/test/App.test.tsx \
  apps/web/test/mascot/placements.test.tsx apps/web/test/app/useShortcuts.test.ts \
  apps/web/src/pages/Landing.tsx apps/web/src/pages/landingCopy.ts apps/web/src/pages/samples.ts \
  apps/web/src/index.css apps/web/test/pages/landing.test.tsx apps/web/e2e/a11y.spec.ts
git commit -m "feat(web): home at /, converter at /convert, legacy /?query redirect, drop old showcase"
```

---
## Task 7: End-to-end — `home.spec.ts`, converter specs to `/convert`, Lighthouse on both URLs

**Spec:** §11, §12.2, §12.3. **Files:** Create `e2e/home.spec.ts`; Modify
`e2e/{a11y,controls,errors,export,keyboard,mascot,privacy,render,shell,simple,text,visual}.spec.ts`,
`lighthouserc.json`. The Playwright `webServer` builds `dist` itself (`pnpm build`).

- [ ] **Step 1: Write the home spec** — `e2e/home.spec.ts` (part 1 of 2)

```ts
import { gzipSync } from "node:zlib";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { waitForRender } from "./helpers.render.ts";
import { asPro, gotoAndSettle } from "./helpers.ts";

const DEMO = /^\/demo\/[1-4]\.png$/;
const pathOf = (url: string): string => new URL(url).pathname;
const heroImg = (page: Page): Locator => page.locator(".hero-art img");
const heroPre = (page: Page): Locator => page.locator(".hero-art pre");
const strip = (page: Page): Locator => page.locator("[data-strip]");
const track = (page: Page): Locator => page.locator(".home-strip-track");
/** Computed `animation-play-state` of the strip track. */
const playState = (page: Page): Promise<string> =>
  track(page).evaluate((el) => getComputedStyle(el).animationPlayState);
const transformOf = (page: Page): Promise<string> =>
  track(page).evaluate((el) => getComputedStyle(el).transform);
const cta = (page: Page): Locator =>
  page.getByRole("link", { name: "Open the converter" }).first();

/** Computed `--p`, inherited by the hero `<pre>` from `.hero-art`. */
const progress = (page: Page): Promise<number> =>
  heroPre(page).evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--p")));

/** "end": the element's bottom at the viewport bottom; "centre": its middle at the viewport middle. */
async function scrollTo(target: Locator, edge: "end" | "centre"): Promise<void> {
  await target.evaluate((el, at) => {
    const r = el.getBoundingClientRect();
    const dy =
      at === "end" ? r.bottom - window.innerHeight : r.top + r.height / 2 - window.innerHeight / 2;
    window.scrollTo(0, window.scrollY + dy);
  }, edge);
}

test("1 hero: the demo image loads as the LCP and its ASCII arrives", async ({
  page,
  browserName,
}) => {
  await gotoAndSettle(page, "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect((await heroImg(page).getAttribute("src")) ?? "").toMatch(DEMO);
  await expect
    .poll(() => heroImg(page).evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0);
  await expect(heroPre(page)).not.toBeEmpty({ timeout: 10_000 });
  await expect(page.locator('link[rel="preload"]')).toHaveCount(0);
  if (browserName !== "chromium") return; // largest-contentful-paint entries: Chromium only
  const lcp = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        new PerformanceObserver((list) => {
          const el = (list.getEntries().at(-1) as LargestContentfulPaint | undefined)?.element;
          const hero = el?.tagName === "IMG" && el.closest(".hero-art") !== null;
          resolve(hero ? "hero img" : (el?.tagName ?? "none"));
        }).observe({ type: "largest-contentful-paint", buffered: true });
      }),
  );
  expect(lcp).toBe("hero img");
});

test("2 scrolling the hero track develops the image into ASCII", async ({ page }) => {
  await gotoAndSettle(page, "/");
  await expect(heroPre(page)).not.toBeEmpty({ timeout: 10_000 });
  expect(await progress(page)).toBeLessThanOrEqual(0.05);
  await scrollTo(page.locator(".hero-track"), "end");
  await expect.poll(() => progress(page)).toBeGreaterThanOrEqual(0.95);
});

test("3 the modes strip moves on screen, pauses on hover, Pause and off-screen", async ({ page }) => {
  await gotoAndSettle(page, "/");
  expect(await playState(page)).toBe("paused"); // off-screen at the top
  await scrollTo(strip(page), "centre");
  const real = strip(page).locator("li:not([data-dup])");
  await expect(real).toHaveCount(5);
  await expect(strip(page).locator("li")).toHaveCount(10);
  for (const mode of ["tone", "edge", "braille", "blocks", "glyph"]) {
    await expect(real.and(page.locator(`[data-mode="${mode}"]`)).locator("pre")).not.toBeEmpty({
      timeout: 10_000,
    });
  }
  await page.mouse.move(0, 0);
  await expect.poll(() => playState(page)).toBe("running");
  const before = await transformOf(page);
  await expect.poll(() => transformOf(page)).not.toBe(before);
  await strip(page).hover();
  await expect.poll(() => playState(page)).toBe("paused");
  await page.mouse.move(0, 0);
  await expect.poll(() => playState(page)).toBe("running");
  await page.getByRole("button", { name: "Pause" }).click();
  await page.mouse.move(0, 0);
  await expect.poll(() => playState(page)).toBe("paused");
  await page.getByRole("button", { name: "Play" }).click();
  await page.mouse.move(0, 0);
  await expect.poll(() => playState(page)).toBe("running");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => playState(page)).toBe("paused");
});

test("4 CTA opens the converter on the same pose, transparent+invert, clean URL", async ({
  page,
}) => {
  await asPro(page); // the Background control lives in Pro
  await gotoAndSettle(page, "/");
  const src = await heroImg(page).getAttribute("src");
  const demo = page.waitForRequest((r) => DEMO.test(pathOf(r.url())));
  await cta(page).click();
  await expect(page).toHaveURL(/\/convert(\?|$)/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Image to ASCII art, in your browser",
  );
  expect(pathOf((await demo).url())).toBe(src);
  await waitForRender(page);
  // The converter's DEMO_LOOK (transparent + invert) shows in the controls, not in the URL.
  const background = page.getByRole("radiogroup", { name: "Background" });
  await expect(background.getByRole("radio", { name: "Transparent", exact: true })).toBeChecked();
  await expect(page.getByLabel("Invert", { exact: true })).toBeChecked();
  const search = await page.evaluate(() => window.location.search);
  expect(search).not.toMatch(/[?&]bg=/);
  expect(search).not.toMatch(/[?&]i=/);
});
```

`e2e/home.spec.ts` (part 2 of 2 — append)

```ts
// A fresh context per test, so the second value rules out a lucky session pick.
for (const n of [2, 3] as const) {
  test(`4b ?demo=${n} stays on / and carries to the converter`, async ({ page }) => {
    await gotoAndSettle(page, `/?demo=${n}`);
    expect(pathOf(page.url())).toBe("/");
    expect(new URL(page.url()).search).toBe(`?demo=${n}`);
    await expect(heroImg(page)).toHaveAttribute("src", `/demo/${n}.png`);
    const demo = page.waitForRequest((r) => DEMO.test(pathOf(r.url())));
    await cta(page).click();
    expect(pathOf((await demo).url())).toBe(`/demo/${n}.png`);
    await waitForRender(page);
    expect(new URL(page.url()).searchParams.has("demo")).toBe(false);
  });
}

test("5 legacy /?query links land on /convert with their settings", async ({ page }) => {
  await gotoAndSettle(page, "/?m=braille");
  expect(pathOf(page.url())).toBe("/convert");
  expect(new URL(page.url()).searchParams.get("m")).toBe("braille");
  // The Braille preset is braille + Atkinson (D13); the hash is unit-tested (D12).
  await gotoAndSettle(page, "/?m=braille&d=atkinson#top");
  expect(pathOf(page.url())).toBe("/convert");
  const style = page.getByRole("radiogroup", { name: "Style" });
  await expect(style.getByRole("radio", { name: "Braille", exact: true })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

/** Every script the page requests, including after scrolling to the end. */
async function scripts(page: Page, path: string): Promise<string[]> {
  const seen: string[] = [];
  page.on("request", (r) => {
    const p = pathOf(r.url());
    if (p.endsWith(".js")) seen.push(p);
  });
  await gotoAndSettle(page, path);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForLoadState("networkidle");
  return seen;
}

test("6 / loads no converter code; its chunk stays within 15 kB gzipped", async ({
  page,
  request,
}) => {
  const seen = await scripts(page, "/");
  const home = seen.filter((p) => /\/assets\/Home-[\w-]+\.js$/.test(p));
  expect(home).toHaveLength(1);
  expect(seen.filter((p) => /\/assets\/(?:ImageWorkspace|Landing)-/.test(p))).toEqual([]);
  const body = await (await request.get(home[0] ?? "")).body();
  expect(gzipSync(body).length).toBeLessThanOrEqual(15_000);
});

test("6b /convert loads no home code", async ({ page }) => {
  const seen = await scripts(page, "/convert");
  expect(seen.some((p) => /\/assets\/ImageWorkspace-[\w-]+\.js$/.test(p))).toBe(true);
  expect(seen.filter((p) => /\/assets\/Home-/.test(p))).toEqual([]);
});

test("7 reduced motion: fully developed hero, static scrollable strip of five", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await gotoAndSettle(page, "/");
  await expect(heroPre(page)).not.toBeEmpty({ timeout: 10_000 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await progress(page)).toBe(1);
  await scrollTo(strip(page), "centre");
  await expect(strip(page).locator("li")).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Pause" })).toHaveCount(0);
  await expect(track(page)).toHaveCSS("animation-name", "none");
  const before = await transformOf(page);
  await page.waitForTimeout(500); // a moving strip would have shifted by now
  expect(await transformOf(page)).toBe(before);
  expect(await strip(page).evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await strip(page).evaluate((el) => el.scrollBy({ left: 200 }));
  await expect.poll(() => strip(page).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
});

test("8 Glyph sits in the hero at 1280 px and is not mounted at 390 px", async ({ page }) => {
  const glyph = page.locator('section[aria-labelledby="home-h1"] pre[data-mascot]');
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoAndSettle(page, "/");
  await expect(glyph).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(glyph).toHaveCount(0);
});
```

- [ ] **Step 2: Run it**

Run: `pnpm -C apps/web test:e2e e2e/home.spec.ts`
Expected: 11 passed per project (chromium, webkit; case 1's LCP check runs in chromium only).
If case 1 reports an LCP element other than the hero `IMG` (e.g. `H1`), **stop and report** — that
is a finding against spec §11's premise at Playwright's 1280×720 viewport; do not weaken the
assertion. If case 6's chunk is over 15 000 bytes, report its size and the largest imports
(`pnpm -C apps/web exec vite build --outDir /tmp/asciilab-dist` output) instead of raising the budget.

- [ ] **Step 3: Repoint converter navigations** (line numbers are at `8616887`; e2e files are untouched
until this step). Every edit is `"/"` → `"/convert"` unless shown otherwise.

| File | Lines | Edit |
|---|---|---|
| `a11y.spec.ts` | 31, 32 | test name `"/ has no …"` → `"/convert has no …"`; goto `"/convert"` |
| `a11y.spec.ts` | 41, 43 | test name `"/ in Pro …"` → `"/convert in Pro …"`; goto `"/convert"` |
| `a11y.spec.ts` | 67, 69 | describe `"overlays on /"` → `"overlays on /convert"`; goto `"/convert"` |
| `a11y.spec.ts` | 89, 90, 97, 98 | test names `"/ with the controls sheet open"` / `"/ with the download sheet open"` → `"/convert with …"`; gotos `"/convert"` |
| `controls.spec.ts` | 25 | `"/?a=0.5"` → `"/convert?a=0.5"` |
| `errors.spec.ts` | 34 | goto `"/convert"` |
| `export.spec.ts` | 17, 118, 143 | `` `/${query}` `` → `` `/convert${query}` ``; `"/convert"`; `"/?c=400"` → `"/convert?c=400"` |
| `keyboard.spec.ts` | 12 | goto `"/convert"` |
| `mascot.spec.ts` | 8, 12, 23, 30, 39 | describes `"home hero"` → `"converter hero"`, `"home hero celebration"` → `"converter hero celebration"`; three gotos `"/convert"` |
| `privacy.spec.ts` | 160, 177, 186 | goto `"/convert"`; `.toBe("/")` → `.toBe("/convert")` (Image tab returns to the converter); goto `"/convert"` |
| `render.spec.ts` | 14, 26, 40, 55, 89, 181, 188 | `"/convert"`; `"/?demo=2"` → `"/convert?demo=2"`; both `"/?demo=1"` (the two demo-look tests from `8616887`) → `"/convert?demo=1"`; `"/?c=200"` → `"/convert?c=200"`; `.toBe("/")` → `.toBe("/convert")`; `"/?col=fg&a=0.5&c=48"` → `"/convert?col=fg&a=0.5&c=48"`. Their `toHaveURL(/\?bg=transparent$/)`-style asserts match `/convert?…` unchanged |
| `shell.spec.ts` | 19, 28, 42, 88 | gotos `"/convert"` (lines 65 and 81 stay on `/`, D18) |
| `simple.spec.ts` | 13, 59, 62 | `path = "/"` → `path = "/convert"`; `"/?b=0.3"` → `"/convert?b=0.3"`; `"/?m=braille&d=atkinson"` → `"/convert?m=braille&d=atkinson"` |
| `text.spec.ts` | 90, 97 | goto `"/convert"`; `toHaveURL(/\/$/)` → `toHaveURL(/\/convert$/)` |
| `visual.spec.ts` | 19, 26, 32 | `"/convert"`; `"/?demo=1"` → `"/convert?demo=1"` (comment: `` `/convert` picks one of four at random``); `"/?m=glyph&col=fg"` → `"/convert?m=glyph&col=fg"` |

Append to `shell.spec.ts`:

```ts
test("the wordmark goes home; the Image tab opens the converter", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  const header = page.getByRole("banner");
  const image = header.getByRole("tab", { name: "Image" });
  await expect(header.getByRole("link", { name: "asciilab" })).toHaveAttribute("href", "/");
  await image.click();
  await expect(page).toHaveURL(/\/convert$/);
  await expect(image).toHaveAttribute("aria-selected", "true");
  await header.getByRole("link", { name: "asciilab" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(image).toHaveAttribute("aria-selected", "false");
});
```

In `a11y.spec.ts`, inside the theme loop after the `/convert in Pro` test, add:

```ts
    test("/ (home) has no serious or critical violations", async ({ page }) => {
      await gotoAndSettle(page, "/");
      await expect(page.locator(".hero-art pre")).not.toBeEmpty({ timeout: 10_000 });
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(page.locator("[data-strip] li:not([data-dup]) pre")).toHaveCount(5, { timeout: 10_000 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await audit(page, `${theme} home`);
    });
```

Run:

```bash
grep -nE '(gotoAndSettle\(page, |page\.goto\()["`]/[?"`$]' apps/web/e2e/*.spec.ts
```

Expected: only `shell.spec.ts:65`, `shell.spec.ts:81` (the new shell test is appended), the new `a11y.spec.ts` home test, and `home.spec.ts` lines.

- [ ] **Step 4: Lighthouse on both URLs** — in `apps/web/lighthouserc.json` set
`"url": ["http://127.0.0.1:4186/", "http://127.0.0.1:4186/convert"]` and add to `assertions`:
`"cumulative-layout-shift": ["error", { "maxNumericValue": 0.01 }]`. Both URLs get the same
assertions (performance ≥ 0.9, a11y / best-practices / SEO = 1, CLS ≤ 0.01).

- [ ] **Step 5: Full e2e + commit**

Run: `pnpm -C apps/web test:e2e`
Expected: all specs pass in chromium and webkit (visual baselines keep their names; none for `/`).

```bash
git add apps/web/e2e/home.spec.ts apps/web/e2e/a11y.spec.ts apps/web/e2e/controls.spec.ts \
  apps/web/e2e/errors.spec.ts apps/web/e2e/export.spec.ts apps/web/e2e/keyboard.spec.ts \
  apps/web/e2e/mascot.spec.ts apps/web/e2e/privacy.spec.ts apps/web/e2e/render.spec.ts \
  apps/web/e2e/shell.spec.ts apps/web/e2e/simple.spec.ts apps/web/e2e/text.spec.ts \
  apps/web/e2e/visual.spec.ts apps/web/lighthouserc.json
git commit -m "test(web): home e2e, converter specs on /convert, Lighthouse on both URLs"
```

---
## Task 8: Final gate — unit, types, lint, build, bundle report, e2e, Lighthouse on both URLs

**Spec:** §11, §12.3. No new files; fixes found here get their own commits.

- [ ] **Step 1: Unit, types, lint**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check .`
Expected: all pass, no diagnostics (`test/build/headers.test.ts` green and unmodified:
`git diff 6208040 -- apps/web/test/build/headers.test.ts apps/web/public/_headers` is empty).

- [ ] **Step 2: Production build + bundle report**

Run: `pnpm -C apps/web build 2>&1 | grep -E "\.js " | tee /tmp/asciilab-bundle-home.txt`
Expected, compared with `/tmp/asciilab-bundle-base.txt` (Task 1 Step 0):
- `index-*.js` (entry) gzip smaller than the baseline (the converter left it);
- `Home-*.js` gzip ≤ 15.00 kB; `ImageWorkspace-*.js` present; `Landing-*.js` smaller than the baseline (showcase and `getShowcase` removed, Task 6 Step 10);
- no other new chunk.
Record the four sizes (base entry, new entry, Home, ImageWorkspace) for the report.

- [ ] **Step 3: E2E**

Run: `pnpm -C apps/web test:e2e`
Expected: every spec passes in chromium and webkit, including `home.spec.ts` (11 tests).

- [ ] **Step 4: Lighthouse, both URLs**

Run: `pnpm -C apps/web lighthouse`
Expected: both `http://127.0.0.1:4186/` and `http://127.0.0.1:4186/convert` pass
performance ≥ 0.90, accessibility = 1, best practices = 1, SEO = 1, CLS ≤ 0.01; reports in
`apps/web/lhci/`. Run it twice more (3 runs) and use the median performance per URL.

**Stop rule:** if `/convert` performance (median) is < 0.90 after the lazy split, **STOP and
report** — URL, the three scores, LCP, TBT, CLS, and when `ImageWorkspace-*.js` starts relative to
the entry in the report's network waterfall. **Do not revert the split or remove `preloadRoute`
silently**; the fix is a design decision for the spec owner. The same applies to `/` < 0.90 or any
CLS > 0.01 (report the shifting element from the `layout-shift-elements` audit).

- [ ] **Step 5: Visual QA of `/`**

Run the `visual-qa` skill against `pnpm -C apps/web preview` (`http://localhost:4173/`): phone 390 px
and desktop 1280 px, light and dark, at the top, mid-hero (wipe half-way, no overlap of text and
image), end of hero (fully ASCII), the modes strip (moving; hover and Pause stop it; tiles neither
jump nor overlap when their ASCII lands; captions readable), and the end of the page; repeat with
reduced motion emulated (strip static, five tiles, horizontally scrollable). Also open `/convert` once per theme to confirm the converter looks as at
`8616887` (demo on the transparent checker plate, Invert on) and that the landing below it now opens with "What it does" (no showcase rail). Fix any finding with a commit of its own, then rerun Steps 1–4.

- [ ] **Step 6: Wrap up**

Run: `git status --short` — Expected: clean (no scratch files; `/tmp` holds the scratch builds).
Run: `git log --oneline 8616887..HEAD` — Expected: the two plan commits plus Tasks 1–7 (and any fixes).
No push.

---
## Self-review

### Spec coverage

| Spec section | Requirement | Task |
|---|---|---|
| §1 Goal | home at `/`, converter unchanged at `/convert`, legacy links, no converter code on `/`, no home code on `/convert`, LH ≥ 0.90 both | 3–6, 7 (cases 5, 6, 6b), 8 |
| §2 Current state | only the showcase retires; `scene.ts` untouched; home reuses copy only | file structure; 5 (`landingCopy` import); 6 Steps 8 (boundary), 10 (showcase removal) |
| §3.1 Route table | `/` → home (lazy), `/convert` → image (kind unchanged), trailing slash | 6 Steps 1–2, 4 |
| §3.2 Legacy links | `redirectLegacyQuery` verbatim, before `createRoot`, `replaceState`, `demo`-only stays | 6 Steps 1–3 (+ D12, D13, D20); 7 case 5 |
| §3.3 Links | wordmark `/`, Image tab / footer / 404 → `/convert` | 6 Step 5; 7 shell test |
| §3.4 Meta, sitemap | index.html home values, script untouched, meta.test on `home.title`, sitemap `/convert` | 6 Steps 6–7 |
| §3.5 `/convert` content | showcase + its copy, `getShowcase`, `.rail` removed; other landing sections, FAQ JSON-LD, `scene.ts` kept; tests adjusted | 6 Step 10 (+ D28); 7 Step 5 (a11y `mountLanding`); 8 Steps 2, 5 |
| §4 Sections | hero, five modes, privacy, export chips, CLI + library code pair, final CTA, footer; two eyebrows; `buttonClass` CTAs `md` | 1 Step 10, 4 Step 6, 5 Steps 1–3 (+ D17, D21) |
| §5.1 What is rendered | `pickDemo` + `sessionStore` moved, `<img>` in first commit, `fromImage`, `heroOptions`, 96/48 cols once | 1 Steps 5–8, 2 Step 5, 3, 4 Step 6 (+ D11) |
| §5.2 Box and layers | square frame, `--ar`, cqi font size, complementary clips, `data-art`, fade-in | 4 Steps 1–2, 6 (+ D9, D16) |
| §5.3 Scrubbed wipe | 200svh track, sticky, native timeline, `@property --p`, IO + rAF fallback, `heroProgress` | 1 Steps 1–4, 4 Steps 2–5 (+ D7, D8); 7 case 2 |
| §5.4 Look | `--text` ink, no plate, transparent + invert — the same flip/blanking as the converter's `DEMO_LOOK` (§2, §5.1), which draws it on its theme-aware checker plate | 2 Step 5, 4 Step 2 |
| §5.5 Reduced motion (hero) | no track, `--p: 1` | 4 Step 2; 7 case 7 |
| §5.6 Engine start | after decode + rAF; failures keep the image | 3 (tests 2, 6); 5 test 2 |
| §6.1 Modes | presets per tile, 48 cols (`STRIP_COLS`), hero look | 2 Step 5 + `modes.test.ts` |
| §6.2 Layout | header + 44 px Pause/Play, full-bleed named viewport, ten tiles (five + `aria-hidden` copy), fixed tile box, dimmed image until render, captions | 5 Steps 2–3, 5 tests 1–2 (+ D6, D24, D27) |
| §6.3 Rendering and cache | one client, sequential, 150 ms, fixed order, module cache, dispose on unmount | 3 (+ D2–D5, D22) |
| §6.4 Marquee motion | 80 s linear `translateX(-50%)`; paused on hover, focus within, off-screen (`data-visible`), Pause (`data-paused`); WCAG 2.2.2 | 5 Steps 2–3, 5 tests 3–4; 7 case 3 (+ D25) |
| §6.5 Reduced motion (modes) | no animation, scroll-snap row, five tiles, no duplicates, no Pause, all renders | 5 Step 2 CSS, 5 test 5 (+ Step 7 proof), 7 case 7 (+ D26) |
| §7 Motion table | clip-path / opacity / colour, plus `transform` on the strip track only; one animated Glyph | 4, 5 Step 2; ground rules 9–10; 7 cases 3, 8 |
| §8 Copy | `strings.home` verbatim; `image.title` change; reuse `landing.*`; export list test | 2 Steps 1–4, 6 Step 7 |
| §9.1 Files | every listed file | 1–6 (file structure table) |
| §9.2 Signatures | `HomeMode`, `HOME_MODES`, `heroOptions`, `HomeRenders`, `homeDeps`, `useHomeRenders`, `useHeroProgress`, `useInView`, `STRIP_COLS` | 2, 3, 4, 5 (+ D2, D3) |
| §9.3 Chunking | forbidden imports; chunk names | 6 Steps 8, 11 (+ D10); 7 cases 6, 6b |
| §9.4 Reconciliation | converter hero unchanged; `/convert` keeps `DEMO_LOOK` + `demoLook` + `sharedSettings()`; home never touches store/URL; CSP unchanged | 6 Step 9 (placements on `/convert`), 3 (no store import), 6 Step 7 + 8 Step 1 |
| §10 Accessibility | headings, `role="img"` hero label, named strip region, `aria-hidden` duplicates, captions, Pause/Play (WCAG 2.2.2), hidden `<pre>`/`<img>`, 44 px targets, axe both themes | 4 Step 6, 5 Steps 1, 3, 5 tests 1, 3; 7 Step 3 (a11y home test) (+ D14, D24, D27) |
| §11 Budget | LH both URLs, ≤ 15 kB, no cross-loading, boundary test, CLS ≤ 0.01, LCP = hero img, no preload, strip compositor-only + paused off-screen, 5 tile renders once | 3, 5 test 4, 6 Step 11, 7 (cases 1, 3, 6, 6b; Step 4), 8 Steps 2, 4 |
| §12.1 Unit | router, progress, ImageSource, demoPick, Home, copy, homeChunk, seo/meta/headers, useShortcuts, App, landing tests | 1, 2, 3, 5, 6 |
| §12.2 E2E | 8 cases (case 3: strip moves / hover / Pause / off-screen; case 4: same pose, Transparent + Invert in Pro, no `bg=`/`i=`; case 7: static scrollable strip) + repointed specs + shell links + a11y `/` + `mountLanding` heading | 6 Step 10, 7 |
| §12.3 Lighthouse | both URLs must pass | 7 Step 4, 8 Step 4 (stop rule) |
| §13 Out of scope | no demo regeneration, converter demo look (`DEMO_LOOK`, `demoLook`, `sharedSettings`), inspector, video, landing move beyond the showcase, copy buttons, home baseline, server redirects | respected (D12 keeps `useUrlSync` as is) |

### Placeholder scan

Searched for `TBD`, `TODO`, `implement later`, `similar to Task`, `add tests`, `appropriate error
handling`, `fill in`: none. Every code step carries complete code or an exact anchored edit; every run
step carries the command and its expected result. The only conditional code change (D11 contrast
nudge) states its exact trigger, value and test update.

### Type and name consistency

- `heroProgress(top, height, viewport, inset)` — Task 1; used by `useHeroProgress` (Task 4).
- `ImageSource.fromImage(img, name)` — Task 1; used by `homeDeps.frame` (Task 3).
- `sessionStore()` — `demoPick.ts`, Task 1; used by `controller.ts` (Task 1) and `homeDeps.pick` (Task 3).
- `buttonClass(variant, size)` — Task 1; used by `HomeHero` (Task 4) and `HomeSections` (Task 5).
- `WIDE_QUERY` — `useMediaQuery.ts`, Task 1; used by `App.tsx`, `ImageWorkspace.tsx`, `HomeHero`.
- `HomeMode`, `HOME_MODES`, `heroOptions(cols)`, `STRIP_COLS` (48), `colsOf(text)` — Task 2; used in
  Tasks 3, 4, 5 and their tests with the same names.
- `HomeClient`, `HomeRenders {src, aspect, hero, modes}`, `homeDeps {client, pick, frame, wide, wait}`,
  `resetHomeRenders()`, `useHomeRenders(img)` — Task 3; consumed by `Home` (Task 5),
  `HomeHero` (`renders`, `imgRef`, `reduced`), `HomeModes` (`renders`, `reduced`).
- `strings.home.modesStrip`, `.pause`, `.play` — Task 2; used by `HomeModes` and `Home.test.tsx` (Task 5);
  e2e uses the literals "Pause"/"Play".
- `useInView(el)`, `Tile` — internal to `HomeModes.tsx` (Task 5).
- `eyebrowClass` — `HomeHero.tsx` (Task 4), imported by `HomeModes.tsx` (Task 5).
- `nativeTimeline()`, `useHeroProgress(track, target, reduced)` — Task 4.
- `redirectLegacyQuery(loc, hist)`, `{kind:"home"}` — Task 6 (router); `preloadRoute(path)` — `App.tsx`,
  Task 6; both called from `main.tsx`.
- `FORMATS`, `Format` — exported from `DownloadMenu.tsx` (Task 2), used by `copy.test.ts`.
- DOM contract shared by unit and e2e tests: `.hero-art` (`role="img"`, `data-art` once the ASCII
  exists) holding `img` + `pre`; `.hero-track`; `[data-strip]` (named `<section>`, `data-visible`,
  `data-paused`) holding `.home-strip-track` with `li[data-mode]` tiles, duplicates marked
  `li[data-dup][aria-hidden="true"]`; `section[aria-labelledby="home-h1"]`; chunk files `Home-*.js`,
  `ImageWorkspace-*.js`.
