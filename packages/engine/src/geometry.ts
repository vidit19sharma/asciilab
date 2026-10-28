import type { BlockSet, Mode } from "./types.ts";

export interface SubcellGrid {
  sx: number;
  sy: number;
}

export function subcellGrid(mode: Mode, blockSet: BlockSet): SubcellGrid {
  switch (mode) {
    case "tone":
    case "edge":
      return { sx: 1, sy: 1 };
    case "braille":
      return { sx: 2, sy: 4 };
    case "glyph":
      return { sx: 4, sy: 8 };
    case "blocks":
      switch (blockSet) {
        case "half":
          return { sx: 1, sy: 2 };
        case "quadrant":
          return { sx: 2, sy: 2 };
        case "sextant":
          return { sx: 2, sy: 3 };
        default:
          return assertNever(blockSet);
      }
    default:
      return assertNever(mode);
  }
}

function assertNever(value: never): never {
  throw new Error(`unreachable: ${String(value)}`);
}

export function rowsFor(
  frameWidth: number,
  frameHeight: number,
  cols: number,
  cellAspect: number,
): number {
  if (!(frameWidth >= 1)) throw new RangeError("frameWidth must be >= 1");
  if (!(frameHeight >= 1)) throw new RangeError("frameHeight must be >= 1");
  return Math.max(1, Math.round(cols * (frameHeight / frameWidth) * cellAspect));
}
