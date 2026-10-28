import { expect, type Locator, type Page } from "@playwright/test";

export const fixture = (name: string): string =>
  new URL(`./fixtures/${name}`, import.meta.url).pathname;

export const output = (page: Page): Locator => page.locator("#output");
export const statusLine = (page: Page): Locator => page.getByTestId("status");

export async function renderSeq(page: Page): Promise<number> {
  return Number((await output(page).getAttribute("data-render-seq")) ?? "0");
}

/** Wait until #output has rendered more times than `after`. */
export async function waitForRender(page: Page, after = 0, timeout = 5000): Promise<number> {
  await expect.poll(() => renderSeq(page), { timeout }).toBeGreaterThan(after);
  return renderSeq(page);
}

export async function uploadFixture(page: Page, name: string): Promise<void> {
  await page.locator('input[type="file"]').setInputFiles(fixture(name));
}
