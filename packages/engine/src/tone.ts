import type { SubcellField } from "./sample.ts";
import { encodeSrgb } from "./srgb.ts";
import type { RenderOptions } from "./types.ts";

/**
 * Per-subcell tone. Luma is computed in linear light, then sRGB-encoded so that ramps,
 * thresholds and glyph matching operate on perceptual lightness; contrast → brightness →
 * clamp → gamma → clamp then apply to the perceptual value. Gamma maps t → t^(1/gamma):
 * gamma < 1 darkens, > 1 brightens, 1 is identity.
 */
export function toneField(
  field: SubcellField,
  opts: Pick<RenderOptions, "luma" | "brightness" | "contrast" | "gamma">,
  out?: Float32Array,
): Float32Array {
  const n = field.w * field.h;
  const result = out !== undefined && out.length === n ? out : new Float32Array(n);
  const [kr, kg, kb] = opts.luma === "rec709" ? [0.2126, 0.7152, 0.0722] : [0.299, 0.587, 0.114];
  const f = (1 + opts.contrast) / (1 - Math.min(opts.contrast, 0.99));
  const b = opts.brightness;
  const invGamma = 1 / opts.gamma;
  const rgb = field.rgb;
  for (let i = 0; i < n; i++) {
    const p = encodeSrgb(kr * rgb[i * 3]! + kg * rgb[i * 3 + 1]! + kb * rgb[i * 3 + 2]!);
    const t = Math.min(1, Math.max(0, (p - 0.5) * f + 0.5 + b));
    result[i] = Math.min(1, Math.max(0, t ** invGamma));
  }
  return result;
}
