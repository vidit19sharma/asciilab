import { expect, type Locator, type Page, test } from "@playwright/test";
import { output, renderSeq, statusLine, waitForRender } from "./helpers.render.ts";
import { asPro, gotoAndSettle } from "./helpers.ts";

const modeRadio = (page: Page, name: string): Locator =>
  page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name, exact: true });
const colorRadio = (page: Page, name: string): Locator =>
  page.getByRole("radiogroup", { name: "Color" }).getByRole("radio", { name, exact: true });

async function choose(page: Page, select: string, option: string): Promise<void> {
  await page.getByRole("combobox", { name: select }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/** Run `action` and wait for the output to re-render; returns the new text. */
async function rerender(page: Page, action: () => Promise<void>): Promise<string> {
  const before = await renderSeq(page);
  await action();
  await waitForRender(page, before);
  return (await output(page).textContent()) ?? "";
}

test.beforeEach(async ({ page }) => {
  await asPro(page);
  await gotoAndSettle(page, "/convert?a=0.5");
  await waitForRender(page);
});

test("each mode radio changes the output and data-mode", async ({ page }) => {
  let prev = (await output(page).textContent()) ?? "";
  for (const [label, mode] of [
    ["Edge", "edge"],
    ["Braille", "braille"],
    ["Blocks", "blocks"],
    ["Glyph", "glyph"],
    ["Tone", "tone"],
  ] as const) {
    const text = await rerender(page, () => modeRadio(page, label).click());
    await expect(output(page)).toHaveAttribute("data-mode", mode);
    await expect(modeRadio(page, label)).toHaveAttribute("aria-checked", "true");
    expect(text).not.toBe(prev);
    prev = text;
  }
});

test("columns slider: End → 400, Home → 8", async ({ page }) => {
  const thumb = page.getByRole("slider", { name: "Columns" });
  await thumb.focus();
  await thumb.press("End");
  await expect(statusLine(page)).toContainText("400 ×");
  await thumb.press("Home");
  await expect(statusLine(page)).toContainText("8 ×");
});

test("invert changes the output", async ({ page }) => {
  // The demo look starts with invert on, so toggling means turning it off.
  const invert = page.getByRole("switch", { name: "Invert" });
  await expect(invert).toBeChecked();
  const before = (await output(page).textContent()) ?? "";
  const after = await rerender(page, () => invert.uncheck());
  expect(after).not.toBe(before);
});

test("custom ramp: 'ab' renders only a/b; 'a' is rejected", async ({ page }) => {
  await choose(page, "Ramp", "Custom");
  const input = page.getByLabel("Custom ramp");
  const text = await rerender(page, () => input.fill("ab"));
  // The demo's transparent background blanks see-through cells to spaces; the rest use the ramp.
  expect(text.replace(/\s/g, "")).toMatch(/^[ab]+$/);
  await input.fill("a");
  await expect(page.getByText("Enter at least 2 different characters")).toBeVisible();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await page.waitForTimeout(300);
  await expect(output(page)).toHaveText(text);
});

test("fg+bg is disabled on tone and enabled on braille", async ({ page }) => {
  await expect(colorRadio(page, "FG+BG")).toBeDisabled();
  await modeRadio(page, "Braille").click();
  await expect(colorRadio(page, "FG+BG")).toBeEnabled();
});

test("braille is mirrored to the URL and restored on reload", async ({ page }) => {
  await rerender(page, () => modeRadio(page, "Braille").click());
  await expect.poll(() => page.url()).toContain("m=braille");
  await page.reload();
  await waitForRender(page);
  await expect(modeRadio(page, "Braille")).toHaveAttribute("aria-checked", "true");
  const text = ((await output(page).textContent()) ?? "").replace(/\s/g, "");
  expect(text.length).toBeGreaterThan(0);
  expect([...text].every((c) => (c.codePointAt(0) ?? 0) >= 0x2800)).toBe(true);
});

test("Tone reset keeps columns; Reset all reverts both", async ({ page }) => {
  const invert = page.getByRole("switch", { name: "Invert" });
  await page.getByRole("slider", { name: "Columns" }).press("End");
  await invert.check();
  await expect(statusLine(page)).toContainText("400 ×");
  await page.getByRole("button", { name: "Reset Tone" }).click();
  await expect(invert).not.toBeChecked();
  await expect(statusLine(page)).toContainText("400 ×");
  await invert.check();
  await page.getByRole("button", { name: "Reset all" }).click();
  await expect(invert).not.toBeChecked();
  await expect(statusLine(page)).not.toContainText("400 ×");
});

test("braille with dither None shows the 1-bit hint; choosing a dither hides it", async ({
  page,
}) => {
  const hint = page.getByText("Braille and blocks are 1-bit: pick a dither for shading.");
  await expect(hint).toHaveCount(0);
  await modeRadio(page, "Braille").click();
  await expect(hint).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Dither" })).toHaveAccessibleDescription(
    "Braille and blocks are 1-bit: pick a dither for shading.",
  );
  await choose(page, "Dither", "Floyd–Steinberg");
  await expect(hint).toHaveCount(0);
});

test("dither strength shows for Floyd–Steinberg and hides for None", async ({ page }) => {
  const strength = page.getByRole("slider", { name: "Strength" });
  await expect(strength).toHaveCount(0);
  await choose(page, "Dither", "Floyd–Steinberg");
  await expect(strength).toBeVisible();
  await choose(page, "Dither", "None");
  await expect(strength).toHaveCount(0);
});
