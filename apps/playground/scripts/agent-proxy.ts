import type { ProxyOptions } from "vite";

/**
 * Where `vp dev` / `vp preview` forward the Agent page's same-origin `/api` (its AGENT_API_BASE,
 * src/agent/endpoint.ts): `url` (the AGENT_SERVER_URL), the agent server's default address when it is not set. The
 * empty string says there is no agent server (`pnpm dev` without a Python 3.13): nothing is forwarded, `/api` is
 * answered like on a static host and the page says "no agent server", with no proxy error in the terminal.
 */
export function agentProxy(url = "http://127.0.0.1:8787"): Record<string, ProxyOptions> {
  return url === "" ? {} : { "/api": { target: url, changeOrigin: false } };
}
