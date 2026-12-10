# Live camera source in the converter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** `docs/superpowers/specs/2026-11-02-asciilab-camera-design.md` (Draft, normative; this plan
decomposes it and settles the gaps under "Decisions"). Baseline: `61fe17a`.

**Goal:** a "Use camera" source inside `/convert` that renders the webcam live through the existing
worker with the current settings, with Mirror, Switch camera, Capture (→ a normal `ImageSource`) and
Resume, stopping every track on capture/clear/new source/route change/`pagehide`.

**Architecture:** `controller.ts` splits source identity (`frameVersion`, unchanged) from pixels
(`pixelsVersion`, new); a lazily imported `CameraSource` (`LiveSource`) signals new pixels at ≤ 30 Hz
and grabs a frame only when the render loop pulls `current()`; the render loop's one-in-flight +
`dirty` logic is the frame dropper. UI lives in a new `CameraBar.tsx` rendered by `SourcePanel`.

**Tech stack:** TypeScript strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`isolatedDeclarations` → explicit types on every export, `verbatimModuleSyntax`), React 19, Zustand 5,
Tailwind v4, Vitest + happy-dom, Playwright (chromium + webkit) + @axe-core/playwright, Biome 2.
**No new dependencies.**

---

## Ground rules for every task

1. **No new dependencies.** Icons come from the installed `@phosphor-icons/react`
   (`Camera`, `Aperture`, `FlipHorizontal`, `CameraRotate`, `Stop` all exist).
2. Commit with explicit `git add <paths>`; **never `git add -A`** (other agents edit this repo). If
   `.git/index.lock` exists, `sleep 3` and retry (max 5). No push.
3. Green = `pnpm -C apps/web test`, `pnpm -C apps/web typecheck`, `pnpm biome check apps/web`.
   Single file: `pnpm -C apps/web exec vitest run <path>`. Run `pnpm biome check --write <changed
   files>` before the green check; formatting-only rewrites of the code here are expected.
4. `apps/web/index.html` is **not touched** (its inline script hash is pinned in `public/_headers`).
5. `apps/web/src/strings.ts` is append-only: it now ends with a `zoom` group (after `home`) — append the `camera` group after whatever is last. No in-place edits.
6. `apps/web/src/index.css`: no change is needed. If one becomes necessary, append one block delimited
   by `/* camera (spec 2026-11-02) */` … `/* end camera */`; never edit existing rules.
7. Tool calls that write files stay ≤ 120 lines; split larger files into several appends.
8. **Tracks are always stopped**: every code path that drops a `CameraSource` goes through
   `dispose()` (`replace()`, `switchCamera()`), and every test that opens one asserts `track.stop()`.
9. Tests assert data, roles, attributes and DOM state — not prose. Unit tests take strings from
   `strings.ts`; e2e uses literals (as existing specs do).
10. Only `pnpm -C apps/web build` (or the Playwright `webServer`) writes `apps/web/dist`.

## Decisions (spec gaps settled here)

| # | Gap | Decision |
|---|---|---|
| D1 | A live frame bumping `frameVersion` would mark in-flight renders stale (starving live output), replay `markDevelop` and re-key thumbnails 30×/s | Add `pixelsVersion` + `notifyPixels()`; keep `frameVersion` = source identity. Only the render loop reads pixels. |
| D2 | Thumbnails while live (brief: "every 2 s or only on Capture — decide from the code") | **Live start + Capture only.** `useThumbnails` keys on `useFrameVersion()` = source identity, so it needs **no change**; options changes re-render tiles options-only from the frame the thumb client already holds. |
| D3 | Frame dropping | Pull model: ticker → `notifyPixels()`; `current()` grabs only when `run()` sends. With one render in flight + `dirty`, the newest pixels always go next. |
| D4 | 30 Hz `"rendering"` status would flicker the readout and unsettle thumbnails | A render whose source and options are unchanged (pixels only) skips `status: "rendering"`; `StatusLine` uses `aria-live="off"` while `camera === "live"`. |
| D5 | Where camera UI lives / chunking | `CameraBar.tsx` is a static import of `SourcePanel` (inside the already-lazy `ImageWorkspace` chunk, ~1 kB gz). Only `CameraSource.ts` is dynamic (`CameraSource-*.js`). `cameraSupported()` lives in `CameraBar.tsx`, not `controller.ts`: the controller is statically reachable from the entry (`App` → `Header` → `useShortcuts` → `controller`), so the literal `getUserMedia` there would land in `index-*.js` and fail Task 7 Step 2. |
| D6 | Device picker vs facing flip | One **Switch camera** button (shown when `cameraCount > 1`) cycling `deviceIds`; it disposes the old stream before opening the next and sets Mirror from the new track's `facingMode`. |
| D7 | Capture pipeline | `snapshot()` → PNG blob of the camera canvas (holds the last grabbed frame) → normal `load(() => deps.fromBlob(blob, "camera.png"), …, "capture")`. Reuses thumbnail, export and share paths unchanged. |
| D8 | Leaving while live | `stopCamera()` = `clear()` when a live source is loaded (unmount of `SourcePanel`, `pagehide`). Capture-on-leave would surprise. |
| D9 | Downscale notice for a 1280×720 camera | `originalWidth/Height` = fitted size, so `load()` shows no notice. |
| D10 | Errors | `SourceErrorKind` gains `camera-denied` / `camera-missing` / `camera-busy`; the message shows in the existing `role="alert"` line; a failed start sets `camera: "off"` and keeps the previous image. |
| D11 | Permissions-Policy blocks the camera (`camera=()`) and is also served by `vite preview` | `camera=(self)` in Task 1, before anything can be tested end to end. |
| D12 | Denied state in e2e (fake UI auto-grants) | Override `navigator.mediaDevices.getUserMedia` in an init script to reject with `NotAllowedError`. Track state is checked by wrapping `getUserMedia` to keep streams on `window.__streams`. |
| D13 | Main-thread budget measurement | e2e "keeps frames smooth": rAF interval median ≤ 20 ms over 2 s live in chromium (includes grab + paint). Chunk size measured in the gate with `gzip -c … | wc -c`. |

## File structure

| File | Change | Responsibility |
|---|---|---|
| `apps/web/public/_headers` | modify | `camera=(self)` |
| `apps/web/src/sources/FrameSource.ts` | modify | camera error kinds; `LiveSource`, `OpenCamera` types |
| `apps/web/src/state/store.ts` | modify | `CameraPhase`; runtime `camera`, `mirror`, `cameraCount` |
| `apps/web/src/strings.ts` | append | `camera` group (spec §5) |
| `apps/web/src/app/controller.ts` | modify | `pixelsVersion`, `notifyPixels`, camera API, new load kinds |
| `apps/web/src/app/useRenderLoop.ts` | modify | pixels-based send, quiet live renders |
| `apps/web/src/sources/CameraSource.ts` | create | stream → bounded canvas → `Frame`; ticker; errors; dispose |
| `apps/web/src/components/CameraBar.tsx` | create | `CameraButton`, `CameraBar`, `ResumeButton`, `CameraAnnouncer`, `useStopCameraOnLeave` |
| `apps/web/src/components/SourcePanel.tsx` | modify | render the camera pieces per phase |
| `apps/web/src/components/StatusLine.tsx` | modify | `aria-live="off"` while live |
| `apps/web/src/components/OutputPane.tsx` | modify | live `aria-label` |
| `apps/web/src/pages/Privacy.tsx` | modify | one paragraph |
| `apps/web/playwright.config.ts` | modify | chromium fake-camera launch args |
| tests | create/append | `test/headers.test.ts`, `test/app/{controller,renderLoop}.test.ts`, `test/sources/cameraSource.test.ts`, `test/components/cameraBar.test.tsx`, `test/build/cameraChunk.test.ts`, `e2e/camera.spec.ts` |

---

## Task 1: Foundations — Permissions-Policy, error kinds, `LiveSource` type, store fields, copy

**Files:** Modify `apps/web/public/_headers`, `apps/web/src/sources/FrameSource.ts`,
`apps/web/src/state/store.ts`, `apps/web/src/strings.ts`; Test `apps/web/test/headers.test.ts`.

- [ ] **Step 1: Failing test.** In `test/headers.test.ts`, inside `"parses the real public/_headers file"`,
  after the `Referrer-Policy` assertion add:

```ts
  // The camera source (spec 2026-11-02 §6) needs camera for this origin only; nothing else.
  expect(all?.["Permissions-Policy"]).toBe("camera=(self), microphone=(), geolocation=()");
```

- [ ] **Step 2: Run, expect FAIL** — `pnpm -C apps/web exec vitest run test/headers.test.ts`
  (received `camera=(), microphone=(), geolocation=()`).

- [ ] **Step 3: `_headers`.** Replace the line
  `  Permissions-Policy: camera=(), microphone=(), geolocation=()` with
  `  Permissions-Policy: camera=(self), microphone=(), geolocation=()`. Re-run Step 2: PASS.
  `test/build/headers.test.ts` (script hash) must stay green untouched.

- [ ] **Step 4: `FrameSource.ts`.** Replace the `SourceErrorKind` line with:

```ts
export type SourceErrorKind =
  | "decode"
  | "url"
  | "too-large"
  | "camera-denied"
  | "camera-missing"
  | "camera-busy";
```

Append at the end of the file:

```ts
/** Options for opening a camera; `onFrame` fires (≤ 30 Hz) when new pixels can be pulled. */
export interface OpenCamera {
  deviceId: string | null;
  mirror: boolean;
  onFrame: () => void;
}

/** A stream: `current()` grabs the newest pixels on demand (spec 2026-11-02 §4.2). */
export interface LiveSource extends FrameSource {
  readonly deviceId: string;
  readonly deviceIds: readonly string[];
  readonly facing: "user" | "environment" | null;
  setMirror(on: boolean): void;
  /** Stops the ticker; resolves to a PNG of the last grabbed frame. */
  snapshot(): Promise<Blob>;
}

export const isLive = (s: FrameSource): s is LiveSource => "snapshot" in s;
```

- [ ] **Step 5: `store.ts`.** After `export type Status = …;` add:

```ts
/** Camera source lifecycle (spec 2026-11-02 §3); runtime only, never in the URL. */
export type CameraPhase = "off" | "requesting" | "live" | "captured";
```

In `interface RuntimeState`, after `demoBackground: boolean;` add:

```ts
  camera: CameraPhase;
  /** Flip camera frames horizontally before render (exports match the preview). */
  mirror: boolean;
  /** Video inputs listed after permission; Switch camera shows above 1. */
  cameraCount: number;
```

In `INITIAL_RUNTIME`, after `demoBackground: false,` add:

```ts
  camera: "off",
  mirror: true,
  cameraCount: 0,
```

- [ ] **Step 6: `strings.ts` (append-only).** Replace the file's last three lines

```ts
    ctaTitle: "Try it on your own image",
  },
} as const;
```

with the same two lines followed by the `camera` group of spec §5, then `} as const;`:

```ts
    ctaTitle: "Try it on your own image",
  },
  camera: {
    use: "Use camera",
    name: "camera.png",
    live: "Live camera",
    requesting:
      "Allow camera access in your browser. Frames stay on this device — nothing is uploaded.",
    capture: "Capture",
    resume: "Resume camera",
    stop: "Stop camera",
    mirror: "Mirror",
    switch: "Switch camera",
    preview: "Live camera preview as ASCII",
    privacy:
      "Camera frames are processed on your device and never uploaded; the camera stops when you capture or leave.",
    announce: {
      requesting: "Waiting for camera permission",
      live: "Camera on",
      captured: "Frame captured, camera off",
    },
    errors: {
      denied:
        "Camera access is blocked. Allow it from the camera icon in the address bar or your browser's site settings, or choose a file instead.",
      missing: "No camera found. Connect one, or choose a file instead.",
      busy: "The camera is in use by another app or couldn't start. Close it and try again.",
    },
  },
} as const;
```

(If another agent appended a group after `home` first, append `camera` after that group instead.)

- [ ] **Step 7: Green** — `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web`.

- [ ] **Step 8: Commit**

```bash
git add apps/web/public/_headers apps/web/src/sources/FrameSource.ts apps/web/src/state/store.ts \
  apps/web/src/strings.ts apps/web/test/headers.test.ts
git commit -m "feat(web): camera foundations — permissions policy, live source type, store, copy"
```

---

## Task 2: Pixels vs source version — `notifyPixels`, quiet live renders (D1, D3, D4)

**Files:** Modify `apps/web/src/app/controller.ts`, `apps/web/src/app/useRenderLoop.ts`;
Test `apps/web/test/app/controller.test.ts`, `apps/web/test/app/renderLoop.test.ts` (append).

- [ ] **Step 1: Failing controller tests.** Add `getPixelsVersion`, `notifyPixels`, `subscribeFrame`
  to the `controller.ts` import in `test/app/controller.test.ts` (and `vi` is already imported), then append:

```ts
test("a source change bumps both the frame and the pixels version", async () => {
  deps.fromBlob = () => Promise.resolve(fakeSource());
  const [frame, pixels] = [getFrameVersion(), getPixelsVersion()];
  await loadBlob(new Blob(), "a.png");
  expect([getFrameVersion(), getPixelsVersion()]).toEqual([frame + 1, pixels + 1]);
});

test("notifyPixels bumps only the pixels version and notifies frame subscribers", async () => {
  deps.fromBlob = () => Promise.resolve(fakeSource());
  await loadBlob(new Blob(), "a.png");
  const [frame, pixels] = [getFrameVersion(), getPixelsVersion()];
  const cb = vi.fn();
  const off = subscribeFrame(cb);
  notifyPixels();
  off();
  expect([getFrameVersion(), getPixelsVersion(), cb.mock.calls.length]).toEqual([
    frame,
    pixels + 1,
    1,
  ]);
});
```

- [ ] **Step 2: Failing render-loop tests.** Add `notifyPixels` to the `controller.ts` import in
  `test/app/renderLoop.test.ts`, then append:

```ts
test("new live pixels send the frame again without a rendering status", async () => {
  const statuses: string[] = [];
  const off = appStore.subscribe((s) => statuses.push(s.status));
  notifyPixels();
  await settle();
  off();
  expect(calls).toHaveLength(2);
  expect(calls[1]?.frame).not.toBeNull();
  expect(statuses).not.toContain("rendering");
});

test("a render of older pixels is kept and the newest pixels render next", async () => {
  let release: (cells: CellBuffer) => void = () => undefined;
  reply = () => new Promise((resolve) => (release = resolve));
  notifyPixels();
  await settle(); // render #2 in flight
  notifyPixels();
  notifyPixels(); // two updates while busy: one more render, not two
  release(createCellBuffer(7, 2));
  await settle();
  expect(appStore.getState().cells?.cols).toBe(7); // same source: not stale
  expect(calls).toHaveLength(3);
  expect(calls[2]?.frame).not.toBeNull();
});
```

- [ ] **Step 3: Run, expect FAIL** —
  `pnpm -C apps/web exec vitest run test/app/controller.test.ts test/app/renderLoop.test.ts`
  (`notifyPixels` is not exported).

- [ ] **Step 4: `controller.ts`.** After `let frameVersion = 0;` add `let pixelsVersion = 0;`. After
  `export const getFrameVersion = …;` add:

```ts
/** Bumped by every source change and by a live source's new pixels; only the render loop reads it. */
export const getPixelsVersion = (): number => pixelsVersion;

/** A live source has new pixels: the render loop pulls them; source-keyed consumers ignore it. */
export function notifyPixels(): void {
  pixelsVersion++;
  for (const cb of listeners) cb();
}
```

Replace `bump()` with:

```ts
function bump(): void {
  frameVersion++;
  notifyPixels();
}
```

- [ ] **Step 5: `useRenderLoop.ts`.** Add `getPixelsVersion,` to the `./controller.ts` import. After
  `let sentVersion = -1;` add `let sentPixels = -1;`. In `run()`, replace

```ts
    const version = getFrameVersion();
    const frameChanged = version !== sentVersion;
    sentVersion = version;
    sentKey = JSON.stringify(options);
    state.setRuntime({ status: "rendering" });
```

with

```ts
    const version = getFrameVersion();
    const pixels = getPixelsVersion();
    const key = JSON.stringify(options);
    // Only new pixels of the same live source: render quietly (no 30 Hz "Rendering…" flicker,
    // thumbnails stay settled). Source or option changes still report "rendering".
    const quiet = version === sentVersion && key === sentKey;
    const frameChanged = pixels !== sentPixels;
    sentVersion = version;
    sentPixels = pixels;
    sentKey = key;
    if (!quiet) state.setRuntime({ status: "rendering" });
```

In `onChange`, replace `if (key === sentKey && getFrameVersion() === sentVersion) return;` with
`if (key === sentKey && getPixelsVersion() === sentPixels) return;`. `stale()` keeps
`getFrameVersion()`: a result is stale only when the *source* changed.

- [ ] **Step 6: Run Step 3 again, expect PASS**, then the full green check (rule 3). The existing
  render-loop and thumbnail tests must pass unmodified.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/app/controller.ts apps/web/src/app/useRenderLoop.ts \
  apps/web/test/app/controller.test.ts apps/web/test/app/renderLoop.test.ts
git commit -m "feat(web): separate live pixels from source identity in the render loop"
```

---

## Task 3: `CameraSource` — stream → bounded canvas → `Frame`, ticker, errors, dispose

**Files:** Create `apps/web/src/sources/CameraSource.ts`; Test `apps/web/test/sources/cameraSource.test.ts`.

- [ ] **Step 1: Failing tests** — create `apps/web/test/sources/cameraSource.test.ts`:

```ts
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  type CameraCanvas,
  type CameraCtx,
  CameraSource,
  cameraDeps,
} from "../../src/sources/CameraSource.ts";
import { SourceError } from "../../src/sources/FrameSource.ts";

const real = { ...cameraDeps };
let ops: string[];
let rafCb: ((t: number) => void) | null;
let hidden: boolean;
let asked: MediaStreamConstraints[];
let track: { stopped: boolean; stop(): void; getSettings(): MediaTrackSettings };
let signals: number;

function withStream(settings: MediaTrackSettings = { deviceId: "a", facingMode: "user" }): void {
  track = { stopped: false, stop() { this.stopped = true; }, getSettings: () => settings };
  // A real MediaStream has 20+ members; the source only calls these two.
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  cameraDeps.getUserMedia = (c) => {
    asked.push(c);
    return Promise.resolve(stream);
  };
}

beforeEach(() => {
  ops = [];
  rafCb = null;
  hidden = false;
  asked = [];
  signals = 0;
  withStream();
  const ctx: CameraCtx = {
    setTransform: (a, _b, _c, _d, e) => ops.push(`t${a},${e}`),
    drawImage: (_v, _x, _y, w, h) => ops.push(`d${w}x${h}`),
    getImageData: (_x, _y, w, h) => {
      ops.push("g");
      return { data: new Uint8ClampedArray(w * h * 4) };
    },
  };
  const canvas: CameraCanvas = {
    getContext: () => ctx,
    convertToBlob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
  };
  cameraDeps.makeCanvas = () => canvas;
  cameraDeps.makeVideo = () => {
    const v = document.createElement("video");
    // happy-dom's setter rejects non-MediaStream objects
    Object.defineProperty(v, "srcObject", { value: null, writable: true });
    Object.defineProperty(v, "videoWidth", { value: 1280 });
    Object.defineProperty(v, "videoHeight", { value: 720 });
    v.play = () => Promise.resolve();
    return v;
  };
  cameraDeps.enumerateDevices = () =>
    Promise.resolve([
      { kind: "videoinput", deviceId: "a" },
      { kind: "audioinput", deviceId: "m" },
      { kind: "videoinput", deviceId: "b" },
    ] as MediaDeviceInfo[]);
  cameraDeps.raf = (cb) => {
    rafCb = cb;
    return 1;
  };
  cameraDeps.cancelRaf = () => {
    rafCb = null;
  };
  cameraDeps.hidden = () => hidden;
});
afterEach(() => Object.assign(cameraDeps, real));

const open = (deviceId: string | null = null, mirror = true): Promise<CameraSource> =>
  CameraSource.open({ deviceId, mirror, onFrame: () => signals++ });

test("opens the user-facing camera at 1280×720 without audio, fitted to a 512 px long edge", async () => {
  const cam = await open();
  expect(asked).toEqual([
    { video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false },
  ]);
  expect(cam.info).toMatchObject({ width: 512, height: 288, originalWidth: 512, originalHeight: 288 });
  expect([cam.deviceId, cam.deviceIds, cam.facing]).toEqual(["a", ["a", "b"], "user"]);
});

test("a chosen device is requested exactly", async () => {
  await open("b");
  expect(asked[0]?.video).toMatchObject({ deviceId: { exact: "b" } });
});

test("current() grabs on demand, mirrored until mirror is turned off", async () => {
  const cam = await open();
  ops = [];
  expect(cam.current()).toMatchObject({ width: 512, height: 288 });
  expect(ops).toEqual(["t-1,512", "d512x288", "g"]);
  cam.setMirror(false);
  ops = [];
  cam.current();
  expect(ops[0]).toBe("t1,0");
  expect(signals).toBe(1); // the mirror change asks for a render
});

test("the ticker signals at most every 30 ms and never while hidden", async () => {
  await open();
  for (const t of [100, 110, 129, 131, 170]) rafCb?.(t);
  expect(signals).toBe(3); // 100, 131, 170
  hidden = true;
  rafCb?.(500);
  expect(signals).toBe(3);
});

test.each([
  ["NotAllowedError", "camera-denied"],
  ["SecurityError", "camera-denied"],
  ["NotFoundError", "camera-missing"],
  ["OverconstrainedError", "camera-missing"],
  ["NotReadableError", "camera-busy"],
  ["AbortError", "camera-busy"],
])("getUserMedia %s maps to %s", async (name, kind) => {
  cameraDeps.getUserMedia = () => Promise.reject(new DOMException("x", name));
  await expect(open()).rejects.toMatchObject({ kind });
});

test("a failure after the stream opened stops its tracks", async () => {
  cameraDeps.makeVideo = () => {
    const v = document.createElement("video");
    // happy-dom's setter rejects non-MediaStream objects
    Object.defineProperty(v, "srcObject", { value: null, writable: true });
    v.play = () => Promise.reject(new DOMException("x", "NotReadableError"));
    return v;
  };
  const err = await open().catch((e: unknown) => e);
  expect(err).toBeInstanceOf(SourceError);
  expect(track.stopped).toBe(true);
});

test("dispose stops the tracks and the ticker, is idempotent, and keeps the last frame", async () => {
  const cam = await open();
  const last = cam.current();
  cam.dispose();
  cam.dispose();
  ops = [];
  expect([track.stopped, rafCb, cam.current(), ops]).toEqual([true, null, last, []]);
});

test("snapshot stops ticking and resolves to the canvas PNG", async () => {
  const cam = await open();
  const blob = await cam.snapshot();
  expect([blob.type, rafCb]).toEqual(["image/png", null]);
  cam.dispose();
});
```

- [ ] **Step 2: Run, expect FAIL** — `pnpm -C apps/web exec vitest run test/sources/cameraSource.test.ts`
  (module not found).

- [ ] **Step 3: Implement** — create `apps/web/src/sources/CameraSource.ts` (first half):

```ts
import type { Frame } from "@asciilab/engine";
import { strings } from "../strings.ts";
import { type LiveSource, type OpenCamera, SourceError, type SourceInfo } from "./FrameSource.ts";

/** Long edge of a grabbed frame: the engine averages to ≤ 400 cols, more pixels only cost time. */
export const CAMERA_EDGE = 512;
/** Minimum gap between new-pixel signals (≤ ~30 fps). */
export const MIN_GAP_MS = 30;

export interface CameraCtx {
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  drawImage(video: HTMLVideoElement, dx: number, dy: number, dw: number, dh: number): void;
  getImageData(sx: number, sy: number, sw: number, sh: number): { data: Uint8ClampedArray };
}

export interface CameraCanvas {
  getContext(kind: "2d", options: { willReadFrequently: boolean }): CameraCtx | null;
  convertToBlob(options: { type: string }): Promise<Blob>;
}

/** DOM seams, replaced in tests (happy-dom has no media pipeline). */
export const cameraDeps: {
  getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>;
  enumerateDevices: () => Promise<MediaDeviceInfo[]>;
  makeVideo: () => HTMLVideoElement;
  makeCanvas: (width: number, height: number) => CameraCanvas;
  raf: (cb: (t: number) => void) => number;
  cancelRaf: (id: number) => void;
  hidden: () => boolean;
} = {
  getUserMedia: (c) => navigator.mediaDevices.getUserMedia(c),
  enumerateDevices: () => navigator.mediaDevices.enumerateDevices(),
  makeVideo: () => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true; // iOS: play inline, not fullscreen
    return video;
  },
  makeCanvas: (width, height) => new OffscreenCanvas(width, height),
  raf: (cb) => requestAnimationFrame(cb),
  cancelRaf: (id) => cancelAnimationFrame(id),
  hidden: () => document.visibilityState === "hidden",
};

const IDEAL = { width: { ideal: 1280 }, height: { ideal: 720 } } as const;

function constraints(deviceId: string | null): MediaStreamConstraints {
  const video =
    deviceId === null
      ? { ...IDEAL, facingMode: "user" }
      : { ...IDEAL, deviceId: { exact: deviceId } };
  return { video, audio: false };
}

function fit(w: number, h: number): { width: number; height: number } {
  const scale = Math.min(1, CAMERA_EDGE / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/** getUserMedia / play() failures → the three user-facing kinds (spec §3). */
function cameraError(err: unknown): SourceError {
  switch (err instanceof Error ? err.name : "") {
    case "NotAllowedError":
    case "SecurityError":
      return new SourceError("camera-denied", strings.camera.errors.denied);
    case "NotFoundError":
    case "OverconstrainedError":
      return new SourceError("camera-missing", strings.camera.errors.missing);
    default:
      return new SourceError("camera-busy", strings.camera.errors.busy);
  }
}

const stopAll = (stream: MediaStream): void => {
  for (const track of stream.getTracks()) track.stop();
};

interface CameraInit {
  stream: MediaStream;
  video: HTMLVideoElement;
  opts: OpenCamera;
  deviceIds: readonly string[];
}
```

Append the class (second half of the same file):

```ts
/**
 * A webcam as a pull source: the rAF ticker only signals (≤ 30 Hz, never while hidden); pixels are
 * grabbed when the render loop calls `current()`, i.e. only when the worker is free.
 * ponytail: size fixed at open; a phone rotation stretches until Switch/Resume reopens.
 */
export class CameraSource implements LiveSource {
  readonly info: SourceInfo;
  readonly deviceId: string;
  readonly deviceIds: readonly string[];
  readonly facing: "user" | "environment" | null;
  readonly #stream: MediaStream;
  readonly #video: HTMLVideoElement;
  readonly #canvas: CameraCanvas;
  readonly #ctx: CameraCtx;
  readonly #onFrame: () => void;
  #mirror: boolean;
  #last: Frame;
  #raf: number | null = null;
  #lastTick = Number.NEGATIVE_INFINITY;
  #stopped = false;

  #tick = (t: number): void => {
    this.#raf = cameraDeps.raf(this.#tick);
    if (cameraDeps.hidden() || t - this.#lastTick < MIN_GAP_MS) return;
    this.#lastTick = t;
    this.#onFrame();
  };

  private constructor({ stream, video, opts, deviceIds }: CameraInit) {
    const { width, height } = fit(video.videoWidth, video.videoHeight);
    const canvas = cameraDeps.makeCanvas(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx === null) throw new Error("2d canvas context unavailable");
    const settings = stream.getVideoTracks()[0]?.getSettings() ?? {};
    const facing = settings.facingMode;
    this.info = {
      name: strings.camera.name,
      width,
      height,
      originalWidth: width, // no "Downscaled" notice for a camera (plan D9)
      originalHeight: height,
      thumbnailUrl: null,
    };
    this.deviceId = settings.deviceId ?? opts.deviceId ?? "";
    this.deviceIds = deviceIds;
    this.facing = facing === "user" || facing === "environment" ? facing : null;
    this.#stream = stream;
    this.#video = video;
    this.#canvas = canvas;
    this.#ctx = ctx;
    this.#onFrame = opts.onFrame;
    this.#mirror = opts.mirror;
    this.#last = this.#grab();
    this.#raf = cameraDeps.raf(this.#tick);
  }

  static async open(opts: OpenCamera): Promise<CameraSource> {
    let stream: MediaStream;
    try {
      stream = await cameraDeps.getUserMedia(constraints(opts.deviceId));
    } catch (err) {
      throw cameraError(err);
    }
    try {
      const video = cameraDeps.makeVideo();
      video.srcObject = stream;
      await video.play(); // resolves once playing: the size is known
      const devices = await cameraDeps.enumerateDevices(); // real ids only after permission
      const deviceIds = devices.filter((d) => d.kind === "videoinput").map((d) => d.deviceId);
      return new CameraSource({ stream, video, opts, deviceIds });
    } catch (err) {
      stopAll(stream);
      throw cameraError(err);
    }
  }

  /** Mirror is applied before the render, so exports and captures match the preview. */
  #grab(): Frame {
    const { width, height } = this.info;
    const m = this.#mirror;
    this.#ctx.setTransform(m ? -1 : 1, 0, 0, 1, m ? width : 0, 0);
    this.#ctx.drawImage(this.#video, 0, 0, width, height);
    return { width, height, data: this.#ctx.getImageData(0, 0, width, height).data };
  }

  current(): Frame {
    if (!this.#stopped) this.#last = this.#grab();
    return this.#last;
  }

  setMirror(on: boolean): void {
    this.#mirror = on;
    this.#onFrame();
  }

  #halt(): void {
    if (this.#raf !== null) cameraDeps.cancelRaf(this.#raf);
    this.#raf = null;
  }

  snapshot(): Promise<Blob> {
    this.#halt(); // the canvas keeps the last grabbed frame
    return this.#canvas.convertToBlob({ type: "image/png" });
  }

  dispose(): void {
    this.#halt();
    if (this.#stopped) return;
    this.#stopped = true;
    stopAll(this.#stream);
    this.#video.srcObject = null;
  }
}
```

- [ ] **Step 4: Run Step 2 again, expect PASS** (13 tests: 7 + 6 `test.each` cases). Then the full green check (rule 3).
  `pnpm -C apps/web typecheck` must accept `new OffscreenCanvas(...)` as `CameraCanvas` (method
  parameter bivariance: `HTMLVideoElement` is a `CanvasImageSource`); if TS rejects the overloaded
  `getContext`, wrap it: `makeCanvas: (w, h) => { const c = new OffscreenCanvas(w, h); return { getContext: (k, o) => c.getContext(k, o), convertToBlob: (o) => c.convertToBlob(o) }; }`.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/sources/CameraSource.ts apps/web/test/sources/cameraSource.test.ts
git commit -m "feat(web): CameraSource — bounded pull frames from a webcam stream"
```

---

## Task 4: Controller camera API — start, capture, resume, switch, mirror, stop

**Files:** Modify `apps/web/src/app/controller.ts`; Test `apps/web/test/app/controller.test.ts` (append).

- [ ] **Step 1: Failing tests.** In `test/app/controller.test.ts`: add `capture`, `resumeCamera`,
  `setMirror`, `startCamera`, `stopCamera`, `switchCamera` to the controller import; import
  `type OpenCamera` from `FrameSource.ts`; add `mirror: true` to the `setRuntime` call in
  `beforeEach`. Append:

```ts
function fakeLive(deviceId = "a", facing: "user" | "environment" | null = "user") {
  return Object.assign(fakeSource({ name: strings.camera.name }), {
    deviceId,
    deviceIds: ["a", "b"],
    facing,
    mirrored: [] as boolean[],
    setMirror(on: boolean) {
      this.mirrored.push(on);
    },
    snapshot: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
  });
}

test("startCamera goes requesting → live and opens with the store mirror", async () => {
  const cam = fakeLive();
  const opened: OpenCamera[] = [];
  deps.openCamera = (opts) => {
    opened.push(opts);
    return Promise.resolve(cam);
  };
  const started = startCamera();
  expect(appStore.getState().camera).toBe("requesting");
  await started;
  expect(appStore.getState()).toMatchObject({ camera: "live", cameraCount: 2, source: cam.info });
  expect(opened).toEqual([{ deviceId: null, mirror: true, onFrame: notifyPixels }]);
});

test("capture loads the snapshot as an image and stops the camera", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  const still = fakeSource({ name: strings.camera.name });
  const names: string[] = [];
  deps.fromBlob = (_blob, name) => {
    names.push(name);
    return Promise.resolve(still);
  };
  await capture();
  expect([appStore.getState().camera, cam.disposed, names]).toEqual([
    "captured",
    1,
    [strings.camera.name],
  ]);
  expect(getFrame()).toBe(still.current());
});

test("resumeCamera reopens the last device", async () => {
  deps.openCamera = () => Promise.resolve(fakeLive("b"));
  await startCamera();
  deps.fromBlob = () => Promise.resolve(fakeSource());
  await capture();
  const ids: (string | null)[] = [];
  deps.openCamera = (opts) => {
    ids.push(opts.deviceId);
    return Promise.resolve(fakeLive("b"));
  };
  await resumeCamera();
  expect([ids, appStore.getState().camera]).toEqual([["b"], "live"]);
});

test("a denied camera keeps the image, shows the error and returns to off", async () => {
  const img = fakeSource();
  deps.fromBlob = () => Promise.resolve(img);
  await loadBlob(new Blob(), "a.png");
  deps.openCamera = () =>
    Promise.reject(new SourceError("camera-denied", strings.camera.errors.denied));
  await startCamera();
  expect(appStore.getState()).toMatchObject({
    camera: "off",
    error: strings.camera.errors.denied,
    source: img.info,
  });
  expect(getFrame()).toBe(img.current());
});

test("loading a file while live stops the camera", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  deps.fromBlob = () => Promise.resolve(fakeSource());
  await loadBlob(new Blob(), "b.png");
  expect([cam.disposed, appStore.getState().camera]).toEqual([1, "off"]);
});

test("switchCamera stops the old stream before opening the next and mirrors by facing", async () => {
  const front = fakeLive("a", "user");
  const back = fakeLive("b", "environment");
  const order: string[] = [];
  deps.openCamera = (opts) => {
    order.push(`${opts.deviceId}:${front.disposed}`);
    return Promise.resolve(opts.deviceId === "b" ? back : front);
  };
  await startCamera();
  await switchCamera();
  expect(order).toEqual(["null:0", "b:1"]);
  expect([appStore.getState().mirror, back.mirrored]).toEqual([false, [false]]);
});

test("setMirror updates the store and the live source", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  setMirror(false);
  expect([appStore.getState().mirror, cam.mirrored]).toEqual([false, [false]]);
});

test("stopCamera clears a live source and leaves an image alone", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  stopCamera();
  expect([cam.disposed, appStore.getState().camera, hasFrame()]).toEqual([1, "off", false]);
  deps.fromBlob = () => Promise.resolve(fakeSource());
  await loadBlob(new Blob(), "a.png");
  stopCamera();
  expect(hasFrame()).toBe(true);
});

test("stopCamera while permission is pending disposes the camera once it opens", async () => {
  const cam = fakeLive();
  let open: (s: typeof cam) => void = () => undefined;
  deps.openCamera = () => new Promise((resolve) => (open = resolve));
  const started = startCamera();
  stopCamera();
  open(cam);
  await started;
  expect([cam.disposed, hasFrame(), appStore.getState().camera]).toEqual([1, false, "off"]);
});
```

- [ ] **Step 2: Run, expect FAIL** — `pnpm -C apps/web exec vitest run test/app/controller.test.ts`.

- [ ] **Step 3: Implement in `controller.ts`.**

Imports — replace the `FrameSource.ts` and `store.ts` imports with:

```ts
import {
  type FrameSource,
  isLive,
  type LiveSource,
  type OpenCamera,
  SourceError,
} from "../sources/FrameSource.ts";
import { appStore, type CameraPhase, DEMO_LOOK } from "../state/store.ts";
```

`deps` — add to the type and the value (this dynamic import is the only reference to
`CameraSource.ts` outside itself; it becomes the `CameraSource-*.js` chunk):

```ts
  openCamera: (opts: OpenCamera) => Promise<LiveSource>;
```
```ts
  openCamera: async (opts) => (await import("../sources/CameraSource.ts")).CameraSource.open(opts),
```

After `let loadToken = 0;` add:

```ts
/** Device of the last live camera, reopened by Resume. */
let cameraDevice: string | null = null;
```

Replace `type LoadKind = "file" | "url" | "demo";` with
`type LoadKind = "file" | "url" | "demo" | "camera" | "capture";`. In `applyDemoLook`, change
`case "file":` / `case "url":` to also list `case "camera":` and `case "capture":` (same branch). After
`applyDemoLook` add:

```ts
/** The camera phase a successful load leaves behind. */
function phaseAfter(kind: LoadKind): CameraPhase {
  switch (kind) {
    case "camera":
      return "live";
    case "capture":
      return "captured";
    case "file":
    case "url":
    case "demo":
      return "off";
  }
}
```

In `load()`, replace the success `setRuntime({ source: info, error: null, notice: … })` call with:

```ts
    if (isLive(next)) cameraDevice = next.deviceId;
    setRuntime({
      source: info,
      error: null,
      notice: downscaled
        ? strings.notices.downscaled(info.originalWidth, info.originalHeight)
        : null,
      camera: phaseAfter(kind),
      ...(isLive(next) ? { cameraCount: next.deviceIds.length } : {}),
    });
```

and in the `catch`, replace the `offline` line and the final `setRuntime` with:

```ts
    const offline =
      (kind === "url" || kind === "demo") && typeof navigator !== "undefined" && !navigator.onLine;
```
```ts
    setRuntime({ status: "error", error, ...(kind === "camera" ? { camera: "off" } : {}) });
```

In `clear()`, add `camera: "off"` to the `setRuntime` patch. Append at the end of the file:

```ts
const liveSource = (): LiveSource | null => (source !== null && isLive(source) ? source : null);

export function startCamera(deviceId: string | null = null): Promise<void> {
  const { mirror, setRuntime } = appStore.getState();
  setRuntime({ camera: "requesting" });
  return load(
    () => deps.openCamera({ deviceId, mirror, onFrame: notifyPixels }),
    strings.camera.name,
    "camera",
  );
}

/** Freeze the last grabbed frame into a normal image source; replacing the camera stops it. */
export async function capture(): Promise<void> {
  const cam = liveSource();
  if (cam === null) return;
  const blob = await cam.snapshot();
  const name = strings.camera.name;
  await load(() => deps.fromBlob(blob, name), name, "capture");
}

export const resumeCamera = (): Promise<void> => startCamera(cameraDevice);

/** Next video input; the old stream stops first (phones refuse two open cameras). */
export async function switchCamera(): Promise<void> {
  const cam = liveSource();
  if (cam === null) return;
  const ids = cam.deviceIds;
  const next = ids[(ids.indexOf(cam.deviceId) + 1) % ids.length] ?? null;
  cam.dispose();
  await startCamera(next);
  const now = liveSource();
  if (now !== null) setMirror(now.facing !== "environment");
}

export function setMirror(on: boolean): void {
  appStore.getState().setRuntime({ mirror: on });
  liveSource()?.setMirror(on);
}

/** Leaving the converter (unmount, pagehide): a live or pending camera stops and the stage clears. */
export function stopCamera(): void {
  if (liveSource() !== null || appStore.getState().camera === "requesting") clear();
}
```

- [ ] **Step 4: Run Step 2 again, expect PASS**, then the full green check. `controller.ts` must stay
  ≤ 250 pure LOC: `awk '!/^[[:space:]]*$/ && !/^[[:space:]]*(\/\/|#|--|\*|\/\*)/' apps/web/src/app/controller.ts | wc -l`
  (≈ 215 expected).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/controller.ts apps/web/test/app/controller.test.ts
git commit -m "feat(web): controller camera API — start, capture, resume, switch, mirror, stop"
```

---

## Task 5: UI — `CameraBar.tsx`, SourcePanel, StatusLine, OutputPane label, Privacy copy

**Files:** Create `apps/web/src/components/CameraBar.tsx`; Modify
`apps/web/src/components/{SourcePanel,StatusLine,OutputPane}.tsx`, `apps/web/src/pages/Privacy.tsx`;
Test `apps/web/test/components/cameraBar.test.tsx`.

- [ ] **Step 1: Failing tests** — create `apps/web/test/components/cameraBar.test.tsx`:

```tsx
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { clear, deps } from "../../src/app/controller.ts";
import { SourcePanel } from "../../src/components/SourcePanel.tsx";
import type { LiveSource } from "../../src/sources/FrameSource.ts";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...deps };
let host: HTMLDivElement;
let root: Root;
let disposed: number;

function supportCamera(on: boolean): void {
  const value = on ? { getUserMedia: () => Promise.reject(new Error("unused")) } : undefined;
  Object.defineProperty(navigator, "mediaDevices", { value, configurable: true });
}

function fakeCamera(deviceIds: readonly string[] = ["a"]): void {
  const cam: LiveSource = {
    info: { name: strings.camera.name, width: 4, height: 2, originalWidth: 4, originalHeight: 2, thumbnailUrl: null },
    deviceId: "a",
    deviceIds,
    facing: "user",
    current: () => ({ width: 4, height: 2, data: new Uint8ClampedArray(32) }),
    dispose: () => {
      disposed++;
    },
    setMirror: () => undefined,
    snapshot: () => Promise.resolve(new Blob()),
  };
  deps.openCamera = () => Promise.resolve(cam);
}

const button = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === label);

async function click(label: string): Promise<void> {
  await act(async () => {
    button(label)?.click();
    await new Promise((r) => setTimeout(r, 0));
  });
}

beforeEach(() => {
  disposed = 0;
  clear();
  appStore.getState().setRuntime({ mirror: true, cameraCount: 0 });
  supportCamera(true);
  fakeCamera();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<SourcePanel />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(deps, real);
  supportCamera(false);
});

test("no camera button without getUserMedia (insecure context)", () => {
  act(() => root.unmount());
  supportCamera(false);
  root = createRoot(host);
  act(() => root.render(<SourcePanel />));
  expect(button(strings.camera.use)).toBeUndefined();
});

test("Use camera goes live with Capture, a pressed Mirror and Stop, and no Switch for one camera", async () => {
  await click(strings.camera.use);
  expect(appStore.getState().camera).toBe("live");
  expect(button(strings.camera.capture)).toBeDefined();
  expect(button(strings.camera.mirror)?.getAttribute("aria-pressed")).toBe("true");
  expect(button(strings.camera.stop)).toBeDefined();
  expect([button(strings.camera.switch), button(strings.camera.use)]).toEqual([undefined, undefined]);
  expect(host.querySelector('[role="status"]')?.textContent).toBe(strings.camera.announce.live);
});

test("Switch camera shows with more than one camera; Mirror toggles off", async () => {
  fakeCamera(["a", "b"]);
  await click(strings.camera.use);
  expect(button(strings.camera.switch)).toBeDefined();
  await click(strings.camera.mirror);
  expect(appStore.getState().mirror).toBe(false);
  expect(button(strings.camera.mirror)?.getAttribute("aria-pressed")).toBe("false");
});

test("Capture shows Resume camera and announces the capture", async () => {
  deps.fromBlob = (_blob, name) =>
    Promise.resolve({
      info: { name, width: 4, height: 2, originalWidth: 4, originalHeight: 2, thumbnailUrl: null },
      current: () => ({ width: 4, height: 2, data: new Uint8ClampedArray(32) }),
      dispose: () => undefined,
    });
  await click(strings.camera.use);
  await click(strings.camera.capture);
  expect([appStore.getState().camera, disposed]).toEqual(["captured", 1]);
  expect(button(strings.camera.resume)).toBeDefined();
  expect(host.querySelector('[role="status"]')?.textContent).toBe(strings.camera.announce.captured);
});

test("unmount and pagehide stop a live camera", async () => {
  await click(strings.camera.use);
  act(() => window.dispatchEvent(new Event("pagehide")));
  expect([disposed, appStore.getState().camera]).toEqual([1, "off"]);
  await click(strings.camera.use);
  act(() => root.unmount());
  root = createRoot(host); // afterEach unmounts again
  expect(disposed).toBe(2);
});
```

- [ ] **Step 2: Run, expect FAIL** — `pnpm -C apps/web exec vitest run test/components/cameraBar.test.tsx`.

- [ ] **Step 3: Create `apps/web/src/components/CameraBar.tsx`:**

```tsx
import { Aperture, Camera, CameraRotate, FlipHorizontal, Stop } from "@phosphor-icons/react";
import { type JSX, useEffect, useRef } from "react";
import {
  capture,
  resumeCamera,
  setMirror,
  startCamera,
  stopCamera,
  switchCamera,
} from "../app/controller.ts";
import { useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Button } from "./ui/Button.tsx";

/** Absent on insecure (http:) origins and old browsers: the camera button is not rendered.
 * Lives here, not in controller.ts, so `getUserMedia` stays out of the entry chunk (D5). */
export function cameraSupported(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
}

const ICON = { size: 16, weight: "bold", "aria-hidden": true } as const;

/** Capture removed the focused bar: land keyboard focus here, unless focus is elsewhere already. */
function ResumeButton(): JSX.Element {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) ref.current?.focus();
  }, []);
  return (
    <Button ref={ref} onClick={() => void resumeCamera()}>
      <Camera {...ICON} />
      {strings.camera.resume}
    </Button>
  );
}

/** "Use camera" (off) or "Resume camera" (captured); nothing while a camera is on or unsupported. */
export function CameraButton(): JSX.Element | null {
  const phase = useAppStore((s) => s.camera);
  if (!cameraSupported()) return null;
  switch (phase) {
    case "off":
      return (
        <Button onClick={() => void startCamera()}>
          <Camera {...ICON} />
          {strings.camera.use}
        </Button>
      );
    case "captured":
      return <ResumeButton />;
    case "requesting":
    case "live":
      return null;
  }
}

/** The source strip while the camera is requesting or live. */
export function CameraStrip(): JSX.Element {
  const source = useAppStore((s) => s.source);
  const live = useAppStore((s) => s.camera === "live");
  const mirror = useAppStore((s) => s.mirror);
  const many = useAppStore((s) => s.cameraCount > 1);
  return (
    <>
      <span className="grid size-12 shrink-0 place-items-center rounded-10 bg-surface-2 text-text-2">
        <Camera size={24} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 basis-40 flex-col">
        <p className="truncate text-label text-text">
          {live ? strings.camera.live : strings.camera.use}
        </p>
        {live && source !== null ? (
          <p className="truncate text-readout text-text-2">
            {strings.source.size(source.width, source.height)}
          </p>
        ) : (
          <p className="text-caption text-text-2">{strings.camera.requesting}</p>
        )}
      </div>
      <div key="camera" className="flex flex-wrap items-center gap-1">
        <Button variant="primary" disabled={!live} onClick={() => void capture()}>
          <Aperture {...ICON} />
          {strings.camera.capture}
        </Button>
        <Button
          variant="ghost"
          aria-pressed={mirror}
          disabled={!live}
          onClick={() => setMirror(!mirror)}
          className="aria-pressed:bg-accent-soft aria-pressed:text-text"
        >
          <FlipHorizontal {...ICON} />
          {strings.camera.mirror}
        </Button>
        {many && (
          <Button variant="ghost" disabled={!live} onClick={() => void switchCamera()}>
            <CameraRotate {...ICON} />
            {strings.camera.switch}
          </Button>
        )}
        <Button variant="ghost" onClick={stopCamera}>
          <Stop {...ICON} />
          {strings.camera.stop}
        </Button>
      </div>
    </>
  );
}

/** Phase changes only (spec §7); the per-frame readout is silenced in StatusLine while live. */
export function CameraAnnouncer(): JSX.Element {
  const phase = useAppStore((s) => s.camera);
  return (
    <p role="status" className="sr-only">
      {phase === "off" ? "" : strings.camera.announce[phase]}
    </p>
  );
}

/** Tracks stop when the converter unmounts (route change) or the page is hidden for good. */
export function useStopCameraOnLeave(): void {
  useEffect(() => {
    window.addEventListener("pagehide", stopCamera);
    return () => {
      window.removeEventListener("pagehide", stopCamera);
      stopCamera();
    };
  }, []);
}
```

- [ ] **Step 4: `SourcePanel.tsx`.** Add the import
  `import { CameraAnnouncer, CameraButton, CameraStrip, useStopCameraOnLeave } from "./CameraBar.tsx";`.
  In `SourcePanel()`, after `usePasteToLoad();` add:

```tsx
  useStopCameraOnLeave();
  const cameraOn = useAppStore((s) => s.camera === "requesting" || s.camera === "live");
```

Replace `{source === null ? (` with `{cameraOn ? (\n        <CameraStrip />\n      ) : source === null ? (`.
In the empty-state group, after `<Button onClick={pick}>{strings.source.choose}</Button>` add
`<CameraButton />`. In the loaded group, after the Clear `</Button>` add `<CameraButton />`. Before
`<UrlForm open={urlOpen} />` add `<CameraAnnouncer />`. The strip's `border-dashed` condition stays
`source === null` (a live camera always has a source after the first frame).

- [ ] **Step 5: `StatusLine.tsx`.** After `const isImageTab = …;` add
  `const live = useAppStore((s) => s.camera === "live");` and change `aria-live="polite"` to
  `aria-live={live ? "off" : "polite"}` (the readout changes up to 30×/s while live).

- [ ] **Step 6: `OutputPane.tsx`.** After `const offerDemo = …;` add
  `const live = useAppStore((s) => s.camera === "live");` and replace the `#output` `aria-label` with
  `aria-label={live ? strings.camera.preview : strings.output.ariaLabel(cells?.cols ?? 0, cells?.rows ?? 0)}`.

- [ ] **Step 7: `Privacy.tsx`.** After `<p className="mt-3">{s.nothing}</p>` add
  `<p className="mt-3">{strings.camera.privacy}</p>`.

- [ ] **Step 8: Run Step 2 again, expect PASS** (5 tests), then the full green check. Existing
  `outputPane`, `controls`, `simplePanel` and `App` tests must pass unmodified. Check sizes:
  `SourcePanel.tsx` ≤ 200 and `CameraBar.tsx` ≤ 150 pure LOC (same `awk` as Task 4).

- [ ] **Step 9: Commit**

```bash
git add apps/web/src/components/CameraBar.tsx apps/web/src/components/SourcePanel.tsx \
  apps/web/src/components/StatusLine.tsx apps/web/src/components/OutputPane.tsx \
  apps/web/src/pages/Privacy.tsx apps/web/test/components/cameraBar.test.tsx
git commit -m "feat(web): camera controls in the source strip, quiet live status, privacy copy"
```

---

## Task 6: Chunk guard, fake-camera e2e, axe while live

**Files:** Create `apps/web/test/build/cameraChunk.test.ts`, `apps/web/e2e/camera.spec.ts`;
Modify `apps/web/playwright.config.ts`.

- [ ] **Step 1: Chunk guard** — create `apps/web/test/build/cameraChunk.test.ts`:

```ts
// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const SRC = new URL("../../src/", import.meta.url);
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));

test("CameraSource is only ever imported dynamically (its own lazy chunk)", () => {
  const offenders = files.filter((f) => {
    const src = readFileSync(new URL(f, SRC), "utf8");
    return /^import\s+(?!type\s)[^;]*from\s+"[^"]*CameraSource(\.ts)?";/m.test(src);
  });
  const dynamic = files.filter((f) =>
    /import\(\s*"[^"]*CameraSource\.ts"\s*\)/.test(readFileSync(new URL(f, SRC), "utf8")),
  );
  expect([offenders, dynamic]).toEqual([[], ["app/controller.ts"]]);
});
```

Run `pnpm -C apps/web exec vitest run test/build/cameraChunk.test.ts` → PASS (Tasks 3–4 already
respect it; it guards future edits).

- [ ] **Step 2: Playwright config.** Replace the chromium project line with:

```ts
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Camera e2e (spec 2026-11-02 §9): a synthetic moving test pattern, permission auto-granted.
        launchOptions: {
          args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
        },
      },
    },
```

- [ ] **Step 3: e2e** — create `apps/web/e2e/camera.spec.ts` (`http://127.0.0.1` is a secure
  context, so `navigator.mediaDevices` exists under `vite preview`; `_headers` now allows the camera):

```ts
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { downloadBytes, downloadFormat } from "./helpers.export.ts";
import { output, renderSeq, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

test.skip(({ browserName }) => browserName !== "chromium", "WebKit has no fake camera device");

/** Keep every opened stream on `window.__streams` so a test can check its tracks ended. */
async function trackStreams(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const md = navigator.mediaDevices;
    const open = md.getUserMedia.bind(md);
    const streams: MediaStream[] = [];
    Object.assign(window, { __streams: streams });
    md.getUserMedia = async (c) => {
      const s = await open(c);
      streams.push(s);
      return s;
    };
  });
}

const allEnded = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const { __streams: streams } = window as unknown as { __streams: MediaStream[] };
    return streams.length > 0 && streams.every((s) => s.getTracks().every((t) => t.readyState === "ended"));
  });

/** Open /convert, wait for the demo, start the camera; resolves to the first live render seq. */
async function goLive(page: Page): Promise<number> {
  await gotoAndSettle(page, "/convert");
  const before = await waitForRender(page);
  await page.getByRole("button", { name: "Use camera" }).click();
  await expect(page.getByRole("button", { name: "Capture" })).toBeEnabled();
  return waitForRender(page, before);
}

test("live camera output changes over time", async ({ page }) => {
  const seq = await goLive(page);
  await expect(output(page)).toHaveAttribute("aria-label", "Live camera preview as ASCII");
  const first = await output(page).textContent();
  await waitForRender(page, seq + 5);
  await expect.poll(() => output(page).textContent()).not.toBe(first);
});

test("Capture freezes the frame, stops the camera, and exports", async ({ page }) => {
  await trackStreams(page);
  await goLive(page);
  await page.getByRole("button", { name: "Capture" }).click();
  await expect(page.getByRole("button", { name: "Resume camera" })).toBeFocused();
  expect(await allEnded(page)).toBe(true);
  await page.waitForTimeout(500); // let the captured image's own render land
  const frozen = await renderSeq(page);
  await page.waitForTimeout(500); // asserting absence: a stopped camera renders nothing more
  expect(await renderSeq(page)).toBe(frozen);
  const download = await downloadFormat(page, "txt");
  expect(download.suggestedFilename()).toMatch(/^camera.*\.txt$/);
  expect((await downloadBytes(download)).length).toBeGreaterThan(0);
});

test("leaving the converter stops the camera", async ({ page }) => {
  await trackStreams(page);
  await goLive(page);
  await page.getByRole("link", { name: "Privacy" }).first().click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect.poll(() => allEnded(page)).toBe(true);
});

test("a denied camera explains how to re-enable it and keeps the image", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
  await page.getByRole("button", { name: "Use camera" }).click();
  await expect(page.getByRole("alert")).toContainText("Camera access is blocked");
  await expect(page.getByRole("button", { name: "Use camera" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
});

test("keeps frames smooth while live (main-thread budget, plan D13)", async ({ page }) => {
  await goLive(page);
  const deltas = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const out: number[] = [];
        let last = performance.now();
        const step = (t: number): void => {
          out.push(t - last);
          last = t;
          if (out.length < 120) requestAnimationFrame(step);
          else resolve(out);
        };
        requestAnimationFrame(step);
      }),
  );
  const sorted = [...deltas].sort((a, b) => a - b);
  expect(sorted[Math.floor(sorted.length / 2)]).toBeLessThanOrEqual(20);
});

for (const theme of ["dark", "light"] as const) {
  test(`${theme}: no serious or critical axe violations while live`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("asciilab.theme", t), theme);
    await goLive(page);
    // Thumbnails are aria-hidden decorative art (as in a11y.spec.ts).
    const { violations } = await new AxeBuilder({ page }).exclude("[data-thumb]").analyze();
    const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(blocking.map((v) => v.id)).toEqual([]);
  });
}
```

- [ ] **Step 4: Run** — `pnpm -C apps/web exec playwright test e2e/camera.spec.ts`. Expected: 7 passed
  in chromium, 7 skipped in webkit. Then the whole suite: `pnpm -C apps/web test:e2e` — the fake
  camera args must not change any other chromium spec.

- [ ] **Step 5: Commit**

```bash
git add apps/web/test/build/cameraChunk.test.ts apps/web/e2e/camera.spec.ts apps/web/playwright.config.ts
git commit -m "test(web): camera chunk guard and fake-camera e2e"
```

---

## Task 7: Final gate — unit, types, lint, build, chunk size, e2e, Lighthouse

**Files:** none (fix-ups only, committed with the task they belong to).

- [ ] **Step 1: Unit + types + lint**

```bash
pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm biome check apps/web
```
Expected: all green, no new warnings.

- [ ] **Step 2: Build + chunk budget**

```bash
pnpm -C apps/web build
ls apps/web/dist/assets | grep -E '^CameraSource-.*\.js$'
gzip -c apps/web/dist/assets/CameraSource-*.js | wc -c    # expect ≤ 6144
grep -l "getUserMedia" apps/web/dist/assets/*.js          # expect only CameraSource-*.js
```
`grep` also must not list the entry chunk or `ImageWorkspace-*.js` (the support check reads
`mediaDevices?.getUserMedia` as a property access — if the minifier keeps the identifier there, the
expected list is `CameraSource-*.js` plus `ImageWorkspace-*.js`; the entry chunk must never appear).

- [ ] **Step 3: e2e** — `pnpm -C apps/web test:e2e`. Expected: everything that passed at `61fe17a`
  still passes; `camera.spec.ts` 7 passed (chromium) / 7 skipped (webkit).

- [ ] **Step 4: Lighthouse** — `pnpm -C apps/web lighthouse`. Expected: scores on `/` and `/convert`
  equal to the baseline run (the camera chunk is not requested on load; verify in the LHCI network
  list that no `CameraSource-*.js` request appears).

- [ ] **Step 5: Manual check (real camera, chromium + Safari 16+)** — `pnpm -C apps/web preview`:
  Use camera → prompt → live art; Mirror flips; Simple style and Pro cols change live; hide the tab
  for 10 s (DevTools Performance shows no grabs/renders); Capture → Resume camera focused, camera light
  off; Download `.png` works; Switch camera on a phone (front ↔ back, Mirror follows); navigate to
  `/privacy` → camera light off and the new paragraph is present.

- [ ] **Step 6: Report** — commit hashes of Tasks 1–6, gz size of `CameraSource-*.js`, rAF median
  from the smooth-frames test, Lighthouse before/after.

---

## Self-review

### Spec coverage

| Spec section | Task |
|---|---|
| §1 Goal | 1–6 |
| §2 Current state (Permissions-Policy blocks camera) | 1 |
| §3 States, errors, Mirror, Switch, Copy/Download while live, thumbnails, develop, mascot, URL, leaving, hidden tab | 3 (errors, mirror, ticker/hidden), 4 (phases, switch, capture, stop), 5 (UI, leave), 2 (thumbnails/develop unaffected via D1); mascot/URL need no code (verified in §3) |
| §4.1 Two versions | 2 |
| §4.2 `CameraSource` | 3 |
| §4.3 Controller API | 4 |
| §4.4 Store additions | 1 |
| §4.5 UI | 5 |
| §5 Copy | 1 |
| §6 Privacy / CSP / Permissions-Policy | 1 (`_headers`), 5 (`/privacy`) |
| §7 Accessibility (announcer, aria-live off, label, focus to Resume, 44 px) | 5, 6 (axe) |
| §8 Performance budgets | 2–3 (pull, throttle, hidden), 6 (smooth frames, chunk guard), 7 (gz size, Lighthouse) |
| §9 Testing | 1–6 |
| §10 Out of scope | not implemented by design |

### Placeholder scan

Searched for `TBD`, `TODO`, `implement later`, `similar to Task`, `add tests`, `appropriate error
handling`, `fill in`: none. Every code step has complete code or an exact anchored edit; every run
step has its command and expected result. The two conditional instructions (OffscreenCanvas wrapper in
Task 3 Step 4, minifier note in Task 7 Step 2) state their exact trigger and replacement.

### Type and name consistency

- `SourceErrorKind` `camera-denied | camera-missing | camera-busy`, `OpenCamera`, `LiveSource`,
  `isLive` — Task 1 (`FrameSource.ts`); used by Tasks 3, 4, 5.
- `CameraPhase`, runtime `camera` / `mirror` / `cameraCount` — Task 1; written by Task 4, read by Task 5.
- `strings.camera.*` (`use`, `name`, `live`, `requesting`, `capture`, `resume`, `stop`, `mirror`,
  `switch`, `preview`, `privacy`, `announce.{requesting,live,captured}`, `errors.{denied,missing,busy}`)
  — Task 1; used in Tasks 3–5; e2e literals in Task 6 match them.
- `getPixelsVersion`, `notifyPixels` — Task 2; `notifyPixels` passed as `onFrame` in Task 4.
- `CameraSource.open(opts)`, `cameraDeps`, `CameraCtx`, `CameraCanvas`, `CAMERA_EDGE`, `MIN_GAP_MS`
  — Task 3; `deps.openCamera` default imports it in Task 4.
- `startCamera`, `capture`, `resumeCamera`, `switchCamera`, `setMirror`,
  `stopCamera` — Task 4; used by `CameraBar.tsx` (Task 5). `cameraSupported` — Task 5 (`CameraBar.tsx`).
- `CameraButton`, `CameraStrip`, `CameraAnnouncer`, `useStopCameraOnLeave` — Task 5 (`CameraBar.tsx`),
  used by `SourcePanel.tsx`.
- DOM contract shared with e2e: buttons "Use camera" / "Capture" / "Resume camera"; `#output`
  `aria-label` "Live camera preview as ASCII"; `role="alert"` error line; chunk `CameraSource-*.js`.
