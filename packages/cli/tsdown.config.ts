import { defineConfig, type UserConfig } from "tsdown";

// tsdown preserves the `#!/usr/bin/env node` shebang of the entry file.
const config: UserConfig = defineConfig({
  entry: ["src/cli.ts"],
  format: "esm",
  platform: "node",
  fixedExtension: false,
  clean: true,
  dts: false,
  deps: { neverBundle: ["sharp", "@asciilab/engine"] },
});

export default config;
