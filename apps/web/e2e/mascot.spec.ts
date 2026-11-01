import { expect, type Locator, type Page, test } from "@playwright/test";
import { FRAMES } from "../src/mascot/frames.ts";
import { waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const hero = (page: Page): Locator => page.locator('pre[data-mascot][data-size="64"]');

test.describe("converter hero", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("is visible, decorative, ligature-free and animating", async ({ page }) => {
    await gotoAndSettle(page, "/convert");
    await expect(hero(page)).toBeVisible();
    await expect(hero(page)).toHaveAttribute("aria-hidden", "true");
    await expect(hero(page)).toHaveCSS("font-variant-ligatures", "none");
    await expect(hero(page)).toHaveAttribute("data-animated", "");
    const first = await hero(page).textContent();
    await expect.poll(() => hero(page).textContent()).not.toBe(first);
  });

  test("is a static idle frame 0 under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoAndSettle(page, "/convert");
    await expect(hero(page)).toBeVisible();
    await expect(hero(page)).not.toHaveAttribute("data-animated");
    expect(await hero(page).textContent()).toBe(FRAMES[64].idle!.frames[0]);
  });
});

test.describe("converter hero celebration", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("plays the 64-col done frames after a copy, then returns to idle", async ({
    page,
    context,
    browserName,
  }) => {
    if (browserName === "chromium") await context.grantPermissions(["clipboard-write"]);
    await gotoAndSettle(page, "/convert");
    await waitForRender(page);
    await page.getByRole("button", { name: /^Copy/ }).first().click();
    // done lands on idle frame 0; only the flash/squint frames prove done actually rendered.
    const idle: readonly string[] = FRAMES[64].idle!.frames;
    const done = FRAMES[64].done!.frames.filter((f) => !idle.includes(f));
    await expect(hero(page)).toHaveAttribute("data-mascot", "done", { timeout: 300 });
    await expect
      .poll(async () => done.includes((await hero(page).evaluate((el) => el.textContent)) ?? ""), {
        timeout: 300,
      })
      .toBe(true);
    await expect(hero(page)).toHaveAttribute("data-mascot", "idle", { timeout: 1500 });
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
