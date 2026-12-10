// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseHeadersFile } from "../src/build/headers.ts";

test("parses the real public/_headers file", () => {
  const text = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
  const parsed = parseHeadersFile(text);
  expect(Object.keys(parsed)).toEqual(["/*"]);
  const all = parsed["/*"];
  expect(all?.["X-Content-Type-Options"]).toBe("nosniff");
  expect(all?.["Referrer-Policy"]).toBe("no-referrer");
  // The camera source (spec 2026-11-02 §6) needs camera for this origin only; nothing else.
  expect(all?.["Permissions-Policy"]).toBe("camera=(self), microphone=(), geolocation=()");
  expect(all?.["Content-Security-Policy"]).toContain(
    "connect-src 'self' https://cloudflareinsights.com",
  );
});

test("handles multiple path blocks and values containing colons", () => {
  const parsed = parseHeadersFile("/a\n  X-A: 1\n/b/*\n  Link: <https://x>; rel=preload\n");
  expect(parsed).toEqual({ "/a": { "X-A": "1" }, "/b/*": { Link: "<https://x>; rel=preload" } });
});
