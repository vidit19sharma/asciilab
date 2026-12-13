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

test("AnimateSection is only ever imported dynamically, by reveal.ts", () => {
  const offenders = files.filter((f) =>
    /^import\s+(?!type\s)[^;]*from\s+"[^"]*AnimateSection(\.tsx)?";/m.test(read(f)),
  );
  const dynamic = files.filter((f) => /import\(\s*"[^"]*AnimateSection\.tsx"\s*\)/.test(read(f)));
  expect([offenders, dynamic]).toEqual([[], ["animate/reveal.ts"]]);
});

const ASSETS = new URL("../../dist/assets/", import.meta.url);
const built = existsSync(ASSETS) ? readdirSync(ASSETS) : [];
/** Section-only copy (the title is shared with the export bar's label, so it is no marker). */
const SECTION_COPY = [gifCopy.lede, gifCopy.empty.image, gifCopy.animations.develop.body];

test.skipIf(built.length === 0)(
  "built AnimateSection chunk is ≤ 9 kB gz; no dialog chunk; the eager chunks carry no section copy (needs `pnpm build`)",
  () => {
    const chunk = built.filter((f) => /^AnimateSection-.*\.js$/.test(f));
    expect(chunk).toHaveLength(1);
    const gz = gzipSync(readFileSync(new URL(chunk[0] ?? "", ASSETS))).length;
    expect(gz).toBeLessThanOrEqual(9 * 1024);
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
