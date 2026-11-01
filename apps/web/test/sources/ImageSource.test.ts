import { afterEach, expect, test } from "vitest";
import { SourceError } from "../../src/sources/FrameSource.ts";
import {
  type Bitmap,
  type Ctx2D,
  dom,
  ImageSource,
  type Surface,
} from "../../src/sources/ImageSource.ts";

const real = { ...dom };
afterEach(() => Object.assign(dom, real));

function fakeBitmap(width: number, height: number): Bitmap {
  return { width, height, close: () => {} };
}

const draws: number[][] = [];
function fakeCanvas(width: number, height: number): Surface {
  const ctx: Ctx2D = {
    drawImage: (_src, dx, dy, dw, dh) => draws.push([dx, dy, dw, dh]),
    getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  };
  return {
    getContext: () => ctx,
    convertToBlob: async () => new Blob([`${width}x${height}`]),
  };
}

async function load(width: number, height: number): Promise<ImageSource> {
  dom.createImageBitmap = async () => fakeBitmap(width, height);
  dom.makeCanvas = fakeCanvas;
  return ImageSource.fromBlob(new Blob(["x"]), "big.png");
}

test("fromBlob: decode failure is a decode SourceError with the spec copy", async () => {
  dom.createImageBitmap = () => Promise.reject(new Error("bad"));
  const err = await ImageSource.fromBlob(new Blob(["x"]), "cat.heic").catch((e: unknown) => e);
  expect(err).toBeInstanceOf(SourceError);
  expect((err as SourceError).kind).toBe("decode");
  expect((err as SourceError).message).toBe(
    "Couldn't decode cat.heic. Supported: PNG, JPEG, WebP, GIF, BMP, AVIF.",
  );
});

test("fromBlob: oversized long edge is downscaled to 4096", async () => {
  draws.length = 0;
  const src = await load(8000, 6000);
  const frame = src.current();
  expect([frame.width, frame.height, frame.data.length]).toEqual([4096, 3072, 4096 * 3072 * 4]);
  expect(src.info).toMatchObject({ originalWidth: 8000, originalHeight: 6000, width: 4096 });
  expect(draws[0]).toEqual([0, 0, 4096, 3072]);
  expect(draws[1]).toEqual([0, 0, 160, 120]);
  src.dispose();
});

test("fromBlob: over 64 MP refuses with too-large", async () => {
  const err = await load(10000, 7000).catch((e: unknown) => e);
  expect((err as SourceError).kind).toBe("too-large");
  expect((err as SourceError).message).toBe(
    "This image is too large to process in the browser (max 64 megapixels).",
  );
});

test("fromUrl: load failure is a url SourceError with the spec copy", async () => {
  dom.loadImage = () => Promise.reject(new Error("cors"));
  const err = await ImageSource.fromUrl("https://x.y/a.png").catch((e: unknown) => e);
  expect((err as SourceError).kind).toBe("url");
  expect((err as SourceError).message).toBe(
    "That site doesn't allow direct loading. Download the image and drop it here instead.",
  );
});

test("fromUrl: names the source from the URL", async () => {
  dom.loadImage = async () => new Image();
  dom.createImageBitmap = async () => fakeBitmap(10, 10);
  dom.makeCanvas = fakeCanvas;
  const src = await ImageSource.fromUrl("https://x.y/a/pic.webp?v=2");
  expect(src.info.name).toBe("pic.webp");
});

test("fromBlob: allocation failure after decode is a too-large SourceError", async () => {
  dom.createImageBitmap = async () => fakeBitmap(100, 100);
  dom.makeCanvas = (w, h) => ({
    ...fakeCanvas(w, h),
    getContext: () => ({
      drawImage: () => {},
      getImageData: () => {
        throw new RangeError("Array buffer allocation failed");
      },
    }),
  });
  const err = await ImageSource.fromBlob(new Blob(["x"]), "big.png").catch((e: unknown) => e);
  expect(err).toBeInstanceOf(SourceError);
  expect((err as SourceError).kind).toBe("too-large");
  expect((err as SourceError).message).toBe(
    "This image is too large to process in the browser (max 64 megapixels).",
  );
});

test("fromBlob: other post-decode failure is a decode SourceError", async () => {
  dom.createImageBitmap = async () => fakeBitmap(100, 100);
  dom.makeCanvas = (w, h) => ({ ...fakeCanvas(w, h), getContext: () => null });
  const err = await ImageSource.fromBlob(new Blob(["x"]), "cat.png").catch((e: unknown) => e);
  expect(err).toBeInstanceOf(SourceError);
  expect((err as SourceError).kind).toBe("decode");
});

test("fromUrl: allocation failure after load is a too-large SourceError", async () => {
  dom.loadImage = async () => new Image();
  dom.createImageBitmap = async () => fakeBitmap(100, 100);
  dom.makeCanvas = (w, h) => ({
    ...fakeCanvas(w, h),
    convertToBlob: () => Promise.reject(new Error("Out of memory")),
  });
  const err = await ImageSource.fromUrl("https://x.y/a.png").catch((e: unknown) => e);
  expect((err as SourceError).kind).toBe("too-large");
});

test("fromImage: draws the already-loaded element, no second load", async () => {
  const img = document.createElement("img");
  dom.loadImage = () => Promise.reject(new Error("must not load"));
  dom.createImageBitmap = async (input) => {
    expect(input).toBe(img);
    return fakeBitmap(4, 2);
  };
  dom.makeCanvas = fakeCanvas;
  const src = await ImageSource.fromImage(img, "demo");
  expect(src.info.name).toBe("demo");
  expect(src.current().width).toBe(4);
  expect(src.current().height).toBe(2);
  expect(src.current().data).toHaveLength(4 * 2 * 4);
});
