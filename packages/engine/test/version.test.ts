import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { VERSION } from "../src/index.ts";

const pkg: unknown = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const pkgVersion =
  typeof pkg === "object" && pkg !== null && "version" in pkg ? pkg.version : undefined;

test("VERSION matches package.json (or package is still the unreleased 0.0.0)", () => {
  expect(
    pkgVersion === "0.0.0" || pkgVersion === VERSION,
    `package.json version ${String(pkgVersion)} != VERSION ${VERSION}: bump VERSION in packages/engine/src/index.ts alongside the package version`,
  ).toBe(true);
});
