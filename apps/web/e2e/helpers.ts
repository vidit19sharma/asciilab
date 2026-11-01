import type { Page } from "@playwright/test";

export async function gotoAndSettle(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

/** Store the Pro inspector choice before any page script runs (call before `goto`). */
export async function asPro(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem("asciilab.inspector", "pro"));
}
