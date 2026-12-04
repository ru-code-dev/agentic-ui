import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { defineConfig } from "vite-plus";
import { agentProxy } from "./scripts/agent-proxy.ts";
import { devContract } from "./scripts/dev-contract.ts";
import { devSource, installedDir, packageDir } from "./scripts/dev-source.ts";
import { staleDistCheck } from "./scripts/stale-dist.ts";
import { staticRoutes } from "./scripts/static-routes.ts";

const PORT = 3458;
const appDir = fileURLToPath(new URL(".", import.meta.url));
const nodeBuiltinsStub = fileURLToPath(
  new URL("./src/validation/node-builtins.browser.ts", import.meta.url),
);

const proxy = agentProxy(process.env.AGENT_SERVER_URL);

/** PG-28: a fresh id per build / dev-server start; preview-channel messages of other builds are ignored. */
const buildId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** The kits' pages that have their own URL, for the static build's one document per route (static-routes.ts). */
const kitRoutes = async () => {
  // The kit packages' dist touches `HTMLElement` while it loads; nothing else of a browser is needed to list pages.
  globalThis.HTMLElement ??= Object as unknown as typeof HTMLElement;
  const { module } = await runnerImport<typeof import("./src/kits.ts")>(
    fileURLToPath(new URL("./src/kits.ts", import.meta.url)),
  );
  return module.KITS;
};

export default defineConfig(({ command }) => ({
  // R2-STATIC: the build is relative (`./assets/...`) so it works from any folder; the dev server serves from `/`.
  base: command === "build" ? "./" : "/",
  define: {
    "import.meta.env.BUILD_ID": JSON.stringify(buildId),
  },
  plugins: [
    react(),
    tailwindcss(),
    staleDistCheck(appDir),
    staticRoutes(kitRoutes),
    // `vp dev` only (dev-source.ts): the packages' source with hot reload, and their generated contract files kept fresh.
    devSource(appDir),
    devContract({
      atomicDir: installedDir(appDir, "atomic-a2ui"),
      playgroundDir: packageDir(appDir, "atomic-a2ui-playground"),
    }),
  ],
  resolve: {
    tsconfigPaths: true,
    dedupe: ["react", "react-dom", "@emotion/react", "@chakra-ui/react"],
    alias: { fs: nodeBuiltinsStub, path: nodeBuiltinsStub },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    environment: "jsdom",
    setupFiles: ["src/test-setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      include: ["src/**", "scripts/**"],
    },
  },
  server: { port: PORT, strictPort: true, proxy },
  preview: { port: PORT, strictPort: true, proxy },
  build: {
    // One chunk exceeds Vite's 500 kB default by design: `kit` (the whole Chakra UI v1 runtime, 506 kB).
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      input: { main: fileURLToPath(new URL("./index.html", import.meta.url)) },
      output: {
        codeSplitting: {
          groups: [
            {
              name: "kit",
              test: /node_modules[\\/](@chakra-ui|@emotion|framer-motion|@popperjs|react-remove-scroll|react-focus-lock)/,
            },
            {
              name: "a2ui",
              test: /node_modules[\\/](@a2ui|lit|@lit|zod|antlr4ng|@preact|markdown-it|redos-detector)/,
            },
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
}));
