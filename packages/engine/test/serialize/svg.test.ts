import { expect, test } from "vitest";
import { type SvgOptions, toSvg } from "../../src/serialize/index.ts";
import { fmt } from "../../src/serialize/svg.ts";
import { BLUE, buffer, RED, textBuffer } from "./build.ts";

const OPTS: SvgOptions = {
  fontFamily: "monospace",
  fontSize: 10,
  cellW: 6,
  cellH: 12,
  background: "dark",
};
const count = (s: string, sub: string): number => s.split(sub).length - 1;
const rgbRow = buffer([
  [
    { ch: "a", fg: RED, bg: BLUE },
    { ch: "b", fg: RED, bg: BLUE },
    { ch: "c", fg: BLUE, bg: BLUE },
  ],
]);

test("fmt trims to 3 decimals without trailing zeros", () => {
  expect(fmt(1.5)).toBe("1.5");
  expect(fmt(2)).toBe("2");
  expect(fmt(1 / 3)).toBe("0.333");
});

test("root attributes", () => {
  const out = toSvg(textBuffer(["abc", "def"]), OPTS);
  expect(
    out.startsWith(
      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="24" viewBox="0 0 18 24" shape-rendering="crispEdges">',
    ),
  ).toBe(true);
  expect(out.endsWith("</svg>")).toBe(true);
});

test("page rect per background", () => {
  expect(toSvg(textBuffer(["a"]), OPTS)).toContain(
    '<rect width="100%" height="100%" fill="#000000"/>',
  );
  expect(toSvg(textBuffer(["a"]), { ...OPTS, background: "light" })).toContain(
    '<rect width="100%" height="100%" fill="#ffffff"/>',
  );
  expect(toSvg(textBuffer(["a"]), { ...OPTS, background: "transparent" })).not.toContain(
    'height="100%"',
  );
});

test("text per fg run with textLength and baseline", () => {
  const out = toSvg(rgbRow, OPTS);
  expect(count(out, "<text ")).toBe(2);
  expect(out).toContain(
    '<text x="0" y="9.6" fill="#ff0000" font-family="monospace" font-size="10" textLength="12" lengthAdjust="spacingAndGlyphs" xml:space="preserve">ab</text>',
  );
  expect(out).toContain('x="12" y="9.6" fill="#0000ff"');
});

test("bg rects only in fg+bg and never for transparent cells", () => {
  expect(toSvg(rgbRow, OPTS)).toContain(
    '<rect x="0" y="0" width="18" height="12" fill="#0000ff"/>',
  );
  expect(toSvg(rgbRow, { ...OPTS, colorMode: "fg" })).not.toContain("<rect x=");
  const t = buffer([
    [
      { ch: "a", fg: RED, bg: BLUE },
      { ch: " ", transparent: true },
    ],
  ]);
  expect(count(toSvg(t, OPTS), "<rect x=")).toBe(1);
  expect(toSvg(t, OPTS)).toContain('width="6" height="12" fill="#0000ff"');
});

test("space-only runs produce no text", () => {
  const b = buffer([
    [
      { ch: "a", fg: RED },
      { ch: " ", fg: BLUE },
      { ch: " ", fg: BLUE },
    ],
  ]);
  expect(count(toSvg(b, OPTS), "<text ")).toBe(1);
});

test("none mode uses contrast fill", () => {
  expect(toSvg(rgbRow, { ...OPTS, colorMode: "none" })).toContain('fill="#ffffff" font-family');
  expect(toSvg(rgbRow, { ...OPTS, colorMode: "none", background: "light" })).toContain(
    'fill="#000000" font-family',
  );
});

test("escapes quotes in fontFamily and markup in glyphs; tags balance", () => {
  const out = toSvg(textBuffer(['<&"', "ab "]), { ...OPTS, fontFamily: 'My "Mono"' });
  expect(out).toContain('font-family="My &quot;Mono&quot;"');
  expect(out).toContain(">&lt;&amp;&quot;</text>");
  expect(count(out, "<text")).toBe(count(out, "</text>"));
  expect(count(out, "<svg")).toBe(count(out, "</svg>"));
});

test("astral glyphs survive in <text>", () => {
  const out = toSvg(buffer([[{ ch: "\u{1FB00}" }, { ch: "\u{1FB3B}" }]]), OPTS);
  expect(out).toContain("\u{1FB00}\u{1FB3B}");
});
