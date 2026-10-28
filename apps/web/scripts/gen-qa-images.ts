// Ten deterministic, licence-free QA inputs for docs/LAUNCH.md §(b) row 10 → docs/qa/inputs/.
// Run standalone (node scripts/gen-qa-images.ts) or via qa-screenshots.ts, which imports it.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { PNG } from "pngjs";
import {
  clamp,
  darkScene,
  landscape,
  lineArt,
  logo,
  noisy,
  type Pixel,
  photo,
  portrait,
  terminal,
  tinyIcon,
  transparent,
} from "./qa-scenes.ts";

export interface QaImage {
  readonly file: string;
  readonly label: string;
}

export const INPUT_DIR: string = fileURLToPath(
  new URL("../../../docs/qa/inputs/", import.meta.url),
);

function raster(width: number, height: number, px: Pixel): PNG {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      px(x, y).forEach((v, k) => {
        png.data[i + k] = clamp(v);
      });
    }
  }
  return png;
}

/** Opaque RGB, posterised to 32 levels/channel so smooth gradients stay small. */
const encodeRgb = (png: PNG): Buffer => {
  for (let i = 0; i < png.data.length; i++) png.data[i] = (png.data[i] ?? 0) & 0xf8;
  return PNG.sync.write(png, { colorType: 2, inputHasAlpha: true, deflateLevel: 9 });
};

/** JPEG q=60 via Chromium's encoder (no JPEG encoder is a web dependency). */
async function toJpeg(png: Buffer): Promise<Buffer> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const b64 = await page.evaluate(
      async (src) => {
        const bitmap = await createImageBitmap(await (await fetch(src)).blob());
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
        const bytes = new Uint8Array(
          await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.6 })).arrayBuffer(),
        );
        return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
      },
      `data:image/png;base64,${png.toString("base64")}`,
    );
    return Buffer.from(b64, "base64");
  } finally {
    await browser.close();
  }
}

export const QA_IMAGES: readonly QaImage[] = [
  { file: "01-photo.png", label: "Photo" },
  { file: "02-logo.png", label: "Logo" },
  { file: "03-line-art.png", label: "Line art" },
  { file: "04-dark-scene.png", label: "Dark scene" },
  { file: "05-transparent.png", label: "Transparent PNG" },
  { file: "06-tiny-icon.png", label: "Tiny icon" },
  { file: "07-panorama.png", label: "Panorama" },
  { file: "08-portrait.png", label: "Portrait" },
  { file: "09-terminal.png", label: "High-contrast text screenshot" },
  { file: "10-noisy.jpg", label: "Noisy JPEG" },
];

export async function generateInputs(): Promise<void> {
  mkdirSync(INPUT_DIR, { recursive: true });
  const rgb: readonly [string, number, number, Pixel][] = [
    ["01-photo.png", 800, 600, photo()],
    ["02-logo.png", 512, 512, logo()],
    ["03-line-art.png", 600, 600, lineArt()],
    ["04-dark-scene.png", 800, 500, darkScene()],
    ["06-tiny-icon.png", 32, 32, tinyIcon()],
    ["07-panorama.png", 2400, 400, landscape(2400, 400, 202)],
    ["08-portrait.png", 450, 800, portrait()],
    ["09-terminal.png", 1000, 600, terminal()],
  ];
  for (const [file, w, h, px] of rgb) writeFileSync(INPUT_DIR + file, encodeRgb(raster(w, h, px)));
  writeFileSync(
    `${INPUT_DIR}05-transparent.png`,
    PNG.sync.write(raster(400, 400, transparent()), { deflateLevel: 9 }),
  );
  writeFileSync(
    `${INPUT_DIR}10-noisy.jpg`,
    await toJpeg(PNG.sync.write(raster(800, 600, noisy()))),
  );
}

if (import.meta.main) await generateInputs();
