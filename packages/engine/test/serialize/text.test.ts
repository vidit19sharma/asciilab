import { expect, test } from "vitest";
import { toText } from "../../src/serialize/index.ts";
import { buffer, textBuffer } from "./build.ts";

test("joins rows with \\n and trims trailing spaces", () => {
  expect(toText(textBuffer(["ab", "c "]))).toBe("ab\nc");
});

test("keepTrailing keeps trailing spaces", () => {
  expect(toText(textBuffer(["ab", "c "]), { keepTrailing: true })).toBe("ab\nc ");
});

test("U+00A0 is not trimmed", () => {
  expect(toText(textBuffer(["a\u00a0"]))).toBe("a\u00a0");
});

test("line count equals rows", () => {
  expect(toText(textBuffer(["a", "b", "c"])).split("\n")).toHaveLength(3);
});

test("transparent cell renders as a trimmable space", () => {
  expect(toText(buffer([[{ ch: "x" }, { ch: "y", transparent: true }]]))).toBe("x");
});

test("astral glyphs round-trip", () => {
  expect(toText(buffer([[{ ch: "\u{1FB00}" }, { ch: "\u{1FB3B}" }]]))).toBe("\u{1FB00}\u{1FB3B}");
});
