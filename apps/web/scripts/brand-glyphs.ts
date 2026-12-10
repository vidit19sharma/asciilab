// The brand mark's outlines (home spec §14.5): SVG images cannot load webfonts, so icons draw
// these. Extracted ONCE from @fontsource-variable/jetbrains-mono 5.3.0 (files/jetbrains-mono-
// latin-wght-normal.woff2) instanced at wght 700 with fontTools (varLib.instancer + SVGPathPen,
// run from a throwaway venv in the gitignored .omo/; not a repo dependency). Frozen brand
// geometry: a font update does not change the logo. Units: font units (1000/em), y down,
// baseline at y = 0, rounded to 0.1. `box` = ink bounds [x0, y0, x1, y1].

export interface Glyph {
  readonly d: string;
  readonly box: readonly [number, number, number, number];
}

export const UNITS_PER_EM = 1000;
/** JetBrains Mono is monospaced: every glyph advances 600 units (0.6em). */
export const ADVANCE = 600;

export const GLYPHS: Readonly<Record<"[" | "a" | "." | "]", Glyph>> = {
  "[": {
    d: "M184.5 110V-830H464.6V-714.9H309.6V-5.1H464.6V110Z",
    box: [184.5, -830, 464.6, 110],
  },
  a: {
    d: "M238.7 10Q153.9 10 104.8 -34.8Q55.6 -79.6 55.6 -156.2Q55.6 -236.7 110 -281Q164.4 -325.3 262.9 -325.3H400.1V-372.1Q400.1 -412 374.3 -434.5Q348.5 -457 303 -457Q262.5 -457 235.2 -439.1Q207.9 -421.3 202.9 -390.4H80.7Q89.7 -468.4 150.9 -514.2Q212.1 -560 306.8 -560Q407.6 -560 466.4 -509.5Q525.2 -459.1 525.2 -373.3V0H403.9V-96.2H383.6L404.4 -122.9Q404.4 -61.6 359.1 -25.8Q313.8 10 238.7 10ZM280.4 -83.8Q332.9 -83.8 366.5 -110.8Q400.1 -137.9 400.1 -180.8V-247.7H265.5Q226.9 -247.7 203.8 -226Q180.7 -204.2 180.7 -167.7Q180.7 -128.7 207.1 -106.3Q233.5 -83.8 280.4 -83.8Z",
    box: [55.6, -560, 525.2, 10],
  },
  ".": {
    d: "M300 10Q257.3 10 231.9 -15.2Q206.5 -40.4 206.5 -82.7Q206.5 -126.4 231.9 -151.7Q257.3 -177.1 300 -177.1Q343.3 -177.1 368.4 -151.7Q393.5 -126.4 393.5 -82.7Q393.5 -40.4 368.4 -15.2Q343.3 10 300 10Z",
    box: [206.5, -177.1, 393.5, 10],
  },
  "]": {
    d: "M135.4 110V-5.1H290.4V-714.9H135.4V-830H415.5V110Z",
    box: [135.4, -830, 415.5, 110],
  },
};
