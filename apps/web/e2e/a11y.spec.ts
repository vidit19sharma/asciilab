import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { revealSection } from "./helpers.gif.ts";
import { waitForRender } from "./helpers.render.ts";
import { asPro, gotoAndSettle } from "./helpers.ts";

/** The landing mounts only once scrolled toward; mount it so axe audits the whole page. */
async function mountLanding(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.getByRole("heading", { name: /what it does/i })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
}

/** Axe mid-fade reads every dialog text as low contrast; let finite entry animations end first. */
async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

async function audit(page: Page, label: string): Promise<void> {
  // Thumbnails and GIF tiles are aria-hidden decorative art (WCAG 1.4.3 incidental exception, D15).
  const { violations } = await new AxeBuilder({ page })
    .exclude("[data-thumb]")
    .exclude("[data-preview]")
    .analyze();
  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  for (const v of violations.filter((x) => !blocking.includes(x))) {
    console.log(`[axe ${label}] ${v.impact ?? "?"} ${v.id}: ${v.help} (${v.nodes.length})`);
  }
  expect(
    blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("asciilab.theme", t), theme);
    });

    test("/convert has no serious or critical violations", async ({ page }) => {
      await gotoAndSettle(page, "/convert");
      await waitForRender(page);
      await expect(page.getByRole("radiogroup", { name: "Style" })).toBeVisible();
      await expect(page.locator("[data-thumb] > span:empty")).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await mountLanding(page);
      await audit(page, `${theme} /convert`);
    });

    test("/convert in Pro has no serious or critical violations", async ({ page }) => {
      await asPro(page);
      await gotoAndSettle(page, "/convert");
      await waitForRender(page);
      await expect(page.getByRole("combobox", { name: "Dither" })).toBeVisible();
      await audit(page, `${theme} /convert pro`);
    });

    test("/ (home) has no serious or critical violations", async ({ page }) => {
      await gotoAndSettle(page, "/");
      await expect(page.locator(".hero-art pre")).not.toBeEmpty({ timeout: 10_000 });
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(page.locator("[data-strip] li:not([data-dup]) pre")).toHaveCount(5, {
        timeout: 10_000,
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      await audit(page, `${theme} home`);
    });

    test("/text has no serious or critical violations", async ({ page }) => {
      await gotoAndSettle(page, "/text");
      await audit(page, `${theme} /text`);
    });

    test("/convert with the Animated GIF section mounted has no serious or critical violations", async ({
      page,
    }) => {
      await gotoAndSettle(page, "/convert");
      await waitForRender(page);
      await revealSection(page);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await settleAnimations(page);
      await audit(page, `${theme} animate section`);
    });

    test("/text with the Animated GIF section mounted has no serious or critical violations", async ({
      page,
    }) => {
      await gotoAndSettle(page, "/text");
      await waitForRender(page);
      await revealSection(page);
      await settleAnimations(page);
      await audit(page, `${theme} /text animate section`);
    });

    test("/privacy has no serious or critical violations", async ({ page }) => {
      await gotoAndSettle(page, "/privacy");
      await audit(page, `${theme} /privacy`);
    });

    test("404 has no serious or critical violations", async ({ page }) => {
      await gotoAndSettle(page, "/no-such-page");
      await expect(page.locator('pre[data-mascot][data-size="48"]')).toBeVisible();
      await audit(page, `${theme} 404`);
    });
  });
}

test.describe("overlays on /convert", () => {
  test.beforeEach(async ({ page }) => {
    await gotoAndSettle(page, "/convert");
    await waitForRender(page);
  });

  test("shortcuts dialog open", async ({ page }) => {
    await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await audit(page, "help dialog");
  });

  test("download menu open", async ({ page }) => {
    await page.locator("#download-trigger").click();
    await expect(page.getByRole("menu")).toBeVisible();
    await audit(page, "download menu");
  });
});

test.describe("phone layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("/convert with the controls sheet open", async ({ page }) => {
    await gotoAndSettle(page, "/convert");
    await waitForRender(page);
    await page.getByRole("button", { name: "Adjust" }).click();
    await expect(page.getByRole("dialog", { name: "Controls" })).toBeVisible();
    await settleAnimations(page); // the dock's 220 ms fade-out (export-dock transition)
    await audit(page, "controls sheet");
  });

  test("/convert with the download sheet open", async ({ page }) => {
    await gotoAndSettle(page, "/convert");
    await waitForRender(page);
    await page.locator("#download-trigger").click();
    await expect(page.getByRole("dialog", { name: "Download" })).toBeVisible();
    await expect(page.getByRole("menu")).toBeVisible();
    await settleAnimations(page);
    await audit(page, "download sheet");
  });
});
