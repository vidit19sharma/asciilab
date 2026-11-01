// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const DIR = new URL("../../src/pages/home/", import.meta.url);
const FILES = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f));

/** Converter-only modules (value imports). `import type` is erased and allowed. */
const FORBIDDEN: readonly RegExp[] = [
  /(^|\/)workspaces\//,
  /(^|\/)components\/(?!ui\/(?:Button|Chip)\.tsx$)/,
  /(^|\/)app\/(?:controller|useRenderLoop|useThumbnails)\.ts$/,
  /(^|\/)pages\/(?:Landing\.tsx|samples\.ts|scene\.ts)$/,
  /^\.\.\/(?:Landing\.tsx|samples\.ts|scene\.ts)$/,
];

test("the home page has its modules to check", () => {
  expect(FILES).toEqual(expect.arrayContaining(["Home.tsx", "useHomeRenders.ts", "modes.ts"]));
});

test.each(FILES)("%s imports no converter code and not the engine renderer", (file) => {
  const src = readFileSync(new URL(file, DIR), "utf8");
  const statics = [...src.matchAll(/^import\s+(type\s+)?([\s\S]*?)\s+from\s+"([^"]+)";/gm)];
  const values = statics.filter((m) => m[1] === undefined);
  const dynamic = [...src.matchAll(/import\(\s*"([^"]+)"\s*\)/g)].map((m) => m[1] ?? "");
  const specifiers = [...values.map((m) => m[3] ?? ""), ...dynamic];
  expect(specifiers.filter((s) => FORBIDDEN.some((r) => r.test(s)))).toEqual([]);
  const engineNames = values
    .filter((m) => m[3] === "@asciilab/engine")
    .flatMap((m) => (m[2] ?? "").replace(/[{}]/g, "").split(","))
    .map((s) => s.trim())
    .filter((s) => s !== "" && !s.startsWith("type "));
  expect(engineNames).not.toContain("render");
});
