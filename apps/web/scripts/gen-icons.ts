// Brand icons (home spec §14.5) via headless Chromium: favicon.svg is `[.]` (it is drawn at 16 px);
// favicon-32.png and apple-touch-icon.png carry the full `[a.]`.
// Run: pnpm gen:icons
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { faviconSvg, iconSvg, TILE } from "./brand-icons.ts";

const pub = (name: string): string => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
writeFileSync(pub("favicon.svg"), `${faviconSvg()}\n`);
console.log("wrote public/favicon.svg");

const targets: readonly { readonly file: string; readonly size: number; readonly bg: string }[] = [
  { file: "favicon-32.png", size: 32, bg: "transparent" },
  // iOS ignores transparency and rounds the corners itself: an opaque square of the tile colour.
  { file: "apple-touch-icon.png", size: 180, bg: TILE },
];

const svg = iconSvg();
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
