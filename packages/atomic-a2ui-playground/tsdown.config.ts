import { defineConfig } from "tsdown";
import { rawText } from "atomic-a2ui/raw-text";
import contract from "atomic-a2ui/contract-version.json" with { type: "json" };
import { fonts } from "./scripts/fonts.ts";

export default defineConfig({
  entry: { index: "src/index.ts" },
  format: "esm",
  plugins: [rawText, fonts],
  define: { "import.meta.env.CONTRACT_VERSION": JSON.stringify(contract.contractVersion) },
  dts: true,
  sourcemap: false,
  clean: true,
  outDir: "dist",
  onSuccess: "unrun scripts/write-routes.ts",
});
