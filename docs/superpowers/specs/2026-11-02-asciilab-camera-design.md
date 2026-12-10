# asciilab — Live camera source in the converter design spec

Status: Draft, 2026-11-02. Product owner brief: "live video camera feature"; the defaults below were
recommended by the brief and are settled here without an approval stop. Scope: `apps/web` only
(`/convert`, `/privacy`, `public/_headers`, Playwright config). Baseline: `61fe17a`.

## 1. Goal

A **"Use camera"** source inside the image converter at `/convert`, next to Choose file / URL. The
webcam stream renders live through the existing worker with the current settings (Simple presets and
Pro controls apply live). **Capture** freezes the current frame into a normal image source, so every
copy / download / share path works unchanged; **Resume** goes live again. Frames never leave the
device. No new route, no new dependency, no Lighthouse regression.

## 2. Current state (from code)

- `sources/FrameSource.ts`: `FrameSource { info: SourceInfo; current(): Frame; dispose(): void }`
  ("One image (v1) or, later, a video/webcam stream: the renderer only sees `current()`").
  `SourceError(kind: "decode" | "url" | "too-large")`.
- `sources/ImageSource.ts`: decodes a blob/`<img>` into one RGBA `Frame` (long edge ≤ 4096) plus a
  160 px thumbnail object URL; `dom` seams for happy-dom.
- `app/controller.ts`: module state `source`, `frameVersion` (bumped by `replace()` — i.e. on every
  source change), `loadToken` (latest-wins). `load(make, name, kind)` sets `status: "loading"`, awaits
  the source, writes `source` info + downscale notice, applies/reverts the demo look, `replace()`s
  (which disposes the old source). `clear()` resets runtime and `replace(null)`.
  `subscribeFrame` / `useFrameVersion` / `getFrameVersion` expose the version.
- `app/useRenderLoop.ts`: one render in flight; changes during a render set `dirty` and run once it
  settles (so the newest state wins, intermediate ones drop). `run()` sends the frame only when
  `getFrameVersion()` changed, sets `status: "rendering"` then `"idle"` with `cells`/`renderMs`. A
  result is dropped as stale when `getFrameVersion()` moved during the render.
- `worker/client.ts` `EngineClient.render(frame, options)`: copies the frame (kept for crash resend)
  and posts a second copy as a transferable; `null` frame = options-only re-render.
- `app/useThumbnails.ts`: six Simple-style tiles on a dedicated client, keyed on
  `f${useFrameVersion()}` + options, started 150 ms after the store is settled (`status === "idle"`).
- `components/OutputPane.tsx`: paints `cells` into `<pre id="output" role="img" aria-label=…>`;
  `markDevelop()` replays the develop animation when `getFrameVersion()` differs from the shown one.
  `StageMascot` shows only while `cells === null`.
- `components/StatusLine.tsx`: the readout (`cols × rows · mode · ms`) is `aria-live="polite"`.
- `components/SourcePanel.tsx`: empty state (Load demo / Choose file… / URL) or loaded state
  (thumbnail, name, size, Replace / Clear); 180 pure LOC.
- `public/_headers`: `Permissions-Policy: camera=(), microphone=(), geolocation=()` — **blocks the
  camera today**. The same file is applied by `cspHeadersPlugin` to `vite dev` and `vite preview`, so
  e2e runs see it too. CSP has no `media-src`; a `MediaStream` on `srcObject` is not a URL fetch and is
  not governed by CSP.
- `urlState.ts` serialises `settings` only; runtime state never reaches the URL.
- `playwright.config.ts`: projects `chromium` (Desktop Chrome) and `webkit`; `vite preview` server.

## 3. UX flow and states

The button **Use camera** (Phosphor `Camera`) sits in the source strip in both the empty and the
loaded state. It is rendered only when `navigator.mediaDevices?.getUserMedia` exists (absent on
insecure `http:` origins and old browsers), so it never appears where it cannot work.

| Phase (`camera`) | Enter on | Source strip shows | Stage shows | Leaves on |
|---|---|---|---|---|
| `off` | boot; Stop; Clear; any file/URL/demo load; start failure; route change; `pagehide` | today's strip + **Use camera** | previous art (or mascot when none) | Use camera → `requesting` |
| `requesting` | Use camera; Resume; Switch camera | camera icon + caption `strings.camera.requesting` (nothing is uploaded) | previous art unchanged | grant → `live`; error → `off` + alert |
| `live` | stream playing, first frame grabbed | camera icon, "Live camera", size; **Capture** (primary), **Mirror** (pressed toggle), **Switch camera** (only when > 1 camera), **Stop** | live ASCII, current settings | Capture → `captured`; Stop/Clear/load → `off` |
| `captured` | Capture's `ImageSource` loaded | today's loaded strip (thumbnail, `camera.png`) + **Resume camera** | the frozen frame | Resume → `requesting`; any load/Clear → `off` |

Errors (alert line under the status readout, existing `role="alert"`; the previous image stays):

| `DOMException.name` | `SourceErrorKind` | Copy |
|---|---|---|
| `NotAllowedError`, `SecurityError` | `camera-denied` | how to re-enable + "or choose a file instead" (Choose file / Replace is on the same strip) |
| `NotFoundError`, `OverconstrainedError` | `camera-missing` | no camera found, choose a file instead |
| `NotReadableError`, `AbortError`, anything else | `camera-busy` | in use by another app or failed to start, close it and retry |

Behaviour details:

- **Mirror** defaults to on. It flips the frame *before* render, so exports match the preview. The
  choice survives Capture/Resume; **Switch camera** sets it from the new track's `facingMode`
  (`"environment"` → off, otherwise on).
- **Switch camera** cycles through `enumerateDevices()` video inputs (listed after permission, when
  labels and ids are real). On phones this is the front/back flip; on desktops it walks the attached
  cameras. One control instead of a device `<select>` plus a flip button. The old stream is stopped
  *before* the new one is requested (phones refuse two open cameras).
- **While live**, Copy and Download act on the latest rendered `cells` exactly as for an image (file
  base name `camera.png` → `camera.txt`, …). No GIF/recording in v1.
- **Thumbnails** (Simple style picker) are keyed on the *source* version, which a live frame does not
  bump: they render once from the first live frame, re-render (options-only, same frame) when settings
  change, and refresh on Capture. Never per frame.
- **Develop animation** plays once when live starts and once on Capture (both are source changes),
  never per frame.
- **Mascot**: hidden while live because `cells !== null` (no change needed).
- **URL**: camera state is runtime-only and never serialised; a shared link never opens the camera.
- **Leaving**: SourcePanel unmount (route change) and `pagehide` call `stopCamera()`, which clears a
  live source (stage empties; the user chose to leave a live view, not to capture it).
- **Hidden tab**: the frame ticker runs on `requestAnimationFrame` (not fired in hidden tabs) and also
  skips while `document.visibilityState === "hidden"`; the stream keeps running so returning is
  instant.

## 4. Architecture

### 4.1 Two versions instead of one

The core change: `controller.ts` separates **source identity** from **pixels**.

- `frameVersion` (unchanged meaning): bumped by `replace()` only. Consumers that must not react per
  live frame keep using it: render-loop staleness, `markDevelop`, `useThumbnails`.
- `pixelsVersion` (new): bumped by `replace()` **and** by `notifyPixels()`, which a live source calls
  at ≤ 30 Hz. Only the render loop reads it (`getPixelsVersion()`), to decide whether to send a frame.
  `notifyPixels()` calls the existing `subscribeFrame` listeners; `useSyncExternalStore` subscribers of
  `getFrameVersion` do not re-render because their snapshot did not change.

The render loop then needs three edits: `frameChanged` compares `pixelsVersion`; the early return in
`onChange` compares `pixelsVersion`; and a render whose source and options are unchanged (a new live
frame only) does **not** set `status: "rendering"` (no 30 Hz status flicker, thumbnails stay settled).
A result for an older live frame of the same source is kept (it is the newest *rendered* frame); the
`dirty` flag then renders the newest one. That is the frame-dropping policy: one render in flight,
newest pixels next, everything in between skipped.

### 4.2 `CameraSource` (lazy chunk `CameraSource-*.js`)

`apps/web/src/sources/CameraSource.ts` implements a new `LiveSource extends FrameSource`
(declared in `FrameSource.ts`, type-only, so the main chunk never imports the camera code):

```ts
export interface LiveSource extends FrameSource {
  readonly deviceId: string;
  readonly deviceIds: readonly string[];
  readonly facing: "user" | "environment" | null;
  setMirror(on: boolean): void;
  /** Stops the ticker; the canvas still holds the last grabbed frame, returned as PNG. */
  snapshot(): Promise<Blob>;
}
```

`CameraSource.open({ deviceId, mirror, onFrame })`:
`getUserMedia({ video: deviceId ? { deviceId: { exact }, width: { ideal: 1280 }, height: { ideal: 720 } } : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })`
→ hidden, detached `<video muted playsInline>` with `srcObject = stream`, `await play()` → size fitted
so the long edge ≤ 512 px → one `OffscreenCanvas(w, h)` with a `willReadFrequently` 2D context,
created once → `enumerateDevices()` video-input ids → first grab → rAF ticker that calls `onFrame`
(= `notifyPixels`) at most every 30 ms. Any failure after `getUserMedia` stops the tracks before
rethrowing; `DOMException` names map to `SourceError` kinds (§3).

**Pull, not push.** The ticker only signals; `current()` grabs (`setTransform` for mirror →
`drawImage(video)` → `getImageData`) when the render loop actually sends a frame. A frame is therefore
grabbed only when the worker is free: zero wasted grabs when rendering is slower than 30 fps.

`info`: `name: "camera.png"`, `width/height` = fitted size, `originalWidth/Height` = the same (no
"Downscaled" notice for a camera), `thumbnailUrl: null`. `dispose()` is idempotent: cancel the rAF,
`track.stop()` on every track, `srcObject = null`; afterwards `current()` returns the last frame.
`// ponytail:` the fitted size is fixed at open; a phone rotation stretches until Switch/Resume.

### 4.3 Controller API (main chunk)

```ts
export function cameraSupported(): boolean;               // navigator.mediaDevices?.getUserMedia
export function startCamera(deviceId?: string | null): Promise<void>; // requesting → live
export function capture(): Promise<void>;                 // live → captured (ImageSource via snapshot)
export function resumeCamera(): Promise<void>;            // captured → requesting → live (same device)
export function switchCamera(): Promise<void>;            // next device; mirror from facingMode
export function setMirror(on: boolean): void;             // store + live source
export function stopCamera(): void;                       // clear() if a live source is loaded
export const getPixelsVersion: () => number;
export function notifyPixels(): void;
```

`deps.openCamera(opts)` is the seam; its default does the dynamic
`import("../sources/CameraSource.ts")`, the only reference to that module outside itself. `LoadKind`
gains `"camera"` and `"capture"`; a successful load writes `camera` = `live` / `captured` / `off`
(exhaustive `switch`); the offline message applies to `url`/`demo` only; demo-look reversal treats
both new kinds like `file`. A failed `camera` load sets `camera: "off"`. Capture goes through the
normal `load()` with `deps.fromBlob(snapshot, "camera.png")`, so the captured frame is a plain
`ImageSource` with a thumbnail, and `replace()` disposes the `CameraSource` (tracks stop).

### 4.4 Store additions (`state/store.ts`, runtime only)

```ts
export type CameraPhase = "off" | "requesting" | "live" | "captured";
// RuntimeState
camera: CameraPhase;   // initial "off"
mirror: boolean;       // initial true
cameraCount: number;   // video inputs after permission; initial 0
```

### 4.5 UI

New `components/CameraBar.tsx` (in the `ImageWorkspace` chunk; ~1 kB gz of JSX + icons):
`CameraButton` (Use camera when off, Resume camera when captured), `CameraStrip` (icon, caption and live controls while requesting/live), `CameraAnnouncer`
(`sr-only` `role="status"` text for `requesting`/`live`/`captured`; empty when `off`), and
`useStopCameraOnLeave()` (`pagehide` listener + unmount cleanup). `SourcePanel` renders them;
`StatusLine` sets `aria-live="off"` while live; `OutputPane` uses `strings.camera.preview` as the
`aria-label` while live. No new tokens, primitives or CSS: existing `Button` variants and Phosphor
icons (`Camera`, `Aperture`, `FlipHorizontal`, `CameraRotate`, `Stop`), so `DESIGN.md` and
`index.css` are untouched.

## 5. Controls and copy (append to `apps/web/src/strings.ts`, after `home`)

```ts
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
```

## 6. Privacy, CSP, Permissions-Policy

- Frames go `<video>` → `OffscreenCanvas` → worker `postMessage`. There is no network path, and CSP
  `connect-src 'self'` still guarantees it. Nothing about CSP changes.
- `public/_headers`: `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. Without it
  `getUserMedia` rejects with `NotAllowedError` in production, `vite dev` and `vite preview` alike.
  `test/headers.test.ts` asserts the value.
- `/privacy` gets one paragraph, `strings.camera.privacy`, after `privacy.nothing` in the "On your
  device" section. The home "Private by design" body already says "processed on your device"; it is
  not changed (it covers images in general and the camera is a converter detail).
- Audio is never requested (`audio: false`).

## 7. Accessibility

- All controls are `Button`s (`sm` → 44 px under coarse pointers), keyboard operable, sentence-case
  labels; Mirror is a toggle with `aria-pressed`; icon + text labels everywhere (no icon-only
  buttons).
- `CameraAnnouncer` announces phase changes only (three short strings); the per-frame readout is
  silenced by `aria-live="off"` on the status line while live; errors keep the existing `role="alert"`.
- The live `<pre>` keeps `role="img"` with the label "Live camera preview as ASCII" (its content
  changes 30×/s and is not read).
- `prefers-reduced-motion` does not stop live video (user-initiated content); the develop animation
  already honours it in `index.css`.
- Focus: Capture replaces the live bar with the loaded strip; focus moves to **Resume camera**
  (`autoFocus` on it after a capture) so keyboard users are not dropped to `<body>`.

## 8. Performance budgets

| Budget | Value | How it is held / measured |
|---|---|---|
| Main-thread work per live frame at 640×360 → 96 cols | ≤ 16 ms | grab at ≤ 512 px long edge (`drawImage` + `getImageData` ≈ 1–3 ms), worker renders, paint as today. e2e `camera.spec.ts` "keeps frames smooth": rAF intervals over 2 s live, median ≤ 20 ms. |
| Live frame rate | ≤ 30 fps | ticker gap ≥ 30 ms; one render in flight; pull-on-send. |
| Allocations per frame | the `ImageData` + the client's two existing copies (kept copy for crash resend, transferred copy) | canvas, context and video are created once; no per-frame closures in the ticker. Removing the client copies would change the crash-resend contract; not in scope. |
| Hidden tab | 0 grabs, 0 renders | rAF does not fire; ticker also checks `visibilityState`. |
| Lazy code | `CameraSource-*.js` ≤ 6 kB gz, fetched only on the first click | dynamic import in `deps.openCamera`; `test/build/cameraChunk.test.ts` forbids static imports; gate measures gz size. |
| Lighthouse | unchanged on `/` and `/convert` | camera code is not in either initial graph; `CameraBar` adds ~1 kB to the already-lazy `ImageWorkspace` chunk. |

## 9. Testing

- Unit (Vitest + happy-dom, seams `cameraDeps`):
  `test/sources/cameraSource.test.ts` — constraints; size fit; mirror transform; pull-on-`current()`;
  ticker throttle and hidden skip; error-name mapping; tracks stopped on dispose and on post-open
  failure; `snapshot()` stops ticking.
  `test/app/controller.test.ts` (appended) — pixels vs frame version; camera phases through
  start/capture/resume/stop/switch/error; demo-look and offline mapping for the new kinds.
  `test/app/renderLoop.test.ts` (appended) — a pixels-only change sends the frame without a
  `"rendering"` status; a result for an older live frame is kept and the newest is sent next.
- Component: `test/components/cameraBar.test.tsx` — button hidden without `mediaDevices`; per-phase
  controls; Switch only when `cameraCount > 1`; Mirror `aria-pressed`; announcer text; unmount and
  `pagehide` stop the camera.
- Build: `test/build/cameraChunk.test.ts` (static-import guard); `test/headers.test.ts`
  (`camera=(self)`).
- e2e `e2e/camera.spec.ts` (chromium with `--use-fake-device-for-media-stream` and
  `--use-fake-ui-for-media-stream`; WebKit skipped: "WebKit has no fake camera device"): live renders
  change over time; Capture freezes, stops tracks, and `.txt` download works; route change stops
  tracks; denied → alert + Use camera back + image kept; smooth frames; axe in both themes while live.

## 10. Out of scope (v1)

Recording / "Record 3 s → GIF" (follow-up once the GIF export lands), video files as a source,
filters or effects on the stream, QR scanning, multiple simultaneous streams, audio, a device
`<select>`, re-fitting on phone rotation without Switch/Resume, persisting the camera across routes.

## 11. Open questions

None.
