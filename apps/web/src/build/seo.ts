import type { Plugin } from "vite";

export const SITEMAP_PATHS: readonly string[] = ["/", "/text", "/privacy", "/about"];

export function robotsTxt(siteUrl: string): string {
  return `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

export function sitemapXml(siteUrl: string, lastmod: string): string {
  const urls = SITEMAP_PATHS.map(
    (p) => `  <url><loc>${siteUrl}${p}</loc><lastmod>${lastmod}</lastmod></url>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Emits robots.txt and sitemap.xml for `siteUrl` (no trailing slash) into the build output. */
export function seoFilesPlugin(siteUrl: string): Plugin {
  const url = siteUrl.replace(/\/+$/, "");
  return {
    name: "asciilab-seo-files",
    apply: "build",
    generateBundle() {
      const lastmod = new Date().toISOString().slice(0, 10);
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robotsTxt(url) });
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemapXml(url, lastmod) });
    },
  };
}
