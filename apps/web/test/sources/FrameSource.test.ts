import { expect, test } from "vitest";
import { checkSize, nameFromUrl } from "../../src/sources/FrameSource.ts";

test("checkSize: within bounds is ok", () => {
  expect(checkSize(4096, 2000)).toEqual({ kind: "ok" });
});

test("checkSize: long edge over 4096 downscales keeping aspect", () => {
  expect(checkSize(8000, 6000)).toEqual({ kind: "downscale", width: 4096, height: 3072 });
});

test("checkSize: inexact downscale rounds to nearest", () => {
  expect(checkSize(5000, 3001)).toEqual({ kind: "downscale", width: 4096, height: 2458 });
  expect(checkSize(5000, 3004)).toEqual({ kind: "downscale", width: 4096, height: 2461 });
});

test("checkSize: over 64 MP is too large", () => {
  expect(checkSize(10000, 7000)).toEqual({ kind: "too-large" });
});

test("nameFromUrl: last segment without query", () => {
  expect(nameFromUrl("https://x.y/a/b/photo.PNG?z=1")).toBe("photo.PNG");
});

test("nameFromUrl: decodes percent escapes", () => {
  expect(nameFromUrl("https://x.y/my%20cat.jpg")).toBe("my cat.jpg");
});

test("nameFromUrl: trailing slash falls back to image", () => {
  expect(nameFromUrl("https://x.y/a/")).toBe("image");
});
