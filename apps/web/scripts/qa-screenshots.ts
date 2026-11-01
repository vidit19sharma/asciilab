// Launch QA evidence (docs/LAUNCH.md §(b) rows 5 + 10): renders every docs/qa/inputs image in all
// five modes, writes one contact sheet per image to docs/qa/, checks .txt/.png exports against the
// preview, writes docs/qa/README.md and docs/assets/screenshot.png.
// Run: pnpm -C apps/web qa:screenshots   [--base-url http://127.0.0.1:4197 to reuse a server]
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type BrowserContext, chromium, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { FONT_STACKS, LINE_HEIGHT } from "../src/lib/measureFont.ts";
import { generateInputs, INPUT_DIR, QA_IMAGES, type QaImage } from "./gen-qa-images.ts";

const MODES = ["tone", "edge", "braille", "blocks", "glyph"] as const;
type Mode = (typeof MODES)[number];
interface Shot {
  readonly mode: Mode;
  readonly png: Buffer;
  readonly cols: number;
  readonly rows: number;
  readonly ms: number;
}

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const docs = fileURLToPath(new URL("../../../docs/", import.meta.url));
const outDir = "dist-qa";
const port = 4197;
const argIdx = process.argv.indexOf("--base-url");
const external = argIdx === -1 ? undefined : process.argv[argIdx + 1];
const origin = external ?? `http://127.0.0.1:${port}`;
const env = { ...process.env, VITE_ANALYTICS: "0" };

/** Re-encode a Chromium screenshot at max deflate: 3-bit rounded gray or 4-bit RGB (no quantiser dependency). */
function encode(bytes: Buffer, gray: boolean): Buffer {
  const src = PNG.sync.read(bytes);
  const d = src.data;
  for (let i = 0; i < d.length; i += 4) {
    if (gray) {
      const l = 0.2126 * (d[i] ?? 0) + 0.7152 * (d[i + 1] ?? 0) + 0.0722 * (d[i + 2] ?? 0);
      d.fill(Math.min(255, Math.round(l) + 16) & 0xe0, i, i + 3);
    } else for (let k = i; k < i + 3; k++) d[k] = (d[k] ?? 0) & 0xf0;
  }
  return PNG.sync.write(src, { colorType: gray ? 0 : 2, inputHasAlpha: true, deflateLevel: 9 });
}

const renderSeq = (page: Page): Promise<number> =>
  page.locator("#output").evaluate((el) => Number(el.getAttribute("data-render-seq") ?? 0));

async function waitAfter(page: Page, after: number): Promise<void> {
  await page.waitForFunction(
    (n) => Number(document.querySelector("#output")?.getAttribute("data-render-seq") ?? 0) > n,
    after,
    { timeout: 20_000 },
  );
  await page.waitForFunction(() => {
    const s = document.querySelector("[data-testid=status]")?.textContent ?? "";
    return s.includes(" cells") && !s.includes("…");
  });
}

async function renderImage(page: Page, img: QaImage, mode: Mode): Promise<Omit<Shot, "png">> {
  await page.goto(`${origin}/?m=${mode}`);
  await waitAfter(page, 0); // demo autoload
  const seq = await renderSeq(page);
  await page.locator("#file-input").setInputFiles(INPUT_DIR + img.file);
  await waitAfter(page, seq);
  await page.getByText(img.file).first().waitFor();
  const status = (await page.getByTestId("status").textContent()) ?? "";
  const m = /(\d+) × (\d+) cells .* (\d+) ms/.exec(status);
  if (m === null) throw new Error(`unparseable status for ${img.file}/${mode}: ${status}`);
  return { mode, cols: Number(m[1]), rows: Number(m[2]), ms: Number(m[3]) };
}

async function download(page: Page, ext: "txt" | "png"): Promise<Buffer> {
  await page.getByRole("button", { name: "Download" }).click();
  const menu = page.getByRole("menu");
  if (ext === "png") await menu.getByRole("menuitemradio", { name: "1×" }).click();
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    menu.getByRole("menuitem", { name: `.${ext}`, exact: true }).click(),
  ]);
  return readFileSync(await dl.path());
}

/** .txt export === preview textContent, and the 1× PNG is ceil(cols·cellW) × ceil(rows·cellH). */
async function checkExports(page: Page, shot: Omit<Shot, "png">): Promise<string> {
  const preview = (await page.locator("#output").textContent()) ?? "";
  const txt = (await download(page, "txt")).toString("utf8");
  const png = PNG.sync.read(await download(page, "png"));
  const [w, h] = await page.evaluate(
    ({ family, lh, cols, rows }) => {
      const pre = document.getElementById("output");
      const px = Number.parseFloat(pre === null ? "12" : getComputedStyle(pre).fontSize);
      const ctx = new OffscreenCanvas(1, 1).getContext("2d");
      if (ctx === null) throw new Error("2D canvas unavailable");
      ctx.font = `${px}px ${family}`;
      const cellW = ctx.measureText("M".repeat(100)).width / 100;
      return [Math.ceil(cols * cellW - 1e-6), Math.ceil(rows * px * lh - 1e-6)];
    },
    { family: FONT_STACKS.jetbrains, lh: LINE_HEIGHT, cols: shot.cols, rows: shot.rows },
  );
  const problems: string[] = [];
  if (txt !== preview) {
    const at = [...txt].findIndex((c, i) => c !== preview[i]);
    problems.push(`txt≠preview at char ${at} (txt ${txt.length}, preview ${preview.length})`);
  }
  if (txt.split("\n").length !== shot.rows) problems.push(`txt rows ${txt.split("\n").length}`);
  if (png.width !== w || png.height !== h)
    problems.push(`png ${png.width}×${png.height}, expected ${w}×${h}`);
  return problems.length === 0 ? "PASS" : `FAIL: ${problems.join("; ")}`;
}

async function contactSheet(
  ctx: BrowserContext,
  img: QaImage,
  shots: readonly Shot[],
): Promise<Buffer> {
  const uri = (b: Buffer, type: string): string => `data:${type};base64,${b.toString("base64")}`;
  const src = readFileSync(INPUT_DIR + img.file);
  const type = img.file.endsWith(".jpg") ? "image/jpeg" : "image/png";
  const panel = (caption: string, body: string): string =>
    `<figure><figcaption>${caption}</figcaption>${body}</figure>`;
  const panels = [
    panel(`source · ${img.file}`, `<div class="src"><img src="${uri(src, type)}"></div>`),
    ...shots.map((s) => {
      const w = PNG.sync.read(s.png).width;
      return panel(
        `${s.mode} · ${s.cols}×${s.rows}`,
        `<img src="${uri(s.png, "image/png")}" style="width:${w}px">`,
      );
    }),
  ];
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><style>
    body{margin:0;background:#0b0b0c;color:#ededed;font:14px ui-monospace,Menlo,monospace}
    main{display:inline-grid;grid-template-columns:repeat(3,auto);gap:16px;padding:16px;align-items:start}
    h1{grid-column:1/-1;margin:0;font-size:18px} figure{margin:0} figcaption{margin-bottom:6px;color:#bdbdbd}
    .src{width:300px;height:300px;display:flex;align-items:center;justify-content:center;
      background:repeating-conic-gradient(#333 0 25%,#222 0 50%) 0 0/16px 16px}
    .src img{max-width:300px;max-height:300px;image-rendering:pixelated}
  </style><main><h1>${img.label}</h1>${panels.join("")}</main>`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  const sheet = await page.locator("main").screenshot();
  await page.close();
  return encode(sheet, true);
}

function startServer(): (() => void) | undefined {
  if (external !== undefined) return undefined;
  execFileSync("pnpm", ["exec", "vite", "build", "--outDir", outDir], {
    cwd: webRoot,
    env,
    stdio: "inherit",
  });
  const args = [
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
  ];
  const server = spawn("pnpm", args, { cwd: webRoot, env, stdio: "ignore", detached: true });
  return () => {
    if (server.pid !== undefined) process.kill(-server.pid);
    rmSync(`${webRoot}${outDir}`, { recursive: true, force: true });
  };
}

async function waitForServer(): Promise<void> {
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(origin)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`preview server did not start on ${origin}`);
}

await generateInputs();
const stop = startServer();
const browser = await chromium.launch();
try {
  await waitForServer();
  const ctx = await browser.newContext({
    colorScheme: "dark",
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  const rows: string[] = [];
  for (const img of QA_IMAGES) {
    const shots: Shot[] = [];
    let exports = "";
    for (const mode of MODES) {
      const info = await renderImage(page, img, mode);
      const pane = page.locator("#output").locator("..");
      shots.push({ ...info, png: await pane.screenshot() });
      if (mode === "tone") exports = await checkExports(page, info);
    }
    const sheet = `${img.file.replace(/\.\w+$/, "")}.png`;
    writeFileSync(`${docs}qa/${sheet}`, await contactSheet(ctx, img, shots));
    const cells = shots.map((s) => `${s.cols}×${s.rows} / ${s.ms} ms`);
    rows.push(`| [${img.label}](${sheet}) | ${cells.join(" | ")} | ${exports} |`);
  }
  await page.goto(`${origin}/?demo=1`); // a fixed mascot pose, not the per-session random one
  await waitAfter(page, 0);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForLoadState("networkidle");
  mkdirSync(`${docs}assets`, { recursive: true });
  writeFileSync(`${docs}assets/screenshot.png`, encode(await page.screenshot(), false));

  const table = [
    `| Image | ${MODES.join(" | ")} | Exports match |`,
    `|---|${MODES.map(() => ":-:").join("|")}|:-:|`,
    ...rows,
  ].join("\n");
  writeFileSync(
    `${docs}qa/README.md`,
    `# QA contact sheets\n\nRegenerate with \`pnpm -C apps/web qa:screenshots\` (Chromium, 1280×800, dark). Cells: \`cols×rows / render ms\`; exports = \`.txt\` equals the preview and the 1× \`.png\` is \`ceil(cols·cellW)×ceil(rows·cellH)\`.\n\n${table}\n`,
  );
  console.log(table);
} finally {
  await browser.close();
  stop?.();
}
