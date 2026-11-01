import { expect, test } from "vitest";
import { normalizeSiteUrl, robotsTxt, sitemapXml } from "../../src/build/seo.ts";

const SITE = "https://example.test";

test("robots.txt allows everything and points at the sitemap", () => {
  expect(robotsTxt(SITE)).toBe(
    "User-agent: *\nAllow: /\nSitemap: https://example.test/sitemap.xml\n",
  );
});

test("sitemap.xml lists every indexable route with the build date", () => {
  const xml = sitemapXml(SITE, "2026-10-28");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs).toEqual([
    "https://example.test/",
    "https://example.test/convert",
    "https://example.test/text",
    "https://example.test/privacy",
    "https://example.test/about",
  ]);
  expect(xml.match(/<lastmod>2026-10-28<\/lastmod>/g)).toHaveLength(5);
  expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
});

test.each([undefined, "", "  ", "/"])("an unset site URL (%j) fails the build loudly", (url) => {
  expect(() => normalizeSiteUrl(url)).toThrow(/VITE_SITE_URL is empty/);
});

test("a site URL loses its trailing slashes", () => {
  expect(normalizeSiteUrl("https://example.test//")).toBe(SITE);
});
