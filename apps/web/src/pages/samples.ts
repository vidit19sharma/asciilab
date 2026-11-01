import { type Frame, render, toHtml, toText } from "@asciilab/engine";
import { hue, scene } from "./scene.ts";

/** A lit sphere on a dark backdrop, drawn procedurally so the landing samples are real renders. */
function sphere(size: number, colour: boolean): Frame {
  const data = new Uint8ClampedArray(size * size * 4);
  const r = size * 0.45;
  const c = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / r;
      const dy = (y - c) / r;
      const d2 = dx * dx + dy * dy;
      // Lambert shading with light from the upper left; backdrop is a faint vertical gradient
      // (black in the colour variant: dim glyphs in near-black fg colours would fail contrast).
      const v =
        d2 <= 1
          ? Math.min(1, 0.25 + Math.max(0, -0.45 * dx - 0.55 * dy + 0.7 * Math.sqrt(1 - d2)))
          : colour
            ? 0
            : (8 + (y / size) * 24) / 255;
      // Colour variant: saturated hue sweep left→right (magenta → amber → teal); glyph density
      // carries the shading, so the colour is kept bright.
      const t = colour && d2 <= 1 ? (dx + 1) / 2 : -1;
      const [cr, cg, cb] = t < 0 ? [1, 0.9, 0.7] : hue(t);
      const i = (y * size + x) * 4;
      const k = t < 0 ? v : Math.max(v, 0.55);
      data[i] = 255 * k * cr;
      data[i + 1] = 255 * k * cg;
      data[i + 2] = 255 * k * cb;
      data[i + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}

export type SampleKey = "modes" | "dither" | "blocks";

/** Plain-text samples, plus engine-escaped HTML (coloured spans only) for the colour sample. */
export type Samples = { readonly [K in SampleKey]: string } & { readonly ditherHtml: string };

let cache: Samples | null = null;

/** Rendered on first call (the landing page), not at import, so other routes skip the work. */
export function getSamples(): Samples {
  if (cache !== null) return cache;
  const grey = sphere(96, false);
  const base = { cols: 32, cellAspect: 0.5 } as const;
  const coloured = render(sphere(96, true), {
    ...base,
    mode: "tone",
    dither: "floyd-steinberg",
    colorMode: "fg",
    colorDepth: "truecolor",
  });
  cache = {
    modes: toText(render(grey, { ...base, mode: "braille", dither: "bayer4" })),
    dither: toText(coloured),
    // Strip toHtml's own <pre> wrapper: the landing page supplies the <pre>.
    ditherHtml: toHtml(coloured, { colorMode: "fg" }).replace(/^<pre[^>]*>|<\/pre>$/g, ""),
    blocks: toText(render(grey, { ...base, mode: "tone" })),
  };
  return cache;
}

export const exportFormats: readonly string[] = [".txt", ".ansi", ".html", ".svg", ".png"];

export interface ShowcaseTile {
  readonly mode: "tone" | "edge" | "braille" | "blocks" | "glyph";
  /** Plain text, or engine-escaped HTML spans when `html` is true. */
  readonly art: string;
  readonly html: boolean;
}

let sceneCache: readonly ShowcaseTile[] | null = null;

/** The same scene in all five modes; rendered on first call, like `getSamples`. */
export function getShowcase(): readonly ShowcaseTile[] {
  if (sceneCache !== null) return sceneCache;
  const frame = scene(96, 54);
  const base = { cols: 64, cellAspect: 0.5, colorMode: "none" } as const;
  const plain = (mode: "tone" | "edge" | "braille" | "blocks"): ShowcaseTile => ({
    mode,
    art: toText(
      render(frame, { ...base, mode, ...(mode === "braille" ? { dither: "bayer4" } : {}) }),
    ),
    html: false,
  });
  const glyph = render(frame, {
    ...base,
    mode: "glyph",
    colorMode: "fg",
    colorDepth: "truecolor",
    dither: "bayer4",
  });
  sceneCache = [
    plain("tone"),
    plain("edge"),
    plain("braille"),
    plain("blocks"),
    {
      mode: "glyph",
      art: toHtml(glyph, { colorMode: "fg" }).replace(/^<pre[^>]*>|<\/pre>$/g, ""),
      html: true,
    },
  ];
  return sceneCache;
}
