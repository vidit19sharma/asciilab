import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (rel: string): string => fileURLToPath(new URL(rel, import.meta.url));

/** Spawn tests run the built binary: build the engine only if its dist is missing, always the CLI. */
export default function setup(): void {
  if (!existsSync(root("../../engine/dist/index.js"))) {
    execFileSync("pnpm", ["--filter", "@asciilab/engine", "build"], { stdio: "inherit" });
  }
  execFileSync("pnpm", ["exec", "tsdown"], { cwd: root(".."), stdio: "pipe" });
}
