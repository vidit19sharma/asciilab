import { expect, type Locator, type Page, test } from "@playwright/test";
import { FRAMES } from "../src/mascot/frames.ts";
import { gotoAndSettle } from "./helpers.ts";

const hero = (page: Page): Locator => page.locator('pre[data-mascot][data-size="64"]');

test.describe("home hero", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("is visible, decorative, ligature-free and animating", async ({ page }) => {
    await gotoAndSettle(page, "/");
    await expect(hero(page)).toBeVisible();
    await expect(hero(page)).toHaveAttribute("aria-hidden", "true");
    await expect(hero(page)).toHaveCSS("font-variant-ligatures", "none");
    await expect(hero(page)).toHaveAttribute("data-animated", "");
    const first = await hero(page).textContent();
    await expect.poll(() => hero(page).textContent()).not.toBe(first);
  });

  test("is a static idle frame 0 under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoAndSettle(page, "/");
    await expect(hero(page)).toBeVisible();
    await expect(hero(page)).not.toHaveAttribute("data-animated");
    expect(await hero(page).textContent()).toBe(FRAMES[64].idle!.frames[0]);
  });
});

test("404 shows Glyph at 48 cols and it dozes off after 10 s", async ({ page }) => {
  await page.clock.install();
  await page.goto("/no-such-page");
  const glyph = page.locator('pre[data-mascot][data-size="48"]');
  await expect(glyph).toHaveAttribute("data-mascot", "idle");
  await page.clock.fastForward(10_000);
  await expect(glyph).toHaveAttribute("data-mascot", "sleeping");
});
