import type { Frame } from "../src/index.ts";
import { frame, type Rgba } from "./helpers.ts";

const WHITE: Rgba = [255, 255, 255, 255];
const BLACK: Rgba = [0, 0, 0, 255];

/** 256×64 horizontal sRGB gray ramp, black → white. */
export function gradient(): Frame {
  return frame(256, 64, (x) => [x, x, x, 255]);
}

/** 64×64 checkerboard of 8 px squares. */
export function checkerboard(): Frame {
  return frame(64, 64, (x, y) => (((x >> 3) + (y >> 3)) % 2 === 0 ? WHITE : BLACK));
}

/** 128×128 filled white circle r=48 on black. */
export function circle(): Frame {
  return frame(128, 128, (x, y) => ((x - 63.5) ** 2 + (y - 63.5) ** 2 <= 48 ** 2 ? WHITE : BLACK));
}

/** 128×128 white where (x+y) mod 32 < 16. */
export function diagonals(): Frame {
  return frame(128, 128, (x, y) => ((x + y) % 32 < 16 ? WHITE : BLACK));
}

/** 64×64 quadrants: red, green / blue, white. */
export function quadrants(): Frame {
  const q: readonly Rgba[] = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], WHITE];
  return frame(64, 64, (x, y) => q[(y < 32 ? 0 : 2) + (x < 32 ? 0 : 1)]!);
}

/** 128×32 white with alpha = x/127. */
export function alphaGradient(): Frame {
  return frame(128, 32, (x) => [255, 255, 255, Math.round((x / 127) * 255)]);
}

export const FIXTURES: Readonly<Record<string, () => Frame>> = {
  gradient,
  checkerboard,
  circle,
  diagonals,
  quadrants,
  alphaGradient,
};
