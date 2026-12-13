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
 * Contain-fit scale of `art` in `box`, capped at `max`. An enlargement (in device pixels) snaps
 * down to a whole number of device pixels per GIF pixel, so every pixel is duplicated evenly.
 */
export function fitScale(box: Size, art: Size, max: number = 2, dpr: number = 1): number {
  const s = Math.max(0, Math.min(box.w / art.w, box.h / art.h, max));
  return s * dpr >= 1 ? Math.floor(s * dpr + 1e-9) / dpr : s;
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

/** A frame's identity: variant, glow and the run-length tones (reveals are a few runs). */
function specKey(spec: FrameSpec): string {
  let key = `${spec.variant}:${spec.glow}`;
  let run = 0;
  for (let i = 0; i < spec.tones.length; i++) {
    run++;
    if (spec.tones[i] !== spec.tones[i + 1]) {
      key += `,${spec.tones[i]}x${run}`;
      run = 0;
    }
  }
  return key;
}

const sameSpec = (a: FrameSpec | null, b: FrameSpec): boolean =>
  a !== null &&
  a.variant === b.variant &&
  a.glow === b.glow &&
  a.tones.every((t, i) => t === b.tones[i]);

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
  /** `#image` holds all of `#plane` (false after a cached frame was drawn instead). */
  #whole = false;
  #spec: FrameSpec | null = null;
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
    if (sameSpec(this.#spec, spec)) return;
    this.#spec = spec;
    const { width: w, height: h } = this.#job.plan;
    const key = specKey(spec);
    const hit = this.#cache.get(key);
    if (hit !== undefined) {
      this.#plane = hit.plane;
      this.#whole = false;
      this.#target.putImageData(hit.image, 0, 0, 0, 0, w, h);
      return;
    }
    const plane = this.#compose(spec);
    const room = this.#bytes + w * h * 4 <= this.#cacheBytes;
    // ponytail: deltaFrame also copies the box's indices; inline a box scan if a miss passes 4 ms.
    const box =
      this.#plane === null ? { x: 0, y: 0, w, h } : deltaFrame(this.#plane, plane, { w, h }, 0, 0);
    this.#plane = plane;
    // Caching needs the whole frame in `#image`; otherwise only the changed box is converted.
    const conv = room && !this.#whole ? { x: 0, y: 0, w, h } : box;
    if (conv !== null)
      for (let y = conv.y; y < conv.y + conv.h; y++)
        for (let x = conv.x; x < conv.x + conv.w; x++)
          this.#view[y * w + x] = this.#words[plane[y * w + x] ?? 0] ?? 0;
    if (box !== null) this.#target.putImageData(this.#image, 0, 0, box.x, box.y, box.w, box.h);
    this.#whole = this.#whole || conv?.w === w;
    if (room) this.#remember(key, plane, w * h * 4);
  }

  #remember(key: string, plane: Uint8Array, bytes: number): void {
    const { width: w, height: h } = this.#job.plan;
    const copy = this.#target.createImageData(w, h);
    copy.data.set(this.#image.data);
    this.#cache.set(key, { plane, image: copy });
    this.#bytes += bytes;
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
