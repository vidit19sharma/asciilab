// OG image (home spec §14.5): a large [a.] above the wordmark and the tagline, centred on the dark
// page so square crops keep it. The mark is drawn from its outlines (brand-icons.ts).
// Run: pnpm gen:og  (test/brand/favicon.test.ts regenerates into a temp dir and byte-compares)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { strings } from "../src/strings.ts";
import { INK, markPaths } from "./brand-icons.ts";

const geist = readFileSync(
  join(
    import.meta.dirname,
    "../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  ),
).toString("base64");

const MARK_H = 132; // ink height in px: the brackets
const { body, box } = markPaths(["[", "a", ".", "]"]);
const [x0, y0, x1, y1] = box;
const markW = Math.round(((x1 - x0) / (y1 - y0)) * MARK_H);
const mark = `<svg viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" width="${markW}" height="${MARK_H}">${body}</svg>`;

const html = `<!doctype html><html><head><style>
@font-face{font-family:Geist;src:url(data:font/woff2;base64,${geist}) format("woff2");font-weight:100 900}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;background:#0a0a0b;color:${INK};font-family:Geist;-webkit-font-smoothing:antialiased;display:flex;flex-direction:column;align-items:center;justify-content:center}
svg{display:block}
h1{margin-top:44px;font-size:92px;font-weight:600;letter-spacing:-0.03em;line-height:1}
p{margin-top:20px;font-size:34px;font-weight:500;letter-spacing:-0.01em;line-height:1.2;color:#a3a3ab}
</style></head><body>${mark}<h1>${strings.wordmark}</h1><p>${strings.image.h1}</p></body></html>`;

/** Writes og.png (1200×630) into `dir`. */
export async function writeOg(dir: string): Promise<void> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: join(dir, "og.png") });
  } finally {
    await browser.close();
  }
}

if (import.meta.main) {
  await writeOg(join(import.meta.dirname, "../public"));
  console.log("wrote public/og.png (1200×630)");
}
