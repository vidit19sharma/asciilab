import { type BrowserContext, expect, type Page, type Request, test } from "@playwright/test";
import { downloadFormat } from "./helpers.export.ts";
import { output, renderSeq, uploadFixture, waitForRender } from "./helpers.render.ts";
import { asPro, gotoAndSettle } from "./helpers.ts";

// Spec §4.6: after the initial load, no interaction may cause a network request other than a
// same-origin GET of a hashed build asset (lazy route chunks, fonts). blob:/data: never leave
// the device. The Image URL input is excluded: it fetches a third-party URL by design.
const ASSET_TYPES = ["script", "stylesheet", "font"];

function allowed(r: Request, baseURL: string): boolean {
  const u = new URL(r.url());
  if (r.method() !== "GET" || u.origin !== new URL(baseURL).origin) return false;
  // Named exception: "Load demo image" fetches the app's own static demo pose.
  if (/^\/demo\/[1-4]\.png$/.test(u.pathname)) return true;
  return u.pathname.startsWith("/assets/") && ASSET_TYPES.includes(r.resourceType());
}

/** Records every http(s) request in the context (incl. worker-initiated) from now on. */
function record(context: BrowserContext): Request[] {
  const requests: Request[] = [];
  context.on("request", (r) => {
    if (/^https?:/.test(r.url())) requests.push(r);
  });
  return requests;
}

const summarize = (rs: readonly Request[]): string[] =>
  rs.map((r) => `${r.method()} ${new URL(r.url()).pathname} ${r.resourceType()}`);

async function choose(page: Page, select: string, option: string): Promise<void> {
  await page.getByRole("combobox", { name: select }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function nudge(page: Page, slider: string): Promise<void> {
  const thumb = page.getByRole("slider", { name: slider, exact: true });
  await thumb.focus();
  await thumb.press("ArrowRight");
}

const radio = (page: Page, group: string, name: string) =>
  page.getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: true });

async function exerciseControls(page: Page): Promise<void> {
  for (const mode of ["Edge", "Braille", "Blocks", "Glyph", "Tone"]) {
    await radio(page, "Mode", mode).click();
    if (mode === "Edge") for (const s of ["Edge threshold", "Edge blend"]) await nudge(page, s);
    if (mode === "Blocks") {
      for (const set of ["Quadrant", "Sextant", "Half"])
        await radio(page, "Block set", set).click();
      await radio(page, "Color", "FG+BG").click();
    }
    if (mode === "Glyph") await nudge(page, "Work factor");
  }
  for (const d of ["Bayer 2×2", "Bayer 4×4", "Bayer 8×8", "Noise", "Atkinson", "Floyd–Steinberg"]) {
    await choose(page, "Dither", d);
  }
  await nudge(page, "Strength");
  await choose(page, "Dither", "None");
  await radio(page, "Color", "FG").click();
  for (const depth of ["16 colors", "256 colors", "Truecolor"]) await choose(page, "Depth", depth);
  for (const bg of ["Light", "Transparent", "Dark"]) await radio(page, "Background", bg).click();
  for (const s of ["Columns", "Brightness", "Contrast", "Gamma"]) await nudge(page, s);
  await page.getByLabel("Auto aspect", { exact: true }).uncheck();
  await nudge(page, "Cell aspect");
  await page.getByLabel("Invert", { exact: true }).check();
  await page.getByLabel("Calibrate to font", { exact: true }).check();
  for (const r of ["Long (70)", "Blocks", "Minimal", "Binary", "Custom"])
    await choose(page, "Ramp", r);
  await page.getByLabel("Custom ramp").fill(" .:-=+*#%@");
  for (const f of ["System monospace", "Courier", "JetBrains Mono"])
    await choose(page, "Preview font", f);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Fit to stage" }).click();
  const plain = page.getByRole("button", { name: "Show as plain text" });
  await plain.click();
  await plain.click();
}

async function exerciseExtras(page: Page, clipboard: boolean): Promise<void> {
  await choose(page, "Ramp", "Standard");
  await radio(page, "Color", "None").click();
  await page.getByRole("button", { name: "Reset Tone" }).click();
  await page.getByRole("button", { name: "Reset all" }).click();
  await page.getByRole("button", { name: /^Theme:/ }).click();
  await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("body").press("?");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  let seq = await renderSeq(page);
  await page.getByRole("button", { name: "Load demo image" }).click();
  seq = await waitForRender(page, seq);
  if (clipboard) {
    // Put a PNG on the clipboard without touching the network, then paste it via the shortcut.
    await page.evaluate(async () => {
      const c = document.createElement("canvas");
      c.width = c.height = 16;
      const g = c.getContext("2d");
      if (g !== null) g.fillRect(0, 0, 8, 8);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
      if (blob !== null)
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    });
    await page.locator("body").press("ControlOrMeta+v");
    await waitForRender(page, seq);
  }
}

async function exerciseText(page: Page, clipboard: boolean): Promise<void> {
  await page.getByRole("textbox", { name: "Text" }).fill("privacy");
  await choose(page, "Font", "slant");
  for (const l of ["Full", "Fitted", "Smushed"]) await radio(page, "Layout", l).click();
  await nudge(page, "Width");
  for (const a of ["Center", "Right", "Left"]) await radio(page, "Align", a).click();
  if (clipboard) {
    await page
      .getByRole("toolbar", { name: "Export" })
      .getByRole("button", { name: "Copy text" })
      .click();
  }
  await downloadFormat(page, "txt");
}

async function exerciseExports(page: Page, clipboard: boolean): Promise<void> {
  const bar = page.getByRole("toolbar", { name: "Export" });
  if (clipboard) {
    for (const name of ["Copy text", "Copy ANSI", "Copy HTML", "Copy link"]) {
      await bar.getByRole("button", { name }).click();
    }
  }
  for (const ext of ["txt", "ansi", "html", "svg"]) await downloadFormat(page, ext);
  for (const scale of ["1×", "2×", "4×"]) {
    await page.getByRole("button", { name: "Download" }).click();
    await page.getByRole("menu").getByRole("menuitemradio", { name: scale }).click();
    await page.keyboard.press("Escape");
    await downloadFormat(page, "png");
  }
  await page.getByRole("button", { name: "Download" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Transparent background" }).click();
  await page.keyboard.press("Escape");
  await downloadFormat(page, "png");
}

test.beforeEach(async ({ page }) => {
  await asPro(page); // exerciseControls drives every Pro control
});

test("no network requests leave the device after load", async ({
  page,
  context,
  browserName,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const clipboard = browserName !== "webkit"; // Playwright WebKit cannot grant clipboard access
  if (clipboard) await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
  await expect(page.locator('script[src*="cloudflareinsights"]')).toHaveCount(0);

  const requests = record(context);

  const seq = await renderSeq(page);
  await uploadFixture(page, "sample.png");
  await waitForRender(page, seq);
  await exerciseControls(page);
  await expect(output(page)).not.toBeEmpty();
  await exerciseExports(page, clipboard);
  await exerciseExtras(page, clipboard);
  await page.getByRole("tab", { name: "Text" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/text");
  await exerciseText(page, clipboard);
  await page.getByRole("tab", { name: "Image" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/convert");
  await page.waitForLoadState("networkidle");

  const leaked = summarize(requests.filter((r) => !allowed(r, baseURL ?? "")));
  console.log(`PRIVACY requests=${JSON.stringify(summarize(requests))}`);
  expect(leaked).toEqual([]);
});

test("recorder flags a same-origin POST", async ({ page, context, baseURL }) => {
  await gotoAndSettle(page, "/convert");
  const requests = record(context);
  await page.evaluate(() => fetch("/collect.js", { method: "POST", body: "x" }).catch(() => {}));
  await page.waitForLoadState("networkidle");
  expect(summarize(requests.filter((r) => !allowed(r, baseURL ?? "")))).toEqual([
    "POST /collect.js fetch",
  ]);
});
