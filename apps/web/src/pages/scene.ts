// No runtime engine import: this module is shared with the main chunk (useThumbnails).
import type { Frame } from "@asciilab/engine";

export function hue(t: number): [number, number, number] {
  return t < 0.5
    ? [1, 0.15 + 1.1 * t, 0.85 - 1.5 * t]
    : [1 - 1.8 * (t - 0.5), 0.7 + 0.2 * (t - 0.5), 0.1 + 1.6 * (t - 0.5)];
}

/** A wide procedural scene (Simple-mode thumbnail fallback): lit sphere on a receding floor under a bright moon. */
export function scene(w: number, h: number): Frame {
  const data = new Uint8ClampedArray(w * h * 4);
  const horizon = h * 0.62;
  const sx = w * 0.4;
  const sy = h * 0.5;
  const r = h * 0.34;
  const mx = w * 0.8;
  const my = h * 0.2;
  const mr = h * 0.1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - sx) / r;
      const dy = (y - sy) / r;
      const d2 = dx * dx + dy * dy;
      const md = Math.hypot(x - mx, y - my) / mr;
      // Sky: dark with a soft moon halo. Floor: brightens toward the viewer, with a sphere shadow.
      let v = (6 + (y / h) * 14) / 255 + 0.25 * Math.max(0, 1 - md / 3) ** 2;
      let rgb: [number, number, number] = [0.55, 0.65, 1];
      if (y >= horizon) {
        const depth = (y - horizon) / (h - horizon);
        const shadow = Math.hypot((x - sx + r * 0.5) / (r * 1.4), (y - (sy + r)) / (r * 0.35));
        v = (0.22 + 0.6 * depth) * Math.min(1, 0.3 + 0.7 * Math.min(1, shadow));
        rgb = [0.45, 0.75, 0.85];
      }
      if (md <= 1) {
        v = 1;
        rgb = [1, 0.97, 0.85];
      }
      if (d2 <= 1) {
        // Lambert shading, key light from the moon side (upper right).
        v = Math.min(1, 0.15 + Math.max(0, 0.5 * dx - 0.55 * dy + 0.75 * Math.sqrt(1 - d2)));
        rgb = hue((dx + 1) / 2);
      }
      const i = (y * w + x) * 4;
      data[i] = 255 * v * rgb[0];
      data[i + 1] = 255 * v * rgb[1];
      data[i + 2] = 255 * v * rgb[2];
      data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}
