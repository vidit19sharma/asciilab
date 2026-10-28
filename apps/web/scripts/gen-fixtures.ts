// Deterministic demo image + Playwright fixtures. Run: node scripts/gen-fixtures.ts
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
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (e0: number, e1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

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

/** Ridge line: y of a mountain silhouette at column x (sum of seeded sines). */
function ridge(seed: number, base: number, amp: number): (x: number) => number {
  const rnd = mulberry32(seed);
  const waves = Array.from({ length: 5 }, (_, k) => ({
    f: (k + 1) * (0.004 + rnd() * 0.006),
    p: rnd() * Math.PI * 2,
    a: amp / (k + 1.3),
  }));
  return (x) => base - waves.reduce((s, w) => s + w.a * (1 + Math.sin(x * w.f + w.p)) * 0.5, 0);
}

function demo(): void {
  const W = 800;
  const H = 533;
  const horizon = 340;
  const ground = 455;
  const sun = { x: 560, y: 180, r: 58 };
  const layers = [
    { y: ridge(11, horizon, 90), shade: [178, 172, 188] },
    { y: ridge(23, horizon + 45, 70), shade: [122, 118, 130] },
    { y: ridge(37, horizon + 95, 50), shade: [74, 72, 78] },
  ] as const;
  const png = raster(W, H, (x, y) => {
    if (y >= ground) {
      // Foreground: rolling swell over a vertical darkening ramp.
      const t = (y - ground) / (H - ground);
      const swell = Math.sin(x * 0.021 + Math.sin(y * 0.09) * 2) * 10;
      const v = mix(150, 60, t) + swell;
      return [v * 0.95, v, v * 0.85, 255];
    }
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      if (layer !== undefined && y >= layer.y(x)) {
        const depth = (y - layer.y(x)) / 140;
        const k = 1 - Math.min(0.35, depth * 0.35);
        const [r, g, b] = layer.shade;
        return [r * k, g * k, b * k, 255];
      }
    }
    // Sky: deep slate at the top → warm haze at the horizon, plus the sun's glow.
    const t = Math.min(1, y / horizon);
    let r = mix(34, 240, t ** 1.3);
    let g = mix(48, 206, t ** 1.2);
    let b = mix(92, 166, t);
    const d = Math.hypot(x - sun.x, y - sun.y);
    const disc = 1 - smooth(sun.r - 10, sun.r + 2, d);
    const glow = Math.exp(-(((d - sun.r) / 120) ** 2)) * 0.45 * (d > sun.r ? 1 : 0);
    r = mix(r, 255, Math.max(disc, glow));
    g = mix(g, 244, Math.max(disc, glow * 0.85));
    b = mix(b, 214, Math.max(disc, glow * 0.6));
    return [r, g, b, 255];
  });
  // Posterize to 64 levels/channel, then opaque RGB at max deflate: this file is fetched on every
  // first visit (LCP path), and smooth 8-bit gradients defeat PNG compression (~295 KB → ~73 KB).
  for (let i = 0; i < png.data.length; i++) png.data[i] = (png.data[i] ?? 0) & 0xfc;
  save(
    "public/demo.png",
    PNG.sync.write(png, { colorType: 2, inputHasAlpha: true, deflateLevel: 9 }),
  );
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

demo();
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
