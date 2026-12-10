// The output preview fits the stage at any column count, image shape and window size (spec 2026-11-02).
import { expect, type Page, test } from "@playwright/test";
import { PNG } from "pngjs";
import { output, renderSeq, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

function gradient(width: number, height: number): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const v = Math.round((255 * (x / width + y / height)) / 2);
      png.data.set([v, 255 - v, (x * 7) % 255, 255], i);
    }
  return PNG.sync.write(png);
}

interface Geometry {
  fontPx: number;
  overRight: number;
  overBottom: number;
  offCentre: number;
  /** Vertical off-centre against the scroller's content box (its top padding clears the toolbar). */
  offMiddle: number;
  scrollable: boolean;
}

function geometry(page: Page): Promise<Geometry> {
  return output(page).evaluate((pre) => {
    const stage = pre.parentElement as HTMLElement;
    const p = pre.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const cs = getComputedStyle(stage);
    const top = s.top + Number.parseFloat(cs.paddingTop) + Number.parseFloat(cs.borderTopWidth);
    const bottom =
      s.bottom - Number.parseFloat(cs.paddingBottom) - Number.parseFloat(cs.borderBottomWidth);
    return {
      fontPx: Number.parseFloat(getComputedStyle(pre).fontSize),
      overRight: p.right - s.right,
      overBottom: p.bottom - s.bottom,
      offCentre: Math.abs(p.left + p.right - s.left - s.right) / 2,
      offMiddle: Math.abs(p.top + p.bottom - top - bottom),
      scrollable:
        stage.scrollWidth > stage.clientWidth + 1 || stage.scrollHeight > stage.clientHeight + 1,
    };
  });
}

/** Fits inside the stage and is centred — unless the 4 px legibility floor forced a scroll. */
async function expectFitted(page: Page, label: string): Promise<void> {
  await expect
    .poll(
      async () => {
        const g = await geometry(page);
        if (g.overRight <= 1 && g.overBottom <= 1 && g.offCentre <= 2 && g.offMiddle <= 1)
          return "fits";
        return g.fontPx <= 4 && g.scrollable ? "floor" : JSON.stringify(g);
      },
      { message: label },
    )
    .toMatch(/^(fits|floor)$/);
}

async function upload(page: Page, name: string, w: number, h: number): Promise<void> {
  const before = await renderSeq(page);
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name, mimeType: "image/png", buffer: gradient(w, h) });
  await waitForRender(page, before);
}

for (const [width, height] of [
  [1440, 900],
  [1024, 768],
  [390, 844],
] as const) {
  test(`at Fit the art sits inside the stage at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoAndSettle(page, "/convert?demo=1");
    await waitForRender(page);
    await expectFitted(page, "default");
    for (const cols of [40, 96, 160, 320]) {
      await gotoAndSettle(page, `/convert?demo=1&c=${cols}`);
      await waitForRender(page);
      await expectFitted(page, `c${cols}`);
    }
    await upload(page, "tall.png", 120, 480);
    await expectFitted(page, "tall");
    await upload(page, "wide.png", 600, 150);
    await expectFitted(page, "wide");
  });
}

test("the default columns fit a short desktop stage at 100 % (height-limited, not width-only)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoAndSettle(page, "/convert?demo=1");
  await waitForRender(page);
  await expect(output(page)).toHaveCSS("font-size", "12px");
  await expect(page.getByRole("group", { name: "Preview zoom" })).toHaveText(/^100%/);
});

test("zoom 200 % scrolls the stage; Fit and the 0 key bring it back", async ({ page }) => {
  await gotoAndSettle(page, "/convert?demo=1&c=160");
  await waitForRender(page);
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  while (!(await page.getByText("200%").isVisible())) await zoomIn.click();
  await expect(output(page)).toHaveCSS("font-size", "24px");
  expect((await geometry(page)).scrollable).toBe(true);
  await page.getByRole("button", { name: "Fit to stage" }).click();
  await expectFitted(page, "fit again");
  await page.locator("body").press("+");
  await expect(page.getByRole("button", { name: "Fit to stage" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.locator("body").press("0");
  await expect(page.getByRole("button", { name: "Fit to stage" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("resizing the window refits the art", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoAndSettle(page, "/convert?demo=1&c=120");
  await waitForRender(page);
  const wide = (await geometry(page)).fontPx;
  await page.setViewportSize({ width: 700, height: 900 });
  await expectFitted(page, "narrowed");
  expect((await geometry(page)).fontPx).toBeLessThan(wide);
});

test("the zoom is remembered across a reload in the same session", async ({ page }) => {
  await gotoAndSettle(page, "/convert?demo=1");
  await waitForRender(page);
  await page.getByRole("button", { name: "Zoom in" }).click();
  const readout = await page.getByRole("group", { name: "Preview zoom" }).textContent();
  await page.reload();
  await waitForRender(page);
  await expect(page.getByRole("group", { name: "Preview zoom" })).toHaveText(readout ?? "");
});

test("the zoom is per variant: 200 % on /convert leaves /text at Fit", async ({ page }) => {
  await gotoAndSettle(page, "/convert?demo=1&c=160");
  await waitForRender(page);
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  while (!(await page.getByText("200%").isVisible())) await zoomIn.click();
  await gotoAndSettle(page, "/text");
  await expect(page.getByRole("button", { name: "Fit to stage" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
