import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { downloadBytes, downloadFormat } from "./helpers.export.ts";
import { output, renderSeq, waitForRender } from "./helpers.render.ts";
import { gotoAndSettle } from "./helpers.ts";

test.skip(({ browserName }) => browserName !== "chromium", "WebKit has no fake camera device");

/** Keep every opened stream on `window.__streams` so a test can check its tracks ended. */
async function trackStreams(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const md = navigator.mediaDevices;
    const open = md.getUserMedia.bind(md);
    const streams: MediaStream[] = [];
    Object.assign(window, { __streams: streams });
    md.getUserMedia = async (c) => {
      const s = await open(c);
      streams.push(s);
      return s;
    };
  });
}

const allEnded = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const { __streams: streams } = window as unknown as { __streams: MediaStream[] };
    return (
      streams.length > 0 &&
      streams.every((s) => s.getTracks().every((t) => t.readyState === "ended"))
    );
  });

/** Open /convert, wait for the demo, start the camera; resolves to the first live render seq. */
async function goLive(page: Page): Promise<number> {
  await gotoAndSettle(page, "/convert");
  const before = await waitForRender(page);
  await page.getByRole("button", { name: "Use camera" }).click();
  await expect(page.getByRole("button", { name: "Capture" })).toBeEnabled();
  return waitForRender(page, before);
}

test("live camera output changes over time", async ({ page }) => {
  const seq = await goLive(page);
  await expect(output(page)).toHaveAttribute("aria-label", "Live camera preview as ASCII");
  const first = await output(page).textContent();
  await waitForRender(page, seq + 5);
  await expect.poll(() => output(page).textContent()).not.toBe(first);
});

test("Capture freezes the frame, stops the camera, and exports", async ({ page }) => {
  await trackStreams(page);
  await goLive(page);
  await page.getByRole("button", { name: "Capture" }).click();
  await expect(page.getByRole("button", { name: "Resume camera" })).toBeFocused();
  expect(await allEnded(page)).toBe(true);
  await page.waitForTimeout(500); // let the captured image's own render land
  const frozen = await renderSeq(page);
  await page.waitForTimeout(500); // asserting absence: a stopped camera renders nothing more
  expect(await renderSeq(page)).toBe(frozen);
  const download = await downloadFormat(page, "txt");
  expect(download.suggestedFilename()).toBe("camera-asciilab.txt");
  expect((await downloadBytes(download)).length).toBeGreaterThan(0);
});

test("leaving the converter stops the camera", async ({ page }) => {
  await trackStreams(page);
  await goLive(page);
  await page.getByRole("link", { name: "Privacy" }).first().click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect.poll(() => allEnded(page)).toBe(true);
});

test("a denied camera explains how to re-enable it and keeps the image", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await gotoAndSettle(page, "/convert");
  await waitForRender(page);
  await page.getByRole("button", { name: "Use camera" }).click();
  await expect(page.getByRole("alert")).toContainText("Camera access is blocked");
  await expect(page.getByRole("button", { name: "Use camera" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
});

test("keeps frames smooth while live (main-thread budget, plan D13)", async ({ page }) => {
  await goLive(page);
  const deltas = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const out: number[] = [];
        let last = performance.now();
        const step = (t: number): void => {
          out.push(t - last);
          last = t;
          if (out.length < 120) requestAnimationFrame(step);
          else resolve(out);
        };
        requestAnimationFrame(step);
      }),
  );
  const sorted = [...deltas].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  test.info().annotations.push({ type: "median rAF ms", description: String(median) });
  expect(median).toBeLessThanOrEqual(20);
});

for (const theme of ["dark", "light"] as const) {
  test(`${theme}: no serious or critical axe violations while live`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("asciilab.theme", t), theme);
    await goLive(page);
    // Thumbnails are aria-hidden decorative art (as in a11y.spec.ts).
    const { violations } = await new AxeBuilder({ page }).exclude("[data-thumb]").analyze();
    const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(blocking.map((v) => v.id)).toEqual([]);
  });
}
