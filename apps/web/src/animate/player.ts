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

/** Contain-fit scale of `art` in `box`; enlarging stops at `max` (nearest-neighbour 2×). */
export function fitScale(box: Size, art: Size, max: number = 2): number {
  return Math.max(0, Math.min(box.w / art.w, box.h / art.h, max));
}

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
 * preview and the file share every pixel. Holds cost nothing; a change converts only its box.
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
  #plane: Uint8Array | null = null;
  #spec: FrameSpec | null = null;
  #origin = 0;

  constructor(target: PlayerTarget, job: GifJob) {
    const c = composer(job);
    this.frames = ANIMATIONS[job.animation].frames;
    this.#target = target;
    this.#job = job;
    this.#compose = c.compose;
    this.#words = words(c.palette);
    this.#image = target.createImageData(job.plan.width, job.plan.height);
    this.#view = new Uint32Array(this.#image.data.buffer);
  }

  draw(k: number): void {
    this.frame = k;
    const spec = ANIMATIONS[this.#job.animation].frame(this.#job.grid, k);
    if (sameSpec(this.#spec, spec)) return;
    this.#spec = spec;
    const plane = this.#compose(spec);
    const { width: w, height: h } = this.#job.plan;
    // ponytail: deltaFrame also copies the box's indices; inline a box scan if draw passes 4 ms.
    const box =
      this.#plane === null ? { x: 0, y: 0, w, h } : deltaFrame(this.#plane, plane, { w, h }, 0, 0);
    this.#plane = plane;
    if (box === null) return;
    for (let y = box.y; y < box.y + box.h; y++)
      for (let x = box.x; x < box.x + box.w; x++)
        this.#view[y * w + x] = this.#words[plane[y * w + x] ?? 0] ?? 0;
    this.#target.putImageData(this.#image, 0, 0, box.x, box.y, box.w, box.h);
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
