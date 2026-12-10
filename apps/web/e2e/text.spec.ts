import {
  type FigletOptions,
  FONTS,
  type FontName,
  figletToCells,
  parseFlf,
  renderFiglet,
  toText,
} from "@asciilab/engine";
import { expect, type Page, test } from "@playwright/test";
import { downloadBytes, downloadFormat } from "./helpers.export.ts";
import { output, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const DEFAULTS = { layout: "smushed", width: 80, align: "left" } as const;

function banner(text: string, font: FontName = "standard", opts: FigletOptions = {}): string {
  return toText(figletToCells(renderFiglet(text, parseFlf(FONTS[font]), { ...DEFAULTS, ...opts })));
}

const outText = (page: Page): Promise<string> =>
  output(page).evaluate((el) => el.textContent ?? "");

async function typeText(page: Page, text: string): Promise<void> {
  await page.getByRole("textbox", { name: "Text" }).fill(text);
}

test("/text renders the default FIGlet banner", async ({ page }) => {
  await page.goto("/text");
  const first = banner("asciilab").split("\n")[0] ?? "";
  await expect.poll(() => outText(page), { timeout: 2000 }).toContain(first);
  expect(await outText(page)).toBe(banner("asciilab"));
});

test("typing in the textarea changes the output", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await typeText(page, "Hi");
  await expect.poll(() => outText(page)).toBe(banner("Hi"));
});

test("choosing the slant font renders with slant", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await typeText(page, "Hi");
  await page.getByRole("combobox", { name: "Font" }).click();
  await page.getByRole("option", { name: "slant", exact: true }).click();
  await expect.poll(() => outText(page)).toBe(banner("Hi", "slant"));
  expect(banner("Hi", "slant")).not.toBe(banner("Hi"));
});

test("width 20 wraps a long text onto more rows than width 400", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await typeText(page, "asciilab wraps");
  const thumb = page.getByRole("slider", { name: "Width" });
  await thumb.focus();
  await page.keyboard.press("End");
  await expect.poll(() => outText(page)).toBe(banner("asciilab wraps", "standard", { width: 400 }));
  const wide = (await outText(page)).split("\n").length;
  await page.keyboard.press("Home");
  await expect.poll(() => outText(page)).toBe(banner("asciilab wraps", "standard", { width: 20 }));
  expect((await outText(page)).split("\n").length).toBeGreaterThan(wide);
});

test("align center shifts the art right of align left", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await typeText(page, "Hi");
  const indent = (s: string): number =>
    Math.min(
      ...s
        .split("\n")
        .filter((l) => l.trim() !== "")
        .map((l) => l.search(/\S/)),
    );
  const left = indent(await outText(page));
  await page.getByRole("radio", { name: "Center" }).click();
  await expect.poll(() => outText(page)).toBe(banner("Hi", "standard", { align: "center" }));
  expect(indent(await outText(page))).toBeGreaterThan(left);
});

test("Download .txt saves the current banner", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await typeText(page, "Hi");
  await expect.poll(() => outText(page)).toBe(banner("Hi"));
  await expect(page.getByRole("button", { name: "Copy link" })).toHaveCount(0);
  const download = await downloadFormat(page, "txt");
  expect(download.suggestedFilename()).toBe("banner-asciilab.txt");
  expect((await downloadBytes(download)).toString("utf8")).toBe(banner("Hi"));
});

test("header tabs switch between the image render and the banner", async ({ page }) => {
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
  const image = await outText(page);
  await page.getByRole("tab", { name: "Text" }).click();
  await expect(page).toHaveURL(/\/text$/);
  await expect.poll(() => outText(page)).toBe(banner("asciilab"));
  await page.getByRole("tab", { name: "Image" }).click();
  await expect(page).toHaveURL(/\/convert$/);
  await expect.poll(() => outText(page)).toBe(image);
});

test("the textarea accepts up to 500 characters and says so", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  const box = page.getByRole("textbox", { name: "Text" });
  await expect(box).toHaveAccessibleDescription("Up to 500 characters");
  await box.fill("a".repeat(600));
  await expect(box).toHaveValue("a".repeat(500));
});

test("the banner stage is short and the banner is fitted inside it", async ({ page }) => {
  await page.goto("/text");
  await expect(output(page)).toContainText("_");
  const stage = page.locator('[data-variant="banner"]');
  await expect(stage).toHaveClass(/h-\[18rem\]/);
  const [pre, box] = await Promise.all([output(page).boundingBox(), stage.boundingBox()]);
  expect((pre?.x ?? 0) + (pre?.width ?? 0)).toBeLessThanOrEqual(
    (box?.x ?? 0) + (box?.width ?? 0) + 1,
  );
  expect((pre?.y ?? 0) + (pre?.height ?? 0)).toBeLessThanOrEqual(
    (box?.y ?? 0) + (box?.height ?? 0) + 1,
  );
});

for (const width of [1440, 390]) {
  test(`the /text skeleton holds the footer in place at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let release = (): void => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route("**/assets/TextWorkspace-*.js", async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto("/text", { waitUntil: "commit" });
    await expect(page.getByTestId("text-skeleton")).toBeVisible();
    const footerTop = (): Promise<number> =>
      page.locator("footer").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    const before = await footerTop();
    release();
    await expect(output(page)).toContainText("_");
    expect(Math.abs((await footerTop()) - before)).toBeLessThanOrEqual(4);
  });
}

test("at 390px the default banner fits the stage without horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/text");
  await expect(output(page)).toContainText("_");
  const fits = await page
    .locator('[data-variant="banner"]')
    .evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(fits).toBe(true);
});
