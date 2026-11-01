// OG image: Glyph's 48-col idle render in the accent green on dark, the source-form mark and the wordmark.
// Run: pnpm gen:og  (imports gen-mascot.ts, so build the engine first: pnpm -C packages/engine build)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { FRAMES } from "../src/mascot/frames.ts";
import { ACCENT, glyphSvg } from "./gen-mascot.ts";

const font = (pkg: string, file: string): string =>
  readFileSync(
    new URL(`../node_modules/@fontsource-variable/${pkg}/files/${file}`, import.meta.url),
  ).toString("base64");

// Standard-ramp glyphs only (" .:-=+*#%@"): nothing to HTML-escape.
// Frame 1: of the first 3 breathe seeds its right scallop tapers without stray-dot debris at 600 px.
const art = FRAMES[48].idle!.frames[1]!;
const mark = `data:image/svg+xml;base64,${Buffer.from(glyphSvg()).toString("base64")}`;

const html = `<!doctype html><html><head><style>
@font-face{font-family:Geist;src:url(data:font/woff2;base64,${font("geist", "geist-latin-wght-normal.woff2")}) format("woff2");font-weight:100 900}
@font-face{font-family:JBM;src:url(data:font/woff2;base64,${font("jetbrains-mono", "jetbrains-mono-latin-wght-normal.woff2")}) format("woff2");font-weight:100 800}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#0a0a0b;color:#ededf0;font-family:Geist;display:grid;grid-template-columns:520px 1fr;align-items:center;gap:40px;padding:0 64px;overflow:hidden}
.mark{display:flex;align-items:center;gap:14px;font-size:30px;font-weight:600;letter-spacing:-0.02em}
.dot{color:${ACCENT}}
h1{font-size:56px;font-weight:600;letter-spacing:-0.03em;line-height:1.05;margin-top:40px}
p{font-size:22px;line-height:1.45;color:#a3a3ab;margin-top:24px;max-width:32ch}
.stage{background:#050506;border-radius:20px;box-shadow:inset 0 0 0 1px #232327;height:400px;display:flex;align-items:center;justify-content:center;overflow:hidden}
pre{font-family:JBM;font-size:10px;line-height:1.15;white-space:pre;color:${ACCENT};font-variant-ligatures:none}
</style></head><body>
<div><div class="mark"><img src="${mark}" width="44" height="44" alt=""><span>asciilab<span class="dot">.</span></span></div>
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
