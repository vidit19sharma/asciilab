// apps/web/scripts/gen-mascot.ts
// Glyph mascot frames — spec docs/superpowers/specs/2026-11-01-asciilab-mascot-design.md.
// Port of /tmp/mascot/C/render.mjs, rasterized in plain TS (no canvas dependency in apps/web).
// Run: pnpm -C apps/web gen:mascot   (needs the engine built: pnpm -C packages/engine build)
import type { Frame } from "@asciilab/engine";

export const W = 128;
export const H = 168;
const L = 14;
const R = W - 14;
const TOP = 8;
const HEM = H - 28;
const RAD = (R - L) / 2;
const DOME_Y = TOP + RAD;
const SCALLOP = (R - L) / 3;
const EYE_X: readonly number[] = [W / 2 - 17, W / 2 + 17];
const EYE_Y = 58;
const EYE_RX = 4.5;
const EYE_RY = 12;
/** Radial glow centred on the belly (candidate 1: cy 0.52), rim floor 0.18. */
const GLOW_CY = H * 0.52;
const GLOW_R0 = 2;
const GLOW_R1 = 84;
const FLOOR = Math.round(255 * 0.18);
/** 4×4 subsamples per pixel stand in for canvas antialiasing. */
const SS = 4;
const SLIT_H = 1;
const SQUINT_W = 4;

export type Eyes = "open" | "closed" | "squint" | "slit";
export interface Pose {
  readonly eyes: Eyes;
  /** Horizontal eye offset in px (glance). */
  readonly eyeShift: number;
  /** Vertical scale about the bottom edge (error deflates to 0.9). */
  readonly squash: number;
}
export const BASE_POSE: Pose = Object.freeze({ eyes: "open", eyeShift: 0, squash: 1 });

const quad = (t: number, a: number, b: number, c: number): number =>
  (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;

/** Hem edge at x: 3 scallops of two quadratics each; their control x sits mid-span, so x is linear in t. */
function hemY(x: number): number {
  const half = SCALLOP / 2;
  const s = (R - x) % SCALLOP;
  return s < half
    ? quad(s / half, HEM, HEM + 30, HEM + 8)
    : quad((s - half) / half, HEM + 8, HEM - 12, HEM);
}

function inGhost(x: number, y: number): boolean {
  if (x < L || x > R || y < TOP) return false;
  if (y < DOME_Y) return (x - W / 2) ** 2 + (y - DOME_Y) ** 2 <= RAD * RAD;
  return y <= hemY(x);
}

/** Distance from (px, py) to the segment a→b. */
function segDist(
  px: number,
  py: number,
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  const [ax, ay] = a;
  const [bx, by] = b;
  const t = Math.max(
    0,
    Math.min(
      1,
      ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2),
    ),
  );
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
}

function inEye(x: number, y: number, pose: Pose): boolean {
  return EYE_X.some((x0) => {
    const cx = x0 + pose.eyeShift;
    switch (pose.eyes) {
      case "open":
        return ((x - cx) / EYE_RX) ** 2 + ((y - EYE_Y) / EYE_RY) ** 2 <= 1;
      case "closed":
        return false;
      case "squint": {
        const apex: [number, number] = [cx, EYE_Y - 6];
        return (
          segDist(x, y, [cx - 5, EYE_Y + 4], apex) <= SQUINT_W / 2 ||
          segDist(x, y, apex, [cx + 5, EYE_Y + 4]) <= SQUINT_W / 2
        );
      }
      case "slit":
        return Math.abs(x - cx) <= EYE_RX && Math.abs(y - EYE_Y) <= SLIT_H / 2;
      default: {
        const unreachable: never = pose.eyes;
        return unreachable;
      }
    }
  });
}

/** Canvas radial gradient: stops 0 → 255, 0.35 → 225, 1 → floor. */
function glow(x: number, y: number): number {
  const d = Math.hypot(x - W / 2, y - GLOW_CY);
  const t = Math.min(1, Math.max(0, (d - GLOW_R0) / (GLOW_R1 - GLOW_R0)));
  return t < 0.35 ? 255 - 30 * (t / 0.35) : 225 + (FLOOR - 225) * ((t - 0.35) / 0.65);
}

/** The §2.2 source bitmap for one pose. Eyes and the outside are alpha 0. */
export function glyphBitmap(pose: Pose = BASE_POSE): Frame {
  const data = new Uint8ClampedArray(W * H * 4);
  // Squash maps a pixel back into the unsquashed shape, anchored at the bottom edge.
  const unsquash = (y: number): number => H - (H - y) / pose.squash;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let covered = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = unsquash(y + (sy + 0.5) / SS);
          if (inGhost(px, py) && !inEye(px, py, pose)) covered++;
        }
      }
      const i = (y * W + x) * 4;
      data.fill(glow(x + 0.5, unsquash(y + 0.5)), i, i + 3);
      data[i + 3] = (covered / (SS * SS)) * 255;
    }
  }
  return { width: W, height: H, data };
}
