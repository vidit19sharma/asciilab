import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));

test("--version prints the package version", () => {
  const result = spawnSync(process.execPath, ["--experimental-strip-types", cli, "--version"], {
    encoding: "utf8",
  });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("0.0.0");
});

test("no arguments exits 1", () => {
  const result = spawnSync(process.execPath, ["--experimental-strip-types", cli], {
    encoding: "utf8",
  });
  expect(result.status).toBe(1);
});
