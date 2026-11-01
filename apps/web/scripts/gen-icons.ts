// Glyph source form → favicon.svg + favicon-32.png + apple-touch-icon.png via headless Chromium.
// Run: pnpm gen:icons  (imports gen-mascot.ts, so build the engine first: pnpm -C packages/engine build)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { glyphSvg } from "./gen-mascot.ts";

const pub = (name: string): string => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
const svg = glyphSvg();
writeFileSync(pub("favicon.svg"), `${svg}\n`);
console.log("wrote public/favicon.svg");

const targets: readonly { readonly file: string; readonly size: number; readonly bg: string }[] = [
  { file: "favicon-32.png", size: 32, bg: "transparent" },
  // iOS ignores transparency and fills it black-ish anyway; make it explicit and square.
  { file: "apple-touch-icon.png", size: 180, bg: "#0b0b0c" },
];

const browser = await chromium.launch();
try {
  for (const t of targets) {
    const page = await browser.newPage({
      viewport: { width: t.size, height: t.size },
      deviceScaleFactor: 1,
    });
    const img = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    await page.setContent(
      `<html><body style="margin:0;background:${t.bg}"><img src="${img}" width="${t.size}" height="${t.size}" style="display:block"></body></html>`,
    );
    await page.locator("img").evaluate((el: HTMLImageElement) => el.decode());
    await page.screenshot({
      path: pub(t.file),
      omitBackground: t.bg === "transparent",
      clip: { x: 0, y: 0, width: t.size, height: t.size },
    });
    await page.close();
    console.log(`wrote public/${t.file} (${t.size}×${t.size})`);
  }
} finally {
  await browser.close();
}
