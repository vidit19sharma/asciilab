import { type Frame, render, toText } from "@asciilab/engine";

/** A lit sphere on a dark backdrop, drawn procedurally so the landing samples are real renders. */
function sphere(size: number): Frame {
  const data = new Uint8ClampedArray(size * size * 4);
  const r = size * 0.45;
  const c = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / r;
      const dy = (y - c) / r;
      const d2 = dx * dx + dy * dy;
      // Lambert shading with light from the upper left; backdrop is a faint vertical gradient.
      const v =
        d2 <= 1
          ? 255 * Math.min(1, 0.25 + Math.max(0, -0.45 * dx - 0.55 * dy + 0.7 * Math.sqrt(1 - d2)))
          : 8 + (y / size) * 24;
      const i = (y * size + x) * 4;
      data[i] = v;
      data[i + 1] = v * 0.9;
      data[i + 2] = v * 0.7;
      data[i + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}

const frame = sphere(96);
const base = { cols: 32, cellAspect: 0.5 } as const;

export const samples: { readonly modes: string; readonly dither: string; readonly blocks: string } =
  {
    modes: toText(render(frame, { ...base, mode: "braille" })),
    dither: toText(render(frame, { ...base, mode: "tone", dither: "floyd-steinberg" })),
    blocks: toText(render(frame, { ...base, mode: "blocks", blockSet: "quadrant" })),
  };
