import type { Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../agent/serve-agent.sh", import.meta.url));
const HEALTH_TRIES = 120;

export interface PrivateAgentServer {
  readonly origin: string;
  /** SIGTERM and wait: the server's own shutdown stops its agents (A5-07). */
  stop(): Promise<void>;
}

const exited = (child: ChildProcess) =>
  new Promise<void>((resolve) => {
    if (child.exitCode !== null) resolve();
    else child.once("exit", () => resolve());
  });

/**
 * An agent server of this spec's own (the real server process on the fake agent, `e2e/agent/serve-agent.sh`; with
 * `real`, on the real CLI and the machine's test LLM, tier 4) on `port`: a spec that restarts the server mid-chat
 * runs it here, never the shared one of the other workers.
 */
export async function privateAgentServer(port: number, real = false): Promise<PrivateAgentServer> {
  const child = spawn("bash", [SCRIPT], {
    env: {
      ...process.env,
      AGENT_E2E_PORT: String(port),
      ...(real ? { AGENT_E2E_REAL: "1" } : {}),
    },
    stdio: "ignore",
  });
  const origin = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < HEALTH_TRIES; attempt += 1) {
    const ok = await fetch(`${origin}/api/health`)
      .then((response) => response.ok)
      .catch(() => false);
    if (ok) break;
    if (child.exitCode !== null) throw new Error(`the agent server on ${port} exited early`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return {
    origin,
    async stop() {
      child.kill("SIGTERM");
      await exited(child);
    },
  };
}

/** Every `/api` request of the page goes to `origin` (answered through the test runner, so no CORS). */
export async function routeAgentTo(page: Page, origin: string): Promise<void> {
  await page.route("**/api/**", async (route) => {
    const url = route
      .request()
      .url()
      .replace(/^https?:\/\/[^/]+/, origin);
    const response = await route.fetch({ url, timeout: 120_000 });
    return route.fulfill({ response });
  });
}
