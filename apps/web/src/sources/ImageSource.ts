import type { Frame } from "@asciilab/engine";
import { strings } from "../strings.ts";
import {
  checkSize,
  type FrameSource,
  nameFromUrl,
  SourceError,
  type SourceInfo,
} from "./FrameSource.ts";

const THUMB_EDGE = 160;

export interface Bitmap {
  readonly width: number;
  readonly height: number;
  close(): void;
}

export interface Ctx2D {
  drawImage(src: Bitmap, dx: number, dy: number, dw: number, dh: number): void;
  getImageData(sx: number, sy: number, sw: number, sh: number): { data: Uint8ClampedArray };
}

export interface Surface {
  getContext(kind: "2d"): Ctx2D | null;
  convertToBlob(): Promise<Blob>;
}

/** DOM seams, replaceable in tests (happy-dom has no bitmap/canvas pipeline). */
export const dom: {
  createImageBitmap: (src: ImageBitmapSource) => Promise<Bitmap>;
  makeCanvas: (width: number, height: number) => Surface;
  loadImage: (url: string) => Promise<HTMLImageElement>;
} = {
  createImageBitmap: (src) => createImageBitmap(src),
  makeCanvas: (width, height) => new OffscreenCanvas(width, height),
  loadImage: (url) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`failed to load ${url}`));
      img.src = url;
    }),
};

function draw(bitmap: Bitmap, width: number, height: number): Surface & { ctx: Ctx2D } {
  const canvas = dom.makeCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("2d canvas context unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  return Object.assign(canvas, { ctx });
}

/** Map a failure after decode: allocation/OOM → too-large (§4.8), anything else → `fallback`. */
function postDecodeError(err: unknown, fallback: () => SourceError): SourceError {
  if (err instanceof SourceError) return err;
  const oom =
    err instanceof Error &&
    (err.name === "RangeError" || /memory|allocat|too large/i.test(err.message));
  return oom ? new SourceError("too-large", strings.errors.tooLarge) : fallback();
}

async function fromBitmap(bitmap: Bitmap, name: string): Promise<ImageSource> {
  try {
    const { width: ow, height: oh } = bitmap;
    const size = checkSize(ow, oh);
    if (size.kind === "too-large") throw new SourceError("too-large", strings.errors.tooLarge);
    const [width, height] = size.kind === "downscale" ? [size.width, size.height] : [ow, oh];
    const { ctx } = draw(bitmap, width, height);
    const frame: Frame = { width, height, data: ctx.getImageData(0, 0, width, height).data };
    const t = Math.min(1, THUMB_EDGE / Math.max(ow, oh));
    const thumb = draw(bitmap, Math.max(1, Math.round(ow * t)), Math.max(1, Math.round(oh * t)));
    const thumbnailUrl = URL.createObjectURL(await thumb.convertToBlob());
    return new ImageSource(
      { name, width, height, originalWidth: ow, originalHeight: oh, thumbnailUrl },
      frame,
    );
  } finally {
    bitmap.close();
  }
}

export class ImageSource implements FrameSource {
  readonly info: SourceInfo;
  readonly #frame: Frame;

  constructor(info: SourceInfo, frame: Frame) {
    this.info = info;
    this.#frame = frame;
  }

  static async fromBlob(blob: Blob, name: string): Promise<ImageSource> {
    let bitmap: Bitmap;
    try {
      bitmap = await dom.createImageBitmap(blob);
    } catch {
      throw new SourceError("decode", strings.errors.decode(name));
    }
    try {
      return await fromBitmap(bitmap, name);
    } catch (err) {
      throw postDecodeError(err, () => new SourceError("decode", strings.errors.decode(name)));
    }
  }

  /** An already-decoded same-origin `<img>`: nothing is requested twice (home hero, spec §5.1). */
  static async fromImage(img: HTMLImageElement, name: string): Promise<ImageSource> {
    return fromBitmap(await dom.createImageBitmap(img), name);
  }

  static async fromUrl(url: string): Promise<ImageSource> {
    try {
      return await ImageSource.fromImage(await dom.loadImage(url), nameFromUrl(url));
    } catch (err) {
      // Load failure, CORS refusal, or a tainted canvas (SecurityError on getImageData).
      throw postDecodeError(err, () => new SourceError("url", strings.errors.url));
    }
  }

  current(): Frame {
    return this.#frame;
  }

  dispose(): void {
    if (this.info.thumbnailUrl !== null) URL.revokeObjectURL(this.info.thumbnailUrl);
  }
}
