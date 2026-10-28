import { expect, test } from "@playwright/test";
import { output, renderSeq, statusLine, uploadFixture, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const trimRows = (s: string): string =>
  s
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n")
    .trimEnd();

test.beforeEach(async ({ page }) => {
  await gotoAndSettle(page, "/");
  await waitForRender(page);
});

test("demo autoloads and the status line reports the render", async ({ page }) => {
  await expect(statusLine(page)).toHaveText(/\d+ × \d+ cells · tone · \d+ ms/);
  const text = (await output(page).textContent()) ?? "";
  expect(text.trim().length).toBeGreaterThan(100);
  console.log(`DEMO EXCERPT\n${text.split("\n").slice(0, 6).join("\n")}`);
});

test("clear shows the empty state; load demo renders again", async ({ page }) => {
  const before = await renderSeq(page);
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByText("Drop an image, paste, or load the demo")).toBeVisible();
  await expect(output(page)).toHaveText("");
  await page.getByRole("button", { name: "Load demo image" }).click();
  await waitForRender(page, before);
  await expect(output(page)).not.toHaveText("");
});

test("uploading a file re-renders with different output", async ({ page }) => {
  const before = await renderSeq(page);
  const demoText = await output(page).textContent();
  await uploadFixture(page, "sample.png");
  await waitForRender(page, before);
  await expect(page.getByText("sample.png")).toBeVisible();
  expect(await output(page).textContent()).not.toBe(demoText);
});

test("an oversized image is downscaled with a notice", async ({ page }) => {
  await uploadFixture(page, "wide.png");
  await expect(statusLine(page)).toContainText("Downscaled from 5000×100");
});

test("a corrupt file shows the decode error", async ({ page }) => {
  await uploadFixture(page, "corrupt.png");
  await expect(page.getByRole("alert")).toContainText("Couldn't decode corrupt.png");
});

test("a blocked URL shows the direct-loading error", async ({ page }) => {
  await page.route("https://blocked.example/x.png", (r) => r.abort());
  await page.getByLabel("Image URL").fill("https://blocked.example/x.png");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("doesn't allow direct loading");
});

test("plain-text toggle swaps in a selectable pre with the same text", async ({ page }) => {
  const art = trimRows((await output(page).textContent()) ?? "");
  const toggle = page.getByRole("button", { name: "Show as plain text" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(output(page)).toBeHidden();
  const plain = page.locator("pre:not([role])").filter({ hasText: /\S/ });
  await expect(plain).toBeVisible();
  expect(trimRows((await plain.textContent()) ?? "")).toBe(art);
});

test("font-size slider changes the output font size", async ({ page }) => {
  await page.getByLabel("Preview font size").fill("20");
  await expect(output(page)).toHaveCSS("font-size", "20px");
});
