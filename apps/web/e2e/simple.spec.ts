import { expect, type Locator, type Page, test } from "@playwright/test";
import { output, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const styleGroup = (page: Page): Locator => page.getByRole("radiogroup", { name: "Style" });
const style = (page: Page, name: string): Locator =>
  styleGroup(page).getByRole("radio", { name, exact: true });
const view = (page: Page, name: "Simple" | "Pro"): Locator =>
  page.getByRole("radiogroup", { name: "Controls view" }).getByRole("radio", { name, exact: true });
const stored = (page: Page): Promise<string | null> =>
  page.evaluate(() => localStorage.getItem("asciilab.inspector"));

async function open(page: Page, path = "/convert"): Promise<number> {
  await gotoAndSettle(page, path);
  return waitForRender(page);
}

test("/ opens in Simple: Style, Size and Invert, no Pro sections", async ({ page }) => {
  await open(page);
  await expect(view(page, "Simple")).toHaveAttribute("aria-checked", "true");
  await expect(style(page, "Classic")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("slider", { name: "Size", exact: true })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Invert" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Dither" })).toHaveCount(0);
});

test("picking Braille re-renders and writes m=braille&d=atkinson", async ({ page }) => {
  const seq = await open(page);
  await style(page, "Braille").click();
  await waitForRender(page, seq);
  await expect(output(page)).toHaveAttribute("data-mode", "braille");
  await expect(page).toHaveURL(/[?&]m=braille/);
  await expect(page).toHaveURL(/[?&]d=atkinson/);
});

test("a shortcut to a non-preset style checks nothing and shows Custom", async ({ page }) => {
  await open(page);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.keyboard.press("5"); // glyph: no preset uses it (D14)
  await expect(output(page)).toHaveAttribute("data-mode", "glyph");
  await expect(styleGroup(page).getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByText("Custom", { exact: true })).toBeVisible();
});

test("the Pro choice persists across reload", async ({ page }) => {
  await open(page);
  await view(page, "Pro").click();
  await expect(page.getByRole("combobox", { name: "Dither" })).toBeVisible();
  await page.reload();
  await waitForRender(page);
  await expect(view(page, "Pro")).toHaveAttribute("aria-checked", "true");
  expect(await stored(page)).toBe("pro");
});

test("a Pro-only link opens Pro without persisting; a Simple link opens Simple", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("asciilab.inspector", "simple"));
  await open(page, "/convert?b=0.3");
  await expect(view(page, "Pro")).toHaveAttribute("aria-checked", "true");
  expect(await stored(page)).toBe("simple");
  await open(page, "/convert?m=braille&d=atkinson");
  await expect(view(page, "Simple")).toHaveAttribute("aria-checked", "true");
  await expect(style(page, "Braille")).toHaveAttribute("aria-checked", "true");
});

test("keyboard: Tab reaches the Style group; arrows select and re-render", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "WebKit skips buttons on Tab unless the OS pref is set");
  let seq = await open(page);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  const classic = style(page, "Classic");
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    if (await classic.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(classic).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(style(page, "Detailed")).toBeFocused();
  await expect(style(page, "Detailed")).toHaveAttribute("aria-checked", "true");
  seq = await waitForRender(page, seq);
  await page.keyboard.press("End");
  await expect(style(page, "Sketch")).toHaveAttribute("aria-checked", "true");
  await waitForRender(page, seq);
  await expect(output(page)).toHaveAttribute("data-mode", "edge");
});

test("six non-empty thumbnails after the demo renders", async ({ page }) => {
  await open(page);
  const thumbs = styleGroup(page).locator("[data-thumb] > span");
  await expect(thumbs).toHaveCount(6);
  await expect
    .poll(() => thumbs.evaluateAll((els) => els.filter((e) => e.textContent?.trim()).length))
    .toBe(6);
});

test("demo → Simple Invert off: no Pro caption, URL stays /", async ({ page }) => {
  await gotoAndSettle(page, "/convert?demo=1");
  await waitForRender(page);
  await page.getByLabel("Invert", { exact: true }).uncheck();
  await expect(page.getByLabel("Invert", { exact: true })).not.toBeChecked();
  await page.waitForTimeout(250); // past the 100 ms URL debounce
  expect(new URL(page.url()).search).toBe("");
  await expect(page.getByText("Some settings are set in Pro.")).toHaveCount(0);
});
