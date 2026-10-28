import { defineConfig, type ViteUserConfig } from "vitest/config";

const config: ViteUserConfig = defineConfig({
  test: {
    include: ["test/**/*.test.ts", "test/**/*.spec.ts"],
    globalSetup: ["test/global-setup.ts"],
    testTimeout: 20_000,
  },
});

export default config;
