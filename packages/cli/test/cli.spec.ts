import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FONT_NAMES,
  FONTS,
  type Frame,
  MODES,
  parseFlf,
  render,
  renderFiglet,
  toText,
} from "@asciilab/engine";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GLYPH_BANNER } from "../src/banner.ts";
import { decode } from "../src/io.ts";

const bin = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const env = { ...process.env, COLORTERM: "", TERM: "xterm" };
let dir: string;
let png: Buffer;
let fixture: string;
let frame: Frame;

function cli(args: string[], input?: Buffer): { code: number | null; out: string; err: string } {
  const r = spawnSync(process.execPath, [bin, ...args], { env, input, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "asciilab-cli-"));
  const raw = Buffer.alloc(64 * 64 * 3);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) raw.set([x * 4, y * 4, 128], (y * 64 + x) * 3);
  }
  png = await sharp(raw, { raw: { width: 64, height: 64, channels: 3 } })
    .png()
    .toBuffer();
  fixture = join(dir, "fixture.png");
  writeFileSync(fixture, png);
  frame = await decode(png, "fixture.png");
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("image", () => {
  it.each(MODES)("mode %s matches engine toText with engine defaults", (mode) => {
    const expected = toText(render(frame, { mode, cols: 32, cellAspect: 0.5 }));
    const r = cli([fixture, "-m", mode, "-w", "32"]);
    expect(r.code).toBe(0);
    expect(r.out).toBe(`${expected}\n`);
  });

  it("-c fg emits ANSI escapes; piped default does not", () => {
    expect(cli([fixture, "-w", "16", "-c", "fg"]).out).toContain("\x1b[");
    expect(cli([fixture, "-w", "16"]).out).not.toContain("\x1b[");
  });

  it("- reads the image from stdin", () => {
    const r = cli(["-", "-w", "24"], png);
    expect(r.code).toBe(0);
    expect(r.out).toBe(`${toText(render(frame, { cols: 24 }))}\n`);
  });

  it("--out x.txt equals engine toText", () => {
    const out = join(dir, "x.txt");
    const r = cli([fixture, "-w", "16", "-o", out]);
    expect(r.code).toBe(0);
    expect(r.out).toBe("");
    expect(readFileSync(out, "utf8")).toBe(`${toText(render(frame, { cols: 16 }))}\n`);
  });

  it("--out x.html declares utf-8", () => {
    const out = join(dir, "x.html");
    expect(cli([fixture, "-w", "16", "-o", out]).code).toBe(0);
    const html = readFileSync(out, "utf8");
    expect(html).toContain("<pre");
    expect(html).toContain('<meta charset="utf-8">');
  });

  it.each([
    ["x.ansi", "\x1b["],
    ["x.svg", "<svg"],
    ["x.png", "\x89PNG"],
  ])("--out %s writes the file and nothing to stdout", (name, magic) => {
    const out = join(dir, name);
    const r = cli([fixture, "-w", "16", "-o", out]);
    expect(r.code).toBe(0);
    expect(r.out).toBe("");
    expect(readFileSync(out, "latin1")).toContain(magic);
  });

  it("missing file exits 1 naming the path", () => {
    const missing = join(dir, "missing.png");
    const r = cli([missing]);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`Can't read ${missing}: no such file`);
  });

  it("undecodable input exits 1", () => {
    const junk = join(dir, "junk.png");
    writeFileSync(junk, "junk");
    const r = cli([junk]);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`Couldn't decode ${junk}`);
    expect(r.err).not.toContain("    at ");
  });
});

describe("meta", () => {
  it("--help exits 0 and opens with the Glyph banner", () => {
    const r = cli(["--help"]);
    expect(r.code).toBe(0);
    expect(r.out.startsWith(`${GLYPH_BANNER}\n\n`)).toBe(true);
    expect(r.out).toContain("asciilab <image>");
  });

  it("the README header carries the same mark", () => {
    const readme = readFileSync(
      fileURLToPath(new URL("../../../README.md", import.meta.url)),
      "utf8",
    );
    expect(readme).toContain(GLYPH_BANNER);
  });

  it("unknown flag exits 2 with usage excerpt", () => {
    const r = cli(["--bogus"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("Unknown option");
    expect(r.err).toContain("Run asciilab --help");
  });

  it("--version prints package.json version", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(cli(["--version"]).out).toBe(`${pkg.version}\n`);
  });

  it("fonts lists the bundled fonts", () => {
    expect(cli(["fonts"]).out).toBe(`${FONT_NAMES.join("\n")}\n`);
  });

  it("text renders a FIGlet banner", () => {
    const lines = renderFiglet("Hi", parseFlf(FONTS.standard), {
      layout: "controlled",
      width: 80,
      align: "left",
    });
    const r = cli(["text", "Hi"]);
    expect(r.code).toBe(0);
    expect(r.out).toBe(`${lines.map((l) => l.trimEnd()).join("\n")}\n`);
  });
});
