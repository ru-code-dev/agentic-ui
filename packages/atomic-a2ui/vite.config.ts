import { fileURLToPath } from "node:url";
import { defaultExclude, defineConfig } from "vite-plus";

const SNAPSHOTS = "tests/src/components/snapshots.test.tsx";

const testRegistry = (name: string) => ({
  find: new RegExp(`^.*/${name}\\.generated\\.ts$`),
  replacement: fileURLToPath(new URL(`tests/components/${name}.ts`, import.meta.url)),
});

export default defineConfig({
  resolve: { dedupe: ["react", "react-dom"] },
  test: {
    environment: "jsdom",
    setupFiles: ["tests/polyfills.ts", "tests/setup.ts"],
    projects: [
      {
        extends: true,
        resolve: { alias: [testRegistry("schemas"), testRegistry("components")] },
        test: {
          name: "unit",
          include: ["tests/**/*.test.{ts,tsx}"],
          exclude: [...defaultExclude, SNAPSHOTS],
        },
      },
      { extends: true, test: { name: "components", include: [SNAPSHOTS] } },
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      include: ["src/**", "scripts/**"],
      thresholds: {
        "{src/*,src/!(components)/**,scripts/**}": {
          lines: 100,
          branches: 100,
          functions: 100,
          statements: 100,
        },
      },
    },
  },
});
