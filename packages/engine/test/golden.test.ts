import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { type ColorMode, type Dither, MODES, render, toAnsi, toText } from "../src/index.ts";
import { FIXTURES } from "./fixtures.ts";

const DIR = new URL("./goldens/", import.meta.url);
const UPDATE = process.env.UPDATE_GOLDENS === "1";
const DITHERS: readonly Dither[] = ["none", "bayer4", "floyd-steinberg"];
const COLORS: readonly ColorMode[] = ["none", "fg"];

if (UPDATE) mkdirSync(DIR, { recursive: true });

describe.each(Object.entries(FIXTURES))("%s", (fixture, make) => {
  const frame = make();
  for (const mode of MODES) {
    for (const dither of DITHERS) {
      for (const colorMode of COLORS) {
        const name = `${fixture}-${mode}-${dither}-${colorMode}.txt`;
        test(name, () => {
          const cells = render(frame, {
            mode,
            dither,
            colorMode,
            cols: 48,
            cellAspect: 0.5,
            background: "dark",
          });
          const actual =
            colorMode === "none"
              ? toText(cells)
              : toAnsi(cells, { depth: "truecolor", colorMode: "fg" });
          const file = new URL(name, DIR);
          if (UPDATE) writeFileSync(file, actual);
          else expect(actual).toBe(readFileSync(file, "utf8"));
        });
      }
    }
  }
});
