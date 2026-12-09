import { defineConfig } from "vite-plus";
import contract from "atomic-a2ui/contract-version.json" with { type: "json" };

export default defineConfig({
  define: { "import.meta.env.CONTRACT_VERSION": JSON.stringify(contract.contractVersion) },
  resolve: { dedupe: ["react", "react-dom"] },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    setupFiles: ["tests/polyfills.ts", "tests/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      include: ["src/**"],
    },
  },
});
