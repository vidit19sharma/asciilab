// Deterministic Playwright fixtures (the demo images come from gen-demo.ts). Run: node scripts/gen-fixtures.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

type Rgba = readonly [number, number, number, number];
type Pixel = (x: number, y: number) => Rgba;

const root = fileURLToPath(new URL("..", import.meta.url));

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

function raster(width: number, height: number, px: Pixel): PNG {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = px(x, y);
      const i = (y * width + x) * 4;
      png.data[i] = clamp(r);
      png.data[i + 1] = clamp(g);
      png.data[i + 2] = clamp(b);
      png.data[i + 3] = clamp(a);
    }
  }
  return png;
}

function save(rel: string, bytes: Buffer): void {
  const path = `${root}${rel}`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}

function write(rel: string, width: number, height: number, px: Pixel): void {
  save(rel, PNG.sync.write(raster(width, height, px)));
}

function sample(): void {
  const quad: readonly Rgba[] = [
    [220, 40, 40, 255],
    [40, 180, 60, 255],
    [40, 80, 220, 255],
    [230, 200, 40, 255],
  ];
  write("e2e/fixtures/sample.png", 64, 64, (x, y) => {
    const d = Math.hypot(x - 31.5, y - 31.5);
    if (d < 20) {
      const v = 255 * (1 - d / 20);
      return [v, v, v, 255];
    }
    return quad[(y < 32 ? 0 : 2) + (x < 32 ? 0 : 1)] ?? [0, 0, 0, 255];
  });
}

sample();
write("e2e/fixtures/wide.png", 5000, 100, (x) => {
  const v = (x / 4999) * 255;
  return [v, v, v, 255];
});
write("e2e/fixtures/alpha.png", 64, 64, (x) => [0, 0, 0, (x / 63) * 255]);
{
  const rnd = mulberry32(7);
  const junk = Buffer.alloc(64);
  junk.set([0x89, 0x50, 0x4e, 0x47]);
  for (let i = 4; i < junk.length; i++) junk[i] = Math.floor(rnd() * 256);
  writeFileSync(`${root}e2e/fixtures/corrupt.png`, junk);
}
