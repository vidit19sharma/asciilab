// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("scene.ts imports the engine for types only, so useThumbnails keeps the renderer out of main", () => {
  const src = readFileSync(new URL("../../src/pages/scene.ts", import.meta.url), "utf8");
  const engineImports = [...src.matchAll(/^import\s+(type\s+)?[^;]*from\s+"@asciilab\/engine"/gm)];
  expect(engineImports.every((m) => m[1] !== undefined)).toBe(true);
  expect(src).not.toMatch(/import\(\s*"@asciilab\/engine"/);
});
