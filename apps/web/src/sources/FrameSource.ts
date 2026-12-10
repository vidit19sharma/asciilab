import type { Frame } from "@asciilab/engine";

export interface SourceInfo {
  name: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  thumbnailUrl: string | null;
}

/** One image (v1) or, later, a video/webcam stream: the renderer only sees `current()`. */
export interface FrameSource {
  readonly info: SourceInfo;
  current(): Frame;
  dispose(): void;
}

export type SizeCheck =
  | { kind: "ok" }
  | { kind: "downscale"; width: number; height: number }
  | { kind: "too-large" };

export const MAX_LONG_EDGE = 4096;
export const MAX_PIXELS = 64_000_000;

export function checkSize(width: number, height: number): SizeCheck {
  if (width * height > MAX_PIXELS) return { kind: "too-large" };
  const long = Math.max(width, height);
  if (long <= MAX_LONG_EDGE) return { kind: "ok" };
  const scale = MAX_LONG_EDGE / long;
  return {
    kind: "downscale",
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export type SourceErrorKind =
  | "decode"
  | "url"
  | "too-large"
  | "camera-denied"
  | "camera-missing"
  | "camera-busy";

export class SourceError extends Error {
  readonly kind: SourceErrorKind;
  constructor(kind: SourceErrorKind, message: string) {
    super(message);
    this.name = "SourceError";
    this.kind = kind;
  }
}

export function nameFromUrl(url: string): string {
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    path = url.split(/[?#]/)[0] ?? "";
  }
  const last = path.split("/").pop() ?? "";
  if (last === "") return "image";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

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
