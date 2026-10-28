#!/usr/bin/env node
import { readFileSync } from "node:fs";

const pkg: unknown = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const version =
  typeof pkg === "object" && pkg !== null && "version" in pkg && typeof pkg.version === "string"
    ? pkg.version
    : "unknown";

if (process.argv.includes("--version")) {
  process.stdout.write(`${version}\n`);
} else {
  process.stderr.write("asciilab: not implemented\n");
  process.exitCode = 1;
}
