import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import {
  type Background,
  type CellBuffer,
  type ColorDepth,
  type ColorMode,
  type Frame,
  toAnsi,
  toHtml,
  toSvg,
  toText,
} from "@asciilab/engine";
import sharp from "sharp";
import { UsageError } from "./args.ts";

export type Format = "txt" | "ansi" | "html" | "svg" | "png";

export interface OutputOptions {
  format: Format;
  colorMode: ColorMode;
  depth: ColorDepth;
  background: Background;
}

export const PNG_FONT = "DejaVu Sans Mono";

export function detectDepth(env: Readonly<Record<string, string | undefined>>): ColorDepth {
  if (/^(truecolor|24bit)$/i.test(env.COLORTERM ?? "")) return "truecolor";
  if ((env.TERM ?? "").includes("256color")) return 256;
  return 16;
}

export function defaultColumns(stream: { isTTY?: boolean; columns?: number }): number {
  return stream.isTTY && stream.columns ? stream.columns : 80;
}

export function defaultColor(stdoutIsTTY: boolean, outIsFile: boolean): ColorMode {
  return stdoutIsTTY || outIsFile ? "fg" : "none";
}

export function defaultDepth(
  outIsFile: boolean,
  env: Readonly<Record<string, string | undefined>>,
): ColorDepth {
  return outIsFile ? "truecolor" : detectDepth(env);
}

export async function readInput(path: string): Promise<Buffer> {
  if (path !== "-") {
    try {
      return await readFile(path);
    } catch (cause) {
      if ((cause as NodeJS.ErrnoException).code !== "ENOENT") throw cause;
      throw new Error(`Can't read ${path}: no such file`, { cause });
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

export async function decode(buf: Buffer, label: string): Promise<Frame> {
  try {
    const { data, info } = await sharp(buf)
      .rotate()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return {
      width: info.width,
      height: info.height,
      data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    };
  } catch (cause) {
    const reason = (cause instanceof Error ? cause.message : String(cause)).split("\n")[0];
    throw new Error(`Couldn't decode ${label}: ${reason}`, { cause });
  }
}

const EXTENSIONS: Readonly<Record<string, Format>> = {
  ".txt": "txt",
  ".ansi": "ansi",
  ".html": "html",
  ".svg": "svg",
  ".png": "png",
};

/** Output format from the --out extension; stdout → ansi when coloured, else txt. */
export function formatFor(path?: string, colored = false): Format {
  if (path === undefined) return colored ? "ansi" : "txt";
  const fmt = EXTENSIONS[extname(path).toLowerCase()];
  if (fmt === undefined) {
    throw new UsageError(
      `Unsupported output extension for ${path}. Use one of: ${Object.keys(EXTENSIONS).join(" ")}`,
    );
  }
  return fmt;
}

const PAGE: Readonly<Record<Background, { bg: string; fg: string }>> = {
  dark: { bg: "#000000", fg: "#cccccc" },
  light: { bg: "#ffffff", fg: "#000000" },
  transparent: { bg: "transparent", fg: "inherit" },
};

/** Serialise cells in `format`; text formats end with "\n". */
export async function encode(cells: CellBuffer, o: OutputOptions): Promise<string | Buffer> {
  const { colorMode, background } = o;
  const svg = (): string =>
    toSvg(cells, {
      fontFamily: PNG_FONT,
      fontSize: 16,
      cellW: 9.6,
      cellH: 19.2,
      background,
      colorMode,
    });
  switch (o.format) {
    case "txt":
      return `${toText(cells)}\n`;
    case "ansi":
      return `${toAnsi(cells, { depth: o.depth, colorMode })}\n`;
    case "html": {
      const page = PAGE[background];
      return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>asciilab</title>
<style>pre{font-family:"JetBrains Mono","DejaVu Sans Mono",ui-monospace,monospace;line-height:1;background:${page.bg};color:${page.fg};}</style>
</head>
<body>
${toHtml(cells, { inline: true, colorMode })}
</body>
</html>
`;
    }
    case "svg":
      return svg();
    case "png":
      return sharp(Buffer.from(svg())).png().toBuffer();
  }
}
