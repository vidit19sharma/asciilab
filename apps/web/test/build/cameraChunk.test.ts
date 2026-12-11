// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";

const SRC = new URL("../../src/", import.meta.url);
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) =>
  /\.tsx?$/.test(f),
);

test("CameraSource is only ever imported dynamically (its own lazy chunk)", () => {
  const offenders = files.filter((f) => {
    const src = readFileSync(new URL(f, SRC), "utf8");
    return /^import\s+(?!type\s)[^;]*from\s+"[^"]*CameraSource(\.ts)?";/m.test(src);
  });
  const dynamic = files.filter((f) =>
    /import\(\s*"[^"]*CameraSource\.ts"\s*\)/.test(readFileSync(new URL(f, SRC), "utf8")),
  );
  expect([offenders, dynamic]).toEqual([[], ["app/controller.ts"]]);
});

test("getUserMedia is named only by CameraSource and the support check", () => {
  const naming = files.filter((f) =>
    readFileSync(new URL(f, SRC), "utf8").includes("getUserMedia"),
  );
  expect(naming.sort()).toEqual(["components/CameraBar.tsx", "sources/CameraSource.ts"]);
});

const ASSETS = new URL("../../dist/assets/", import.meta.url);
const built = existsSync(ASSETS) ? readdirSync(ASSETS) : [];

test.skipIf(built.length === 0)(
  "built CameraSource chunk is ≤ 6 kB gz and the entry chunk never calls getUserMedia (needs `pnpm build`)",
  () => {
    const camera = built.filter((f) => /^CameraSource-.*\.js$/.test(f));
    expect(camera).toHaveLength(1);
    const gz = gzipSync(readFileSync(new URL(camera[0] ?? "", ASSETS))).length;
    expect(gz).toBeLessThanOrEqual(6 * 1024);
    const entries = built.filter((f) => /^index-.*\.js$/.test(f));
    expect(entries.length).toBeGreaterThan(0);
    for (const f of entries)
      expect(readFileSync(new URL(f, ASSETS), "utf8")).not.toContain("getUserMedia");
  },
);
