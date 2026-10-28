import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type ViteUserConfig } from "vitest/config";
import { cspHeadersPlugin } from "./src/build/headers.ts";

const headersPath = fileURLToPath(new URL("./public/_headers", import.meta.url));

const config: ViteUserConfig = defineConfig({
  plugins: [react(), tailwindcss(), cspHeadersPlugin(headersPath)],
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
