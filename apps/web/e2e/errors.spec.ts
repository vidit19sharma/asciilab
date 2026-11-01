import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { expect, type Page, test } from "@playwright/test";
import { fixture, statusLine, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

/** A real drag-and-drop of a fixture onto the Source panel (not the hidden file input). */
async function dropFixture(page: Page, name: string): Promise<void> {
  const base64 = readFileSync(fixture(name)).toString("base64");
  const transfer = await page.evaluateHandle(
    ([b64, fileName]) => {
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], fileName, { type: "image/png" }));
      return dt;
    },
    [base64, name] as const,
  );
  const zone = page.getByRole("region", { name: "Source" });
  for (const type of ["dragenter", "dragover", "drop"]) {
    await zone.dispatchEvent(type, { dataTransfer: transfer });
  }
}

async function loadByUrl(page: Page, url: string): Promise<void> {
  await page.getByLabel("Image URL").fill(url);
  await page.getByRole("button", { name: "Load", exact: true }).click();
}

const URL_COPY =
  "That site doesn't allow direct loading. Download the image and drop it here instead.";

test.beforeEach(async ({ page }) => {
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
});

test("dropping a corrupt file names it in the decode error", async ({ page }) => {
  await dropFixture(page, "corrupt.png");
  await expect(page.getByRole("alert")).toHaveText(
    "Couldn't decode corrupt.png. Supported: PNG, JPEG, WebP, GIF, BMP, AVIF.",
  );
});

test("a cross-origin image without CORS headers shows the direct-loading copy", async ({
  page,
}) => {
  // A real second origin: Playwright's route.fulfill would paper over the missing CORS header.
  const png = readFileSync(fixture("sample.png"));
  const server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "image/png" });
    res.end(png);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (address === null || typeof address === "string") throw new Error("no port");
    await loadByUrl(page, `http://localhost:${address.port}/x.png`);
    await expect(page.getByRole("alert")).toHaveText(URL_COPY);
  } finally {
    server.close();
  }
});

test("an unreachable URL shows the direct-loading copy", async ({ page }) => {
  await page.route("https://unreachable.invalid/**", (r) => r.abort("connectionrefused"));
  await loadByUrl(page, "https://unreachable.invalid/x.png");
  await expect(page.getByRole("alert")).toHaveText(URL_COPY);
});

test("dropping a 5000×100 image downscales with the notice", async ({ page }) => {
  await dropFixture(page, "wide.png");
  await expect(statusLine(page)).toContainText(
    "Downscaled from 5000×100 for speed. Output quality is unaffected at ≤400 columns.",
  );
});

test("offline, a URL load says so instead of blaming the site", async ({ page, context }) => {
  await context.setOffline(true);
  await loadByUrl(page, "https://example.com/a.png");
  await expect(page.getByRole("alert")).toHaveText(
    "You're offline. Connect to the internet and try again.",
  );
  await context.setOffline(false);
});

test("/text holds a layout skeleton while its chunk loads", async ({ page }) => {
  let release = (): void => undefined;
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/assets/TextWorkspace-*.js", async (route) => {
    await gate;
    await route.continue();
  });
  // WebKit holds the load event for the gated chunk.
  await page.goto("/text", { waitUntil: "commit" });
  const skeleton = page.getByTestId("text-skeleton");
  await expect(skeleton).toHaveAttribute("aria-busy", "true");
  const box = await skeleton.locator(".stage").boundingBox();
  release();
  await expect(skeleton).toHaveCount(0);
  await expect(page.locator("#output")).toContainText("_");
  const stage = await page.locator('[data-variant="banner"]').boundingBox();
  // Same grid column and minimum height, so the swap-in does not move or shrink the stage.
  expect(Math.abs((stage?.x ?? 0) - (box?.x ?? 0))).toBeLessThanOrEqual(1);
  expect(Math.abs((stage?.width ?? 0) - (box?.width ?? 0))).toBeLessThanOrEqual(1);
});

test("/text shows a retryable alert when its chunk fails to load", async ({
  page,
  browserName,
}) => {
  let fail = true;
  await page.route("**/assets/TextWorkspace-*.js", (route) =>
    fail ? route.abort("internetdisconnected") : route.continue(),
  );
  await page.goto("/text");
  const alert = page.getByRole("alert").filter({ hasText: "Couldn't load this part of the app" });
  await expect(alert).toBeVisible();
  fail = false;
  // Retry reloads: browsers cache a failed dynamic import, so only a fresh document refetches it.
  await Promise.all([
    page.waitForEvent("load"),
    page.getByRole("button", { name: "Retry" }).click(),
  ]);
  // Playwright's WebKit keeps its own interception failure across the reload (no new request is
  // made), so recovery is only observable in Chromium.
  test.skip(browserName === "webkit", "WebKit replays Playwright's blocked chunk after reload");
  await expect(alert).toHaveCount(0);
  await expect(page.locator("#output")).toContainText("_");
});
