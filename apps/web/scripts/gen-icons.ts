// Brand icons (home spec §14.5) via headless Chromium: favicon.svg is `[.]` (it is drawn at 16 px);
// favicon-32.png and apple-touch-icon.png carry the full `[a.]`.
// Run: pnpm gen:icons  (test/brand/favicon.test.ts regenerates into a temp dir and byte-compares)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { faviconSvg, iconSvg, TILE } from "./brand-icons.ts";

const targets: readonly { readonly file: string; readonly size: number; readonly bg: string }[] = [
  { file: "favicon-32.png", size: 32, bg: "transparent" },
  // iOS ignores transparency and rounds the corners itself: an opaque square of the tile colour.
  { file: "apple-touch-icon.png", size: 180, bg: TILE },
];

/** Writes favicon.svg, favicon-32.png and apple-touch-icon.png into `dir`. */
export async function writeIcons(dir: string): Promise<void> {
  writeFileSync(join(dir, "favicon.svg"), `${faviconSvg()}\n`);
  const img = `data:image/svg+xml;base64,${Buffer.from(iconSvg()).toString("base64")}`;
  const browser = await chromium.launch();
  try {
    for (const t of targets) {
      const page = await browser.newPage({
        viewport: { width: t.size, height: t.size },
        deviceScaleFactor: 1,
      });
      await page.setContent(
        `<html><body style="margin:0;background:${t.bg}"><img src="${img}" width="${t.size}" height="${t.size}" style="display:block"></body></html>`,
      );
      await page.locator("img").evaluate((el: HTMLImageElement) => el.decode());
      await page.screenshot({
        path: join(dir, t.file),
        omitBackground: t.bg === "transparent",
        clip: { x: 0, y: 0, width: t.size, height: t.size },
      });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

if (import.meta.main) {
  await writeIcons(join(import.meta.dirname, "../public"));
  console.log("wrote public/favicon.svg, favicon-32.png (32×32), apple-touch-icon.png (180×180)");
}
