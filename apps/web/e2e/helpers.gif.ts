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

export const gifButton = (page: Page): Locator =>
  page.getByRole("button", { name: "Animated GIF" }).first();

export const section = (page: Page): Locator => page.getByRole("region", { name: "Animated GIF" });

/** "Animated GIF" → the section scrolled into view (mounting its chunk). */
export async function revealSection(page: Page): Promise<Locator> {
  await gifButton(page).click();
  await expect(section(page)).toBeInViewport();
  return section(page);
}

export const animationRadio = (where: Locator, name: string): Locator =>
  where.getByRole("radiogroup", { name: "Animation" }).getByRole("radio", { name, exact: true });

export interface GifOut {
  readonly name: string;
  readonly size: number;
  readonly magic: string;
  readonly gif: DecodedGif;
}

export async function gifDownload(
  page: Page,
  animation: string,
  opts: { readonly scale?: "1×" | "2×"; readonly pixels?: boolean } = {},
): Promise<GifOut> {
  const s = await revealSection(page);
  await animationRadio(s, animation).click();
  await s
    .getByRole("radiogroup", { name: "Size" })
    .getByRole("radio", { name: opts.scale ?? "1×" })
    .click();
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    s.getByRole("button", { name: "Export GIF" }).click(),
  ]);
  const bytes = await downloadBytes(download);
  return {
    name: download.suggestedFilename(),
    size: bytes.length,
    magic: bytes.subarray(0, 6).toString("latin1"),
    gif: decodeGif(new Uint8Array(bytes), opts.pixels === true),
  };
}

/** The composed index plane shown at animation frame `k` (holds are merged into longer delays). */
export function planeAt(gif: DecodedGif, k: number): Uint8Array {
  let end = 0;
  for (const [i, f] of gif.frames.entries()) {
    end += f.delayCs / 8;
    if (k < end) return gif.planes[i] ?? new Uint8Array();
  }
  return gif.planes.at(-1) ?? new Uint8Array();
}
