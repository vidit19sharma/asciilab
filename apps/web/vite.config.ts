import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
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

const config: ViteUserConfig = defineConfig({
  plugins: [react(), tailwindcss(), cspHeadersPlugin(headersPath), seoFilesPlugin(siteUrl)],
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
