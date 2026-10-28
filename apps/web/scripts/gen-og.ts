// Composites a real engine render (the landing showcase scene) into public/og.png.
// Run: pnpm gen:og  (needs the engine built: pnpm -C packages/engine build)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render, toHtml } from "@asciilab/engine";
import { chromium } from "@playwright/test";
import { scene } from "../src/pages/samples.ts";

const font = (pkg: string, file: string): string =>
  readFileSync(
    new URL(`../node_modules/@fontsource-variable/${pkg}/files/${file}`, import.meta.url),
  ).toString("base64");

const art = toHtml(
  render(scene(96, 54), {
    cols: 58,
    cellAspect: 0.5,
    mode: "tone",
    colorMode: "fg",
    brightness: 0.15,
    colorDepth: "truecolor",
    dither: "floyd-steinberg",
  }),
  { colorMode: "fg" },
).replace(/^<pre[^>]*>|<\/pre>$/g, "");

const html = `<!doctype html><html><head><style>
@font-face{font-family:Geist;src:url(data:font/woff2;base64,${font("geist", "geist-latin-wght-normal.woff2")}) format("woff2");font-weight:100 900}
@font-face{font-family:JBM;src:url(data:font/woff2;base64,${font("jetbrains-mono", "jetbrains-mono-latin-wght-normal.woff2")}) format("woff2");font-weight:100 800}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#0a0a0b;color:#ededf0;font-family:Geist;display:grid;grid-template-columns:520px 1fr;align-items:center;gap:40px;padding:0 64px;overflow:hidden}
.mark{font-size:30px;font-weight:600;letter-spacing:-0.02em}
.dot{color:#f0b454}
h1{font-size:56px;font-weight:600;letter-spacing:-0.03em;line-height:1.05;margin-top:40px}
p{font-size:22px;line-height:1.45;color:#a3a3ab;margin-top:24px;max-width:32ch}
.stage{background:#050506;border-radius:20px;box-shadow:inset 0 0 0 1px #232327;height:400px;display:flex;align-items:center;justify-content:center;overflow:hidden}
pre{font-family:JBM;font-size:12.5px;line-height:1.2;white-space:pre}
</style></head><body>
<div><div class="mark">asciilab<span class="dot">.</span></div>
<h1>Image to ASCII art, in your browser</h1>
<p>Runs on your device. Nothing is uploaded.</p></div>
<div class="stage"><pre>${art}</pre></div>
</body></html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: fileURLToPath(new URL("../public/og.png", import.meta.url)) });
  console.log("wrote public/og.png (1200×630)");
} finally {
  await browser.close();
}
