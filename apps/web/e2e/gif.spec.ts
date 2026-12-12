import { expect, test } from "@playwright/test";
import {
  animationRadio,
  gifButton,
  gifDownload,
  loadSample,
  openGif,
  openGifViaButton,
} from "./helpers.gif.ts";
import { waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const BUDGET = 2 * 1024 * 1024;
const NAMES = ["Develop", "Shimmer", "Scanline", "Typewriter", "Glow"];

test("mono render: all five animations are listed and selectable", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48");
  const dialog = await openGif(page);
  await expect(
    dialog.getByRole("radiogroup", { name: "Animation" }).getByRole("radio"),
  ).toHaveCount(5);
  for (const name of NAMES) {
    const radio = animationRadio(dialog, name);
    await radio.click();
    await expect(radio).toHaveAttribute("aria-checked", "true");
  }
});

for (const animation of ["Develop", "Scanline"]) {
  test(`${animation} downloads a looping multi-frame GIF89a under budget`, async ({ page }) => {
    await loadSample(page, "?a=0.5&c=48");
    const out = await gifDownload(page, animation);
    console.log(`GIF ${animation} c=48 1x: ${out.size} B, ${out.gif.frames.length} frames`);
    expect(out.name).toBe(`asciilab-${animation.toLowerCase()}.gif`);
    expect(out.magic).toBe("GIF89a");
    expect(out.size).toBeLessThan(BUDGET);
    expect(out.gif.loops).toBe(true);
    expect(out.gif.frames.length).toBeGreaterThanOrEqual(2);
  });
}

test("Shimmer at 120 columns, 2×: under 2 MB and at most 1600 px wide", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=120");
  const out = await gifDownload(page, "Shimmer", "2×");
  console.log(`GIF Shimmer c=120 2x: ${out.size} B, ${out.gif.frames.length} frames`);
  expect(out.size).toBeLessThan(BUDGET);
  expect(out.gif.width).toBeLessThanOrEqual(1600);
  expect(out.gif.frames.length).toBeGreaterThanOrEqual(4);
});

test("colour render: Glow is unavailable", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48&col=fg");
  const dialog = await openGif(page);
  await expect(animationRadio(dialog, "Glow")).toHaveAttribute("aria-disabled", "true");
  await expect(dialog.getByText("Only for single-colour art")).toBeVisible();
  await expect(animationRadio(dialog, "Develop")).toHaveAttribute("aria-checked", "true");
});

test("/text: Shimmer needs a photo", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await waitForRender(page);
  const dialog = await openGif(page);
  await expect(animationRadio(dialog, "Shimmer")).toHaveAttribute("aria-disabled", "true");
  await expect(dialog.getByText("Needs a photo")).toBeVisible();
});

test("Cancel during encoding terminates the GIF worker; the next export starts a new one", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const records: { url: string; terminated: boolean }[] = [];
    Object.assign(window, { __workers: records });
    const Native = window.Worker;
    window.Worker = class extends Native {
      constructor(url: string | URL, opts?: WorkerOptions) {
        super(url, opts);
        const rec = { url: String(url), terminated: false };
        records.push(rec);
        const stop = this.terminate.bind(this);
        this.terminate = () => {
          rec.terminated = true;
          stop();
        };
      }
    };
  });
  const gifWorkers = () =>
    page.evaluate(() =>
      (window as unknown as { __workers: { url: string; terminated: boolean }[] }).__workers.filter(
        (w) => w.url.includes("gif.worker"),
      ),
    );
  await loadSample(page, "?a=0.5&c=200");
  let downloads = 0;
  page.on("download", () => {
    downloads++;
  });
  const dialog = await openGif(page);
  await animationRadio(dialog, "Shimmer").click();
  await dialog.getByRole("radiogroup", { name: "Size" }).getByRole("radio", { name: "2×" }).click();
  const exportButton = dialog.getByRole("button", { name: "Export GIF" });
  await exportButton.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByText("Cancelled")).toBeVisible();
  expect(await gifWorkers()).toEqual([expect.objectContaining({ terminated: true })]);
  await page.waitForTimeout(1500); // a finished encode would have downloaded by now
  expect(downloads).toBe(0);
  await exportButton.click();
  await expect.poll(async () => (await gifWorkers()).length).toBe(2);
});

test("Escape closes the dialog and returns focus to Download", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48");
  const dialog = await openGif(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Download" })).toBeFocused();
});

test("the Animated GIF button opens the chooser and exports", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48");
  const dialog = await openGifViaButton(page);
  await animationRadio(dialog, "Scanline").click();
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    dialog.getByRole("button", { name: "Export GIF" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("asciilab-scanline.gif");
  await expect(dialog).toBeHidden();
  await expect(gifButton(page)).toBeFocused();
});

test("Escape returns focus to the Animated GIF button", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await waitForRender(page);
  const dialog = await openGifViaButton(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(gifButton(page)).toBeFocused();
});

test.describe("phone dock", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("GIF sits beside Download in the dock, fits 360 px, and opens the chooser", async ({
    page,
  }) => {
    await gotoAndSettle(page, "/convert");
    await waitForRender(page);
    const dock = page.locator(".export-dock");
    await expect(dock.getByRole("button", { name: "Animated GIF" })).toHaveText("GIF", {
      useInnerText: true,
    });
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await dock.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    const dialog = await openGifViaButton(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
