import { describe, expect, test } from "vitest";
import { smushPair } from "../../src/figlet/smush.ts";

const SMUSH = 128;
const HB = "$";

describe("controlled smushing rules", () => {
  test("rule 1 equal character", () => {
    expect(smushPair("|", "|", SMUSH | 1, HB)).toBe("|");
    expect(smushPair("|", "|", SMUSH | 2, HB)).toBeUndefined();
  });

  test("rule 2 underscore", () => {
    expect(smushPair("_", "|", SMUSH | 2, HB)).toBe("|");
    expect(smushPair("/", "_", SMUSH | 2, HB)).toBe("/");
    expect(smushPair("_", "|", SMUSH | 1, HB)).toBeUndefined();
  });

  test("rule 3 hierarchy: later class wins", () => {
    expect(smushPair("|", "/", SMUSH | 4, HB)).toBe("/");
    expect(smushPair("<", "[", SMUSH | 4, HB)).toBe("<");
    expect(smushPair("(", "}", SMUSH | 4, HB)).toBe("(");
    expect(smushPair("/", "\\", SMUSH | 4, HB)).toBeUndefined();
    expect(smushPair("|", "/", SMUSH | 1, HB)).toBeUndefined();
  });

  test("rule 4 opposite pair", () => {
    expect(smushPair("[", "]", SMUSH | 8, HB)).toBe("|");
    expect(smushPair("}", "{", SMUSH | 8, HB)).toBe("|");
    expect(smushPair(")", "(", SMUSH | 8, HB)).toBe("|");
    expect(smushPair("[", "]", SMUSH | 4, HB)).toBeUndefined();
  });

  test("rule 5 big X", () => {
    expect(smushPair("/", "\\", SMUSH | 16, HB)).toBe("|");
    expect(smushPair("\\", "/", SMUSH | 16, HB)).toBe("Y");
    expect(smushPair(">", "<", SMUSH | 16, HB)).toBe("X");
    expect(smushPair("<", ">", SMUSH | 16, HB)).toBeUndefined();
  });

  test("rule 6 hardblank", () => {
    expect(smushPair(HB, HB, SMUSH | 32, HB)).toBe(HB);
    expect(smushPair(HB, HB, SMUSH | 1, HB)).toBeUndefined();
    expect(smushPair(HB, "|", SMUSH | 63, HB)).toBeUndefined();
  });
});

describe("universal smushing and non-smush modes", () => {
  test("later visible char wins; spaces/hardblanks yield to visible", () => {
    expect(smushPair("a", "b", SMUSH, HB)).toBe("b");
    expect(smushPair("a", " ", SMUSH, HB)).toBe("a");
    expect(smushPair(HB, "a", SMUSH, HB)).toBe("a");
    expect(smushPair("a", HB, SMUSH, HB)).toBe("a");
  });

  test("blank always yields; kerning never overlaps visibles", () => {
    expect(smushPair(" ", "x", 64, HB)).toBe("x");
    expect(smushPair("x", " ", 0, HB)).toBe("x");
    expect(smushPair("|", "|", 64 | 1, HB)).toBeUndefined();
  });
});
