/** Minimal GIF89a reader for tests: global palette, frame rects, delays, composed index planes. */
export interface DecodedFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  delayCs: number;
  transparent: number | null;
}
export interface DecodedGif {
  width: number;
  height: number;
  paletteSize: number;
  /** Global colour table, flat r,g,b. */
  palette: number[];
  loops: boolean;
  frames: DecodedFrame[];
  /** Full-canvas index planes after composing each frame (only when `pixels` is requested). */
  planes: Uint8Array[];
}

const u16 = (b: Uint8Array, i: number): number => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);

function unlzw(data: Uint8Array, minCode: number, n: number): Uint8Array {
  const clear = 1 << minCode;
  const out = new Uint8Array(n);
  let dict: number[][] = [];
  let size = minCode + 1;
  const reset = (): void => {
    dict = Array.from({ length: clear + 2 }, (_, i) => [i]);
    size = minCode + 1;
  };
  reset();
  let prev: number[] | null = null;
  let bit = 0;
  let at = 0;
  while (at < n && bit + size <= data.length * 8) {
    let code = 0;
    for (let b = 0; b < size; b++, bit++) code |= (((data[bit >> 3] ?? 0) >> (bit & 7)) & 1) << b;
    if (code === clear) {
      reset();
      prev = null;
      continue;
    }
    if (code === clear + 1) break;
    const known = dict[code];
    const entry: number[] = known ?? (prev === null ? [] : [...prev, prev[0] ?? 0]);
    if (prev !== null && dict.length < 4096) dict.push([...prev, entry[0] ?? 0]);
    for (const v of entry) out[at++] = v;
    prev = entry;
    if (dict.length === 1 << size && size < 12) size++;
  }
  return out;
}

export function decodeGif(bytes: Uint8Array, pixels = false): DecodedGif {
  if (String.fromCharCode(...bytes.subarray(0, 6)) !== "GIF89a") throw new Error("not GIF89a");
  const width = u16(bytes, 6);
  const height = u16(bytes, 8);
  const flags = bytes[10] ?? 0;
  const paletteSize = flags & 0x80 ? 2 << (flags & 7) : 0;
  let i = 13 + paletteSize * 3;
  const gif: DecodedGif = {
    width,
    height,
    paletteSize,
    palette: [...bytes.subarray(13, 13 + paletteSize * 3)],
    loops: false,
    frames: [],
    planes: [],
  };
  const canvas = new Uint8Array(width * height);
  let delayCs = 0;
  let transparent: number | null = null;
  const blocks = (): Uint8Array => {
    const parts: number[] = [];
    for (let len = bytes[i++] ?? 0; len > 0; len = bytes[i++] ?? 0) {
      for (const b of bytes.subarray(i, i + len)) parts.push(b);
      i += len;
    }
    return Uint8Array.from(parts);
  };
  for (;;) {
    const tag = bytes[i++];
    if (tag === 0x3b) return gif;
    if (tag === 0x21) {
      const label = bytes[i++];
      const body = blocks();
      if (label === 0xf9) {
        delayCs = u16(body, 1);
        transparent = (body[0] ?? 0) & 1 ? (body[3] ?? 0) : null;
      }
      if (label === 0xff && String.fromCharCode(...body.subarray(0, 11)) === "NETSCAPE2.0")
        gif.loops = true;
      continue;
    }
    if (tag !== 0x2c) throw new Error(`bad block 0x${(tag ?? 0).toString(16)} at ${i - 1}`);
    const f: DecodedFrame = {
      x: u16(bytes, i),
      y: u16(bytes, i + 2),
      w: u16(bytes, i + 4),
      h: u16(bytes, i + 6),
      delayCs,
      transparent,
    };
    i += 9; // rect + packed (no local palette)
    const minCode = bytes[i++] ?? 2;
    const data = blocks();
    gif.frames.push(f);
    if (!pixels) continue;
    const idx = unlzw(data, minCode, f.w * f.h);
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const v = idx[y * f.w + x] ?? 0;
        if (v !== f.transparent) canvas[(f.y + y) * width + f.x + x] = v;
      }
    gif.planes.push(canvas.slice());
  }
}
