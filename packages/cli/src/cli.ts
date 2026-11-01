#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_OPTIONS,
  FONT_NAMES,
  FONTS,
  figletToCells,
  parseFlf,
  render,
  renderFiglet,
} from "@asciilab/engine";
import pkg from "../package.json" with { type: "json" };
import { type Command, parseCommand, USAGE, UsageError } from "./args.ts";
import { GLYPH_BANNER } from "./banner.ts";
import {
  decode,
  defaultColor,
  defaultColumns,
  defaultDepth,
  encode,
  formatFor,
  readInput,
} from "./io.ts";

export interface Io {
  stdout: Pick<NodeJS.WriteStream, "write" | "isTTY" | "columns">;
  stderr: Pick<NodeJS.WriteStream, "write">;
  env: Readonly<Record<string, string | undefined>>;
}

async function emit(data: string | Buffer, out: string | undefined, io: Io): Promise<void> {
  if (out === undefined) io.stdout.write(data);
  else await writeFile(out, data);
}

async function run(cmd: Command, io: Io): Promise<void> {
  switch (cmd.kind) {
    case "help":
      io.stdout.write(`${GLYPH_BANNER}\n\n${USAGE}\n`);
      return;
    case "version":
      io.stdout.write(`${pkg.version}\n`);
      return;
    case "fonts":
      io.stdout.write(`${FONT_NAMES.join("\n")}\n`);
      return;
    case "text": {
      const format = formatFor(cmd.out);
      const lines = renderFiglet(cmd.text, parseFlf(FONTS[cmd.font]), {
        layout: cmd.layout,
        width: cmd.width ?? defaultColumns(io.stdout),
        align: cmd.align,
      });
      const data = await encode(figletToCells(lines), {
        format,
        colorMode: "none",
        depth: "truecolor",
        background: DEFAULT_OPTIONS.background,
      });
      await emit(data, cmd.out, io);
      return;
    }
    case "image": {
      const outIsFile = cmd.out !== undefined;
      const colorMode = cmd.color ?? defaultColor(io.stdout.isTTY === true, outIsFile);
      const depth = cmd.depth ?? defaultDepth(outIsFile, io.env);
      const format = formatFor(cmd.out, colorMode !== "none");
      const label = cmd.input === "-" ? "stdin" : cmd.input;
      const frame = await decode(await readInput(cmd.input), label);
      const cells = render(frame, {
        ...cmd.options,
        cols: cmd.options.cols ?? defaultColumns(io.stdout),
        colorMode,
        colorDepth: depth,
      });
      const background = cmd.options.background ?? DEFAULT_OPTIONS.background;
      await emit(await encode(cells, { format, colorMode, depth, background }), cmd.out, io);
      return;
    }
  }
}

/** Runs the CLI and returns the exit code: 0 ok, 1 runtime error, 2 usage error. */
export async function main(argv: readonly string[], io: Io): Promise<number> {
  let cmd: Command;
  try {
    cmd = parseCommand(argv);
  } catch (err) {
    if (!(err instanceof UsageError)) throw err;
    const excerpt = USAGE.split("\n").slice(0, 12).join("\n");
    io.stderr.write(`asciilab: ${err.message}\n\n${excerpt}\n\nRun asciilab --help\n`);
    return 2;
  }
  try {
    await run(cmd, io);
    return 0;
  } catch (err) {
    if (err instanceof UsageError) {
      io.stderr.write(`asciilab: ${err.message}\nRun asciilab --help\n`);
      return 2;
    }
    const debug = "debug" in cmd && cmd.debug;
    const msg = err instanceof Error ? err.message : String(err);
    io.stderr.write(`asciilab: ${debug && err instanceof Error ? err.stack : msg}\n`);
    if (debug && err instanceof Error && err.cause instanceof Error) {
      io.stderr.write(`caused by: ${err.cause.stack}\n`);
    }
    return 1;
  }
}

const entry = process.argv[1];
if (entry !== undefined && realpathSync(entry) === fileURLToPath(import.meta.url)) {
  process.stdout.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code !== "EPIPE") throw err;
  });
  process.exitCode = await main(process.argv.slice(2), {
    stdout: process.stdout,
    stderr: process.stderr,
    env: process.env,
  });
}
