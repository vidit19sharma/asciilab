// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseHeadersFile } from "../../src/build/headers.ts";

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");

test("every inline script in index.html is allow-listed by hash in the CSP script-src", () => {
  const inline = [...read("../../index.html").matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (m) =>
      `'sha256-${createHash("sha256")
        .update(m[1] ?? "")
        .digest("base64")}'`,
  );
  const csp = parseHeadersFile(read("../../public/_headers"))["/*"]?.["Content-Security-Policy"];
  const scriptSrc = (csp ?? "")
    .split(";")
    .map((d) => d.trim().split(/\s+/))
    .find(([name]) => name === "script-src")
    ?.slice(1);
  expect(inline).toHaveLength(1);
  expect(scriptSrc).toEqual(expect.arrayContaining(inline));
});
