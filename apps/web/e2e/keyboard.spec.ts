import { expect, type Page, test } from "@playwright/test";
import { output, waitForRender } from "./helpers.render.ts";
import { asPro, gotoAndSettle } from "./helpers.ts";

const columns = (page: Page) => page.getByRole("slider", { name: "Columns" });
const cols = async (page: Page): Promise<number> =>
  Number(await columns(page).getAttribute("aria-valuenow"));
// The demo image loads with its look (invert on), so invert starts checked.
const invert = (page: Page) => page.getByRole("switch", { name: "Invert" });

test.beforeEach(async ({ page }) => {
  await asPro(page);
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
});

test("Tab walks every control from header to controls without a trap", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "WebKit skips buttons on Tab unless the OS pref is set");
  const seen: string[] = [];
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press("Tab");
    const d = await page.evaluate(() => {
      const el = document.activeElement;
      if (el === null || el === document.body) return "body";
      const name =
        el.getAttribute("aria-label") ??
        (el.getAttribute("aria-labelledby") !== null
          ? document.getElementById(el.getAttribute("aria-labelledby") ?? "")?.textContent
          : null) ??
        (el instanceof HTMLInputElement ? el.labels?.[0]?.textContent : null) ??
        el.textContent;
      // A focusable scroll region carries the art itself as text; name it by what it wraps.
      const label = el.querySelector("#output") !== null ? "output scroll region" : (name ?? "");
      return `${el.tagName.toLowerCase()}:${label.replace(/\s+/g, " ").trim().slice(0, 60)}`;
    });
    if (seen.includes(d) && d === seen[0]) break;
    seen.push(d);
  }
  console.log(`Tab order (${seen.length}):\n${seen.join("\n")}`);
  const joined = seen.join("\n");
  for (const label of [
    "Image",
    "Keyboard shortcuts",
    "Image URL",
    "Show as plain text",
    "output scroll region",
    "Copy text",
    "Download",
    "Columns",
    "Invert",
  ]) {
    expect(joined).toContain(label);
  }
  const order = ["Keyboard shortcuts", "Image URL", "Copy text", "Columns"].map((l) =>
    seen.findIndex((s) => s.includes(l)),
  );
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

test("2 switches to edge mode", async ({ page }) => {
  await page.keyboard.press("2");
  await expect(output(page)).toHaveAttribute("data-mode", "edge");
});

test("1..5 each set the matching mode", async ({ page }) => {
  for (const [key, mode] of [
    ["1", "tone"],
    ["2", "edge"],
    ["3", "braille"],
    ["4", "blocks"],
    ["5", "glyph"],
  ] as const) {
    await page.keyboard.press(key);
    await expect(output(page)).toHaveAttribute("data-mode", mode);
  }
});

test("] adds ten columns", async ({ page }) => {
  const before = await cols(page);
  await page.keyboard.press("]");
  await expect.poll(() => cols(page)).toBe(before + 10);
});

test("I toggles invert", async ({ page }) => {
  await expect(invert(page)).toBeChecked();
  await page.keyboard.press("I");
  await expect(invert(page)).not.toBeChecked();
  await page.keyboard.press("I");
  await expect(invert(page)).toBeChecked();
});

test("? opens the shortcuts dialog and Escape closes it", async ({ page }) => {
  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("keys typed in the URL field trigger nothing", async ({ page }) => {
  const before = await cols(page);
  await page.getByLabel("Image URL").fill("");
  await page.getByLabel("Image URL").pressSequentially("2]i?");
  await expect(page.getByLabel("Image URL")).toHaveValue("2]i?");
  await expect(output(page)).toHaveAttribute("data-mode", "tone");
  expect(await cols(page)).toBe(before);
  await expect(invert(page)).toBeChecked();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("S opens the download menu", async ({ page }) => {
  await page.keyboard.press("s");
  await expect(page.getByRole("menu", { name: /download/i })).toBeVisible();
});

test("O opens the file chooser", async ({ page }) => {
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("o");
  await chooser;
});

test.describe("help dialog returns focus to the ? button", () => {
  const helpButton = (page: Page) => page.getByRole("button", { name: "Keyboard shortcuts" });
  const dialog = (page: Page) => page.getByRole("dialog", { name: "Keyboard shortcuts" });

  test("after clicking ? and pressing Escape", async ({ page }) => {
    await helpButton(page).click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(helpButton(page)).toBeFocused();
  });

  test("after pressing the ? key and then Escape", async ({ page }) => {
    await page.keyboard.press("?");
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(helpButton(page)).toBeFocused();
  });
});

test("shortcuts do nothing behind an open Download menu", async ({ page }) => {
  await page.keyboard.press("s");
  await expect(page.getByRole("menu", { name: /download/i })).toBeVisible();
  await page.keyboard.press("3");
  await page.keyboard.press("Escape");
  await expect(output(page)).toHaveAttribute("data-mode", "tone");
});

test("render shortcuts on /text do not touch the image settings", async ({ page }) => {
  const before = await cols(page);
  await page.getByRole("tab", { name: "Text" }).click();
  await expect(page).toHaveURL(/\/text$/);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  for (const key of ["2", "]", "i"]) await page.keyboard.press(key);
  await page.getByRole("tab", { name: "Image" }).click();
  await expect(page).toHaveURL(/\/convert$/);
  await expect(output(page)).toHaveAttribute("data-mode", "tone");
  expect(await cols(page)).toBe(before);
  await expect(invert(page)).toBeChecked();
});
