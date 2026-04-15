import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/extension.ts"],
  format: ["cjs"],
  target: "node20",
  external: ["vscode"],
  noExternal: ["@open-to-cli/cli", "shell-quote"],
  clean: true,
});
