import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { UsageError } from "../src/args.ts";
import { decode, defaultColor, defaultColumns, detectDepth, formatFor } from "../src/io.ts";

describe("detectDepth", () => {
  it.each([
    [{ COLORTERM: "truecolor", TERM: "xterm" }, "truecolor"],
    [{ COLORTERM: "24bit" }, "truecolor"],
    [{ COLORTERM: "", TERM: "xterm-256color" }, 256],
    [{ TERM: "xterm" }, 16],
  ])("%j → %s", (env, depth) => {
    expect(detectDepth(env)).toBe(depth);
  });
});

describe("defaultColumns", () => {
  it("uses TTY columns", () => expect(defaultColumns({ isTTY: true, columns: 132 })).toBe(132));
  it("falls back to 80 when piped", () => expect(defaultColumns({ columns: 132 })).toBe(80));
});

describe("defaultColor", () => {
  it("fg on a TTY", () => expect(defaultColor(true, false)).toBe("fg"));
  it("none when piped", () => expect(defaultColor(false, false)).toBe("none"));
  it("fg when writing a file", () => expect(defaultColor(false, true)).toBe("fg"));
});

describe("formatFor", () => {
  it.each([
    ["a.txt", "txt"],
    ["a.ANSI", "ansi"],
    ["dir/a.html", "html"],
    ["a.svg", "svg"],
    ["a.png", "png"],
  ])("%s → %s", (path, fmt) => expect(formatFor(path)).toBe(fmt));
  it("stdout is txt uncoloured, ansi coloured", () => {
    expect(formatFor(undefined, false)).toBe("txt");
    expect(formatFor(undefined, true)).toBe("ansi");
  });
  it("rejects unknown extensions", () => expect(() => formatFor("a.jpg")).toThrow(UsageError));
});

describe("decode", () => {
  it("returns RGBA pixels of a PNG", async () => {
    const raw = Buffer.alloc(4 * 4 * 3, 0);
    raw.set([10, 20, 30], (2 * 4 + 1) * 3); // pixel (x=1, y=2)
    const png = await sharp(raw, { raw: { width: 4, height: 4, channels: 3 } })
      .png()
      .toBuffer();
    const frame = await decode(png, "t.png");
    expect([frame.width, frame.height, frame.data.length]).toEqual([4, 4, 64]);
    const i = (2 * 4 + 1) * 4;
    expect([...frame.data.slice(i, i + 4)]).toEqual([10, 20, 30, 255]);
  });
  it("names the input when decoding fails", async () => {
    await expect(decode(Buffer.from("not an image"), "junk.bin")).rejects.toThrow(
      "Couldn't decode junk.bin",
    );
  });
});
