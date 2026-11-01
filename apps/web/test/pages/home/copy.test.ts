import { expect, test } from "vitest";
import { FORMATS } from "../../../src/components/DownloadMenu.tsx";
import { strings } from "../../../src/strings.ts";

test("export chips are exactly the converter's copy actions plus its download formats", () => {
  const e = strings.export;
  expect(strings.home.exportFormats).toEqual([
    e.copyText,
    e.copyAnsi,
    e.copyHtml,
    ...FORMATS.map((f) => `.${f}`),
  ]);
});

test("the h1 stays within 12 words", () => {
  expect(strings.home.h1.split(/\s+/).length).toBeLessThanOrEqual(12);
});

const PROPER: ReadonlySet<string> = new Set(["ASCII", "ANSI", "HTML", "CLI", "READMEs"]);
const prose = (v: unknown): string[] => {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(prose);
  if (typeof v === "object" && v !== null) return Object.values(v).flatMap(prose);
  return []; // numbers, booleans, functions: no prose
};

test("every home string is sentence case (code snippet excepted)", () => {
  const copy = Object.entries(strings.home).filter(([k]) => k !== "librarySnippet");
  for (const s of prose(copy.map(([, v]) => v))) {
    if (/^\p{L}/u.test(s)) expect(s[0], s).toBe(s[0]?.toUpperCase());
    const words = s.split(/\s+/);
    for (const [i, w] of words.entries()) {
      const bare = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      const sentenceStart = i === 0 || /[.!?]$/.test(words[i - 1] ?? "");
      if (bare === "" || sentenceStart || PROPER.has(bare)) continue;
      expect(bare[0], `${w} in "${s}"`).toBe(bare[0]?.toLowerCase());
    }
  }
});

test("home copy is plain language: short captions, no protocol jargon", () => {
  for (const m of Object.values(strings.home.modes)) {
    expect(m.body.split(/\s+/).length, m.body).toBeLessThanOrEqual(8);
  }
  const plain = [strings.home.privacyBody, strings.home.exportBody];
  for (const s of plain)
    expect(s).not.toMatch(/Content-Security|connect-src|dither|Atkinson|Floyd/i);
});
