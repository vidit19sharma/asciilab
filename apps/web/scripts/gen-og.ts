// Renders the app's own demo output and composites it into public/og.png (1200×630).
// Run: pnpm gen:og  (builds to dist-og, previews on :4185, cleans up after itself)
import { execFileSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const outDir = "dist-og";
const port = 4185;
const origin = `http://127.0.0.1:${port}`;
const env = { ...process.env, VITE_ANALYTICS: "0" };

execFileSync("pnpm", ["exec", "vite", "build", "--outDir", outDir], {
  cwd: webRoot,
  env,
  stdio: "inherit",
});
const server = spawn(
  "pnpm",
  [
    "exec",
    "vite",
    "preview",
    "--outDir",
    outDir,
    "--host",
    "127.0.0.1",
    "--port",
    `${port}`,
    "--strictPort",
  ],
  { cwd: webRoot, env, stdio: "ignore", detached: true },
);

async function waitForServer(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`preview server did not start on ${origin}`);
}

const browser = await chromium.launch();
try {
  await waitForServer();
  const context = await browser.newContext({
    colorScheme: "dark",
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 1,
  });
  const app = await context.newPage();
  await app.goto(`${origin}/?c=80&m=tone&col=fg&b=0.2&k=1.3`);
  await app.waitForFunction(
    () => Number(document.querySelector("#output")?.getAttribute("data-render-seq") ?? 0) > 0,
  );
  const shot = await app.locator("pre#output").screenshot();

  const card = await context.newPage();
  await card.setViewportSize({ width: 1200, height: 630 });
  await card.setContent(`<!doctype html><html><body style="margin:0;width:1200px;height:630px;background:#0b0b0c;color:#ededed;font-family:ui-monospace,'JetBrains Mono',Menlo,Consolas,monospace;display:flex;align-items:center;overflow:hidden">
  <div style="flex:0 0 470px;padding:0 0 0 64px;box-sizing:border-box">
    <div style="font-size:72px;font-weight:700;letter-spacing:-2px">asciilab<span style="color:#f5b84a">.</span></div>
    <div style="font-size:30px;line-height:1.3;margin-top:24px;color:#bdbdbd">Image to ASCII art,<br>in your browser</div>
    <div style="font-size:20px;margin-top:40px;color:#f5b84a">Runs on your device. Nothing is uploaded.</div>
  </div>
  <div style="flex:1;height:630px;display:flex;align-items:center;justify-content:center;padding-right:40px">
    <img src="data:image/png;base64,${shot.toString("base64")}" style="max-width:100%;max-height:570px;object-fit:contain">
  </div></body></html>`);
  await card.locator("img").evaluate((el: HTMLImageElement) => el.decode());
  await card.screenshot({
    path: fileURLToPath(new URL("../public/og.png", import.meta.url)),
    clip: { x: 0, y: 0, width: 1200, height: 630 },
  });
  console.log("wrote public/og.png (1200×630)");
} finally {
  await browser.close();
  if (server.pid !== undefined) process.kill(-server.pid);
  rmSync(new URL(`../${outDir}`, import.meta.url), { recursive: true, force: true });
}
