import type { CellBuffer, ColorMode } from "@asciilab/engine";
import { ANIMATIONS, type AnimationId, type FrameSpec, type Grid } from "./animations.ts";
import { type Atlas, composeColour, composeMono } from "./compose.ts";
import {
  deltaFrame,
  GIF_TRAILER,
  type GifFrame,
  gifFrame,
  gifHeader,
  paletteBits,
} from "./encode.ts";
import { colourTables, type Inks, monoPalette, type Rgb } from "./palette.ts";
import { GIF_DELAY_CS, type GifPlan } from "./plan.ts";

export interface GifJob {
  readonly animation: AnimationId;
  readonly colorMode: ColorMode;
  readonly grid: Grid;
  readonly plan: GifPlan;
  readonly variants: readonly CellBuffer[];
  readonly atlas: Atlas;
  readonly inks: Inks;
}

export type FromGifWorker =
  | { readonly type: "progress"; readonly done: number; readonly total: number }
  | { readonly type: "done"; readonly blob: Blob }
  | { readonly type: "error"; readonly message: string };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;

/** Shape check at the worker boundary (the job comes from our own main thread). */
export function isGifJob(x: unknown): x is GifJob {
  return (
    isRecord(x) &&
    typeof x.animation === "string" &&
    Object.hasOwn(ANIMATIONS, x.animation) &&
    isRecord(x.plan) &&
    isRecord(x.grid) &&
    Array.isArray(x.variants) &&
    x.variants.length > 0 &&
    x.atlas instanceof Map
  );
}

export function isFromGifWorker(x: unknown): x is FromGifWorker {
  if (!isRecord(x)) return false;
  if (x.type === "progress") return typeof x.done === "number" && typeof x.total === "number";
  if (x.type === "done") return x.blob instanceof Blob;
  return x.type === "error" && typeof x.message === "string";
}

/** The palette and the per-frame index planes of a job (export and preview share it). */
export function composer(job: GifJob): { palette: Rgb[]; compose(spec: FrameSpec): Uint8Array } {
  if (job.colorMode === "none") {
    return {
      palette: monoPalette(job.inks, job.animation === "glow"),
      compose: (spec) => composeMono(job, spec),
    };
  }
  const t = colourTables(job.variants, job.inks, job.colorMode);
  return { palette: t.palette, compose: (spec) => composeColour(job, spec, t) };
}

const hold = (f: GifFrame | null): GifFrame | null =>
  f === null ? null : { ...f, delayCs: f.delayCs + GIF_DELAY_CS };

/**
 * Compose → delta → encode one frame at a time: only the previous plane and one pending frame stay
 * alive. Identical consecutive frames extend the pending frame's delay (holds cost nothing).
 */
export function runGifJob(job: GifJob, onProgress: (done: number, total: number) => void): Blob {
  const anim = ANIMATIONS[job.animation];
  const { palette, compose } = composer(job);
  const size = { w: job.plan.width, h: job.plan.height };
  const bits = paletteBits(palette.length);
  const parts: Uint8Array<ArrayBuffer>[] = [gifHeader(size, palette)];
  let prev: Uint8Array | null = null;
  let pending: GifFrame | null = null;
  for (let k = 0; k < anim.frames; k++) {
    const plane = compose(anim.frame(job.grid, k));
    const next: GifFrame | null =
      prev === null
        ? {
            x: 0,
            y: 0,
            w: size.w,
            h: size.h,
            indices: plane,
            delayCs: GIF_DELAY_CS,
            transparent: null,
          }
        : deltaFrame(prev, plane, size, palette.length - 1, GIF_DELAY_CS);
    if (next === null) {
      // A typed helper, not an inline spread: loop flow analysis collapses `pending` (TS2698).
      pending = hold(pending);
    } else {
      if (pending !== null) parts.push(gifFrame(pending, bits));
      pending = next;
      prev = plane;
    }
    onProgress(k + 1, anim.frames);
  }
  if (pending !== null) parts.push(gifFrame(pending, bits));
  parts.push(GIF_TRAILER);
  return new Blob(parts, { type: "image/gif" });
}
