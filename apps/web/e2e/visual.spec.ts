// Visual baselines are Linux-only (font rasterization differs per OS). First CI run: the config's
// `updateSnapshots: 'missing'` writes them to e2e/__screenshots__/, the CI job uploads that dir as
// an artifact; download it, commit the PNGs, and later runs compare against them.
import { expect, type Page, test } from "@playwright/test";
import { statusLine, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

test.skip(process.platform !== "linux", "visual baselines are generated on Linux in CI");
test.use({ viewport: { width: 1280, height: 800 }, colorScheme: "dark" });

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== "chromium", "visual snapshots are chromium-only");
});

const shot = (page: Page, name: string): Promise<void> =>
  expect(page).toHaveScreenshot(name, { mask: [statusLine(page)], animations: "disabled" });

test("empty state", async ({ page }) => {
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
  await page.getByRole("button", { name: "Clear" }).click();
  await shot(page, "empty.png");
});

test("rendered tone (demo)", async ({ page }) => {
  await gotoAndSettle(page, "/convert?demo=1"); // fixed pose: `/convert` picks one of four at random
  await waitForRender(page);
  await shot(page, "tone.png");
});

test("rendered glyph with colour", async ({ page }) => {
  await gotoAndSettle(page, "/convert?m=glyph&col=fg");
  await waitForRender(page);
  await shot(page, "glyph-fg.png");
});
