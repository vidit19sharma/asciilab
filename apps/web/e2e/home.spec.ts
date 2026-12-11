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

const scrollLeft = (page: Page): Promise<number> => strip(page).evaluate((el) => el.scrollLeft);
/** Left edge of the first real tile, in viewport px. */
const firstTileLeft = (page: Page): Promise<number> =>
  strip(page)
    .locator("li:not([data-dup])")
    .first()
    .evaluate((el) => el.getBoundingClientRect().left);
/** Modes whose tile sits fully inside the strip viewport. */
const modesInView = (page: Page): Promise<string[]> =>
  strip(page).evaluate((s) => {
    const r = s.getBoundingClientRect();
    return [...s.querySelectorAll<HTMLElement>("li")]
      .filter((li) => {
        const t = li.querySelector("figure")?.getBoundingClientRect();
        return t !== undefined && t.left >= r.left - 1 && t.right <= r.right + 1;
      })
      .map((li) => li.dataset.mode ?? "");
  });

test("3b keyboard: focus or Pause turns the strip into a scroller without a jump", async ({
  page,
}) => {
  await gotoAndSettle(page, "/");
  await scrollTo(strip(page), "centre");
  await page.mouse.move(0, 0);
  await expect.poll(() => transformOf(page)).not.toBe("none");
  // Freeze by hover, then hand over to keyboard focus: the tiles must not move.
  await strip(page).hover();
  await expect.poll(() => playState(page)).toBe("paused");
  const frozen = await firstTileLeft(page);
  await page.keyboard.press("Shift");
  await strip(page).evaluate((el) => el.focus({ focusVisible: true } as FocusOptions));
  await expect(strip(page)).toHaveAttribute("data-browsing", "");
  await page.waitForTimeout(300); // let any snap settle
  expect(Math.abs((await firstTileLeft(page)) - frozen)).toBeLessThan(1);
  await page.mouse.move(0, 0);
  expect(await playState(page)).toBe("paused");
  const start = await scrollLeft(page);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => scrollLeft(page)).toBeGreaterThan(start);
  // Blur: the marquee takes over again.
  await page.getByRole("button", { name: "Pause" }).focus();
  await expect(strip(page)).not.toHaveAttribute("data-browsing", "");
  await expect.poll(() => playState(page)).toBe("running");
  // Pause: browsable without focus; arrows still work once the strip is focused.
  await page.getByRole("button", { name: "Pause" }).press("Enter");
  await expect(strip(page)).toHaveAttribute("data-browsing", "");
  await page.keyboard.press("Tab");
  await expect(strip(page)).toBeFocused();
  const paused = await scrollLeft(page);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => scrollLeft(page)).toBeGreaterThan(paused);
});

test("3c phone: all five captions are reachable by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoAndSettle(page, "/");
  await scrollTo(strip(page), "centre");
  await page.getByRole("button", { name: "Pause" }).press("Enter");
  await page.keyboard.press("Tab");
  await expect(strip(page)).toBeFocused();
  await page.keyboard.press("Home");
  await expect.poll(() => scrollLeft(page)).toBeLessThan(2);
  const seen = new Set(await modesInView(page));
  for (let i = 0; i < 4; i++) {
    const before = await scrollLeft(page);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => scrollLeft(page)).toBeGreaterThan(before + 50);
    await page.waitForTimeout(400); // smooth scroll + snap settle
    for (const m of await modesInView(page)) seen.add(m);
  }
  expect([...seen].sort()).toEqual(["blocks", "braille", "edge", "glyph", "tone"]);
  const captions = strip(page).locator("li:not([data-dup]) figcaption");
  await expect(captions).toHaveCount(5);
});

/** First tile fully inside the strip viewport: its mode and left edge. */
const firstInView = (page: Page): Promise<{ mode: string; left: number }> =>
  strip(page).evaluate((s) => {
    const r = s.getBoundingClientRect();
    for (const li of s.querySelectorAll<HTMLElement>("li")) {
      const t = li.querySelector("figure")?.getBoundingClientRect();
      if (t !== undefined && t.left >= r.left - 1 && t.right <= r.right + 1)
        return { mode: li.dataset.mode ?? "", left: t.left };
    }
    return { mode: "", left: Number.NaN };
  });
const twoFrames = (page: Page): Promise<void> =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );

/**
 * The first tile in view after a resume from `fromScroll`, plus the px the marquee has legitimately
 * drifted since that resume (≈15–20 px/s): `resumeFrom` seeks to `fromScroll`, so the elapsed
 * animation time since that seek is the drift. Read in one task so both share one frame.
 */
const afterResume = (
  page: Page,
  fromScroll: number,
): Promise<{ mode: string; left: number; drift: number }> =>
  strip(page).evaluate((s, from) => {
    const track = s.querySelector<HTMLElement>(".home-strip-track");
    const anim = track
      ?.getAnimations()
      .find((a) => (a as CSSAnimation).animationName === "home-marquee");
    const duration = Number(anim?.effect?.getTiming().duration);
    const cycle = (track?.scrollWidth ?? 0) / 2;
    const seek = ((from % cycle) / cycle) * duration;
    const elapsed = Number(anim?.currentTime) - seek;
    // Normalise a wrap past the cycle end into a small positive elapsed time.
    const wrapped = ((((elapsed + duration / 2) % duration) + duration) % duration) - duration / 2;
    const r = s.getBoundingClientRect();
    for (const li of s.querySelectorAll<HTMLElement>("li")) {
      const t = li.querySelector("figure")?.getBoundingClientRect();
      if (t !== undefined && t.left >= r.left - 1 && t.right <= r.right + 1)
        return { mode: li.dataset.mode ?? "", left: t.left, drift: (wrapped / duration) * cycle };
    }
    return { mode: "", left: Number.NaN, drift: 0 };
  }, fromScroll);

test("3d phone: resuming keeps the browsed position (blur and Play)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoAndSettle(page, "/");
  await scrollTo(strip(page), "centre");
  await page.mouse.move(0, 0);
  const pause = page.getByRole("button", { name: "Pause" });
  // Flow 1: keyboard focus → Home → 4 × ArrowRight → Tab away.
  await pause.focus();
  await page.keyboard.press("Tab");
  await expect(strip(page)).toHaveAttribute("data-browsing", "");
  await page.keyboard.press("Home");
  for (let i = 0; i < 4; i++) {
    const before = await scrollLeft(page);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => scrollLeft(page)).toBeGreaterThan(before + 50);
  }
  await page.waitForTimeout(600); // smooth scroll + snap settle
  const browsed = await firstInView(page);
  const browsedScroll = await scrollLeft(page);
  expect(browsed.mode).toBe("glyph");
  await page.keyboard.press("Tab");
  await expect(strip(page)).not.toHaveAttribute("data-browsing", "");
  await twoFrames(page);
  const resumed = await afterResume(page, browsedScroll);
  expect(resumed.mode).toBe("glyph");
  expect(Math.abs(resumed.left - (browsed.left - resumed.drift))).toBeLessThanOrEqual(1.5);
  // Flow 2: Pause → browse → Play.
  await pause.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(600);
  const paused = await firstInView(page);
  const pausedScroll = await scrollLeft(page);
  await page.keyboard.press("Shift+Tab");
  await page.getByRole("button", { name: "Play" }).press("Enter");
  await expect(strip(page)).not.toHaveAttribute("data-browsing", "");
  await twoFrames(page);
  const played = await afterResume(page, pausedScroll);
  expect(played.mode).toBe(paused.mode);
  expect(Math.abs(played.left - (paused.left - played.drift))).toBeLessThanOrEqual(1.5);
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

const heroMark = (page: Page): Locator => page.locator(".hero-mark");
/** Font metrics in em (font units / 1000): JetBrains Mono 700 bracket ink, its `[` left side
 *  bearing, Geist cap height. */
const BRACKET_EM = 0.94;
const BEARING_EM = 0.1845;
const CAP_EM = 0.71;

for (const [width, height] of [
  [1280, 800],
  [390, 844],
] as const) {
  test(`8 at ${width} px the [a.] mark sits above the h1, ink on its left edge, brackets as tall as its capitals; no Glyph on /`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await gotoAndSettle(page, "/");
    await expect(heroMark(page)).toHaveText("[a.]");
    await expect(heroMark(page)).toBeVisible();
    const h1 = await page.getByRole("heading", { level: 1 }).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, size: Number.parseFloat(getComputedStyle(el).fontSize) };
    });
    const mark = await heroMark(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        bottom: r.bottom,
        size: Number.parseFloat(getComputedStyle(el).fontSize),
      };
    });
    expect(mark.bottom).toBeLessThanOrEqual(h1.top);
    expect(Math.abs(mark.left + BEARING_EM * mark.size - h1.left)).toBeLessThan(1);
    expect(Math.abs(BRACKET_EM * mark.size - CAP_EM * h1.size)).toBeLessThanOrEqual(1.5);
    await expect(page.locator('pre[data-size="64"]')).toHaveCount(0);
    await expect(page.locator("pre[data-mascot]")).toHaveCount(0);
  });
}

test("8b the hero ASCII is accent ink; the strip tiles stay text ink", async ({ page }) => {
  await gotoAndSettle(page, "/");
  await expect(heroPre(page)).not.toBeEmpty({ timeout: 10_000 });
  await expect(strip(page).locator("li:not([data-dup]) pre")).toHaveCount(5, { timeout: 10_000 });
  const colours = await page.evaluate(() => {
    const probe = (token: string): string => {
      const el = document.createElement("i");
      el.style.color = `var(${token})`;
      document.body.append(el);
      const c = getComputedStyle(el).color;
      el.remove();
      return c;
    };
    const colour = (sel: string): string => {
      const el = document.querySelector(sel);
      return el === null ? "" : getComputedStyle(el).color;
    };
    return {
      hero: colour(".hero-art pre"),
      tile: colour("[data-strip] li pre"),
      accent: probe("--accent"),
      text: probe("--text"),
    };
  });
  expect(colours.hero).toBe(colours.accent);
  expect(colours.tile).toBe(colours.text);
});

const TYPE_EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const typeIn = (name: string, delay: number) => ({
  name,
  delay,
  duration: 160,
  iterations: 1,
  easing: TYPE_EASE,
});

test("8c the mark types in [ a . ] at 60/120/180/240 ms, 160 ms each; the dot blinks every 8 s", async ({
  page,
}) => {
  await gotoAndSettle(page, "/");
  const runs = await heroMark(page).evaluate((el) =>
    [...el.children].map((span) =>
      span.getAnimations().map((a) => {
        const effect = a.effect as KeyframeEffect;
        const t = effect.getComputedTiming();
        return {
          name: (a as CSSAnimation).animationName,
          delay: Number(t.delay),
          duration: Number(t.duration),
          iterations: t.iterations,
          // CSS animations put animation-timing-function on each keyframe (the effect is linear).
          easing: [...new Set(effect.getKeyframes().map((k) => k.easing))].join(" | "),
        };
      }),
    ),
  );
  expect(runs.map((glyph) => glyph.filter((a) => a.iterations === 1))).toEqual([
    [typeIn("mark-type", 60)],
    [typeIn("mark-type", 120)],
    [typeIn("mark-dot", 180)],
    [typeIn("mark-type", 240)],
  ]);
  const blink = {
    name: "mark-blink",
    delay: 400,
    duration: 8000,
    iterations: Number.POSITIVE_INFINITY,
    easing: "ease-in-out",
  };
  expect(runs.map((glyph) => glyph.filter((a) => a.iterations !== 1))).toEqual([
    [],
    [],
    [blink],
    [],
  ]);
});

test("8d reduced motion: the mark is static and fully drawn from the first frame", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await gotoAndSettle(page, "/");
  const glyphs = heroMark(page).locator("span");
  await expect(glyphs).toHaveCount(4);
  for (const glyph of await glyphs.all()) {
    await expect(glyph).toHaveCSS("animation-name", "none");
    await expect(glyph).toHaveCSS("opacity", "1");
  }
});
