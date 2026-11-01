import type { Plugin } from "vite";

export const SITEMAP_PATHS: readonly string[] = ["/", "/convert", "/text", "/privacy", "/about"];

export function robotsTxt(siteUrl: string): string {
  return `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

export function sitemapXml(siteUrl: string, lastmod: string): string {
  const urls = SITEMAP_PATHS.map(
    (p) => `  <url><loc>${siteUrl}${p}</loc><lastmod>${lastmod}</lastmod></url>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** `siteUrl` without trailing slashes; throws when unset so a build never ships `Sitemap: /sitemap.xml`. */
export function normalizeSiteUrl(siteUrl: string | undefined): string {
  const url = (siteUrl ?? "").trim().replace(/\/+$/, "");
  if (url === "") {
    throw new Error(
      "VITE_SITE_URL is empty: set it (e.g. https://asciilab.dev) to build robots.txt and sitemap.xml",
    );
  }
  return url;
}

/** Emits robots.txt and sitemap.xml for `siteUrl` into the build output. */
export function seoFilesPlugin(siteUrl: string | undefined): Plugin {
  return {
    name: "asciilab-seo-files",
    apply: "build",
    generateBundle() {
      const url = normalizeSiteUrl(siteUrl);
      const lastmod = new Date().toISOString().slice(0, 10);
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robotsTxt(url) });
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemapXml(url, lastmod) });
    },
  };
}
