import { defineConfig, type ViteUserConfig } from "vitest/config";

const config: ViteUserConfig = defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**"],
      exclude: ["src/figlet/fonts.generated.ts", "src/data/**"],
      thresholds: { lines: 90 },
    },
  },
});

export default config;
