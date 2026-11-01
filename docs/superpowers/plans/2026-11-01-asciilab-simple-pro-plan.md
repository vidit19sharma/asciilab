# Simple / Pro converter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** `docs/superpowers/specs/2026-11-01-asciilab-simple-pro-design.md` (normative; this plan
only decomposes it and settles the gaps listed under "Decisions").

**Goal:** Make the `/` inspector open in **Simple** (Style picker with six live thumbnails, Size,
Invert) and keep today's seven sections as **Pro**, one Segmented toggle away; every Simple action
is an ordinary `settings.options` edit.

**Architecture:** `state/presets.ts` defines the six presets over five `STYLE_KEYS`; Simple applies
them with the existing `setOptions`. The view lives in the runtime store field `inspector`
(persisted by `state/inspector.ts` under `asciilab.inspector`); `useUrlSync` forces Pro for the
session when the shared URL carries anything Simple cannot express (`isSimple`). Thumbnails come
from a second, lazily created `EngineClient` in `app/useThumbnails.ts` (128 px point-sampled frame,
24 cols, sequential, 150 ms after the main render settles, one cached batch).

**Tech stack:** TypeScript 5.9 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`isolatedDeclarations` → explicit types on every export, `verbatimModuleSyntax`), React 19,
Zustand 5, Tailwind v4, Radix Slider, Phosphor icons, Vitest 5 + happy-dom, Playwright +
@axe-core/playwright, Biome 2. **No new dependencies.**

---

## Ground rules for every task

1. **No new dependencies.** Everything used here is already in `apps/web/package.json`.
2. Commit with explicit `git add <paths>` (own paths only); never `git add -A`. If
   `.git/index.lock` exists, `sleep 3` and retry (max 5). No push.
3. Green = `pnpm -C apps/web test`, `pnpm -C apps/web typecheck`, `pnpm biome check apps/web`.
4. `apps/web/index.html` is untouched (its inline script hash is in the CSP).
5. `apps/web/src/strings.ts` is append-only: the `inspector` and `simple` groups go after `help`.
6. Tool calls that write files stay ≤ 120 lines; split larger files into several appends.
7. Never `vite build --outDir apps/web/dist` from scratch previews; only `pnpm -C apps/web build`
   (or the Playwright `webServer`, which runs `pnpm build`) writes `apps/web/dist`.
8. Tests assert data, roles and DOM state — never prose. Labels used as accessible names come from
   `strings.ts` (imported in unit tests; literal in e2e, as the existing specs do).
9. DESIGN.md state rule: selection = `surface-2` wash + glyph; no coloured borders; only
   focus-visible rings are coloured. Motion is affordance only (120 ms ease-out, `active:scale-[.97]`).

## Decisions (spec gaps settled here)

| # | Gap | Decision |
|---|---|---|
| D1 | §3 "after `useUrlSync` applies the URL" also runs on in-app `/text → /` navigation, which would re-force Pro after the user chose Simple | Force Pro only when `env.location.search !== ""` (a real incoming query) and `!isSimple(...)`. Never forces Simple. Uses `setRuntime({ inspector: "pro" })` — no storage write. |
| D2 | `isSimple` implementation | Iterate the existing `ENTRIES` with the existing `relevant()` (`ENTRIES.every(e => !relevant(e, s, cols) \|\| SIMPLE_URL_KEYS.has(e.key))`) — same result as parsing `serializeSettings`, no string round-trip. |
| D3 | §5.4/§4.2 thumbnail element is a `<pre>`, but the tile is a `<button>` whose content model is phrasing only | The thumbnail is `<span aria-hidden="true" data-thumb class="… whitespace-pre">`; identical rendering, valid HTML. |
| D4 | §10 "same `STEP` map as `Segmented`" — `STEP` is module-private | Export `STEP` from `components/ui/Segmented.tsx` (one keyword); `StylePicker` imports it. |
| D5 | Where `useThumbnails` is called | Inside `StylePicker` (mounted only by `SimplePanel`), so Pro and the closed sheet render no thumbnails (§5 Mount). |
| D6 | "Generation counter" (§5 Scheduling) | Each effect run owns a `live` flag captured by the batch; React cleanup (status → `rendering`, key or frame change, unmount) flips it, and the batch stops after its current tile. Partial batches stay cached and only missing tiles render next time. |
| D7 | "Settled" (incl. no source) | `status === "idle" && (source === null \|\| cells !== null)`: `loading` and `rendering` always unsettle, with or without a source, so every main render invalidates the running batch (effect cleanup flips `live`). An empty stage previews the scene; an `error` stage shows no new thumbnails (cached tiles stay). |
| D8 | Test seam for module-level client/cache | `thumbDeps.client` (as spec) plus `resetThumbnails(): void` (test-only reset of client, sent-frame key and cache). |
| D9 | Thumbnail render failures | Swallowed at the batch boundary (thumbnails are decorative; the tile stays empty); the sent-frame key is cleared so the next batch resends the frame. |
| D10 | Toggle position in the phone sheet | First row of the sheet body (spec §6); the sheet header keeps Reset all, so phone focus order is Reset all → toggle → Style (desktop matches §10 exactly). `ImageWorkspace` stays unmodified. |
| D11 | Toggle width in the 340 px desktop header (h2 ≈ 75 px + Reset all ≈ 84 px leave ≈ 130 px) | `<div className="min-w-0 max-w-40 flex-1">` around `Segmented` (`Segmented` has no `className` prop); header row stays `h2 · toggle · Reset all`. |
| D12 | `?fs=…` (output-pane font size) is not Simple-expressible | Kept as specced (§11 lists `?fs=14` → Pro). Noted as a known consequence: a link made after changing the preview font size opens in Pro. |
| D13 | Visual baselines | `apps/web/e2e/__screenshots__/` is not committed (CI writes missing baselines), so nothing is regenerated locally; `visual.spec.ts` is left unchanged. |
| D14 | §4.2 cites "shortcut `2`" as a no-match example, but `2` = edge = the Sketch preset | Tests use shortcut `5` (glyph) for the Custom case; `2` correctly checks Sketch. |
| D15 | axe `color-contrast` on the Color thumbnail (engine fg/bg cells at 6 px) | The thumbnails are `aria-hidden` decorative art (WCAG 1.4.3 "incidental" exception); `a11y.spec.ts`'s `audit()` excludes `[data-thumb]`. Everything else on the page is still audited. |

---

## File structure

| File | Action | Responsibility |
|---|---|---|
| `apps/web/src/state/presets.ts` | Create | `STYLE_KEYS`, `StyleKey`, `Style`, `PRESET_IDS`, `PresetId`, `PRESETS`, `matchPreset`. |
| `apps/web/src/state/inspector.ts` | Create | `InspectorMode`, `INSPECTOR_KEY`, `readInspector()`, `writeInspector()`. |
| `apps/web/src/state/store.ts` | Modify | `inspector` runtime field (initial `readInspector()`), `setInspector(mode)`. |
| `apps/web/src/state/urlState.ts` | Modify | `SIMPLE_URL_KEYS`, `isSimple()`; `useUrlSync` forces session Pro (D1). |
| `apps/web/src/app/useThumbnails.ts` | Create | `shrinkFrame`, `thumbDeps`, `resetThumbnails`, `useThumbnails`, `Thumbnails`. |
| `apps/web/src/components/ui/Segmented.tsx` | Modify | `export` the `STEP` map (D4). |
| `apps/web/src/components/Controls/StylePicker.tsx` | Create | Radiogroup of six thumbnail tiles, roving focus, Custom chip, Pro caption. |
| `apps/web/src/components/Controls/SimplePanel.tsx` | Create | `StylePicker` + Size `Slider` + Invert `Switch`. |
| `apps/web/src/components/Controls/Controls.tsx` | Modify | `InspectorToggle` in the header / first sheet row; Simple vs Pro branch. |
| `apps/web/src/strings.ts` | Modify (append) | `inspector`, `simple` groups (§8). |
| `apps/web/DESIGN.md` | Modify | StylePicker in the component vocabulary. |
| `apps/web/test/state/presets.test.ts` | Create | Preset values, matching, composition. |
| `apps/web/test/state/inspector.test.ts` | Create | Storage read/write, `setInspector`, `resetAll` keeps view. |
| `apps/web/test/state/urlState.test.ts` | Modify | `isSimple` cases. |
| `apps/web/test/state/urlSync.test.tsx` | Modify | Session Pro without persisting. |
| `apps/web/test/app/thumbnails.test.tsx` | Create | `shrinkFrame`; `useThumbnails` with an in-memory client (sequential, cache, stop). |
| `apps/web/test/components/simplePanel.test.tsx` | Create | Simple panel, picker keyboard, Custom chip, Pro caption, thumbnails drawn into tiles. |
| `apps/web/test/components/controls.test.tsx` | Modify | `inspector: "pro"` in `beforeEach`; toggle case. |
| `apps/web/e2e/helpers.ts` | Modify | `asPro(page)`. |
| `apps/web/e2e/simple.spec.ts` | Create | Simple end-to-end. |
| `apps/web/e2e/{controls,keyboard,render,privacy,a11y}.spec.ts` | Modify | `asPro` where Pro controls are driven; a11y Pro audits. |

`ImageWorkspace`, `OutputPane`, `ExportBar`, `useRenderLoop`, `controller.ts`, the worker, the
engine, `/text` and `mascot/*` are not modified.

---

## Task 1: Presets module

**Spec:** §4.1, §9.2. **Files:** Create `apps/web/src/state/presets.ts`,
`apps/web/test/state/presets.test.ts`.

- [ ] **Step 1: Write the failing test** — `apps/web/test/state/presets.test.ts`

```ts
import { BLOCK_SETS, COLOR_MODES, DEFAULT_OPTIONS, DITHERS, MODES, RAMPS } from "@asciilab/engine";
import { beforeEach, expect, test } from "vitest";
import { matchPreset, PRESET_IDS, PRESETS, STYLE_KEYS } from "../../src/state/presets.ts";
import { appStore } from "../../src/state/store.ts";

const st = () => appStore.getState();
beforeEach(() => st().resetAll());

test("every preset value is a real engine value", () => {
  const ramps: readonly string[] = Object.values(RAMPS);
  for (const id of PRESET_IDS) {
    const p = PRESETS[id];
    expect(MODES).toContain(p.mode);
    expect(DITHERS).toContain(p.dither);
    expect(COLOR_MODES).toContain(p.colorMode);
    expect(BLOCK_SETS).toContain(p.blockSet);
    expect(ramps).toContain(p.ramp);
  }
});

test("matchPreset finds each preset, and the engine defaults are Classic", () => {
  for (const id of PRESET_IDS) expect(matchPreset(PRESETS[id])).toBe(id);
  expect(matchPreset(DEFAULT_OPTIONS)).toBe("classic");
});

test("matchPreset returns null for a style that is no preset", () => {
  expect(matchPreset({ ...DEFAULT_OPTIONS, mode: "glyph" })).toBeNull();
  expect(matchPreset({ ...DEFAULT_OPTIONS, mode: "edge", ramp: RAMPS.long70 })).toBeNull();
});

test("presets differ pairwise on the style keys", () => {
  const keys = PRESET_IDS.map((id) => JSON.stringify(STYLE_KEYS.map((k) => PRESETS[id][k])));
  expect(new Set(keys).size).toBe(PRESET_IDS.length);
});

test("presets keep cols, invert and gamma; A → B → A restores A exactly", () => {
  st().setOptions({ cols: 200, invert: true, gamma: 2 });
  for (const id of PRESET_IDS) {
    st().setOptions(PRESETS[id]);
    const { cols, invert, gamma } = st().settings.options;
    expect({ cols, invert, gamma }).toEqual({ cols: 200, invert: true, gamma: 2 });
  }
  st().setOptions(PRESETS.braille);
  const a = st().settings;
  st().setOptions(PRESETS.sketch);
  st().setOptions(PRESETS.braille);
  expect(st().settings).toEqual(a);
});

test("applying Detailed re-derives the ramp preset", () => {
  st().setOptions(PRESETS.detailed);
  expect(st().settings.rampPreset).toBe("long70");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/state/presets.test.ts`
Expected: FAIL — `Failed to resolve import "../../src/state/presets.ts"`.

- [ ] **Step 3: Implement** — `apps/web/src/state/presets.ts`

```ts
import { RAMPS, type RenderOptions } from "@asciilab/engine";

/** The options a Simple style owns. A preset sets all five, so presets are mutually exclusive. */
export const STYLE_KEYS: readonly ["mode", "ramp", "dither", "colorMode", "blockSet"] = [
  "mode",
  "ramp",
  "dither",
  "colorMode",
  "blockSet",
] as const;
export type StyleKey = (typeof STYLE_KEYS)[number];
export type Style = Pick<RenderOptions, StyleKey>;

export const PRESET_IDS: readonly ["classic", "detailed", "braille", "blocks", "color", "sketch"] =
  ["classic", "detailed", "braille", "blocks", "color", "sketch"] as const;
export type PresetId = (typeof PRESET_IDS)[number];

/** Unused keys carry the engine default, so A → B → A restores A (spec §4.1). */
export const PRESETS: Readonly<Record<PresetId, Readonly<Style>>> = Object.freeze({
  classic: { mode: "tone", ramp: RAMPS.standard, dither: "none", colorMode: "none", blockSet: "quadrant" },
  detailed: { mode: "tone", ramp: RAMPS.long70, dither: "none", colorMode: "none", blockSet: "quadrant" },
  braille: { mode: "braille", ramp: RAMPS.standard, dither: "atkinson", colorMode: "none", blockSet: "quadrant" },
  blocks: { mode: "blocks", ramp: RAMPS.standard, dither: "floyd-steinberg", colorMode: "none", blockSet: "quadrant" },
  color: { mode: "blocks", ramp: RAMPS.standard, dither: "none", colorMode: "fg+bg", blockSet: "half" },
  sketch: { mode: "edge", ramp: RAMPS.standard, dither: "none", colorMode: "none", blockSet: "quadrant" },
});

/** The first preset whose five style values all equal `o`, else null. */
export function matchPreset(o: Style): PresetId | null {
  return PRESET_IDS.find((id) => STYLE_KEYS.every((k) => PRESETS[id][k] === o[k])) ?? null;
}
```

Run `pnpm biome check --write apps/web/src/state/presets.ts` to wrap the long preset lines.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm -C apps/web exec vitest run test/state/presets.test.ts && pnpm -C apps/web typecheck`
Expected: `6 passed`; `tsc` exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/state/presets.ts apps/web/test/state/presets.test.ts
git commit -m "feat(web): Simple style presets"
```

---

## Task 2: `inspector` view state + persistence

**Spec:** §3 (store, persistence), §6 (Reset all keeps the view), §9.2. **Files:** Create
`apps/web/src/state/inspector.ts`, `apps/web/test/state/inspector.test.ts`; modify
`apps/web/src/state/store.ts`.

- [ ] **Step 1: Write the failing test** — `apps/web/test/state/inspector.test.ts`

```ts
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { INSPECTOR_KEY, readInspector, writeInspector } from "../../src/state/inspector.ts";
import { appStore } from "../../src/state/store.ts";

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

test("readInspector: missing or garbage → simple; 'pro' → pro", () => {
  expect(readInspector()).toBe("simple");
  localStorage.setItem(INSPECTOR_KEY, "expert");
  expect(readInspector()).toBe("simple");
  localStorage.setItem(INSPECTOR_KEY, "pro");
  expect(readInspector()).toBe("pro");
});

test("readInspector: storage that throws → simple; writeInspector does not throw", () => {
  const denied = (): never => {
    throw new Error("denied");
  };
  vi.stubGlobal("localStorage", { getItem: denied, setItem: denied });
  expect(readInspector()).toBe("simple");
  expect(() => writeInspector("pro")).not.toThrow();
});

test("setInspector updates the store and writes asciilab.inspector", () => {
  appStore.getState().setInspector("pro");
  expect(appStore.getState().inspector).toBe("pro");
  expect(localStorage.getItem("asciilab.inspector")).toBe("pro");
  appStore.getState().setInspector("simple");
  expect(localStorage.getItem("asciilab.inspector")).toBe("simple");
});

test("resetAll leaves the inspector view unchanged", () => {
  appStore.getState().setInspector("pro");
  appStore.getState().resetAll();
  expect(appStore.getState().inspector).toBe("pro");
  appStore.getState().setInspector("simple");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/state/inspector.test.ts`
Expected: FAIL — `Failed to resolve import "../../src/state/inspector.ts"`.

- [ ] **Step 3: Implement** — `apps/web/src/state/inspector.ts`

```ts
/** Which inspector `/` shows. A UI preference: never in the URL, never touched by Reset all. */
export type InspectorMode = "simple" | "pro";

export const INSPECTOR_KEY = "asciilab.inspector";

export function readInspector(): InspectorMode {
  try {
    return localStorage.getItem(INSPECTOR_KEY) === "pro" ? "pro" : "simple";
  } catch {
    return "simple";
  }
}

export function writeInspector(mode: InspectorMode): void {
  try {
    localStorage.setItem(INSPECTOR_KEY, mode);
  } catch {
    // storage unavailable (private mode / disabled): the choice lives for this page only
  }
}
```

Then edit `apps/web/src/state/store.ts`:

1. Add the import after the `./sections.ts` import:
```ts
import { type InspectorMode, readInspector, writeInspector } from "./inspector.ts";
```
2. In `interface RuntimeState`, after `defaultCols: number;`:
```ts
  /** Simple or Pro inspector; a URL with Pro-only values forces Pro for the session only. */
  inspector: InspectorMode;
```
3. In `interface AppState`, after `setRuntime(patch: Partial<RuntimeState>): void;`:
```ts
  /** The user's toggle: sets the view and persists it (URL-forced Pro uses setRuntime). */
  setInspector(mode: InspectorMode): void;
```
4. In `INITIAL_RUNTIME`, after `defaultCols: DEFAULT_OPTIONS.cols,`:
```ts
  inspector: "simple",
```
5. In the `createStore` initialiser, replace `  ...INITIAL_RUNTIME,` with:
```ts
  ...INITIAL_RUNTIME,
  inspector: readInspector(),
```
6. After the `setRuntime: (patch) => set(patch),` line:
```ts
  setInspector: (mode) => {
    writeInspector(mode);
    set({ inspector: mode });
  },
```
`resetAll`/`resetRender` only replace `settings`, so the view survives them unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm -C apps/web exec vitest run test/state && pnpm -C apps/web typecheck`
Expected: every `test/state/*` file passes (the new 4 included); `tsc` exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/state/inspector.ts apps/web/src/state/store.ts apps/web/test/state/inspector.test.ts
git commit -m "feat(web): persisted Simple/Pro inspector view"
```

---

## Task 3: `isSimple` + URL-forced session Pro

**Spec:** §3 (URL rule, `isSimple`, `SIMPLE_URL_KEYS`), §11 urlState/urlSync. Decisions D1, D2.
**Files:** Modify `apps/web/src/state/urlState.ts`, `apps/web/test/state/urlState.test.ts`,
`apps/web/test/state/urlSync.test.tsx`.

- [ ] **Step 1: Write the failing tests**

Append to `apps/web/test/state/urlState.test.ts` (and add `isSimple` to its `urlState.ts` import):

```ts
const COLS = DEFAULT_OPTIONS.cols;
const simple = (qs: string): boolean => isSimple(parseSettings(qs), COLS);

test("isSimple: defaults and Simple-expressible links", () => {
  expect(isSimple(DEFAULT_SETTINGS, COLS)).toBe(true);
  expect(simple("?m=braille&d=atkinson&c=90&i=1")).toBe(true);
  expect(simple("?m=blocks&col=fg%2Bbg&bs=half")).toBe(true);
  expect(simple("?b=0")).toBe(true); // default value: not serialised
});

test("isSimple: Pro-only values or a style that is no preset", () => {
  for (const qs of ["?b=0.3", "?r=ab", "?m=edge&rc=long70", "?bg=light", "?fs=14"]) {
    expect(simple(qs), qs).toBe(false);
  }
});
```

Append to `apps/web/test/state/urlSync.test.tsx` (add `INSPECTOR_KEY` import from
`../../src/state/inspector.ts`):

```ts
test("useUrlSync: a Pro-only link forces Pro for the session without persisting", () => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  appStore.getState().setRuntime({ inspector: "simple" });
  const unmount = mount(fakeEnv("?b=0.3"));
  expect(appStore.getState().inspector).toBe("pro");
  expect(localStorage.getItem(INSPECTOR_KEY)).toBeNull();
  unmount();
});

test("useUrlSync: a Simple link keeps the current view", () => {
  window.history.replaceState(null, "", "/");
  appStore.getState().setRuntime({ inspector: "simple" });
  const unmount = mount(fakeEnv("?m=braille&d=atkinson"));
  expect(appStore.getState().inspector).toBe("simple");
  unmount();
});

test("useUrlSync: entering / with no query never forces Pro (in-app navigation)", () => {
  window.history.replaceState(null, "", "/");
  const s = appStore.getState().settings;
  appStore.getState().setSettings({ ...s, options: { ...s.options, gamma: 2 } });
  appStore.getState().setRuntime({ inspector: "simple" });
  const unmount = mount(fakeEnv(""));
  expect(appStore.getState().inspector).toBe("simple");
  unmount();
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm -C apps/web exec vitest run test/state/urlState.test.ts test/state/urlSync.test.tsx`
Expected: FAIL — `isSimple is not a function` / `SyntaxError … does not provide an export named
'isSimple'`, and the Pro-only case reports `expected 'simple' to be 'pro'`.

- [ ] **Step 3: Implement** — `apps/web/src/state/urlState.ts`

1. Add the import below the `./store.ts` import (the file's own local `PRESETS` is the ramp-preset
   list; only `matchPreset` is imported, so nothing collides):
```ts
import { matchPreset } from "./presets.ts";
```
2. After `serializeSettings`, add:
```ts
/** The query keys Simple can write: style presets, Size and Invert (spec §3). */
export const SIMPLE_URL_KEYS: ReadonlySet<string> = new Set(["m", "rc", "d", "col", "bs", "c", "i"]);

/** True when Simple can show `s` exactly: a preset matches and nothing Pro-only is in the URL. */
export function isSimple(s: Settings, defaultCols: number): boolean {
  if (matchPreset(s.options) === null) return false;
  return ENTRIES.every((e) => !relevant(e, s, defaultCols) || SIMPLE_URL_KEYS.has(e.key));
}
```
3. In `useUrlSync`, replace
```ts
    const { settings, setSettings } = appStore.getState();
    setSettings(parseSettings(env.location.search, settings));
    write();
```
with
```ts
    const { settings, setSettings } = appStore.getState();
    setSettings(parseSettings(env.location.search, settings));
    // A shared link with Pro-only values opens Pro for this session; the stored choice is kept.
    const parsed = appStore.getState();
    if (env.location.search !== "" && !isSimple(parsed.settings, parsed.defaultCols)) {
      parsed.setRuntime({ inspector: "pro" });
    }
    write();
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm -C apps/web exec vitest run test/state && pnpm -C apps/web typecheck`
Expected: all `test/state/*` pass (2 + 3 new cases); `tsc` exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/state/urlState.ts apps/web/test/state/urlState.test.ts apps/web/test/state/urlSync.test.tsx
git commit -m "feat(web): links with Pro-only values open the Pro inspector"
```

---

## Task 4: Thumbnail pipeline (`useThumbnails`)

**Spec:** §5 (worker, source frame, options, scheduling, cache, mount), §9.2, §12. Decisions D5–D9.
**Files:** Create `apps/web/src/app/useThumbnails.ts`, `apps/web/test/app/thumbnails.test.tsx`.

The fake client is an in-memory implementation of `RenderClient` that runs the real engine
`render()` on the kept frame — not a mock — so tile buffers are genuine.

- [ ] **Step 1: Write the failing test** — `apps/web/test/app/thumbnails.test.tsx` (part 1 of 2)

```tsx
import { type CellBuffer, type Frame, type RenderOptions, render } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { RenderClient } from "../../src/app/controller.ts";
import {
  resetThumbnails,
  shrinkFrame,
  type Thumbnails,
  thumbDeps,
  useThumbnails,
} from "../../src/app/useThumbnails.ts";
import { PRESET_IDS, PRESETS } from "../../src/state/presets.ts";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** In-memory RenderClient: keeps the last frame like EngineClient; `manual` holds each reply. */
class FakeClient implements RenderClient {
  readonly calls: { sentFrame: boolean; options: RenderOptions }[] = [];
  readonly held: (() => void)[] = [];
  manual = false;
  inFlight = 0;
  maxInFlight = 0;
  #frame: Frame | null = null;
  async render(frame: Frame | null, options: RenderOptions): Promise<CellBuffer | null> {
    if (frame !== null) this.#frame = frame;
    this.calls.push({ sentFrame: frame !== null, options });
    this.maxInFlight = Math.max(this.maxInFlight, ++this.inFlight);
    if (this.manual) await new Promise<void>((r) => this.held.push(r));
    else await Promise.resolve();
    this.inFlight--;
    if (this.#frame === null) throw new Error("no frame");
    return render(this.#frame, options);
  }
}

const original = thumbDeps.client;
let fake: FakeClient;
let root: Root;
let latest: Thumbnails | null = null;
function Probe(): null {
  latest = useThumbnails();
  return null;
}
const flush = (): Promise<void> =>
  act(async () => {
    for (let i = 0; i < 100; i++) await Promise.resolve();
  });
const advance = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  resetThumbnails();
  fake = new FakeClient();
  thumbDeps.client = () => fake;
  appStore.getState().resetAll();
  appStore.getState().setRuntime({ source: null, cells: null, status: "idle" });
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
});

afterEach(() => {
  act(() => root.unmount());
  thumbDeps.client = original;
  vi.useRealTimers();
});

test("shrinkFrame point-samples to the long edge and keeps small frames as they are", () => {
  const data = new Uint8ClampedArray(256 * 128 * 4);
  for (let x = 0; x < 256; x++) data[x * 4] = x; // red = column index on row 0
  const out = shrinkFrame({ width: 256, height: 128, data }, 128);
  expect([out.width, out.height]).toEqual([128, 64]);
  expect([out.data[0], out.data[127 * 4]]).toEqual([0, 254]);
  const small = { width: 64, height: 32, data: new Uint8ClampedArray(64 * 32 * 4) };
  expect(shrinkFrame(small, 128)).toBe(small);
});
```

Part 2 of 2 (append to the same file):

```tsx
test("150 ms after settling, six presets render one at a time at 24 cols; frame sent once", async () => {
  await advance(149);
  expect(fake.calls).toHaveLength(0);
  await advance(1);
  await flush();
  expect(fake.calls.map((c) => c.options.mode)).toEqual(PRESET_IDS.map((id) => PRESETS[id].mode));
  expect(fake.calls.every((c) => c.options.cols === 24)).toBe(true);
  expect(fake.calls.map((c) => c.sentFrame)).toEqual([true, false, false, false, false, false]);
  expect(fake.maxInFlight).toBe(1);
  expect(PRESET_IDS.every((id) => latest?.[id] != null)).toBe(true);
});

test("changing only Size re-renders nothing; a tone change re-renders all six", async () => {
  await advance(150);
  await flush();
  act(() => appStore.getState().setOptions({ cols: 60 }));
  await advance(300);
  await flush();
  expect(fake.calls).toHaveLength(6);
  act(() => appStore.getState().setOptions({ gamma: 2 }));
  await advance(150);
  await flush();
  expect(fake.calls).toHaveLength(12);
  expect(fake.calls[11]?.options.gamma).toBe(2);
});

test("a new main render stops the batch after its current tile; finished tiles stay cached", async () => {
  // source stays null: with D7 the status flip alone unsettles and cleans up the effect.
  fake.manual = true;
  await advance(150); // batch A starts: classic sent (with the scene frame) and held
  expect(fake.calls).toHaveLength(1);
  expect(fake.calls[0]?.sentFrame).toBe(true);
  act(() => appStore.getState().setRuntime({ status: "rendering" })); // cleanup: A.live = false
  await advance(300); // unsettled: no new timer, no new batch
  expect(fake.calls).toHaveLength(1);
  fake.held.shift()?.(); // classic resolves → cached; A is stale, so not shown, and A stops
  await flush();
  expect(fake.calls).toHaveLength(1);
  expect(latest?.classic).toBeNull();
  act(() => appStore.getState().setRuntime({ status: "idle" })); // settled again: new timer
  await advance(150); // batch B: classic from cache (shown), detailed sent options-only, held
  expect(fake.calls).toHaveLength(2);
  expect(fake.calls[1]?.options.ramp).toBe(PRESETS.detailed.ramp);
  expect(fake.calls[1]?.sentFrame).toBe(false);
  expect(latest?.classic).not.toBeNull();
  expect(latest?.detailed).toBeNull();
});

test("no thumbnails while the demo is loading", async () => {
  act(() => appStore.getState().setRuntime({ status: "loading" }));
  await advance(500);
  expect(fake.calls).toHaveLength(0);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/app/thumbnails.test.tsx`
Expected: FAIL — `Failed to resolve import "../../src/app/useThumbnails.ts"`.

- [ ] **Step 3: Implement** — `apps/web/src/app/useThumbnails.ts` (part 1 of 2)

```ts
import type { CellBuffer, Frame } from "@asciilab/engine";
import { useEffect, useState } from "react";
import { scene } from "../pages/samples.ts";
import { PRESET_IDS, PRESETS, type PresetId, STYLE_KEYS } from "../state/presets.ts";
import { type AppState, appStore, effectiveOptions, useAppStore } from "../state/store.ts";
import { EngineClient } from "../worker/client.ts";
import { getFrame, hasFrame, type RenderClient, useFrameVersion } from "./controller.ts";

export type Thumbnails = Readonly<Record<PresetId, CellBuffer | null>>;

const THUMB_COLS = 24;
const THUMB_EDGE = 128;
const DELAY_MS = 150;
const STYLE_SET: ReadonlySet<string> = new Set(STYLE_KEYS);
const EMPTY: Thumbnails = Object.freeze({
  classic: null,
  detailed: null,
  braille: null,
  blocks: null,
  color: null,
  sketch: null,
});

/** Seam replaced in tests. A dedicated client: the main one is latest-wins and would be superseded. */
export const thumbDeps: { client(): RenderClient } = { client: () => new EngineClient() };

let client: RenderClient | null = null;
/** Frame key the thumbnail client holds; options-only requests after that. */
let sentFrame: string | null = null;
/** One batch: `${frameKey}:${base}` → finished tiles (partial batches resume). */
let cache: { key: string; tiles: Partial<Record<PresetId, CellBuffer>> } | null = null;
let sceneFrame: Frame | null = null;

/** Test-only: forget the client, the frame it holds and the cached batch. */
export function resetThumbnails(): void {
  client = null;
  sentFrame = null;
  cache = null;
}

/** Shrink to `longEdge` px on the long side by nearest-pixel sampling; smaller frames pass through. */
export function shrinkFrame(f: Frame, longEdge: number): Frame {
  const scale = longEdge / Math.max(f.width, f.height);
  if (scale >= 1) return f;
  // ponytail: point sampling, area-average if thumbnails alias
  const width = Math.max(1, Math.round(f.width * scale));
  const height = Math.max(1, Math.round(f.height * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(f.height - 1, Math.floor(y / scale));
    for (let x = 0; x < width; x++) {
      const s = (sy * f.width + Math.min(f.width - 1, Math.floor(x / scale))) * 4;
      data.set(f.data.subarray(s, s + 4), (y * width + x) * 4);
    }
  }
  return { width, height, data };
}
```

Part 2 of 2 (append to the same file):

```ts
/** Idle with a finished render (or no source): any `loading`/`rendering` unsettles (D7). */
const isSettled = (s: AppState): boolean =>
  s.status === "idle" && (s.source === null || s.cells !== null);

/** Tile options minus the style keys (cols fixed): the part of the batch key the store drives. */
const thumbBase = (s: AppState): string =>
  JSON.stringify(
    Object.entries({ ...effectiveOptions(s), cols: THUMB_COLS }).filter(([k]) => !STYLE_SET.has(k)),
  );

function sourceFrame(): Frame {
  const frame = hasFrame() ? getFrame() : null;
  sceneFrame ??= scene(THUMB_EDGE, 96);
  return shrinkFrame(frame ?? sceneFrame, THUMB_EDGE);
}

interface Batch {
  readonly key: string;
  readonly frameKey: string;
  live(): boolean;
  show(id: PresetId, cells: CellBuffer): void;
}

/** Render the batch's missing tiles one at a time; stop after the current tile once stale. */
async function runBatch(b: Batch): Promise<void> {
  if (cache?.key !== b.key) cache = { key: b.key, tiles: {} };
  const { tiles } = cache;
  client ??= thumbDeps.client();
  for (const id of PRESET_IDS) {
    if (!b.live()) return;
    const done = tiles[id];
    if (done !== undefined) {
      b.show(id, done);
      continue;
    }
    const frame = sentFrame === b.frameKey ? null : sourceFrame();
    sentFrame = b.frameKey;
    const options = { ...effectiveOptions(appStore.getState()), ...PRESETS[id], cols: THUMB_COLS };
    let cells: CellBuffer | null;
    try {
      cells = await client.render(frame, options);
    } catch {
      // Decorative output: a failed tile stays empty; resend the frame next batch.
      sentFrame = null;
      return;
    }
    if (cells === null) return; // superseded by a newer batch on the same client
    tiles[id] = cells;
    if (b.live()) b.show(id, cells);
  }
}

/** Six preset previews of the current image (scene fallback), rendered off the main client. */
export function useThumbnails(): Thumbnails {
  const settled = useAppStore(isSettled);
  const base = useAppStore(thumbBase);
  const frameVersion = useFrameVersion();
  const [tiles, setTiles] = useState<Thumbnails>(() => ({ ...EMPTY, ...cache?.tiles }));
  useEffect(() => {
    if (!settled) return;
    const frameKey = hasFrame() ? `f${frameVersion}` : "scene";
    let live = true;
    const timer = setTimeout(() => {
      void runBatch({
        key: `${frameKey}:${base}`,
        frameKey,
        live: () => live,
        show: (id, cells) => setTiles((t) => ({ ...t, [id]: cells })),
      });
    }, DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [settled, base, frameVersion]);
  return tiles;
}
```

Run `pnpm biome check --write apps/web/src/app/useThumbnails.ts` once to apply import wrapping.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm -C apps/web exec vitest run test/app/thumbnails.test.tsx && pnpm -C apps/web typecheck && pnpm biome check apps/web/src/app/useThumbnails.ts apps/web/test/app/thumbnails.test.tsx`
Expected: `5 passed`; `tsc` exits 0; Biome `No fixes applied`.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/useThumbnails.ts apps/web/test/app/thumbnails.test.tsx
git commit -m "feat(web): style thumbnails on a dedicated engine client"
```

---

## Task 5: Copy + `StylePicker`

**Spec:** §4.2, §5 Display, §8, §10 (Style). Decisions D3, D4, D5. **Files:** Modify
`apps/web/src/strings.ts`, `apps/web/src/components/ui/Segmented.tsx`; create
`apps/web/src/components/Controls/StylePicker.tsx`, `apps/web/test/components/simplePanel.test.tsx`.

- [ ] **Step 1: Append the copy and export `STEP`**

In `apps/web/src/strings.ts`, insert after the closing `},` of `help` and before `} as const;`:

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

In `apps/web/src/components/ui/Segmented.tsx`, change `const STEP: Readonly<Record<string, number>> = {`
to `export const STEP: Readonly<Record<string, number>> = {` (no other change).

- [ ] **Step 2: Write the failing test** — `apps/web/test/components/simplePanel.test.tsx`

```tsx
import { type Frame, render } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resetThumbnails, thumbDeps } from "../../src/app/useThumbnails.ts";
import { StylePicker } from "../../src/components/Controls/StylePicker.tsx";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const s = strings.simple;
const originalClient = thumbDeps.client;
let container: HTMLDivElement;
let root: Root;

const radios = (): HTMLButtonElement[] => [
  ...container.querySelectorAll<HTMLButtonElement>('[role="radiogroup"] [role="radio"]'),
];
/** The visible label (last child); the thumbnail text is aria-hidden and excluded. */
const nameOf = (b: HTMLButtonElement): string => b.lastElementChild?.textContent ?? "";
const radio = (name: string): HTMLButtonElement =>
  radios().find((b) => nameOf(b) === name) ??
  (() => {
    throw new Error(`missing radio ${name}`);
  })();
const checkedNames = (): string[] =>
  radios().filter((b) => b.getAttribute("aria-checked") === "true").map(nameOf);
const press = (el: HTMLElement, key: string): void =>
  act(() => el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
const mountPicker = (): void => act(() => root.render(<StylePicker />));

beforeEach(() => {
  resetThumbnails();
  // In-memory client over the real engine: keeps the last frame, like EngineClient.
  let kept: Frame | null = null;
  thumbDeps.client = () => ({
    render: async (frame, options) => {
      kept = frame ?? kept;
      return kept === null ? null : render(kept, options);
    },
  });
  appStore.getState().resetAll();
  appStore.getState().setRuntime({ source: null, cells: null, status: "idle" });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  thumbDeps.client = originalClient;
  vi.useRealTimers();
});

test("six labelled radios; defaults check Classic, the single tab stop", () => {
  mountPicker();
  const group = container.querySelector('[role="radiogroup"]');
  const labelId = group?.getAttribute("aria-labelledby") ?? "";
  expect(document.getElementById(labelId)?.textContent).toBe(s.style);
  expect(radios().map(nameOf)).toEqual(Object.values(s.styles));
  expect(checkedNames()).toEqual([s.styles.classic]);
  expect(radios().filter((b) => b.tabIndex === 0)).toEqual([radio(s.styles.classic)]);
});

test("clicking Sketch applies the edge preset", () => {
  mountPicker();
  act(() => radio(s.styles.sketch).click());
  expect(appStore.getState().settings.options.mode).toBe("edge");
  expect(checkedNames()).toEqual([s.styles.sketch]);
});

test("arrows move and select with wrap; Home/End jump", () => {
  mountPicker();
  press(radio(s.styles.classic), "ArrowRight");
  expect(checkedNames()).toEqual([s.styles.detailed]);
  expect(document.activeElement).toBe(radio(s.styles.detailed));
  press(radio(s.styles.detailed), "End");
  expect(appStore.getState().settings.options.mode).toBe("edge");
  press(radio(s.styles.sketch), "ArrowDown");
  expect(checkedNames()).toEqual([s.styles.classic]);
  press(radio(s.styles.classic), "ArrowLeft");
  expect(checkedNames()).toEqual([s.styles.sketch]);
  press(radio(s.styles.sketch), "Home");
  expect(checkedNames()).toEqual([s.styles.classic]);
});
```

Append to the same file:

```tsx
test("a style that is no preset: nothing checked, Custom chip, first tile tabbable", () => {
  appStore.getState().setOptions({ mode: "glyph" });
  mountPicker();
  expect(checkedNames()).toEqual([]);
  expect(container.textContent).toContain(s.custom);
  expect(radio(s.styles.classic).tabIndex).toBe(0);
});

test("Pro-only values: caption describes the group; Reset all clears it", () => {
  appStore.getState().setOptions({ gamma: 2 });
  mountPicker();
  const group = container.querySelector('[role="radiogroup"]');
  const caption = document.getElementById(group?.getAttribute("aria-describedby") ?? "");
  expect(caption?.textContent).toBe(s.proActive);
  expect(checkedNames()).toEqual([s.styles.classic]);
  act(() => appStore.getState().resetAll());
  expect(group?.hasAttribute("aria-describedby")).toBe(false);
});

test("thumbnails draw into the tiles: text for mono styles, spans for Color", async () => {
  vi.useFakeTimers();
  mountPicker();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(150);
    for (let i = 0; i < 100; i++) await Promise.resolve();
  });
  const thumbs = [...container.querySelectorAll<HTMLElement>("[data-thumb] > span")];
  expect(thumbs).toHaveLength(6);
  expect(thumbs.every((t) => (t.textContent ?? "").trim().length > 0)).toBe(true);
  expect(thumbs[4]?.querySelector("span")).not.toBeNull(); // Color: engine spans
  expect(thumbs[0]?.children).toHaveLength(0); // Classic: one text node
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `pnpm -C apps/web exec vitest run test/components/simplePanel.test.tsx`
Expected: FAIL — `Failed to resolve import "../../src/components/Controls/StylePicker.tsx"`.

- [ ] **Step 4: Implement** — `apps/web/src/components/Controls/StylePicker.tsx`

```tsx
import { type CellBuffer, type RenderOptions, toHtml, toText } from "@asciilab/engine";
import { Check } from "@phosphor-icons/react";
import { type JSX, type KeyboardEvent, useId, useLayoutEffect, useRef } from "react";
import { useThumbnails } from "../../app/useThumbnails.ts";
import { matchPreset, PRESET_IDS, PRESETS } from "../../state/presets.ts";
import { useAppStore } from "../../state/store.ts";
import { isSimple } from "../../state/urlState.ts";
import { strings } from "../../strings.ts";
import { stripPreWrapper } from "../OutputPane.tsx";
import { labelClass } from "../ui/Button.tsx";
import { Chip } from "../ui/Chip.tsx";
import { STEP } from "../ui/Segmented.tsx";

const t = strings.simple;

/** One tile's preview: plain text, or the engine's coloured spans (as OutputPane does). */
function Thumb(props: {
  cells: CellBuffer | null;
  colorMode: RenderOptions["colorMode"];
}): JSX.Element {
  const ref = useRef<HTMLSpanElement>(null);
  const { cells, colorMode } = props;
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    if (cells === null) el.textContent = "";
    else if (colorMode === "none") el.textContent = toText(cells);
    else el.innerHTML = stripPreWrapper(toHtml(cells, { inline: true, colorMode }));
  }, [cells, colorMode]);
  return (
    <span
      aria-hidden="true"
      data-thumb
      className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-10 bg-bg font-mono text-[6px] leading-[1.2] text-text"
    >
      <span ref={ref} className="whitespace-pre" />
    </span>
  );
}

/** Roving-focus target for `key` from tile `at` of `n`, or null for keys the group ignores. */
function target(key: string, at: number, n: number): number | null {
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  const step = STEP[key];
  return step === undefined ? null : (((at + step) % n) + n) % n;
}
```

Append to the same file:

```tsx
/**
 * Six preset tiles as one radiogroup (spec §4.2, §10). State = `surface-2` wash + check glyph;
 * arrows move and select (wrapping), Home/End jump. No match → nothing checked + "Custom" chip.
 */
export function StylePicker(): JSX.Element {
  const labelId = useId();
  const captionId = useId();
  const settings = useAppStore((s) => s.settings);
  const defaultCols = useAppStore((s) => s.defaultCols);
  const setOptions = useAppStore((s) => s.setOptions);
  const tiles = useThumbnails();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const checked = matchPreset(settings.options);
  const proActive = checked !== null && !isSimple(settings, defaultCols);
  const tabStop = checked === null ? 0 : PRESET_IDS.indexOf(checked);

  const select = (i: number): void => {
    const id = PRESET_IDS[i];
    if (id === undefined) return;
    setOptions(PRESETS[id]);
    refs.current[i]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    const at = refs.current.findIndex((el) => el === e.target);
    const next = target(e.key, at, PRESET_IDS.length);
    if (next === null) return;
    e.preventDefault();
    select(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-7 items-center justify-between gap-3">
        <span id={labelId} className={labelClass}>
          {t.style}
        </span>
        {checked === null && <Chip>{t.custom}</Chip>}
      </div>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={proActive ? captionId : undefined}
        onKeyDown={onKeyDown}
        className="grid grid-cols-3 gap-2"
      >
        {PRESET_IDS.map((id, i) => {
          const on = id === checked;
          return (
            // biome-ignore lint/a11y/useSemanticElements: thumbnail tiles; roving focus + aria-checked give native radio semantics
            <button
              key={id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={i === tabStop ? 0 : -1}
              onClick={() => select(i)}
              className="flex min-h-[88px] min-w-0 flex-col gap-1.5 rounded-14 p-1.5 text-left transition-[background-color,scale] duration-120 ease-out hover:bg-surface-2/60 active:scale-[.97] aria-checked:bg-surface-2 aria-checked:hover:bg-surface-2"
            >
              <Thumb cells={tiles[id]} colorMode={PRESETS[id].colorMode} />
              <span className="flex items-center gap-1 text-caption text-text">
                {t.styles[id]}
                {on && <Check size={14} weight="bold" aria-hidden="true" />}
              </span>
            </button>
          );
        })}
      </div>
      {proActive && (
        <p id={captionId} className="text-caption text-text-2">
          {t.proActive}
        </p>
      )}
    </div>
  );
}
```

`refs.current.findIndex((el) => el === e.target)` compares element identity (no cast); a key on
a non-tile target yields `at = -1`, and `target` still lands on a valid index.

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm -C apps/web exec vitest run test/components/simplePanel.test.tsx && pnpm -C apps/web typecheck && pnpm biome check apps/web/src apps/web/test`
Expected: `6 passed`; `tsc` exits 0; Biome `No fixes applied`.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/strings.ts apps/web/src/components/ui/Segmented.tsx apps/web/src/components/Controls/StylePicker.tsx apps/web/test/components/simplePanel.test.tsx
git commit -m "feat(web): Style picker with live preset thumbnails"
```

---

## Task 6: `SimplePanel`, the Simple | Pro toggle, DESIGN.md

**Spec:** §4 order, §4.3, §4.4, §6, §10 (toggle, focus order), §11 component tests, §9.1 DESIGN.md.
Decisions D10, D11. **Files:** Create `apps/web/src/components/Controls/SimplePanel.tsx`; modify
`apps/web/src/components/Controls/Controls.tsx`, `apps/web/DESIGN.md`,
`apps/web/test/components/controls.test.tsx`.

- [ ] **Step 1: Write the failing tests** — `apps/web/test/components/controls.test.tsx`

1. In `beforeEach`, after `appStore.getState().resetAll();` add:
```tsx
  appStore.getState().setRuntime({ inspector: "pro" });
```
(the existing 14 tests drive Pro sections; their assertions are unchanged).

2. Append:
```tsx
const viewRadio = (name: string): HTMLButtonElement =>
  [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(
    (b) => b.textContent === name && b.closest("[data-section]") === null,
  ) ??
  (() => {
    throw new Error(`missing view radio ${name}`);
  })();
/** Style tiles carry their label in the last child (the thumbnail before it is aria-hidden). */
const styleTile = (name: string): HTMLButtonElement =>
  [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(
    (b) => b.lastElementChild?.textContent === name,
  ) ??
  (() => {
    throw new Error(`missing style tile ${name}`);
  })();

test("Simple view: Style, Size and Invert only", () => {
  appStore.getState().setRuntime({ inspector: "simple" });
  mount();
  expect(container.querySelector("[data-section]")).toBeNull();
  expect(viewRadio(strings.inspector.simple).getAttribute("aria-checked")).toBe("true");
  expect(q('[role="slider"]').getAttribute("aria-label")).toBe(strings.simple.size);
  const invert = q<HTMLInputElement>('input[role="switch"]');
  act(() => invert.click());
  expect(appStore.getState().settings.options.invert).toBe(true);
});

test("toggling Pro shows the sections with the values the last preset set, and persists", () => {
  appStore.getState().setRuntime({ inspector: "simple" });
  mount();
  act(() => styleTile(strings.simple.styles.braille).click());
  act(() => viewRadio(strings.inspector.pro).click());
  expect(appStore.getState().inspector).toBe("pro");
  expect(localStorage.getItem("asciilab.inspector")).toBe("pro");
  expect(radio("mode", strings.controls.modes.braille).getAttribute("aria-checked")).toBe("true");
  expect(container.querySelectorAll("[data-section]").length).toBeGreaterThanOrEqual(6);
  q('[data-section="dither"]'); // the Dither section is back (its Radix value text is portal-driven)
  expect(appStore.getState().settings.options.dither).toBe("atkinson");
});

test("the sheet body (titled=false) still starts with the view toggle", () => {
  act(() => root.render(<Controls titled={false} />));
  expect(container.querySelector("h2")).toBeNull();
  expect(container.querySelector('[role="radiogroup"]')?.getAttribute("aria-label")).toBe(
    strings.inspector.label,
  );
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm -C apps/web exec vitest run test/components/controls.test.tsx`
Expected: the 14 existing tests pass; the 3 new ones FAIL (`missing view radio Simple` /
`expected '…' to be 'Controls view'`).

- [ ] **Step 3: Implement**

`apps/web/src/components/Controls/SimplePanel.tsx`:

```tsx
import type { JSX } from "react";
import { useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { Slider } from "../ui/Slider.tsx";
import { Switch } from "../ui/Switch.tsx";
import { StylePicker } from "./StylePicker.tsx";

const t = strings.simple;

/** Simple inspector: Style, Size, Invert — each an ordinary `settings.options` edit (spec §4). */
export function SimplePanel(): JSX.Element {
  const cols = useAppStore((s) => s.settings.options.cols);
  const invert = useAppStore((s) => s.settings.options.invert);
  const setOptions = useAppStore((s) => s.setOptions);
  return (
    <div className="flex flex-col gap-4 border-t border-line px-3 pt-3 pb-4">
      <StylePicker />
      <Slider
        label={t.size}
        value={cols}
        min={8}
        max={400}
        step={1}
        format={t.sizeValue}
        onChange={(v) => setOptions({ cols: v })}
      />
      <Switch label={t.invert} checked={invert} onChange={(v) => setOptions({ invert: v })} />
    </div>
  );
}
```

`apps/web/src/components/Controls/Controls.tsx`:

1. Imports — add:
```tsx
import type { InspectorMode } from "../../state/inspector.ts";
import { Segmented, type SegmentedOption } from "../ui/Segmented.tsx";
import { SimplePanel } from "./SimplePanel.tsx";
```
2. Below `ResetAllButton`, add:
```tsx
const VIEW_OPTIONS = [
  { value: "simple", label: strings.inspector.simple },
  { value: "pro", label: strings.inspector.pro },
] as const satisfies readonly SegmentedOption<InspectorMode>[];

/** Simple | Pro. Toggling persists the choice and never resets values (spec §6). */
function InspectorToggle(): JSX.Element {
  const inspector = useAppStore((s) => s.inspector);
  const setInspector = useAppStore((s) => s.setInspector);
  return (
    <Segmented
      label={strings.inspector.label}
      hideLabel
      value={inspector}
      options={VIEW_OPTIONS}
      onChange={setInspector}
    />
  );
}
```
3. Replace the body of `Controls` (from `const titled` to the closing `</aside>`) with:
```tsx
  const titled = props.titled !== false;
  const simple = useAppStore((s) => s.inspector === "simple");
  return (
    <aside aria-label={strings.controls.heading}>
      {titled ? (
        <div className="flex min-h-14 items-center justify-between gap-3 px-3">
          <h2 className="text-h3">{strings.controls.heading}</h2>
          <div className="min-w-0 max-w-40 flex-1">
            <InspectorToggle />
          </div>
          <ResetAllButton />
        </div>
      ) : (
        <div className="px-3 pb-3">
          <InspectorToggle />
        </div>
      )}
      {simple ? (
        <SimplePanel />
      ) : (
        <>
          <ModeSection />
          <SizeSection />
          <ColorSection />
          <CharactersSection />
          <ToneSection />
          <DitherSection />
          <ModeSpecificSection />
        </>
      )}
    </aside>
  );
```
4. Update the doc comment above `Controls` to: "The render inspector: Simple (style, size, invert)
   or Pro (all seven sections). `titled={false}` drops the title row; the sheet shows the title and
   Reset all, and the view toggle becomes the first body row."

`apps/web/DESIGN.md` — in the "Component vocabulary" paragraph, insert before ` · Kbd · Chip.`:
```md
 · StylePicker (Controls/StylePicker: 3×2 thumbnail radiogroup, roving focus; state = `surface-2` wash + check glyph, never a coloured border; thumbnails `aria-hidden`, static)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`
Expected: whole web suite green (controls 17, simplePanel 6, thumbnails 5, state files);
`tsc` exits 0; Biome `No fixes applied`.

- [ ] **Step 5: Manual look (dev server, not a dist build)**

Run: `pnpm -C apps/web dev`, open `http://localhost:5173/` at 1280 px and 390 px, dark and light.
Expected: header `Controls · Simple|Pro · Reset all` on one row without truncation; six tiles fill
in ~150 ms after the demo render; Color tile shows coloured cells; selected tile = wash + check;
phone sheet ("Adjust") opens with the toggle as its first row.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/Controls/SimplePanel.tsx apps/web/src/components/Controls/Controls.tsx apps/web/DESIGN.md apps/web/test/components/controls.test.tsx
git commit -m "feat(web): Simple inspector by default, Pro one toggle away"
```

---

## Task 7: End-to-end — Simple spec, `asPro` in Pro-driving specs, axe in both views

**Spec:** §11 E2E, §10. Decisions D13–D15. **Files:** Modify `apps/web/e2e/helpers.ts`,
`apps/web/e2e/controls.spec.ts`, `apps/web/e2e/keyboard.spec.ts`, `apps/web/e2e/render.spec.ts`,
`apps/web/e2e/privacy.spec.ts`, `apps/web/e2e/a11y.spec.ts`; create `apps/web/e2e/simple.spec.ts`.
`export`, `mascot`, `text`, `shell`, `errors`, `visual` specs are not touched.

- [ ] **Step 1: `asPro` helper** — append to `apps/web/e2e/helpers.ts`:

```ts
/** Store the Pro inspector choice before any page script runs (call before `goto`). */
export async function asPro(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem("asciilab.inspector", "pro"));
}
```

- [ ] **Step 2: Put the Pro-driving specs in Pro** (assertions unchanged)

- `controls.spec.ts`, `keyboard.spec.ts`, `render.spec.ts`: import `asPro` alongside
  `gotoAndSettle` (`import { asPro, gotoAndSettle } from "./helpers.ts";`) and make the first line
  of the top-level `test.beforeEach` body `await asPro(page);` (before `gotoAndSettle`). The
  top-level hook also covers `render.spec.ts`'s "phone layout at 390×844" describe (Columns slider
  in the sheet).
- `privacy.spec.ts`: import `asPro` the same way and add, after the imports' helper functions and
  before the first `test(`:
```ts
test.beforeEach(async ({ page }) => {
  await asPro(page); // exerciseControls drives every Pro control
});
```

- [ ] **Step 3: Run the touched specs to confirm they still pass in Pro**

Run: `pnpm -C apps/web exec playwright test controls keyboard render privacy --project=chromium`
Expected: all pass (the `webServer` builds `dist` once; this is the only build path allowed).
Without Step 2 the same run fails at `getByRole('radiogroup', { name: 'Mode' })` — that is the
regression this step guards.

- [ ] **Step 4: Write `apps/web/e2e/simple.spec.ts`**

```ts
import { expect, type Locator, type Page, test } from "@playwright/test";
import { output, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const styleGroup = (page: Page): Locator => page.getByRole("radiogroup", { name: "Style" });
const style = (page: Page, name: string): Locator =>
  styleGroup(page).getByRole("radio", { name, exact: true });
const view = (page: Page, name: "Simple" | "Pro"): Locator =>
  page.getByRole("radiogroup", { name: "Controls view" }).getByRole("radio", { name, exact: true });
const stored = (page: Page): Promise<string | null> =>
  page.evaluate(() => localStorage.getItem("asciilab.inspector"));

async function open(page: Page, path = "/"): Promise<number> {
  await gotoAndSettle(page, path);
  return waitForRender(page);
}

test("/ opens in Simple: Style, Size and Invert, no Pro sections", async ({ page }) => {
  await open(page);
  await expect(view(page, "Simple")).toHaveAttribute("aria-checked", "true");
  await expect(style(page, "Classic")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("slider", { name: "Size" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Invert" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Dither" })).toHaveCount(0);
});

test("picking Braille re-renders and writes m=braille&d=atkinson", async ({ page }) => {
  const seq = await open(page);
  await style(page, "Braille").click();
  await waitForRender(page, seq);
  await expect(output(page)).toHaveAttribute("data-mode", "braille");
  await expect(page).toHaveURL(/[?&]m=braille/);
  await expect(page).toHaveURL(/[?&]d=atkinson/);
});

test("a shortcut to a non-preset style checks nothing and shows Custom", async ({ page }) => {
  await open(page);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.keyboard.press("5"); // glyph: no preset uses it (D14)
  await expect(output(page)).toHaveAttribute("data-mode", "glyph");
  await expect(styleGroup(page).getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByText("Custom", { exact: true })).toBeVisible();
});

test("the Pro choice persists across reload", async ({ page }) => {
  await open(page);
  await view(page, "Pro").click();
  await expect(page.getByRole("combobox", { name: "Dither" })).toBeVisible();
  await page.reload();
  await waitForRender(page);
  await expect(view(page, "Pro")).toHaveAttribute("aria-checked", "true");
  expect(await stored(page)).toBe("pro");
});

test("a Pro-only link opens Pro without persisting; a Simple link opens Simple", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("asciilab.inspector", "simple"));
  await open(page, "/?b=0.3");
  await expect(view(page, "Pro")).toHaveAttribute("aria-checked", "true");
  expect(await stored(page)).toBe("simple");
  await open(page, "/?m=braille&d=atkinson");
  await expect(view(page, "Simple")).toHaveAttribute("aria-checked", "true");
  await expect(style(page, "Braille")).toHaveAttribute("aria-checked", "true");
});

test("keyboard: Tab reaches the Style group; arrows select and re-render", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "WebKit skips buttons on Tab unless the OS pref is set");
  let seq = await open(page);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  const classic = style(page, "Classic");
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    if (await classic.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(classic).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(style(page, "Detailed")).toBeFocused();
  await expect(style(page, "Detailed")).toHaveAttribute("aria-checked", "true");
  seq = await waitForRender(page, seq);
  await page.keyboard.press("End");
  await expect(style(page, "Sketch")).toHaveAttribute("aria-checked", "true");
  await waitForRender(page, seq);
  await expect(output(page)).toHaveAttribute("data-mode", "edge");
});

test("six non-empty thumbnails after the demo renders", async ({ page }) => {
  await open(page);
  const thumbs = styleGroup(page).locator("[data-thumb] > span");
  await expect(thumbs).toHaveCount(6);
  await expect
    .poll(() => thumbs.evaluateAll((els) => els.filter((e) => e.textContent?.trim()).length))
    .toBe(6);
});
```

- [ ] **Step 5: Run it to verify it fails, then passes**

Before Tasks 1–6 are in `dist` this spec cannot pass; with them built it must. Run:
`pnpm -C apps/web exec playwright test simple`
Expected: `7 passed` on chromium, `6 passed, 1 skipped` on webkit (the Tab walk). If a case
fails, fix the app code, not the assertion.

- [ ] **Step 6: axe in Simple and Pro, dark and light** — `apps/web/e2e/a11y.spec.ts`

1. Import `asPro`: `import { asPro, gotoAndSettle } from "./helpers.ts";`
2. In `audit()`, replace `new AxeBuilder({ page }).analyze()` with:
```ts
  // Thumbnails are aria-hidden decorative art (WCAG 1.4.3 incidental exception, D15).
  const { violations } = await new AxeBuilder({ page }).exclude("[data-thumb]").analyze();
```
3. In the per-theme `"/ has no serious or critical violations"` test, after
   `await waitForRender(page);` add (so the audited view is provably Simple, thumbnails drawn):
```ts
      await expect(page.getByRole("radiogroup", { name: "Style" })).toBeVisible();
      await expect(page.locator("[data-thumb] > span:empty")).toHaveCount(0);
```
4. Inside the same per-theme `describe`, after that test, add:
```ts
    test("/ in Pro has no serious or critical violations", async ({ page }) => {
      await asPro(page);
      await gotoAndSettle(page, "/");
      await waitForRender(page);
      await expect(page.getByRole("combobox", { name: "Dither" })).toBeVisible();
      await audit(page, `${theme} / pro`);
    });
```
The existing "phone layout → controls sheet open" test now audits the Simple sheet (toggle row +
picker); it stays as is.

- [ ] **Step 7: Run the a11y spec**

Run: `pnpm -C apps/web exec playwright test a11y`
Expected: all pass on chromium and webkit (2 themes × 5 page tests + overlays + phone); no
serious/critical violations logged.

- [ ] **Step 8: Commit**

```bash
git add apps/web/e2e/helpers.ts apps/web/e2e/simple.spec.ts apps/web/e2e/controls.spec.ts apps/web/e2e/keyboard.spec.ts apps/web/e2e/render.spec.ts apps/web/e2e/privacy.spec.ts apps/web/e2e/a11y.spec.ts
git commit -m "test(web): e2e for the Simple inspector; Pro specs opt in via asPro"
```

---

## Task 8: Final gate

**Spec:** §11 Lighthouse, §12. No code changes; record each command's last lines in the report.

- [ ] **Step 1: Whole-repo checks**

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm -C packages/cli smoke
```
Expected: Biome `Checked … files … No fixes applied`; every `tsc` exits 0; every package's Vitest
run green (web adds `presets`, `inspector`, `thumbnails`, `simplePanel` files); builds succeed;
smoke prints `SMOKE OK`.

- [ ] **Step 2: Bundle delta (§12: ≤ 3 kB gzip on the image route)**

```bash
# working tree must be clean (everything committed) before this step
# baseline: vite only (new files stay on disk but are unimported; tsc would reject them)
git checkout -q fb2da44 -- apps/web/src && pnpm -C apps/web exec vite build >/dev/null
for f in apps/web/dist/assets/*.js; do printf '%s ' "$(basename "$f")"; gzip -c "$f" | wc -c; done > /tmp/simple-pro-before.txt
git checkout -q HEAD -- apps/web/src && pnpm -C apps/web build >/dev/null
for f in apps/web/dist/assets/*.js; do printf '%s ' "$(basename "$f")"; gzip -c "$f" | wc -c; done > /tmp/simple-pro-after.txt
paste /tmp/simple-pro-before.txt /tmp/simple-pro-after.txt
```
Expected: the chunk holding `Controls` (entry or image-route chunk; names are hashed, compare by
size order) grows by ≤ 3072 bytes gzip; no new lazy chunk besides the existing worker. Record the
delta in the report; if it exceeds 3 kB, report it — do not split Pro into a lazy chunk (§12).

- [ ] **Step 3: Full E2E and Lighthouse**

```bash
pnpm -C apps/web test:e2e
pnpm -C apps/web lighthouse
```
Expected: all Playwright projects green (visual specs skip off Linux; stop any stale
`pnpm preview` on :4173 first — `reuseExistingServer` would test an old build). LHCI (mobile, sheet
closed, so no thumbnails) passes: performance ≥ 0.90, accessibility / best-practices / SEO = 1
(`apps/web/lighthouserc.json`). On a miss, report the JSON from `apps/web/lhci/`; never drop the
thumbnails or the toggle to recover points.

- [ ] **Step 4: Manual QA (real browser, dark + light, 390 px + 1280 px)**

`pnpm -C apps/web preview`: fresh profile opens Simple with Classic checked and an empty query;
thumbnails appear after the demo render and do not flicker while dragging Size; Braille/Color/
Sketch apply and the URL updates; key `5` → Custom chip; Gamma in Pro → back in Simple the caption
shows, Reset all clears it; Pro survives reload; `/?b=0.3` in a Simple profile opens Pro and a
reload of `/` alone opens Simple again; `/text` has no toggle; focus rings visible on tiles.

---

## Self-review

### Spec coverage

| Spec section | Requirement | Task |
|---|---|---|
| §1 Goal | Simple default, Pro one toggle away, no Simple-only state | 5, 6 (presets edit `settings.options` only) |
| §3 Store | `inspector` on `RuntimeState`, not in URL, not reset | 2 |
| §3 Persistence | `asciilab.inspector`, invalid/unavailable → simple, written only by the toggle | 2 |
| §3 URL rule | `isSimple`, `SIMPLE_URL_KEYS`, session Pro not persisted | 3 (+ D1, D2) |
| §4 Order | header → Style → Size → Invert | 6 |
| §4.1 Presets | table values, all five keys, `matchPreset`, Classic = defaults, composition | 1 |
| §4.2 Picker | 3×2 grid, tile anatomy, wash + check, Custom chip, Pro caption, hover/press | 5 (+ D3) |
| §4.3 Size | Slider 8–400 step 1, "{n} cols", `cols` | 6 |
| §4.4 Invert | Switch → `options.invert` | 6 |
| §5 Worker | second lazy `EngineClient`, main loop untouched | 4 |
| §5 Source frame | 128 px point sample, `scene(128, 96)` fallback, frame sent once | 4 |
| §5 Options / scheduling | preset over effective options, 24 cols, 150 ms after settle (`status === "idle" && (source === null \|\| cells !== null)`), sequential, stop on new render | 4 (+ D6, D7) |
| §5 Cache / display / mount | key = frame + base, text vs coloured spans, only while Simple mounted | 4, 5 (+ D5) |
| §6 Pro | Segmented "Simple \| Pro" in header / first sheet row, seven sections unchanged, Reset all semantics | 6 (+ D10, D11), 2 |
| §7 `/text` | unchanged, no toggle | not touched; Task 8 Step 4 checks |
| §8 Copy | `inspector`, `simple` groups appended | 5 |
| §9.1 Files | every listed file (+ `Segmented.tsx` STEP export, D4) | 1–6 |
| §9.2 Types | `STYLE_KEYS`, `Style`, `PRESET_IDS`, `PresetId`, `PRESETS`, `matchPreset`, `InspectorMode`, `INSPECTOR_KEY`, `readInspector`, `writeInspector`, `setInspector`, `SIMPLE_URL_KEYS`, `isSimple`, `shrinkFrame`, `useThumbnails`, `thumbDeps` | 1, 2, 3, 4 |
| §10 Accessibility | radiogroup labelled by "Style", roving tabindex, arrows/Home/End, describedby caption, toggle labelled "Controls view", ≥ 44 px | 5, 6, 7 (axe both views/themes) |
| §11 Unit | presets, inspector, urlState, urlSync | 1, 2, 3 |
| §11 Component | simplePanel (picker, keyboard, Custom, caption, thumbnails), controls (`inspector: "pro"`, toggle case) | 4 (fake-client cases live in `thumbnails.test.tsx`), 5, 6 |
| §11 E2E | `simple.spec.ts`, `asPro` in controls/keyboard/render/privacy, a11y Simple + Pro | 7 (+ D13–D15) |
| §11 Lighthouse | thresholds unchanged and passing | 8 |
| §12 Budget | no main-render regression, zero work while dragging Size, ≤ 3 kB gzip, no new lazy split | 4 (cols-change test), 8 (bundle delta, LH) |
| §13 Out of scope | no routing, engine, `/text`, export bar, mascot or shortcut changes | respected |

### Placeholder scan

Searched for `TBD`, `TODO`, `implement later`, `similar to Task`, `add tests`, `appropriate error
handling`: none. Every code step carries complete code (or an exact one-line edit with its anchor);
every run step carries the command and the expected result.

### Type and name consistency

- `STYLE_KEYS`, `StyleKey`, `Style`, `PRESET_IDS`, `PresetId`, `PRESETS`, `matchPreset` — defined in
  Task 1; used with the same names in Tasks 3 (`matchPreset`), 4 (`PRESET_IDS`, `PRESETS`,
  `STYLE_KEYS`, `PresetId`) and 5 (`matchPreset`, `PRESET_IDS`, `PRESETS`).
- `InspectorMode`, `INSPECTOR_KEY` (`"asciilab.inspector"`), `readInspector`, `writeInspector` —
  Task 2; `setInspector(mode)` on `AppState`; URL-forced Pro uses `setRuntime({ inspector: "pro" })`
  (Task 3); the toggle calls `setInspector` (Task 6); e2e writes the same key via `asPro` (Task 7).
- `SIMPLE_URL_KEYS`, `isSimple(s, defaultCols)` — Task 3; `StylePicker` calls
  `isSimple(settings, defaultCols)` (Task 5).
- `Thumbnails`, `shrinkFrame(f, longEdge)`, `thumbDeps.client()`, `resetThumbnails()`,
  `useThumbnails()` — Task 4; tests in Tasks 4–5 use exactly these; `RenderClient` comes from
  `app/controller.ts` (existing).
- `STEP` (exported in Task 5) is the existing `Readonly<Record<string, number>>` from `Segmented`.
- `strings.inspector.{label,simple,pro}` and `strings.simple.{style,styles.*,custom,proActive,size,
  sizeValue,invert}` — Task 5 Step 1; consumed in Tasks 5–6 and by literal in e2e ("Style",
  "Controls view", "Simple", "Pro", "Size", "Invert", "Custom").
- DOM contract: Style group `role="radiogroup"` labelled "Style"; tiles `role="radio"` with the
  label as last child; thumbnail box `[data-thumb]` wrapping one `span` that holds text or spans.
