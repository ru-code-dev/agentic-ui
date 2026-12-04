import { defineConfig } from "tsdown";
import { rawText } from "./scripts/raw-text.ts";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    tooling: "scripts/tooling.ts",
    "raw-text": "scripts/raw-text.ts",
  },
  format: "esm",
  plugins: [rawText],
  dts: true,
  sourcemap: false,
  clean: true,
  outDir: "dist",
  onSuccess: "unrun scripts/catalog.ts",
});
