import { expect, type Locator, type Page, test } from "@playwright/test";
import { gotoAndSettle } from "./helpers.ts";

const heroMark = (page: Page): Locator => page.locator("main .hero-mark");
/** Font metrics in em, as in home.spec case 8: JetBrains Mono 700 bracket ink, its `[` left
 *  side bearing, Geist cap height. */
const BRACKET_EM = 0.94;
const BEARING_EM = 0.1845;
const CAP_EM = 0.71;

for (const [width, height] of [
  [1280, 800],
  [390, 844],
] as const) {
  test(`/convert at ${width} px: the static [a.] mark leads the h1 where Glyph was`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await gotoAndSettle(page, "/convert");
    const mark = heroMark(page);
    await expect(mark).toHaveText("[a.]");
    await expect(mark).toBeVisible();
    await expect(mark).not.toHaveAttribute("data-animated");
    const glyphs = mark.locator("span");
    await expect(glyphs).toHaveCount(4);
    for (const glyph of await glyphs.all()) {
      await expect(glyph).toHaveCSS("animation-name", "none");
      await expect(glyph).toHaveCSS("opacity", "1");
    }
    const h1 = await page.getByRole("heading", { level: 1 }).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, size: Number.parseFloat(getComputedStyle(el).fontSize) };
    });
    const box = await mark.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        bottom: r.bottom,
        size: Number.parseFloat(getComputedStyle(el).fontSize),
      };
    });
    expect(box.bottom).toBeLessThanOrEqual(h1.top);
    expect(Math.abs(box.left + BEARING_EM * box.size - h1.left)).toBeLessThan(1);
    expect(Math.abs(BRACKET_EM * box.size - CAP_EM * h1.size)).toBeLessThanOrEqual(1.5);
    await expect(page.locator('pre[data-size="64"]')).toHaveCount(0);
  });
}

test("404 shows Glyph at 48 cols and it dozes off after 10 s", async ({ page }) => {
  await page.clock.install();
  await page.goto("/no-such-page");
  const glyph = page.locator('pre[data-mascot][data-size="48"]');
  await expect(glyph).toHaveAttribute("data-mascot", "idle");
  await page.clock.fastForward(10_000);
  await expect(glyph).toHaveAttribute("data-mascot", "sleeping");
});
