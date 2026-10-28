import { RAMPS } from "@asciilab/engine";
import { describe, expect, it } from "vitest";
import { type Command, parseCommand, UsageError } from "../src/args.ts";

const image = (options: object, extra: object = {}): Command =>
  ({ kind: "image", input: "a.png", options, debug: false, ...extra }) as Command;

describe("parseCommand: valid argv", () => {
  const cases: [string[], Command][] = [
    [["--help"], { kind: "help" }],
    [["a.png", "-h"], { kind: "help" }],
    [["-v"], { kind: "version" }],
    [["fonts"], { kind: "fonts" }],
    [["a.png"], image({})],
    [["-"], { kind: "image", input: "-", options: {}, debug: false }],
    [["a.png", "-m", "braille", "-w", "40"], image({ mode: "braille", cols: 40 })],
    [["a.png", "--brightness", "-0.2"], image({ brightness: -0.2 })],
    [["a.png", "--contrast=-.5", "--gamma", "1.2"], image({ contrast: -0.5, gamma: 1.2 })],
    [["a.png", "-r", "blocks"], image({ ramp: RAMPS.blocks })],
    [["a.png", "-r", " .#"], image({ ramp: " .#" })],
    [["a.png", "--depth", "256"], image({}, { depth: 256 })],
    [
      ["a.png", "--depth", "truecolor", "-c", "fg+bg"],
      image({}, { depth: "truecolor", color: "fg+bg" }),
    ],
    [
      ["a.png", "-i", "-a", "0.6", "-d", "atkinson"],
      image({ invert: true, cellAspect: 0.6, dither: "atkinson" }),
    ],
    [
      ["a.png", "--bg", "light", "--block-set", "sextant", "-m", "blocks"],
      image({ background: "light", blockSet: "sextant", mode: "blocks" }),
    ],
    [
      ["a.png", "--edge-threshold", "0.3", "--edge-blend", "0.5", "--work-factor", "0.5"],
      image({ edgeThreshold: 0.3, edgeBlend: 0.5, workFactor: 0.5 }),
    ],
    [["a.png", "-o", "x.svg", "--debug"], image({}, { out: "x.svg", debug: true })],
    [
      ["text", "Hi", "-f", "slant", "-l", "fitted"],
      { kind: "text", text: "Hi", font: "slant", layout: "fitted", align: "left", debug: false },
    ],
    [
      ["text", "Hello", "world", "-w", "60", "--align", "center", "-o", "b.txt"],
      {
        kind: "text",
        text: "Hello world",
        font: "standard",
        layout: "controlled",
        width: 60,
        align: "center",
        out: "b.txt",
        debug: false,
      },
    ],
  ];
  it.each(cases)("%j", (argv, expected) => {
    expect(parseCommand(argv)).toEqual(expected);
  });
});

describe("parseCommand: invalid argv throws UsageError naming the problem", () => {
  const cases: [string[], RegExp][] = [
    [["a.png", "--mode", "nope"], /--mode "nope".*tone, edge, braille, blocks, glyph/],
    [["a.png", "--width", "abc"], /--width "abc"/],
    [["a.png", "-w", "0"], /--width "0"/],
    [["a.png", "--brightness", "x"], /--brightness/],
    [["a.png", "--bogus"], /Unknown option --bogus/],
    [["a.png", "-r", "x"], /--ramp "x"/],
    [["a.png", "--depth", "8"], /--depth "8".*16, 256, truecolor/],
    [[], /Missing <image>/],
    [["text"], /Missing text/],
    [["text", "Hi", "-f", "comic"], /--font "comic"/],
    [["text", "Hi", "-m", "tone"], /--mode/],
    [["a.png", "-f", "slant"], /--font/],
    [["a.png", "b.png"], /Unexpected argument "b.png"/],
    [["fonts", "x"], /fonts takes no arguments/],
    [["a.png", "--work-factor", "2"], /^--work-factor must be/],
    [["a.png", "--edge-blend", "5"], /^--edge-blend/],
    [["a.png", "-a", "-1"], /^--aspect/],
  ];
  it.each(cases)("%j", (argv, message) => {
    expect(() => parseCommand(argv)).toThrow(UsageError);
    expect(() => parseCommand(argv)).toThrow(message);
  });
});
