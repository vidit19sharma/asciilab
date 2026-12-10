export type AnimationId = "develop" | "shimmer" | "scanline" | "typewriter" | "glow";
export const ANIMATION_IDS: readonly AnimationId[] = [
  "develop",
  "shimmer",
  "scanline",
  "typewriter",
  "glow",
];

export const TONE: { readonly hidden: 0; readonly ink: 1; readonly dim: 2; readonly cursor: 3 } = {
  hidden: 0,
  ink: 1,
  dim: 2,
  cursor: 3,
};
export type Tone = (typeof TONE)[keyof typeof TONE];
export const GLOW_STEPS = 6;

export interface Grid {
  readonly cols: number;
  readonly rows: number;
}

export interface FrameSpec {
  /** Which cell buffer to draw: 0 = the current render; Shimmer 0–3 = seed variants. */
  readonly variant: number;
  /** Tone per cell, length cols × rows. */
  readonly tones: Uint8Array;
  /** Glow ramp step 0 to GLOW_STEPS − 1 (0 for every other animation). */
  readonly glow: number;
}

export interface Animation {
  readonly id: AnimationId;
  readonly frames: number;
  readonly variants: number;
  /** Usable for colour renders. */
  readonly colour: boolean;
  /** Needs the source frame (re-renders it). */
  readonly needsSource: boolean;
  frame(grid: Grid, k: number): FrameSpec;
}

const REVEAL = 18;
const WRITE = 24;
const SWEEP = 36;
const tones = (g: Grid, tone: Tone): Uint8Array => new Uint8Array(g.cols * g.rows).fill(tone);
const plain = (t: Uint8Array): FrameSpec => ({ variant: 0, tones: t, glow: 0 });

export const ANIMATIONS: Readonly<Record<AnimationId, Animation>> = {
  develop: {
    id: "develop",
    frames: 2 * REVEAL,
    variants: 1,
    colour: true,
    needsSource: false,
    frame(g, k) {
      const rows = Math.min(g.rows, Math.ceil((g.rows * (k + 1)) / REVEAL));
      return plain(tones(g, TONE.hidden).fill(TONE.ink, 0, rows * g.cols));
    },
  },
  shimmer: {
    id: "shimmer",
    frames: 24,
    variants: 4,
    colour: true,
    needsSource: true,
    frame: (g, k) => ({ variant: Math.floor(k / 3) % 4, tones: tones(g, TONE.ink), glow: 0 }),
  },
  scanline: {
    id: "scanline",
    frames: SWEEP,
    variants: 1,
    colour: true,
    needsSource: false,
    frame(g, k) {
      const top = Math.round((k * (g.rows + 2)) / SWEEP) - 2;
      const start = Math.max(0, top) * g.cols;
      const end = Math.max(0, Math.min(g.rows, top + 2)) * g.cols;
      return plain(tones(g, TONE.dim).fill(TONE.ink, start, Math.max(start, end)));
    },
  },
  typewriter: {
    id: "typewriter",
    frames: WRITE + 12,
    variants: 1,
    colour: true,
    needsSource: false,
    frame(g, k) {
      const n = g.cols * g.rows;
      const head = Math.min(n, Math.ceil((n * (k + 1)) / WRITE));
      const t = tones(g, TONE.hidden).fill(TONE.ink, 0, head);
      if (head < n) t[head] = TONE.cursor;
      return plain(t);
    },
  },
  glow: {
    id: "glow",
    frames: 24,
    variants: 1,
    colour: false,
    needsSource: false,
    frame: (g, k) => ({
      variant: 0,
      tones: tones(g, TONE.ink),
      glow: Math.round((0.5 - 0.5 * Math.cos((2 * Math.PI * k) / 24)) * (GLOW_STEPS - 1)),
    }),
  },
};

export type Availability =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "colour" | "source" };

export function availability(
  id: AnimationId,
  ctx: { readonly colour: boolean; readonly hasSource: boolean },
): Availability {
  const a = ANIMATIONS[id];
  if (ctx.colour && !a.colour) return { ok: false, reason: "colour" };
  if (a.needsSource && !ctx.hasSource) return { ok: false, reason: "source" };
  return { ok: true };
}
