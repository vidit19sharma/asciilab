import { type CellBuffer, DEFAULT_OPTIONS, type Frame, type RenderOptions } from "@asciilab/engine";
import { useSyncExternalStore } from "react";
import {
  type FrameSource,
  isLive,
  type LiveSource,
  type OpenCamera,
  SourceError,
} from "../sources/FrameSource.ts";
import { ImageSource } from "../sources/ImageSource.ts";
import { appStore, type CameraPhase, DEMO_LOOK } from "../state/store.ts";
import { strings } from "../strings.ts";
import { EngineClient } from "../worker/client.ts";
import { type DemoPick, pickDemo, sessionStore } from "./demoPick.ts";

export interface RenderClient {
  render(frame: Frame | null, options: RenderOptions): Promise<CellBuffer | null>;
}

/** Seams replaced in tests (happy-dom has no image decode or worker). */
export const deps: {
  fromBlob: (blob: Blob, name: string) => Promise<FrameSource>;
  fromUrl: (url: string) => Promise<FrameSource>;
  fetch: (url: string) => Promise<Response>;
  now: () => number;
  openCamera: (opts: OpenCamera) => Promise<LiveSource>;
} = {
  fromBlob: (blob, name) => ImageSource.fromBlob(blob, name),
  fromUrl: (url) => ImageSource.fromUrl(url),
  fetch: (url) => fetch(url),
  now: () => performance.now(),
  openCamera: async (opts) => (await import("../sources/CameraSource.ts")).CameraSource.open(opts),
};

let client: RenderClient | null = null;
let source: FrameSource | null = null;
let frameVersion = 0;
let pixelsVersion = 0;
/** Latest-wins token: a slow decode never overwrites a newer load or a clear. */
let loadToken = 0;
/** Device of the last live camera, reopened by Resume. */
let cameraDevice: string | null = null;
const listeners = new Set<() => void>();

export function getClient(): RenderClient {
  client ??= new EngineClient();
  return client;
}

export function setClient(next: RenderClient | null): void {
  client = next;
}

export const getFrame = (): Frame | null => source?.current() ?? null;
export const hasFrame = (): boolean => source !== null;
export const getFrameVersion = (): number => frameVersion;

/** Bumped by every source change and by a live source's new pixels; only the render loop reads it. */
export const getPixelsVersion = (): number => pixelsVersion;

/** A live source has new pixels: the render loop pulls them; source-keyed consumers ignore it. */
export function notifyPixels(): void {
  pixelsVersion++;
  for (const cb of listeners) cb();
}

export function subscribeFrame(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useFrameVersion(): number {
  return useSyncExternalStore(subscribeFrame, getFrameVersion, getFrameVersion);
}

function bump(): void {
  frameVersion++;
  notifyPixels();
}

function replace(next: FrameSource | null): void {
  source?.dispose();
  source = next;
  bump();
}

/** `remote` loads (demo, URL) fail as decode/CORS errors when offline; say what actually happened. */
type LoadKind = "file" | "url" | "demo" | "camera" | "capture";

/** The demo starts on its own look; any other image gets the defaults back if it still shows. */
function applyDemoLook(kind: LoadKind): void {
  const { settings, demoLook, demoBackground, setOptions, setRuntime } = appStore.getState();
  const { background, invert } = settings.options;
  switch (kind) {
    case "demo":
      // The URL or the user already chose one of them: leave both alone.
      if (background !== DEFAULT_OPTIONS.background || invert !== DEFAULT_OPTIONS.invert) return;
      setOptions(DEMO_LOOK); // clears both flags, so they are set after
      setRuntime({ demoLook: true, demoBackground: true });
      return;
    case "file":
    case "url":
    case "camera":
    case "capture":
      // Revert whatever of the demo look is still the demo's (a user change cleared its flag).
      if (demoLook) setOptions({ invert: DEFAULT_OPTIONS.invert });
      if (demoBackground) setOptions({ background: DEFAULT_OPTIONS.background });
      return;
  }
}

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

async function load(make: () => Promise<FrameSource>, name: string, kind: LoadKind): Promise<void> {
  const token = ++loadToken;
  const { setRuntime } = appStore.getState();
  setRuntime({ status: "loading", error: null });
  try {
    const next = await make();
    if (token !== loadToken) {
      next.dispose();
      return;
    }
    const { info } = next;
    const downscaled = info.width !== info.originalWidth || info.height !== info.originalHeight;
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
    applyDemoLook(kind);
    replace(next);
  } catch (err) {
    if (token !== loadToken) return;
    const offline =
      (kind === "url" || kind === "demo") && typeof navigator !== "undefined" && !navigator.onLine;
    const error = offline
      ? strings.errors.offline
      : err instanceof SourceError
        ? err.message
        : strings.errors.decode(name);
    setRuntime({ status: "error", error, ...(kind === "camera" ? { camera: "off" } : {}) });
  }
}

export const loadBlob = (blob: Blob, name: string): Promise<void> =>
  load(() => deps.fromBlob(blob, name), name, "file");

export const loadUrl = (url: string): Promise<void> => load(() => deps.fromUrl(url), url, "url");

/** Read before useUrlSync rewrites the query: `?demo=N` is not a setting, so it is dropped. */
const LANDING_SEARCH = window.location.search;

export function loadDemo(
  pick: DemoPick = pickDemo(LANDING_SEARCH, sessionStore(), Math.random),
): Promise<void> {
  return load(
    async () => {
      const res = await deps.fetch(`/demo/${pick}.png`);
      if (!res.ok) throw new Error(`demo fetch ${res.status}`);
      return deps.fromBlob(await res.blob(), "demo.png");
    },
    "demo.png",
    "demo",
  );
}

export function clear(): void {
  loadToken++;
  appStore.getState().setRuntime({
    source: null,
    cells: null,
    error: null,
    notice: null,
    status: "idle",
    camera: "off",
  });
  replace(null);
}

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
  const name = strings.camera.name;
  // The snapshot runs under the load token: a Stop or a newer source wins over a late capture.
  const loading = load(async () => deps.fromBlob(await cam.snapshot(), name), name, "capture");
  const token = loadToken;
  await loading;
  // Still ours and still live: the snapshot or its decode failed on a frozen camera.
  if (token === loadToken && liveSource() === cam) stopAfterFailure();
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
  if (now === cam)
    stopAfterFailure(); // the next camera failed to open
  else if (now !== null) setMirror(now.facing !== "environment");
}

export function setMirror(on: boolean): void {
  appStore.getState().setRuntime({ mirror: on });
  liveSource()?.setMirror(on);
}

/** Stop, or leaving the converter (unmount, pagehide): a live camera stops and the stage clears;
 * a pending one is cancelled (disposed when it opens) and the image already showing stays. */
export function stopCamera(): void {
  if (liveSource() !== null) clear();
  else if (appStore.getState().camera === "requesting") {
    loadToken++;
    appStore.getState().setRuntime({ camera: "off", status: "idle" });
  }
}

/** A frozen camera is left on stage: stop it, but keep the error that explains why. */
function stopAfterFailure(): void {
  const { error } = appStore.getState();
  stopCamera();
  appStore.getState().setRuntime({ status: "error", error });
}
