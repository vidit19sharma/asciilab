import type { Rgb } from "./palette.ts";

export interface GifFrame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly indices: Uint8Array;
  readonly delayCs: number;
  readonly transparent: number | null;
}

export interface Size {
  readonly w: number;
  readonly h: number;
}

/** Bits per index for `n` palette entries (GIF minimum 1). */
export function paletteBits(n: number): number {
  let bits = 1;
  while (1 << bits < n) bits++;
  return bits;
}

/** GIF variable-width LZW of `indices` at `minCode` bits; returns the packed code stream. */
// ponytail: Map-keyed dictionary (~3× slower than a typed hash table); swap if 2× exports pass 1 s.
export function lzw(indices: Uint8Array, minCode: number): Uint8Array<ArrayBuffer> {
  const clear = 1 << minCode;
  const out: number[] = [];
  let cur = 0;
  let bits = 0;
  let size = minCode + 1;
  let next = clear + 2;
  let dict = new Map<number, number>();
  const emit = (code: number): void => {
    cur |= code << bits;
    bits += size;
    while (bits >= 8) {
      out.push(cur & 0xff);
      cur >>>= 8;
      bits -= 8;
    }
  };
  emit(clear);
  let prefix = indices[0] ?? 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i] ?? 0;
    const key = (prefix << 8) | k;
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
      continue;
    }
    emit(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      emit(clear);
      dict = new Map();
      size = minCode + 1;
      next = clear + 2;
    }
    prefix = k;
  }
  emit(prefix);
  emit(clear + 1);
  if (bits > 0) out.push(cur & 0xff);
  return Uint8Array.from(out);
}

const u16 = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff];

/** Header + logical screen + global palette (padded to a power of two) + loop-forever block. */
export function gifHeader(size: Size, palette: readonly Rgb[]): Uint8Array<ArrayBuffer> {
  const bits = paletteBits(palette.length);
  const head = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, ...u16(size.w), ...u16(size.h)];
  head.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) head.push(...(palette[i] ?? [0, 0, 0]));
  const netscape = [0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30];
  head.push(0x21, 0xff, 0x0b, ...netscape, 3, 1, 0, 0, 0);
  return Uint8Array.from(head);
}

/** One frame: graphic control (disposal 1 = leave in place) + descriptor + LZW sub-blocks. */
export function gifFrame(f: GifFrame, bits: number): Uint8Array<ArrayBuffer> {
  const t = f.transparent;
  const out = [0x21, 0xf9, 4, (1 << 2) | (t === null ? 0 : 1), ...u16(f.delayCs), t ?? 0, 0];
  out.push(0x2c, ...u16(f.x), ...u16(f.y), ...u16(f.w), ...u16(f.h), 0);
  const minCode = Math.max(2, bits);
  out.push(minCode);
  const data = lzw(f.indices, minCode);
  for (let i = 0; i < data.length; i += 255) {
    const n = Math.min(255, data.length - i);
    out.push(n);
    for (let j = 0; j < n; j++) out.push(data[i + j] ?? 0);
  }
  out.push(0);
  return Uint8Array.from(out);
}

export const GIF_TRAILER: Uint8Array<ArrayBuffer> = Uint8Array.of(0x3b);

/** `cur` cropped to its changed box vs `prev`, unchanged pixels → `transparent`; null = identical. */
export function deltaFrame(
  prev: Uint8Array,
  cur: Uint8Array,
  size: Size,
  transparent: number,
  delayCs: number,
): GifFrame | null {
  let x0 = size.w;
  let y0 = size.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < size.h; y++)
    for (let x = 0; x < size.w; x++)
      if (prev[y * size.w + x] !== cur[y * size.w + x]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const indices = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (y0 + y) * size.w + x0 + x;
      indices[y * w + x] = cur[s] === prev[s] ? transparent : (cur[s] ?? 0);
    }
  return { x: x0, y: y0, w, h, indices, delayCs, transparent };
}

/** `<ArrayBuffer>` return types make the parts valid `BlobPart`s (TS 5.7+ typed-array generics). */
/** Whole file in one buffer (tests; `run.ts` streams the same parts into a Blob). */
export function encodeGif(
  size: Size,
  palette: readonly Rgb[],
  frames: readonly GifFrame[],
): Uint8Array<ArrayBuffer> {
  const bits = paletteBits(palette.length);
  const parts = [gifHeader(size, palette), ...frames.map((f) => gifFrame(f, bits)), GIF_TRAILER];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
