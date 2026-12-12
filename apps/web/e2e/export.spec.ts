import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_OPTIONS, render, toText } from "@asciilab/engine";
import { expect, type Page, test } from "@playwright/test";
import { PNG } from "pngjs";
import { parseSettings } from "../src/state/urlState.ts";
import { decodeFixture, downloadBytes, downloadFormat, readClipboard } from "./helpers.export.ts";
import { statusLine, uploadFixture, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const QUERY = "?a=0.5&c=48";
const expectedText = (): string =>
  toText(render(decodeFixture("sample.png"), { ...DEFAULT_OPTIONS, cols: 48, cellAspect: 0.5 }));

async function loadSample(page: Page, query = QUERY): Promise<void> {
  await gotoAndSettle(page, `/convert${query}`);
  const seq = await waitForRender(page);
  await uploadFixture(page, "sample.png");
  await waitForRender(page, seq);
  await expect(page.getByText("sample.png")).toBeVisible();
}

const bar = (page: Page) => page.getByRole("toolbar", { name: "Export" });

async function pngDownload(
  page: Page,
  opts: { scale: string; transparent?: boolean },
): Promise<PNG> {
  await page.getByRole("button", { name: "Download" }).click();
  const menu = page.getByRole("menu");
  await menu.getByRole("menuitemradio", { name: opts.scale }).click();
  if (opts.transparent === true) {
    await menu.getByRole("menuitemcheckbox", { name: "Transparent background" }).click();
  }
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    menu.getByRole("menuitem", { name: ".png", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("sample-asciilab.png");
  return PNG.sync.read(await downloadBytes(download));
}

test.describe("clipboard", () => {
  test.beforeEach(async ({ context, browserName }) => {
    test.skip(browserName === "webkit", "Playwright WebKit cannot read the clipboard");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  });

  test("Copy text puts the engine's toText of the fixture on the clipboard", async ({ page }) => {
    await loadSample(page);
    await bar(page).getByRole("button", { name: "Copy text" }).click();
    await expect(bar(page)).toContainText("Copied");
    expect(await readClipboard(page)).toBe(expectedText());
  });

  test("Copy ANSI emits SGR sequences in fg colour mode", async ({ page }) => {
    await loadSample(page, `${QUERY}&col=fg`);
    await bar(page).getByRole("button", { name: "Copy ANSI" }).click();
    await expect(bar(page)).toContainText("Copied");
    expect(await readClipboard(page)).toContain("\x1b[");
  });

  test("Copy link copies a URL that parses back to the same settings", async ({ page }) => {
    await loadSample(page);
    await bar(page).getByRole("button", { name: "Copy link" }).click();
    await expect(bar(page)).toContainText("Link copied");
    const url = new URL(await readClipboard(page));
    const settings = parseSettings(url.search);
    expect(settings.options.cols).toBe(48);
    expect(settings.options.cellAspect).toBe(0.5);
    expect(settings.aspectAuto).toBe(false);
  });
});

test("each download format has the expected name and content", async ({ page }) => {
  await loadSample(page, `${QUERY}&col=fg`);
  const text = await downloadBytes(await downloadFormat(page, "txt"));
  expect(text.toString("utf8")).toBe(expectedText());

  const cases: [string, (b: Buffer) => void][] = [
    ["ansi", (b) => expect(b.toString("utf8")).toContain("\x1b[")],
    [
      "html",
      (b) => {
        expect(b.toString("utf8")).toContain('<meta charset="utf-8">');
        expect(b.toString("utf8")).toContain("<pre");
      },
    ],
    ["svg", (b) => expect(b.toString("utf8").startsWith("<svg")).toBe(true)],
    ["png", (b) => expect([...b.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])],
  ];
  for (const [ext, check] of cases) {
    const download = await downloadFormat(page, ext);
    expect(download.suggestedFilename()).toBe(`sample-asciilab.${ext}`);
    check(await downloadBytes(download));
  }
});

test("a 2× PNG is exactly twice as wide as a 1× PNG", async ({ page }) => {
  await loadSample(page);
  const one = await pngDownload(page, { scale: "1×" });
  const two = await pngDownload(page, { scale: "2×" });
  console.log(`PNG DIMS 1x=${one.width}x${one.height} 2x=${two.width}x${two.height}`);
  expect(two.width).toBe(2 * one.width);
  expect(two.height).toBe(2 * one.height);
});

test("a transparent PNG is RGBA with a see-through corner", async ({ page }) => {
  await loadSample(page);
  const opaque = await pngDownload(page, { scale: "1×" });
  const png = await pngDownload(page, { scale: "1×", transparent: true });
  expect(png.data[3]).toBe(0);
  expect(opaque.data[3]).toBe(255);
});

test("export buttons are disabled with no image", async ({ page }) => {
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
  await page.getByRole("button", { name: "Clear" }).click();
  for (const name of [
    "Copy text",
    "Copy ANSI",
    "Copy HTML",
    "Animated GIF",
    "Download",
    "Copy link",
  ]) {
    await expect(bar(page).getByRole("button", { name })).toBeDisabled();
  }
});

test("Tab closes the Download menu", async ({ page }) => {
  await loadSample(page);
  const trigger = page.getByRole("button", { name: "Download" });
  await trigger.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("a PNG too tall for the canvas shows a notice instead of failing silently", async ({
  page,
}, testInfo) => {
  const png = new PNG({ width: 100, height: 5000 });
  png.data.fill(128);
  const path = join(tmpdir(), `asciilab-tall-${testInfo.workerIndex}-${Date.now()}.png`);
  writeFileSync(path, PNG.sync.write(png));

  await gotoAndSettle(page, "/convert?c=400");
  const seq = await waitForRender(page);
  await page.locator('input[type="file"]').setInputFiles(path);
  // The app paints this 400×9990 output in ~60 ms, but with tracing on, WebKit's first DOM
  // snapshot of its 4M characters takes ~2.5 s alone and well past 5 s under parallel load.
  await waitForRender(page, seq, 15_000);

  await page.getByRole("button", { name: "Download" }).click();
  const menu = page.getByRole("menu");
  await menu.getByRole("menuitemradio", { name: "1×" }).click();
  const downloads: unknown[] = [];
  page.on("download", (d) => downloads.push(d));
  await menu.getByRole("menuitem", { name: ".png", exact: true }).click();
  await expect(statusLine(page)).toContainText("Image is too large to export as PNG");
  await page.waitForTimeout(2000);
  expect(downloads).toHaveLength(0);
});
