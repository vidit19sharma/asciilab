import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  animationRadio,
  gifButton,
  gifDownload,
  loadSample,
  planeAt,
  revealSection,
  section,
} from "./helpers.gif.ts";
import { waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

const BUDGET = 2 * 1024 * 1024;
const NAMES = ["Develop", "Shimmer", "Scanline", "Typewriter", "Glow"];

/** The preview canvas's pixels (RGBA) and size. */
const canvasPixels = (s: Locator): Promise<{ w: number; h: number; rgba: number[] }> =>
  s.locator("canvas").evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")?.getImageData(0, 0, c.width, c.height).data;
    return { w: c.width, h: c.height, rgba: d === undefined ? [] : [...d] };
  });
/** FNV-1a over the pixels: a short value keeps failure messages readable. */
const hash = async (s: Locator): Promise<number> =>
  (await canvasPixels(s)).rgba.reduce((h, v) => Math.imul(h ^ v, 16777619) >>> 0, 2166136261);

test("the Animated GIF button scrolls to the section and focuses the chosen animation; no dialog", async ({
  page,
}) => {
  await loadSample(page, "?a=0.5&c=48");
  const s = await revealSection(page);
  await expect(animationRadio(s, "Develop")).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const title = s.getByRole("heading", { name: "Animated GIF", level: 2 });
  // 16 px under the 64 px header (scroll-margin-top 80 px); ± 5 px for sub-pixel header heights.
  await expect.poll(() => title.evaluate((h) => h.getBoundingClientRect().top)).toBeCloseTo(80, -1);
});

test("Download → .gif reveals the same section", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48");
  await page.getByRole("button", { name: "Download" }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: ".gif", exact: true }).click();
  await expect(section(page)).toBeInViewport();
  await expect(animationRadio(section(page), "Develop")).toBeFocused();
});

test("mono render: all five animations are listed and selectable", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48");
  const s = await revealSection(page);
  await expect(s.getByRole("radiogroup", { name: "Animation" }).getByRole("radio")).toHaveCount(5);
  for (const name of NAMES) {
    await animationRadio(s, name).click();
    await expect(animationRadio(s, name)).toHaveAttribute("aria-checked", "true");
  }
});

for (const animation of ["Develop", "Scanline"]) {
  test(`${animation} downloads a looping multi-frame GIF89a under budget`, async ({ page }) => {
    await loadSample(page, "?a=0.5&c=48");
    const out = await gifDownload(page, animation);
    expect(out.name).toBe(`asciilab-${animation.toLowerCase()}.gif`);
    expect(out.magic).toBe("GIF89a");
    expect(out.size).toBeLessThan(BUDGET);
    expect(out.gif.loops).toBe(true);
    expect(out.gif.frames.length).toBeGreaterThanOrEqual(2);
    await expect(section(page).getByText("GIF downloaded")).toBeVisible();
  });
}

test("Shimmer at 120 columns, 2×: under 2 MB and at most 1600 px wide", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=120");
  const out = await gifDownload(page, "Shimmer", { scale: "2×" });
  expect(out.size).toBeLessThan(BUDGET);
  expect(out.gif.width).toBeLessThanOrEqual(1600);
  expect(out.gif.frames.length).toBeGreaterThanOrEqual(4);
});

test("colour render: Glow is unavailable", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=48&col=fg");
  const s = await revealSection(page);
  await expect(animationRadio(s, "Glow")).toHaveAttribute("aria-disabled", "true");
  await expect(s.getByText("Only for single-colour art")).toBeVisible();
});

test("/text: Shimmer needs a photo", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  await waitForRender(page);
  const s = await revealSection(page);
  await expect(animationRadio(s, "Shimmer")).toHaveAttribute("aria-disabled", "true");
  await expect(s.getByText("Needs a photo")).toBeVisible();
});

test("Pause holds the preview; Play moves it again", async ({ page }) => {
  await loadSample(page, "?a=0.5&c=32");
  const s = await revealSection(page);
  await animationRadio(s, "Scanline").click(); // changes every few frames, no long hold
  await s.getByRole("button", { name: "Pause preview" }).click();
  const held = await hash(s);
  await page.waitForTimeout(500);
  expect(await hash(s)).toBe(held);
  await s.getByRole("button", { name: "Play preview" }).click();
  await expect.poll(() => hash(s), { timeout: 3000 }).not.toBe(held);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("starts paused on the middle frame, which equals that frame of the GIF pixel for pixel", async ({
    page,
  }) => {
    await loadSample(page, "?a=0.5&c=32");
    const s = await revealSection(page);
    await expect(s.getByRole("button", { name: "Play preview" })).toBeVisible();
    const shown = await canvasPixels(s);
    const out = await gifDownload(page, "Develop", { pixels: true }); // 1×, the default
    expect([shown.w, shown.h]).toEqual([out.gif.width, out.gif.height]);
    const plane = planeAt(out.gif, 18); // Develop: 36 frames, paused on frame 18
    let off = 0;
    for (const [p, idx] of plane.entries()) {
      const want = out.gif.palette.slice(idx * 3, idx * 3 + 3);
      const got = shown.rgba.slice(p * 4, p * 4 + 3);
      if (got.some((v, i) => v !== want[i]) || shown.rgba[p * 4 + 3] !== 255) off++;
    }
    expect(off).toBe(0);
  });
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
  const s = await revealSection(page);
  await animationRadio(s, "Shimmer").click();
  await expect(s.getByText("Preparing…")).toBeHidden(); // seeds landed: Export reuses them
  await s.getByRole("radiogroup", { name: "Size" }).getByRole("radio", { name: "2×" }).click();
  await s.getByRole("button", { name: "Export GIF" }).click();
  const cancel = s.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused(); // Cancel took Export's slot
  await cancel.click();
  await expect(s.getByText("Cancelled")).toBeVisible();
  expect(await gifWorkers()).toEqual([expect.objectContaining({ terminated: true })]);
  await page.waitForTimeout(1500); // a finished encode would have downloaded by now
  expect(downloads).toBe(0);
  await s.getByRole("button", { name: "Export GIF" }).click();
  await expect.poll(async () => (await gifWorkers()).length).toBe(2);
});

/**
 * Slot height while the chunk request is held (placeholder) vs once the section is mounted.
 * No `gotoAndSettle`: the 800 px preload fires during the initial load, so the held request would
 * keep `networkidle` from ever arriving and `release()` would never run (the gated-navigation
 * pattern of text.spec's skeleton test). Wait for the slot itself instead.
 */
async function slotHeights(page: Page): Promise<[number, number]> {
  let release = (): void => undefined;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/assets/AnimateSection-*.js", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/convert", { waitUntil: "commit" });
  const slot = page.locator("#animate");
  await expect(slot).toBeAttached(); // the workspace chunk is in; the section chunk is held
  await waitForRender(page);
  await slot.scrollIntoViewIfNeeded();
  await expect(section(page)).toHaveCount(0); // still the placeholder
  const before = await slot.evaluate((el) => el.getBoundingClientRect().height);
  release();
  await expect(section(page)).toBeVisible();
  const after = await slot.evaluate((el) => el.getBoundingClientRect().height);
  return [before, after];
}

test("the slot reserves the section's box (desktop): mounting shifts nothing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const [before, after] = await slotHeights(page);
  expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
});

test.describe("phones", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the slot reserves the section's box (phone)", async ({ page }) => {
    const [before, after] = await slotHeights(page);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
  });

  test("dock GIF fits 360 px; it reveals the section, the dock steps aside, the sticky row holds Export", async ({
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
    await gifButton(page).click();
    await expect(section(page)).toBeInViewport();
    await expect(dock).toHaveAttribute("data-away", "");
    await expect(dock).not.toBeInViewport();
    const exportButton = section(page).getByRole("button", { name: "Export GIF" });
    await expect(exportButton).toBeInViewport();
    const box = await exportButton.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);
    await expect(section(page).getByRole("radiogroup", { name: "Size" })).toBeInViewport();
  });
});
