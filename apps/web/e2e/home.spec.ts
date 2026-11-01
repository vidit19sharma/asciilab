import { gzipSync } from "node:zlib";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { waitForRender } from "./helpers.render.ts";
import { asPro, gotoAndSettle } from "./helpers.ts";

const DEMO = /^\/demo\/[1-4]\.png$/;
const pathOf = (url: string): string => new URL(url).pathname;
const heroImg = (page: Page): Locator => page.locator(".hero-art img");
const heroPre = (page: Page): Locator => page.locator(".hero-art pre");
const strip = (page: Page): Locator => page.locator("[data-strip]");
const track = (page: Page): Locator => page.locator(".home-strip-track");
/** Computed `animation-play-state` of the strip track. */
const playState = (page: Page): Promise<string> =>
  track(page).evaluate((el) => getComputedStyle(el).animationPlayState);
const transformOf = (page: Page): Promise<string> =>
  track(page).evaluate((el) => getComputedStyle(el).transform);
const cta = (page: Page): Locator => page.getByRole("link", { name: "Open the converter" }).first();

/** Computed `--p`, inherited by the hero `<pre>` from `.hero-art`. */
const progress = (page: Page): Promise<number> =>
  heroPre(page).evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--p")));

/** "end": the element's bottom at the viewport bottom; "centre": its middle at the viewport middle. */
async function scrollTo(target: Locator, edge: "end" | "centre"): Promise<void> {
  await target.evaluate((el, at) => {
    const r = el.getBoundingClientRect();
    const dy =
      at === "end" ? r.bottom - window.innerHeight : r.top + r.height / 2 - window.innerHeight / 2;
    window.scrollTo(0, window.scrollY + dy);
  }, edge);
}

test("1 hero: the demo image loads as the LCP and its ASCII arrives", async ({
  page,
  browserName,
}) => {
  await gotoAndSettle(page, "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect((await heroImg(page).getAttribute("src")) ?? "").toMatch(DEMO);
  await expect
    .poll(() => heroImg(page).evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0);
  await expect(heroPre(page)).not.toBeEmpty({ timeout: 10_000 });
  await expect(page.locator('link[rel="preload"]')).toHaveCount(0);
  if (browserName !== "chromium") return; // largest-contentful-paint entries: Chromium only
  const lcp = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        new PerformanceObserver((list) => {
          const el = (list.getEntries().at(-1) as LargestContentfulPaint | undefined)?.element;
          const hero = el?.tagName === "IMG" && el.closest(".hero-art") !== null;
          resolve(hero ? "hero img" : (el?.tagName ?? "none"));
        }).observe({ type: "largest-contentful-paint", buffered: true });
      }),
  );
  expect(lcp).toBe("hero img");
});

test("2 scrolling the hero track develops the image into ASCII", async ({ page }) => {
  await gotoAndSettle(page, "/");
  await expect(heroPre(page)).not.toBeEmpty({ timeout: 10_000 });
  expect(await progress(page)).toBeLessThanOrEqual(0.05);
  await scrollTo(page.locator(".hero-track"), "end");
  await expect.poll(() => progress(page)).toBeGreaterThanOrEqual(0.95);
});

test("3 the modes strip moves on screen, pauses on hover, Pause and off-screen", async ({
  page,
}) => {
  await gotoAndSettle(page, "/");
  expect(await playState(page)).toBe("paused"); // off-screen at the top
  await scrollTo(strip(page), "centre");
  const real = strip(page).locator("li:not([data-dup])");
  await expect(real).toHaveCount(5);
  await expect(strip(page).locator("li")).toHaveCount(10);
  for (const mode of ["tone", "edge", "braille", "blocks", "glyph"]) {
    await expect(real.and(page.locator(`[data-mode="${mode}"]`)).locator("pre")).not.toBeEmpty({
      timeout: 10_000,
    });
  }
  await page.mouse.move(0, 0);
  await expect.poll(() => playState(page)).toBe("running");
  const before = await transformOf(page);
  await expect.poll(() => transformOf(page)).not.toBe(before);
  await strip(page).hover();
  await expect.poll(() => playState(page)).toBe("paused");
  await page.mouse.move(0, 0);
  await expect.poll(() => playState(page)).toBe("running");
  await page.getByRole("button", { name: "Pause" }).click();
  await page.mouse.move(0, 0);
  await expect.poll(() => playState(page)).toBe("paused");
  await page.getByRole("button", { name: "Play" }).click();
  await page.mouse.move(0, 0);
  await expect.poll(() => playState(page)).toBe("running");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => playState(page)).toBe("paused");
});

test("4 CTA opens the converter on the same pose, transparent+invert, clean URL", async ({
  page,
}) => {
  await asPro(page); // the Background control lives in Pro
  await gotoAndSettle(page, "/");
  const src = await heroImg(page).getAttribute("src");
  const demo = page.waitForRequest((r) => DEMO.test(pathOf(r.url())));
  await cta(page).click();
  await expect(page).toHaveURL(/\/convert(\?|$)/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Image to ASCII art, in your browser",
  );
  expect(pathOf((await demo).url())).toBe(src);
  await waitForRender(page);
  // The converter's DEMO_LOOK (transparent + invert) shows in the controls, not in the URL.
  const background = page.getByRole("radiogroup", { name: "Background" });
  await expect(background.getByRole("radio", { name: "Transparent", exact: true })).toBeChecked();
  await expect(page.getByLabel("Invert", { exact: true })).toBeChecked();
  const search = await page.evaluate(() => window.location.search);
  expect(search).not.toMatch(/[?&]bg=/);
  expect(search).not.toMatch(/[?&]i=/);
});

// A fresh context per test, so the second value rules out a lucky session pick.
for (const n of [2, 3] as const) {
  test(`4b ?demo=${n} stays on / and carries to the converter`, async ({ page }) => {
    await gotoAndSettle(page, `/?demo=${n}`);
    expect(pathOf(page.url())).toBe("/");
    expect(new URL(page.url()).search).toBe(`?demo=${n}`);
    await expect(heroImg(page)).toHaveAttribute("src", `/demo/${n}.png`);
    const demo = page.waitForRequest((r) => DEMO.test(pathOf(r.url())));
    await cta(page).click();
    expect(pathOf((await demo).url())).toBe(`/demo/${n}.png`);
    await waitForRender(page);
    expect(new URL(page.url()).searchParams.has("demo")).toBe(false);
  });
}

test("5 legacy /?query links land on /convert with their settings", async ({ page }) => {
  await gotoAndSettle(page, "/?m=braille");
  expect(pathOf(page.url())).toBe("/convert");
  expect(new URL(page.url()).searchParams.get("m")).toBe("braille");
  // The Braille preset is braille + Atkinson (D13); the hash is unit-tested (D12).
  await gotoAndSettle(page, "/?m=braille&d=atkinson#top");
  expect(pathOf(page.url())).toBe("/convert");
  const style = page.getByRole("radiogroup", { name: "Style" });
  await expect(style.getByRole("radio", { name: "Braille", exact: true })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

/** Every script the page requests, including after scrolling to the end. */
async function scripts(page: Page, path: string): Promise<string[]> {
  const seen: string[] = [];
  page.on("request", (r) => {
    const p = pathOf(r.url());
    if (p.endsWith(".js")) seen.push(p);
  });
  await gotoAndSettle(page, path);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForLoadState("networkidle");
  return seen;
}

test("6 / loads no converter code; its chunk stays within 15 kB gzipped", async ({
  page,
  request,
}) => {
  const seen = await scripts(page, "/");
  const home = seen.filter((p) => /\/assets\/Home-[\w-]+\.js$/.test(p));
  expect(home).toHaveLength(1);
  expect(seen.filter((p) => /\/assets\/(?:ImageWorkspace|Landing)-/.test(p))).toEqual([]);
  const body = await (await request.get(home[0] ?? "")).body();
  expect(gzipSync(body).length).toBeLessThanOrEqual(15_000);
});

test("6b /convert loads no home code", async ({ page }) => {
  const seen = await scripts(page, "/convert");
  expect(seen.some((p) => /\/assets\/ImageWorkspace-[\w-]+\.js$/.test(p))).toBe(true);
  expect(seen.filter((p) => /\/assets\/Home-/.test(p))).toEqual([]);
});

test("7 reduced motion: fully developed hero, static scrollable strip of five", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await gotoAndSettle(page, "/");
  await expect(heroPre(page)).not.toBeEmpty({ timeout: 10_000 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await progress(page)).toBe(1);
  await scrollTo(strip(page), "centre");
  await expect(strip(page).locator("li")).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Pause" })).toHaveCount(0);
  await expect(track(page)).toHaveCSS("animation-name", "none");
  const before = await transformOf(page);
  await page.waitForTimeout(500); // a moving strip would have shifted by now
  expect(await transformOf(page)).toBe(before);
  expect(await strip(page).evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await strip(page).evaluate((el) => el.scrollBy({ left: 200 }));
  await expect.poll(() => strip(page).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
});

test("8 Glyph sits in the hero at 1280 px and is not mounted at 390 px", async ({ page }) => {
  const glyph = page.locator('section[aria-labelledby="home-h1"] pre[data-mascot]');
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoAndSettle(page, "/");
  await expect(glyph).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(glyph).toHaveCount(0);
});
