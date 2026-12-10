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

function fitEdge(w: number, h: number): { width: number; height: number } {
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
    const { width, height } = fitEdge(video.videoWidth, video.videoHeight);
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
