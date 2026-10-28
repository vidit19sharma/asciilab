import { describe, expect, test } from "vitest";
import { FONTS, parseFlf } from "../../src/index.ts";

/** Builds a minimal valid font: every required char is a `height`-line blank glyph. */
function toyFont(
  header: string,
  height: number,
  glyphFor?: (code: number) => string[] | undefined,
): string {
  const required = [
    ...Array.from({ length: 95 }, (_, i) => 32 + i),
    196,
    214,
    220,
    228,
    246,
    252,
    223,
  ];
  const body = required.flatMap((code) => {
    const custom = glyphFor?.(code);
    if (custom) return custom;
    return Array.from({ length: height }, (_, row) => (row === height - 1 ? " ##" : " #"));
  });
  return [header, "a comment", ...body].join("\n");
}

describe("parseFlf header", () => {
  test("standard.flf header values", () => {
    const font = parseFlf(FONTS.standard);
    expect(font.hardblank).toBe("$");
    expect(font.height).toBe(6);
    expect(font.baseline).toBe(5);
    expect(font.maxLength).toBe(16);
    expect(font.oldLayout).toBe(15);
    expect(font.commentLines).toBe(15);
    expect(font.printDirection).toBe(0);
    expect(font.fullLayout).toBe(24463);
    expect(font.codetagCount).toBe(229);
    expect(font.comment.split("\n")).toHaveLength(15);
    expect(font.comment.startsWith("Standard by Glenn Chappell")).toBe(true);
  });

  test("standard.flf chars: >=102, 'A' has 6 lines without endmarks", () => {
    const font = parseFlf(FONTS.standard);
    expect(font.chars.size).toBeGreaterThanOrEqual(102);
    const a = font.chars.get(65);
    expect(a).toEqual([
      "     _    ",
      "    / \\   ",
      "   / _ \\  ",
      "  / ___ \\ ",
      " /_/   \\_\\",
      "          ",
    ]);
    expect(font.chars.get(32)).toEqual(Array(6).fill(" $"));
    expect(font.chars.get(223)).toBeDefined();
  });

  test("code-tagged chars: decimal, hex, octal parsed; negative skipped", () => {
    const tags = [
      "0x100  hex tag",
      " X#",
      " X##",
      "0401 octal tag",
      " O#",
      " O##",
      "-5 negative",
      " N#",
      " N##",
      "300",
      " D#",
      " D##",
    ];
    const font = parseFlf(`${toyFont("flf2a$ 2 1 3 0 1 0 64 4", 2)}\n${tags.join("\n")}\n`);
    expect(font.chars.get(0x100)).toEqual([" X", " X"]);
    expect(font.chars.get(0o401)).toEqual([" O", " O"]);
    expect(font.chars.get(300)).toEqual([" D", " D"]);
    expect(font.chars.get(-5)).toBeUndefined();
    expect(font.chars.size).toBe(105);
  });

  test("toy font with '#' endmarks, '##' on last line, strips exactly the endmark run", () => {
    const font = parseFlf(
      toyFont("flf2a$ 2 1 4 -1 1", 2, (code) => (code === 65 ? ["/\\#", "@@##"] : undefined)),
    );
    expect(font.chars.get(65)).toEqual(["/\\", "@@"]);
    expect(font.chars.get(66)).toEqual([" ", " "]);
    expect(font.comment).toBe("a comment");
  });
});

describe("parseFlf layout fallback when Full_Layout absent", () => {
  test.each([
    [-1, 0],
    [0, 64],
    [15, 143],
  ])("oldLayout %i -> fullLayout %i", (oldLayout, fullLayout) => {
    const font = parseFlf(toyFont(`flf2a$ 2 1 3 ${oldLayout} 1`, 2));
    expect(font.oldLayout).toBe(oldLayout);
    expect(font.fullLayout).toBe(fullLayout);
    expect(font.printDirection).toBe(0);
    expect(font.codetagCount).toBe(0);
  });
});

describe("parseFlf errors", () => {
  test("compressed font", () => {
    expect(() => parseFlf("PK\u0003\u0004rest")).toThrow(
      new Error("Compressed .flf not supported"),
    );
  });

  test.each(["flf2b$ 2 1 3 0 1", "hello", "flf2a$ x 1 3 0 1", "flf2a$ 2 1"])(
    "bad header %j",
    (header) => {
      expect(() => parseFlf(toyFont(header, 2))).toThrow(/^Invalid FIGfont/);
    },
  );

  test("truncated required chars", () => {
    expect(() => parseFlf("flf2a$ 2 1 3 0 0\n #\n ##\n")).toThrow(/^Invalid FIGfont/);
  });
});
