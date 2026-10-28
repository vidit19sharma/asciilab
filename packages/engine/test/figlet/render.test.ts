import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { FONT_NAMES, FONTS, parseFlf, renderFiglet } from "../../src/index.ts";

const standard = parseFlf(FONTS.standard);
const small = parseFlf(FONTS.small);
const trimEnd = (lines: readonly string[]): string[] => lines.map((l) => l.trimEnd());

describe("renderFiglet", () => {
  test("'Hi' in standard matches `figlet -f standard Hi`", () => {
    expect(trimEnd(renderFiglet("Hi", standard))).toEqual([
      " _   _ _",
      "| | | (_)",
      "| |_| | |",
      "|  _  | |",
      "|_| |_|_|",
      "",
    ]);
  });

  test("hardblanks become spaces, trailing spaces kept", () => {
    const lines = renderFiglet(" ", standard);
    expect(lines).toEqual([" ", " ", " ", " ", " ", " "]);
  });

  test("full layout is wider than controlled for 'HH'", () => {
    const full = renderFiglet("HH", standard, { layout: "full" });
    const controlled = renderFiglet("HH", standard);
    expect(full[0]!.length).toBeGreaterThan(controlled[0]!.length);
    expect(full[0]!.length).toBe(2 * standard.chars.get(72)![0]!.length);
  });

  test("fitted is between full and smushed", () => {
    const widths = (["full", "fitted", "smushed"] as const).map(
      (layout) => renderFiglet("HH", standard, { layout })[0]!.length,
    );
    expect(widths[0]).toBeGreaterThan(widths[1]!);
    expect(widths[1]).toBeGreaterThan(widths[2]!);
  });

  test("wraps at spaces when exceeding width", () => {
    expect(renderFiglet("aaa bbb", small, { width: 20 })).toHaveLength(2 * small.height);
    expect(renderFiglet("aaa bbb", small, { width: 200 })).toHaveLength(small.height);
  });

  test("a word longer than width stays unbroken on its own line", () => {
    const lines = renderFiglet("a wwwwwwww b", small, { width: 20 });
    expect(lines).toHaveLength(3 * small.height);
    expect(lines[small.height]!.length).toBeGreaterThan(20);
  });

  test("width <= 0 disables wrapping", () => {
    expect(renderFiglet("aaa bbb ccc ddd", small, { width: 0 })).toHaveLength(small.height);
  });

  test("align center pads left by floor((width - len) / 2)", () => {
    const plain = renderFiglet("Hi", standard, { width: 40 });
    const centered = renderFiglet("Hi", standard, { width: 40, align: "center" });
    const len = plain[0]!.length;
    const pad = Math.floor((40 - len) / 2);
    expect(centered).toEqual(plain.map((l) => " ".repeat(pad) + l));
  });

  test("align right pads to width", () => {
    const right = renderFiglet("Hi", standard, { width: 40, align: "right" });
    for (const line of right) expect(line).toHaveLength(40);
  });

  test("'\\n' splits into separate figures", () => {
    expect(renderFiglet("H\ni", standard)).toEqual([
      ...renderFiglet("H", standard),
      ...renderFiglet("i", standard),
    ]);
  });

  test("empty string renders nothing", () => {
    expect(renderFiglet("", standard)).toEqual([]);
  });

  test("unknown char falls back to '?'", () => {
    expect(renderFiglet("\u{1F600}", standard)).toEqual(renderFiglet("?", standard));
  });

  test("deterministic", () => {
    expect(renderFiglet("Hello", standard)).toEqual(renderFiglet("Hello", standard));
  });
});

describe("reference goldens (figlet 2.2.5)", () => {
  test.each(FONT_NAMES)("%s", (name) => {
    const golden = readFileSync(new URL(`goldens/${name}.txt`, import.meta.url), "utf8")
      .replace(/\n$/, "")
      .split("\n");
    const out = renderFiglet("Hello, World! 123", parseFlf(FONTS[name]), {
      layout: "controlled",
      width: 200,
    });
    expect(trimEnd(out)).toEqual(golden);
  });
});
