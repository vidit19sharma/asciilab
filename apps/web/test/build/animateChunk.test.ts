// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { gifCopy } from "../../src/export/gif/copy.ts";

const SRC = new URL("../../src/", import.meta.url);
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) =>
  /\.tsx?$/.test(f),
);
const read = (f: string): string => readFileSync(new URL(f, SRC), "utf8");

/** A static import or re-export of the section (either one pulls it into the eager graph). */
const STATIC = /^(?:import|export)\s+(?!type\s)[^;]*from\s+"[^"]*AnimateSection(\.tsx)?";/m;

test("the static-import scan also catches a re-export, but not a type-only import", () => {
  expect(
    [
      'export { AnimateSection } from "./AnimateSection.tsx";',
      'import { AnimateSection } from "../animate/AnimateSection";',
      'import type { X } from "./AnimateSection.tsx";',
    ].map((src) => STATIC.test(src)),
  ).toEqual([true, true, false]);
});

test("AnimateSection is only ever imported dynamically, by reveal.ts", () => {
  const offenders = files.filter((f) => STATIC.test(read(f)));
  const dynamic = files.filter((f) => /import\(\s*"[^"]*AnimateSection\.tsx"\s*\)/.test(read(f)));
  expect([offenders, dynamic]).toEqual([[], ["animate/reveal.ts"]]);
});

test("the slot reserves a min-height and both reservations use it (no layout shift on mount)", () => {
  const css = readFileSync(new URL("index.css", SRC), "utf8");
  const slot = css.match(/^\.animate-slot \{[^}]*\}/m)?.[0] ?? "";
  expect(slot).toMatch(/\bmin-height:\s*calc\(/);
  expect(
    ["animate/DeferredAnimate.tsx", "app/App.tsx"].filter((f) =>
      /className="animate-slot\b/.test(read(f)),
    ),
  ).toHaveLength(2);
});

const ASSETS = new URL("../../dist/assets/", import.meta.url);
const built = existsSync(ASSETS) ? readdirSync(ASSETS) : [];
/** Section-only copy (the title is shared with the export bar's label, so it is no marker). */
const SECTION_COPY = [gifCopy.lede, gifCopy.empty.image, gifCopy.animations.develop.body];

test.skipIf(built.length === 0)(
  "built AnimateSection chunk is ≤ 9.5 kB gz; no dialog chunk; the eager chunks carry no section copy (needs `pnpm build`)",
  () => {
    const chunk = built.filter((f) => /^AnimateSection-.*\.js$/.test(f));
    expect(chunk).toHaveLength(1);
    const gz = gzipSync(readFileSync(new URL(chunk[0] ?? "", ASSETS))).length;
    expect(gz).toBeLessThanOrEqual(9.5 * 1024); // spec §7: 9 kB + the §6(3) frame cache
    expect(built.filter((f) => /^GifDialog-/.test(f))).toEqual([]);
    // The entry, both workspaces and their shared chunk (named after StatusLine).
    const eager = built.filter((f) =>
      /^(index|ImageWorkspace|TextWorkspace|StatusLine)-.*\.js$/.test(f),
    );
    expect(eager.length).toBeGreaterThanOrEqual(3);
    for (const f of eager) {
      const js = readFileSync(new URL(f, ASSETS), "utf8");
      expect(SECTION_COPY.filter((s) => js.includes(s))).toEqual([]);
    }
  },
);
