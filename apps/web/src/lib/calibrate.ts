import { calibrateRamp } from "@asciilab/engine";
import { type DrawCtx, getMeasureCtx, measureCoverage } from "./measureFont.ts";

/** The ramp re-sorted by ink coverage in `fontStack` at `px`; null when no canvas is available. */
export function computeCalibratedRamp(
  ramp: string,
  fontStack: string,
  px: number,
  ctx: DrawCtx | null = getMeasureCtx(),
): string | null {
  return ctx === null ? null : calibrateRamp(ramp, measureCoverage(ctx, ramp, fontStack, px));
}
