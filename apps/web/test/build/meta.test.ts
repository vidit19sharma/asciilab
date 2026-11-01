import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { strings } from "../../src/strings.ts";

const head = new DOMParser().parseFromString(
  readFileSync(join(import.meta.dirname, "../../index.html"), "utf8"),
  "text/html",
).head;

const meta = (attr: "property" | "name", key: string): string | null =>
  head.querySelector(`meta[${attr}="${key}"]`)?.getAttribute("content") ?? null;

test("static <title> and description match the home page (/) so crawlers and the tab agree", () => {
  expect(head.querySelector("title")?.textContent).toBe(strings.home.title);
  expect(meta("name", "description")).toBe(strings.home.description);
});

test("social cards: Open Graph and Twitter tags for a 1200×630 large image", () => {
  expect(meta("property", "og:title")).toBe(strings.home.title);
  expect(meta("property", "og:description")).toBe(strings.home.description);
  expect(meta("name", "twitter:title")).toBe(strings.home.title);
  expect(meta("name", "twitter:description")).toBe(strings.home.description);
  expect(meta("property", "og:image")).toBe("%VITE_SITE_URL%/og.png");
  expect(meta("property", "og:image:width")).toBe("1200");
  expect(meta("property", "og:image:height")).toBe("630");
  expect(meta("name", "twitter:card")).toBe("summary_large_image");
  expect(meta("name", "twitter:image")).toBe("%VITE_SITE_URL%/og.png");
});

test("canonical link is the site URL placeholder Vite substitutes at build", () => {
  expect(head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
    "%VITE_SITE_URL%/",
  );
});
