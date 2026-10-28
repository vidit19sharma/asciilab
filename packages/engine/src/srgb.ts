/** sRGB byte → linear light [0,1], exact piecewise EOTF. */
export const SRGB_TO_LINEAR: Float32Array = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Linear light → sRGB byte 0..255 (input clamped to [0,1]). */
export function linearToSrgb(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(v * 255);
}
