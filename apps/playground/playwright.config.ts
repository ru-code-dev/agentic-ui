import { defineConfig, devices } from "@playwright/test";

const PORT = 3458;
// The preview server binds 127.0.0.1; probing `localhost` may try ::1 first and stall for minutes.
const ORIGIN = `http://127.0.0.1:${PORT}`;
/** P8: the real agent server process on the deterministic fake ACP agent (e2e/agent/serve-agent.sh). */
const AGENT_PORT = 8790;
const AGENT_SERVER = `http://127.0.0.1:${AGENT_PORT}`;

const desktop = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } };
const NOT_IN_CHROMIUM = /(agent-real|integration-real)\.spec\.ts$/;

/**
 * e2e runs against the production build, served statically like a user would get it (`vp preview` serves the folder
 * like a plain static host); static-offline.spec.ts serves the same folder under a sub-path with its own host.
 */
export default defineConfig({
  testDir: "e2e",
  // The specs are `*.spec.ts`; `e2e/support/*.test.ts` are unit tests of the helpers (vite.config.ts `test.include`).
  testMatch: /\.spec\.ts$/,
  // SV-C18: test artifacts (traces, error contexts) are temp data in WORKFLOW/, not in the app folder.
  outputDir: "../../WORKFLOW/tmp/playwright-results",
  forbidOnly: true,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: ORIGIN, permissions: ["clipboard-read", "clipboard-write"] },
  projects: [{ name: "chromium", testIgnore: NOT_IN_CHROMIUM, use: desktop }],
  webServer: [
    {
      command: "vp build && vp preview",
      env: { AGENT_SERVER_URL: AGENT_SERVER },
      url: ORIGIN,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: "bash e2e/agent/serve-agent.sh",
      env: { AGENT_E2E_PORT: String(AGENT_PORT) },
      url: `${AGENT_SERVER}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      // A5-07: SIGTERM, so the server's own shutdown stops its agents (Playwright's default is SIGKILL)
      gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    },
  ],
});
