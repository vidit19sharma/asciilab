import { calibrateRamp } from "@asciilab/engine";
import { type DrawCtx, getMeasureCtx, measureCoverage } from "./measureFont.ts";

/** Ink order is size-dependent (ties at 8 px, swaps at 12 px), so always measure at one large size. */
export const CALIBRATION_PX = 32;

/** The ramp re-sorted by ink coverage in `fontStack` at CALIBRATION_PX; null when no canvas is available. */
export function computeCalibratedRamp(
  ramp: string,
  fontStack: string,
  ctx: DrawCtx | null = getMeasureCtx(),
): string | null {
  return ctx === null
    ? null
    : calibrateRamp(ramp, measureCoverage(ctx, ramp, fontStack, CALIBRATION_PX));
}
