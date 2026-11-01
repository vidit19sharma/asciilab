import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { defineConfig, type ViteUserConfig } from "vitest/config";
import { cspHeadersPlugin } from "./src/build/headers.ts";
import { seoFilesPlugin } from "./src/build/seo.ts";

const headersPath = fileURLToPath(new URL("./public/_headers", import.meta.url));

// The SEO plugin only runs on `vite build`, whose mode is production; it throws if this is unset.
const siteUrl = loadEnv(
  "production",
  fileURLToPath(new URL(".", import.meta.url)),
  "VITE_",
).VITE_SITE_URL;

/**
 * Emits `convert.html` (served for `/convert` by Pages and `vite preview` ahead of the SPA
 * fallback): index.html plus modulepreload links for the converter chunk, so it downloads with
 * the entry instead of after it. `/` keeps index.html, which never names the converter.
 */
function convertHtmlPlugin(): Plugin {
  return {
    name: "asciilab-convert-html",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter((c) => c.type === "chunk");
      const entry = chunks.find((c) => c.isEntry);
      const image = chunks.find((c) => c.facadeModuleId?.endsWith("/ImageWorkspace.tsx") === true);
      const html = bundle["index.html"];
      if (entry === undefined || image === undefined || html?.type !== "asset") {
        throw new Error("convert.html: entry, ImageWorkspace chunk or index.html missing");
      }
      const links = [image.fileName, ...image.imports]
        .filter((f) => f !== entry.fileName && !entry.imports.includes(f))
        .map((f) => `<link rel="modulepreload" fetchpriority="low" crossorigin href="/${f}">`)
        .join("");
      this.emitFile({
        type: "asset",
        fileName: "convert.html",
        source: String(html.source).replace("</head>", `${links}</head>`),
      });
    },
  };
}

const config: ViteUserConfig = defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cspHeadersPlugin(headersPath),
    seoFilesPlugin(siteUrl),
    convertHtmlPlugin(),
  ],
  // Resolve the engine from source: its dist is one module, so Rollup would put every binding
  // used by any chunk (incl. ~230 KB of FIGlet fonts for the lazy /text route) in the entry.
  resolve: {
    alias: {
      "@asciilab/engine": fileURLToPath(
        new URL("../../packages/engine/src/index.ts", import.meta.url),
      ),
    },
  },
  worker: { format: "es" },
  // CSP `font-src 'self'` forbids data: fonts, so never inline them.
  build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
  test: {
    environment: "happy-dom",
    environmentOptions: {
      happyDOM: {
        settings: { disableJavaScriptFileLoading: true, handleDisabledFileLoadingAsSuccess: true },
      },
    },
    include: ["test/**/*.test.{ts,tsx}"],
    exclude: ["e2e/**"],
  },
});

export default config;
