import { expect, test } from "@playwright/test";
import { output, renderSeq, statusLine, uploadFixture, waitForRender } from "./helpers.render.ts";
import { asPro, gotoAndSettle } from "./helpers.ts";

const trimRows = (s: string): string =>
  s
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n")
    .trimEnd();

test.beforeEach(async ({ page }) => {
  await asPro(page);
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
});

test("demo autoloads and the status line reports the render", async ({ page }) => {
  await expect(statusLine(page)).toHaveText(/\d+ × \d+ cells · tone · \d+ ms/);
  const text = (await output(page).textContent()) ?? "";
  expect(text.trim().length).toBeGreaterThan(100);
});

test("?demo=N renders that pose and leaves no trace in the URL", async ({ page }) => {
  const pose = page.waitForResponse((r) => new URL(r.url()).pathname === "/demo/2.png");
  await gotoAndSettle(page, "/convert?demo=2");
  expect((await pose).ok()).toBe(true);
  await waitForRender(page);
  await expect(statusLine(page)).toHaveText(/\d+ × \d+ cells · tone · \d+ ms/);
  expect(new URL(page.url()).search).toBe("");
  // The demo starts transparent + inverted; the controls show it, the URL does not.
  const background = page.getByRole("radiogroup", { name: "Background" });
  await expect(background.getByRole("radio", { name: "Transparent", exact: true })).toBeChecked();
  await expect(page.getByLabel("Invert", { exact: true })).toBeChecked();
});

test("demo → Invert off/on in Pro; a user-chosen look survives an upload", async ({ page }) => {
  await gotoAndSettle(page, "/convert?demo=1");
  await waitForRender(page);
  const invert = page.getByLabel("Invert", { exact: true });
  await invert.uncheck();
  await expect(page).toHaveURL(/\/convert$/); // invert off is the default; the demo's bg is not shared
  await invert.check();
  await expect(page).toHaveURL(/\?i=1$/);
  const background = page.getByRole("radiogroup", { name: "Background" });
  await background.getByRole("radio", { name: "Light", exact: true }).click();
  await expect(page).toHaveURL(/\?i=1&bg=light$/);
  const before = await renderSeq(page);
  await uploadFixture(page, "sample.png");
  await waitForRender(page, before);
  await expect(page).toHaveURL(/\?i=1&bg=light$/);
});

test("an upload over the untouched demo goes back to Dark, invert off", async ({ page }) => {
  await gotoAndSettle(page, "/convert?demo=1");
  await waitForRender(page);
  const before = await renderSeq(page);
  await uploadFixture(page, "sample.png");
  await waitForRender(page, before);
  const background = page.getByRole("radiogroup", { name: "Background" });
  await expect(background.getByRole("radio", { name: "Dark", exact: true })).toBeChecked();
  await expect(page.getByLabel("Invert", { exact: true })).not.toBeChecked();
  expect(new URL(page.url()).search).toBe("");
});

test("the random pose sticks for the session", async ({ page }) => {
  const posePath = async (): Promise<string> => {
    const r = page.waitForResponse((res) =>
      /^\/demo\/[1-4]\.png$/.test(new URL(res.url()).pathname),
    );
    await page.reload();
    return new URL((await r).url()).pathname;
  };
  const first = await posePath();
  expect(await posePath()).toBe(first);
});

test.describe("default columns at 1280×800", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("fit the output pane without horizontal overflow", async ({ page }) => {
    const pane = output(page).locator("..");
    const [scroll, client] = await pane.evaluate((el) => [el.scrollWidth, el.clientWidth]);
    expect(scroll).toBeLessThanOrEqual(client);
    expect(new URL(page.url()).search).toBe("");
  });

  test("a c URL param still wins", async ({ page }) => {
    await gotoAndSettle(page, "/convert?c=200");
    await expect(output(page)).toHaveAttribute("aria-label", /\b200\b/);
    await expect(statusLine(page)).toContainText("200 × ");
  });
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
  const plain = page
    .getByRole("region", { name: "Output" })
    .locator("pre:not([role])")
    .filter({ hasText: /\S/ });
  await expect(plain).toBeVisible();
  expect(trimRows((await plain.textContent()) ?? "")).toBe(art);
});

test("zoom in sets a fixed output size; Fit restores the fitted size", async ({ page }) => {
  const fitted = await output(page).evaluate((el) => getComputedStyle(el).fontSize);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByRole("button", { name: "Fit to stage" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(output(page)).not.toHaveCSS("font-size", fitted);
  await page.getByRole("button", { name: "Fit to stage" }).click();
  await expect(output(page)).toHaveCSS("font-size", fitted);
});

test("output line-height is 1.2× font size (matches the measured cell aspect)", async ({
  page,
}) => {
  const [lh, fs] = await output(page).evaluate((el) => {
    const cs = getComputedStyle(el);
    return [Number.parseFloat(cs.lineHeight), Number.parseFloat(cs.fontSize)];
  });
  expect(Math.abs(lh - fs * 1.2)).toBeLessThanOrEqual(0.5);
});

test("zooming does not re-run the engine", async ({ page }) => {
  const before = await renderSeq(page);
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Zoom in" }).click();
  await page.waitForTimeout(300);
  expect(await renderSeq(page)).toBe(before);
});

test("dropping a file on the output pane does not navigate away", async ({ page }) => {
  await output(page).evaluate((el) => {
    const dt = new DataTransfer();
    dt.items.add(new File(["x"], "x.txt", { type: "text/plain" }));
    el.dispatchEvent(
      new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }),
    );
    const drop = new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(drop);
    (window as unknown as { dropBlocked: boolean }).dropBlocked = drop.defaultPrevented;
  });
  await page.waitForTimeout(200);
  expect(new URL(page.url()).pathname).toBe("/convert");
  expect(
    await page.evaluate(() => (window as unknown as { dropBlocked: boolean }).dropBlocked),
  ).toBe(true);
});

test("coloured output renders spans, not a nested pre", async ({ page }) => {
  await gotoAndSettle(page, "/convert?col=fg&a=0.5&c=48");
  const before = await renderSeq(page);
  await uploadFixture(page, "sample.png");
  await waitForRender(page, before);
  await expect.poll(() => page.locator("#output span").count()).toBeGreaterThan(0);
  expect(await page.locator("#output pre").count()).toBe(0);
});

test("a new source develops; a mode change re-renders without it", async ({ page }) => {
  await page.getByRole("button", { name: "Clear" }).click();
  const before = await renderSeq(page);
  await page.getByRole("button", { name: "Load demo image" }).click();
  const loaded = await waitForRender(page, before);
  await expect(output(page)).toHaveClass(/\bdevelop\b/);
  await page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "Edge" }).click();
  await waitForRender(page, loaded);
  await expect(output(page)).not.toHaveClass(/\bdevelop\b/);
});

test.describe("phone layout at 390×844", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Adjust opens the controls sheet; closing returns focus to it", async ({ page }) => {
    const adjust = page.getByRole("button", { name: "Adjust" });
    // WebKit does not focus a clicked button, so open from the keyboard to have focus to return.
    await adjust.focus();
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog", { name: "Controls" });
    await expect(sheet.getByRole("slider", { name: "Columns" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(adjust).toBeFocused();
  });
});
