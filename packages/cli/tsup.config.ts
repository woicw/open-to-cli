import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: { index: "src/index.ts" },
    format: ["esm"],
    target: "node20",
    clean: true,
    banner: { js: "#!/usr/bin/env node" },
  },
  {
    entry: { lib: "src/lib.ts" },
    format: ["esm"],
    target: "node20",
    dts: true,
    clean: false,
  },
]);
