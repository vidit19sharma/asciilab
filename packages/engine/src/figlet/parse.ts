export interface FigFont {
  /** Single code point. */
  readonly hardblank: string;
  readonly height: number;
  readonly baseline: number;
  readonly maxLength: number;
  readonly oldLayout: number;
  readonly commentLines: number;
  /** 0 if absent. */
  readonly printDirection: number;
  /** Derived from oldLayout if absent. */
  readonly fullLayout: number;
  /** 0 if absent. */
  readonly codetagCount: number;
  /** Comment lines joined with "\n". */
  readonly comment: string;
  /** Code point → `height` lines, endmarks stripped, hardblanks kept. */
  readonly chars: ReadonlyMap<number, readonly string[]>;
}

/** 32–126 then the seven Deutsch characters, in file order. */
const REQUIRED: readonly number[] = [
  ...Array.from({ length: 95 }, (_, i) => 32 + i),
  196,
  214,
  220,
  228,
  246,
  252,
  223,
];

function invalid(reason: string): Error {
  return new Error(`Invalid FIGfont: ${reason}`);
}

function headerInt(fields: readonly string[], i: number, name: string): number {
  const raw = fields[i];
  if (raw === undefined || !/^-?\d+$/.test(raw)) throw invalid(`bad ${name} in header`);
  return Number(raw);
}

function optionalInt(fields: readonly string[], i: number): number | undefined {
  const raw = fields[i];
  return raw !== undefined && /^-?\d+$/.test(raw) ? Number(raw) : undefined;
}

/** Decimal, 0x hex or leading-0 octal, optionally negative (C strtol base 0). */
function parseCode(token: string): number | undefined {
  const m = /^(-?)(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9]\d*)$/.exec(token);
  if (!m) return undefined;
  const body = m[2] ?? "";
  const value = /^0[xX]/.test(body)
    ? Number.parseInt(body.slice(2), 16)
    : body.length > 1 && body.startsWith("0")
      ? Number.parseInt(body.slice(1), 8)
      : Number.parseInt(body, 10);
  return m[1] === "-" ? -value : value;
}

/** figlet's rule: drop trailing whitespace, then the trailing run of the endmark character. */
function stripEndmarks(line: string): string {
  const trimmed = line.replace(/[ \t\r\n\v\f]+$/, "");
  const endmark = trimmed.at(-1);
  if (endmark === undefined) return trimmed;
  let end = trimmed.length;
  while (end > 0 && trimmed[end - 1] === endmark) end--;
  return trimmed.slice(0, end);
}

function layoutFromOld(oldLayout: number): number {
  if (oldLayout < 0) return 0;
  if (oldLayout === 0) return 64;
  return 128 | (oldLayout & 63);
}

export function parseFlf(text: string): FigFont {
  if (text.startsWith("PK\u0003\u0004")) throw new Error("Compressed .flf not supported");
  const lines = text.split(/\r?\n/);
  const header = lines[0] ?? "";
  if (!header.startsWith("flf2a")) throw invalid("missing flf2a signature");
  const hardblankCode = header.codePointAt(5);
  if (hardblankCode === undefined) throw invalid("missing hardblank");
  const hardblank = String.fromCodePoint(hardblankCode);
  const fields = header
    .slice(5 + hardblank.length)
    .trim()
    .split(/\s+/);
  const height = headerInt(fields, 0, "Height");
  const baseline = headerInt(fields, 1, "Baseline");
  const maxLength = headerInt(fields, 2, "Max_Length");
  const oldLayout = headerInt(fields, 3, "Old_Layout");
  const commentLines = headerInt(fields, 4, "Comment_Lines");
  if (height < 1 || commentLines < 0) throw invalid("Height/Comment_Lines out of range");

  let cursor = 1 + commentLines;
  const readGlyph = (): string[] | undefined => {
    if (cursor + height > lines.length) return undefined;
    const glyph = lines.slice(cursor, cursor + height).map(stripEndmarks);
    cursor += height;
    return glyph;
  };

  const chars = new Map<number, readonly string[]>();
  for (const code of REQUIRED) {
    const glyph = readGlyph();
    if (!glyph) throw invalid(`missing required character ${code}`);
    chars.set(code, glyph);
  }
  // Code-tagged characters: "<code> [comment]" followed by `height` lines; stop at the first
  // unparsable tag or truncated glyph, as figlet does.
  while (cursor < lines.length) {
    const code = parseCode((lines[cursor] ?? "").trim().split(/\s+/)[0] ?? "");
    if (code === undefined) break;
    cursor++;
    const glyph = readGlyph();
    if (!glyph) break;
    if (code >= 0) chars.set(code, glyph);
  }

  return {
    hardblank,
    height,
    baseline,
    maxLength,
    oldLayout,
    commentLines,
    printDirection: optionalInt(fields, 5) ?? 0,
    fullLayout: optionalInt(fields, 6) ?? layoutFromOld(oldLayout),
    codetagCount: optionalInt(fields, 7) ?? 0,
    comment: lines.slice(1, 1 + commentLines).join("\n"),
    chars,
  };
}
