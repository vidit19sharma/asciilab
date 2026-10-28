import { expect, test } from "vitest";
import { stripAnsi, toAnsi, toText } from "../../src/serialize/index.ts";
import { BLUE, buffer, RED, type Rgb, textBuffer } from "./build.ts";

const count = (s: string, sub: string): number => s.split(sub).length - 1;
const one = (fg: Rgb, bg: Rgb = [0, 0, 0]) => buffer([[{ ch: "x", fg, bg }]]);

test("colorMode none equals toText keepTrailing and has no reset", () => {
  const b = textBuffer(["ab ", "c  "]);
  const out = toAnsi(b, { depth: "truecolor", colorMode: "none" });
  expect(out).toBe(toText(b, { keepTrailing: true }));
  expect(out).not.toContain("\x1b[0m");
});

test("identical colours emit a single SGR", () => {
  const out = toAnsi(
    buffer([
      [
        { ch: "a", fg: RED },
        { ch: "b", fg: RED },
      ],
    ]),
    { depth: "truecolor" },
  );
  expect(count(out, "\x1b[")).toBe(2); // one colour SGR + reset
  expect(out.endsWith("\x1b[0m")).toBe(true);
});

test("colour change emits a second SGR", () => {
  const out = toAnsi(
    buffer([
      [
        { ch: "a", fg: RED },
        { ch: "b", fg: BLUE },
      ],
    ]),
    { depth: "truecolor", colorMode: "fg" },
  );
  expect(count(stripReset(out), "\x1b[")).toBe(2);
});

const stripReset = (s: string): string => s.replaceAll("\x1b[0m", "");

test("16-colour fg bright and normal", () => {
  expect(toAnsi(one([255, 85, 85]), { depth: 16, colorMode: "fg" })).toContain("\x1b[91m");
  expect(toAnsi(one([170, 0, 0]), { depth: 16, colorMode: "fg" })).toContain("\x1b[31m");
});

test("16-colour bg in fg+bg", () => {
  expect(toAnsi(one([255, 255, 255], [0, 0, 170]), { depth: 16 })).toContain("\x1b[97;44m");
});

test("256-colour fg and bg", () => {
  expect(toAnsi(one([255, 0, 0], [8, 8, 8]), { depth: 256 })).toContain("38;5;196;48;5;232m");
});

test("truecolor combines fg and bg in one sequence", () => {
  expect(toAnsi(one([255, 0, 0], [1, 2, 3]), { depth: "truecolor" })).toBe(
    "\x1b[38;2;255;0;0;48;2;1;2;3mx\x1b[0m",
  );
});

test("transparent cell after coloured cell resets bg with 49", () => {
  const out = toAnsi(
    buffer([
      [
        { ch: "a", fg: RED, bg: BLUE },
        { ch: " ", transparent: true },
      ],
    ]),
    { depth: "truecolor" },
  );
  expect(out).toContain("\x1b[49m ");
});

test("fg mode emits no bg codes", () => {
  const out = toAnsi(one([255, 0, 0], [0, 0, 170]), { depth: 16, colorMode: "fg" });
  expect(out).toBe("\x1b[91mx\x1b[0m");
  expect(toAnsi(one(RED, BLUE), { depth: 256, colorMode: "fg" })).not.toContain("48;");
});

test("stripAnsi(toAnsi) equals toText keepTrailing", () => {
  const b = buffer([
    [{ ch: "a", fg: RED }, { ch: "b", fg: BLUE, bg: RED }, { ch: " " }],
    [{ ch: "c" }, { ch: " ", transparent: true }, { ch: "<", fg: RED }],
    [{ ch: " " }, { ch: " " }, { ch: " " }],
  ]);
  for (const depth of [16, 256, "truecolor"] as const) {
    expect(stripAnsi(toAnsi(b, { depth }))).toBe(toText(b, { keepTrailing: true }));
  }
});

test("row without SGR gets no reset", () => {
  const out = toAnsi(buffer([[{ ch: "a", fg: RED }], [{ ch: " ", transparent: true }]]), {
    depth: "truecolor",
  });
  expect(out.split("\n")[1]).toBe(" ");
});

test("leading transparent cell emits no 49", () => {
  const out = toAnsi(
    buffer([
      [
        { ch: " ", transparent: true },
        { ch: "a", fg: RED, bg: BLUE },
      ],
    ]),
    { depth: "truecolor" },
  );
  expect(out.startsWith(" \x1b[38;2;255;0;0;48;2;0;0;255m")).toBe(true);
  expect(out.includes("49m")).toBe(false);
});
