import type { CellBuffer, Frame, RenderOptions } from "@asciilab/engine";
import { useSyncExternalStore } from "react";
import { type FrameSource, SourceError } from "../sources/FrameSource.ts";
import { ImageSource } from "../sources/ImageSource.ts";
import { appStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { EngineClient } from "../worker/client.ts";

export interface RenderClient {
  render(frame: Frame | null, options: RenderOptions): Promise<CellBuffer | null>;
}

/** Seams replaced in tests (happy-dom has no image decode or worker). */
export const deps: {
  fromBlob: (blob: Blob, name: string) => Promise<FrameSource>;
  fromUrl: (url: string) => Promise<FrameSource>;
  fetch: (url: string) => Promise<Response>;
  now: () => number;
} = {
  fromBlob: (blob, name) => ImageSource.fromBlob(blob, name),
  fromUrl: (url) => ImageSource.fromUrl(url),
  fetch: (url) => fetch(url),
  now: () => performance.now(),
};

let client: RenderClient | null = null;
let source: FrameSource | null = null;
let frameVersion = 0;
/** Latest-wins token: a slow decode never overwrites a newer load or a clear. */
let loadToken = 0;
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

export function subscribeFrame(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useFrameVersion(): number {
  return useSyncExternalStore(subscribeFrame, getFrameVersion, getFrameVersion);
}

function bump(): void {
  frameVersion++;
  for (const cb of listeners) cb();
}

function replace(next: FrameSource | null): void {
  source?.dispose();
  source = next;
  bump();
}

/** `remote` loads (demo, URL) fail as decode/CORS errors when offline; say what actually happened. */
async function load(
  make: () => Promise<FrameSource>,
  name: string,
  remote: boolean,
): Promise<void> {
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
    setRuntime({
      source: info,
      error: null,
      notice: downscaled
        ? strings.notices.downscaled(info.originalWidth, info.originalHeight)
        : null,
    });
    replace(next);
  } catch (err) {
    if (token !== loadToken) return;
    const offline = remote && typeof navigator !== "undefined" && !navigator.onLine;
    const error = offline
      ? strings.errors.offline
      : err instanceof SourceError
        ? err.message
        : strings.errors.decode(name);
    setRuntime({ status: "error", error });
  }
}

export const loadBlob = (blob: Blob, name: string): Promise<void> =>
  load(() => deps.fromBlob(blob, name), name, false);

export const loadUrl = (url: string): Promise<void> => load(() => deps.fromUrl(url), url, true);

export function loadDemo(): Promise<void> {
  return load(
    async () => {
      const res = await deps.fetch("/demo.png");
      if (!res.ok) throw new Error(`demo fetch ${res.status}`);
      return deps.fromBlob(await res.blob(), "demo.png");
    },
    "demo.png",
    true,
  );
}

export function clear(): void {
  loadToken++;
  appStore
    .getState()
    .setRuntime({ source: null, cells: null, error: null, notice: null, status: "idle" });
  replace(null);
}
