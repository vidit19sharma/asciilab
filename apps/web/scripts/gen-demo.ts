// Mascot demo images → public/demo/{1,2,3,4}.png: 640×640, alpha kept, dithered palette.
// Run: pnpm gen:demo [source dir]  (default ~/Documents/Mascot; the 1254² masters are not in git)
// sharp is borrowed from packages/cli's devDependencies, so apps/web gains no dependency.
import { mkdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The slice of sharp used here (its types do not resolve from apps/web either). */
interface Pipeline {
  resize(width: number, height: number, options: { kernel: "lanczos3" }): Pipeline;
  png(options: Record<string, number | boolean>): Pipeline;
  toFile(path: string): Promise<unknown>;
}
const requireCli = createRequire(new URL("../../../packages/cli/package.json", import.meta.url));
const sharp = requireCli("sharp") as (input: string) => Pipeline;

/** Pick order is the file number: 1 grin, 2 thinking, 3 laughing, 4 peace sign. */
const POSES = [
  "04-three-quarter-grin.png",
  "07-thinking.png",
  "06-laughing.png",
  "10-peace-sign.png",
] as const;
const SIZE = 640;

const src = process.argv[2] ?? join(homedir(), "Documents/Mascot");
const out = fileURLToPath(new URL("../public/demo/", import.meta.url));
mkdirSync(out, { recursive: true });

for (const [i, pose] of POSES.entries()) {
  const file = join(out, `${i + 1}.png`);
  await sharp(join(src, pose))
    .resize(SIZE, SIZE, { kernel: "lanczos3" })
    // libvips ignores `colours` above 16 (it only picks the bit depth); libimagequant's quality
    // bound is what caps the palette: 75 lands at ~80 colours and ≤ ~80 KB per pose.
    .png({ palette: true, quality: 75, dither: 1, effort: 10, compressionLevel: 9 })
    .toFile(file);
  console.log(`wrote public/demo/${i + 1}.png (${pose}, ${statSync(file).size} B)`);
}
