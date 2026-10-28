import { RAMP_STANDARD } from "./options.ts";

/** Character ramps, ordered least ink → most ink. */
export const RAMPS: Readonly<{
  standard: string;
  long70: string;
  blocks: string;
  minimal: string;
  binary: string;
}> = Object.freeze({
  standard: RAMP_STANDARD,
  /** Paul Bourke's classic 70-char ramp, reversed to run least ink first. */
  long70: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  blocks: " ░▒▓█",
  minimal: " .oO@",
  binary: " #",
});

export type RampPreset = keyof typeof RAMPS;

/** Sort glyphs by measured ink coverage (code point → 0..1); drop unknown, dedupe, ties by code point. */
export function calibrateRamp(glyphs: string, coverage: Readonly<Record<number, number>>): string {
  const seen = new Set<number>();
  const kept: [number, number][] = [];
  for (const ch of glyphs) {
    const cp = ch.codePointAt(0)!;
    const cov = coverage[cp];
    if (cov === undefined || seen.has(cp)) continue;
    seen.add(cp);
    kept.push([cp, cov]);
  }
  if (kept.length < 2) return glyphs;
  kept.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return String.fromCodePoint(...kept.map(([cp]) => cp));
}
