import { expect, test } from "@playwright/test";
import { gotoAndSettle } from "./helpers.ts";

let consoleMessages: string[] = [];

test.beforeEach(({ page }) => {
  consoleMessages = [];
  page.on("console", (m) => consoleMessages.push(m.text()));
});

test.afterEach(() => {
  const violations = consoleMessages.filter(
    (m) => m.includes("Refused to") || m.includes("Content Security Policy"),
  );
  expect(violations).toEqual([]);
});

test("header shows the [a.] asciilab lockup, tabs and privacy badge", async ({ page }) => {
  await gotoAndSettle(page, "/convert");
  const header = page.getByRole("banner");
  const home = header.getByRole("link", { name: "asciilab", exact: true });
  await expect(home).toBeVisible();
  await expect(home).toHaveAttribute("href", "/");
  await expect(home.locator(".brand-mark")).toHaveText("[a.]");
  await expect(home).toHaveText("[a.]asciilab");
  await expect(header.getByRole("tab", { name: "Image" })).toHaveAttribute("aria-selected", "true");
  await expect(header.getByRole("tab", { name: "Text" })).toBeVisible();
  await expect(header.getByText("Runs on your device. Nothing is uploaded.")).toBeVisible();
});

test("footer signs off with the [a.] asciilab lockup alone, no Glyph mark", async ({ page }) => {
  await gotoAndSettle(page, "/convert");
  const footer = page.getByRole("contentinfo");
  const home = footer.getByRole("link", { name: "asciilab", exact: true });
  await expect(home).toBeVisible();
  await expect(home).toHaveText("[a.]asciilab");
  await expect(footer.locator(".brand-mark")).toHaveCount(1);
  await expect(footer.locator("pre")).toHaveCount(0);
});

test("at 390 px the header fits with room to spare; the privacy dot returns at md", async ({
  page,
}) => {
  const privacy = page.getByRole("banner").locator('a[href="/privacy"]');
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoAndSettle(page, "/convert");
  await expect(privacy).toBeHidden();
  const fit = await page.locator("header").evaluate((header) => {
    const row = header.firstElementChild as HTMLElement;
    const tabs = row.querySelector('[role="tablist"]')?.getBoundingClientRect();
    const trailing = row.lastElementChild?.getBoundingClientRect();
    const controls = [...row.querySelectorAll("a, button")].filter((el) => el.checkVisibility());
    return {
      right: Math.max(...controls.map((el) => el.getBoundingClientRect().right)),
      // ml-auto hides the slack: it is the trailing group's offset beyond the row's gap-3.
      spare: (trailing?.left ?? 0) - (tabs?.right ?? 0) - 12,
    };
  });
  expect(fit.right).toBeLessThanOrEqual(390 - 16); // inside the 16 px gutter
  expect(fit.spare).toBeGreaterThanOrEqual(8);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(privacy).toBeVisible();
});

test("tabs control the existing #main region", async ({ page }) => {
  await gotoAndSettle(page, "/convert");
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(2);
  for (const tab of await tabs.all()) await expect(tab).toHaveAttribute("aria-controls", "main");
  await expect(page.locator("#main")).toHaveCount(1);
});

test("unknown path is noindex without canonical", async ({ page }) => {
  await gotoAndSettle(page, "/nope");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
});

test("clicking the Text tab navigates to /text", async ({ page }) => {
  await gotoAndSettle(page, "/convert");
  await page.getByRole("tab", { name: "Text" }).click();
  await expect(page).toHaveURL(/\/text$/);
  await expect(page.getByRole("tab", { name: "Text" })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveTitle("Text to ASCII banner (FIGlet) — asciilab");
});

test("deep link /privacy renders the privacy page", async ({ page }) => {
  await gotoAndSettle(page, "/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
});

test("deep link /about renders the about page", async ({ page }) => {
  await gotoAndSettle(page, "/about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("About");
});

test("unknown path renders not found", async ({ page }) => {
  await gotoAndSettle(page, "/nope");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
});

test("theme toggle cycles, persists and survives reload", async ({ page }) => {
  await gotoAndSettle(page, "/");
  const html = page.locator("html");
  const before = await html.getAttribute("data-theme");
  await page.getByRole("button", { name: "Theme: system" }).click();
  await expect(page.getByRole("button", { name: "Theme: dark" })).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Theme: dark" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => localStorage.getItem("asciilab.theme"))).toBe("light");
  expect(before).not.toBeNull();
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Theme: light" })).toBeVisible();
});

test("preview serves the CSP header", async ({ page }) => {
  const res = await page.goto("/");
  const csp = res?.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("connect-src 'self' https://cloudflareinsights.com");
});

test("at 390px the docked export bar leaves the footer's last link clickable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoAndSettle(page, "/convert");
  const last = page.locator("footer a").last();
  // The landing mounts on first scroll and grows the page: re-scroll until the end holds.
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const hit = await last.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return at !== null && el.contains(at);
    });
    expect(hit).toBe(true);
  }).toPass();
});

test("the wordmark goes home; the Image tab opens the converter", async ({ page }) => {
  await gotoAndSettle(page, "/text");
  const header = page.getByRole("banner");
  const image = header.getByRole("tab", { name: "Image" });
  await expect(header.getByRole("link", { name: "asciilab" })).toHaveAttribute("href", "/");
  await image.click();
  await expect(page).toHaveURL(/\/convert$/);
  await expect(image).toHaveAttribute("aria-selected", "true");
  await header.getByRole("link", { name: "asciilab" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(image).toHaveAttribute("aria-selected", "false");
});
