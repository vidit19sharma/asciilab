import { expect, type Locator, type Page } from "@playwright/test";
import { type DecodedGif, decodeGif } from "../test/export/gif/decodeGif.ts";
import { downloadBytes } from "./helpers.export.ts";
import { uploadFixture, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

export async function loadSample(page: Page, query: string): Promise<void> {
  await gotoAndSettle(page, `/convert${query}`);
  const seq = await waitForRender(page);
  await uploadFixture(page, "sample.png");
  await waitForRender(page, seq);
  await expect(page.getByText("sample.png")).toBeVisible();
}

/** Download → `.gif`; returns the "Animated GIF" dialog. */
export async function openGif(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Download" }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: ".gif", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Animated GIF" });
  await expect(dialog).toBeVisible();
  return dialog;
}

export const gifButton = (page: Page): Locator =>
  page.getByRole("toolbar", { name: "Export" }).getByRole("button", { name: "Animated GIF" });

/** Animated GIF button → the same dialog. */
export async function openGifViaButton(page: Page): Promise<Locator> {
  await gifButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Animated GIF" });
  await expect(dialog).toBeVisible();
  return dialog;
}

export const animationRadio = (dialog: Locator, name: string): Locator =>
  dialog.getByRole("radiogroup", { name: "Animation" }).getByRole("radio", { name, exact: true });

export interface GifOut {
  readonly name: string;
  readonly size: number;
  readonly magic: string;
  readonly gif: DecodedGif;
}

export async function gifDownload(
  page: Page,
  animation: string,
  scale: "1×" | "2×" = "1×",
): Promise<GifOut> {
  const dialog = await openGif(page);
  await animationRadio(dialog, animation).click();
  await dialog
    .getByRole("radiogroup", { name: "Size" })
    .getByRole("radio", { name: scale })
    .click();
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    dialog.getByRole("button", { name: "Export GIF" }).click(),
  ]);
  const bytes = await downloadBytes(download);
  return {
    name: download.suggestedFilename(),
    size: bytes.length,
    magic: bytes.subarray(0, 6).toString("latin1"),
    gif: decodeGif(new Uint8Array(bytes)),
  };
}
