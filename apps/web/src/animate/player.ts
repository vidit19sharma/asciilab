import { ANIMATIONS, type FrameSpec } from "../export/gif/animations.ts";
import { deltaFrame, type Size } from "../export/gif/encode.ts";
import type { Rgb } from "../export/gif/palette.ts";
import { GIF_DELAY_CS } from "../export/gif/plan.ts";
import { composer, type GifJob } from "../export/gif/run.ts";

/** One GIF frame: 8 cs. */
export const FRAME_MS: number = GIF_DELAY_CS * 10;

/** Frame at `elapsedMs` into the loop: a slow frame skips ahead, never slows the loop. */
export function frameAt(elapsedMs: number, frames: number): number {
  return Math.floor(Math.max(0, elapsedMs) / FRAME_MS) % frames;
}

/**
 * Contain-fit scale of `art` in `box`, capped at `max`. An enlargement snaps down to a whole
 * number of device pixels per GIF pixel, so every pixel is duplicated evenly; a downscale is
 * drawn smoothly, so it keeps its exact fit.
 */
export function fitScale(box: Size, art: Size, max: number = 2, dpr: number = 1): number {
  const s = Math.max(0, Math.min(box.w / art.w, box.h / art.h, max));
  return s >= 1 ? Math.floor(s * dpr + 1e-9) / dpr : s;
}

/** Nearest-neighbour scaling is even only at a whole device-pixel factor ≥ 2. */
export function crisp(scale: number, dpr: number): boolean {
  const d = scale * dpr;
  return Math.abs(d - Math.round(d)) < 1e-6 && Math.round(d) >= 2;
}

/** Spec §6(3): converted frames kept for replay, at most this many bytes. */
export const CACHE_BYTES: number = 16 * 1024 * 1024;

export interface Pixels {
  readonly data: Uint8ClampedArray;
}

/** What the player needs of a 2D context (a `CanvasRenderingContext2D` satisfies it). */
export interface PlayerTarget {
  createImageData(sw: number, sh: number): Pixels;
  putImageData(
    image: Pixels,
    dx: number,
    dy: number,
    dirtyX: number,
    dirtyY: number,
    dirtyWidth: number,
    dirtyHeight: number,
  ): void;
}

interface Cached {
  readonly plane: Uint8Array;
  readonly image: Pixels;
}

/** A frame's identity (variant 0–3, glow 0–5, tones 0–3: one digit each). */
const specKey = (spec: FrameSpec): string => `${spec.variant}${spec.glow}${spec.tones.join("")}`;

/** Palette index → RGBA as one little-endian word (every browser we ship to is little-endian). */
const words = (palette: readonly Rgb[]): Uint32Array =>
  Uint32Array.from(palette, ([r, g, b]) => ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0);

/**
 * Draws a GIF job's frames onto a 2D target with the exporter's own composer and palette, so the
 * preview and the file share every pixel. Holds cost nothing; a change converts only its box,
 * and each converted frame is kept (up to `cacheBytes`) so later loops put it whole.
 */
export class PreviewPlayer {
  readonly frames: number;
  /** The frame on the target (−1 before the first draw). */
  frame: number = -1;
  readonly #target: PlayerTarget;
  readonly #job: GifJob;
  readonly #compose: (spec: FrameSpec) => Uint8Array;
  readonly #words: Uint32Array;
  readonly #image: Pixels;
  readonly #view: Uint32Array;
  /** The index plane on the target. */
  #plane: Uint8Array | null = null;
  #key = "";
  #origin = 0;
  readonly #cache = new Map<string, Cached>();
  readonly #cacheBytes: number;
  #bytes = 0;

  constructor(target: PlayerTarget, job: GifJob, opts: { readonly cacheBytes?: number } = {}) {
    const c = composer(job);
    this.frames = ANIMATIONS[job.animation].frames;
    this.#target = target;
    this.#job = job;
    this.#compose = c.compose;
    this.#words = words(c.palette);
    this.#image = target.createImageData(job.plan.width, job.plan.height);
    this.#view = new Uint32Array(this.#image.data.buffer);
    this.#cacheBytes = opts.cacheBytes ?? CACHE_BYTES;
  }

  /** Drops the cached frames. */
  dispose(): void {
    this.#cache.clear();
    this.#bytes = 0;
  }

  draw(k: number): void {
    this.frame = k;
    const spec = ANIMATIONS[this.#job.animation].frame(this.#job.grid, k);
    const key = specKey(spec);
    if (key === this.#key) return;
    this.#key = key;
    const { width: w, height: h } = this.#job.plan;
    const hit = this.#cache.get(key);
    if (hit !== undefined) {
      this.#plane = hit.plane;
      this.#target.putImageData(hit.image, 0, 0, 0, 0, w, h);
      return;
    }
    const plane = this.#compose(spec);
    const full = { x: 0, y: 0, w, h };
    const room = this.#bytes + w * h * 4 <= this.#cacheBytes;
    // ponytail: deltaFrame also copies the box's indices; inline a box scan if a miss passes 4 ms.
    const box = this.#plane === null ? full : deltaFrame(this.#plane, plane, { w, h }, 0, 0);
    this.#plane = plane;
    // A frame to keep is converted whole; past the cap only the changed box is.
    const conv = room ? full : box;
    if (conv !== null)
      for (let y = conv.y; y < conv.y + conv.h; y++)
        for (let x = conv.x; x < conv.x + conv.w; x++)
          this.#view[y * w + x] = this.#words[plane[y * w + x] ?? 0] ?? 0;
    if (box !== null) this.#target.putImageData(this.#image, 0, 0, box.x, box.y, box.w, box.h);
    if (!room) return;
    const copy = this.#target.createImageData(w, h);
    copy.data.set(this.#image.data);
    this.#cache.set(key, { plane, image: copy });
    this.#bytes += w * h * 4;
  }

  /** Starts the clock at `now` showing frame `from`. */
  start(now: number, from: number): void {
    this.#origin = now - from * FRAME_MS;
    this.draw(from);
  }

  tick(now: number): void {
    const k = frameAt(now - this.#origin, this.frames);
    if (k !== this.frame) this.draw(k);
  }
}
