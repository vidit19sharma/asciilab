import { readFileSync } from "node:fs";
import type { Frame } from "@asciilab/engine";
import { type Download, expect, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { fixture } from "./helpers.render.ts";

export function decodeFixture(name: string): Frame {
  const png = PNG.sync.read(readFileSync(fixture(name)));
  return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) };
}

export async function downloadBytes(download: Download): Promise<Buffer> {
  return readFileSync(await download.path());
}

/** Open the Download menu and pick `.ext`, returning the triggered download. */
export async function downloadFormat(page: Page, ext: string): Promise<Download> {
  await page.getByRole("button", { name: "Download" }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    menu.getByRole("menuitem", { name: `.${ext}`, exact: true }).click(),
  ]);
  return download;
}

export async function readClipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}
