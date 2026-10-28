import { expect, type Page, test } from "@playwright/test";
import { downloadFormat } from "./helpers.export.ts";
import { output, renderSeq, uploadFixture, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

// Spec §4.6: after the initial load, no interaction may cause a network request other than a
// same-origin static asset (lazy route chunks). blob:/data: URLs never leave the device.
const STATIC_ASSET = /\.(js|css|woff2)$/;

function allowed(url: string, baseURL: string): boolean {
  const u = new URL(url);
  return u.origin === new URL(baseURL).origin && STATIC_ASSET.test(u.pathname);
}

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
  await page.getByRole("checkbox", { name: "Auto aspect" }).uncheck();
  await nudge(page, "Cell aspect");
  await page.getByRole("checkbox", { name: "Invert" }).check();
  await page.getByRole("checkbox", { name: "Calibrate to font" }).check();
  for (const r of ["Long (70)", "Blocks", "Minimal", "Binary", "Custom"])
    await choose(page, "Ramp", r);
  await page.getByLabel("Custom ramp").fill(" .:-=+*#%@");
  for (const f of ["System monospace", "Courier", "JetBrains Mono"])
    await choose(page, "Preview font", f);
  await page.getByLabel("Preview font size").fill("16");
  const plain = page.getByRole("button", { name: "Show as plain text" });
  await plain.click();
  await plain.click();
}

async function exerciseExports(page: Page, clipboard: boolean): Promise<void> {
  const bar = page.getByRole("toolbar", { name: "Export" });
  if (clipboard) {
    for (const name of ["Copy text", "Copy ANSI", "Copy HTML", "Share link"]) {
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

test("no network requests leave the device after load", async ({
  page,
  context,
  browserName,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const clipboard = browserName !== "webkit"; // Playwright WebKit cannot grant clipboard access
  if (clipboard) await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await gotoAndSettle(page, "/");
  await waitForRender(page);
  await expect(page.locator('script[src*="cloudflareinsights"]')).toHaveCount(0);

  const requests: string[] = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });

  const seq = await renderSeq(page);
  await uploadFixture(page, "sample.png");
  await waitForRender(page, seq);
  await exerciseControls(page);
  await expect(output(page)).not.toBeEmpty();
  await exerciseExports(page, clipboard);
  await page.getByRole("tab", { name: "Text" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/text");
  await page.getByRole("tab", { name: "Image" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");
  await page.waitForLoadState("networkidle");

  const leaked = requests.filter((u) => !allowed(u, baseURL ?? ""));
  console.log(`PRIVACY requests=${JSON.stringify(requests)} leaked=${JSON.stringify(leaked)}`);
  expect(leaked).toEqual([]);
});
