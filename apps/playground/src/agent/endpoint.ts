import { toUrlPath } from "../app/base-path.ts";
import { agentUrl as baseUrl } from "./http.ts";

/**
 * SV-C12: the one place that names the agent server: `api/` under the folder the playground is deployed in
 * (`/api` at the server root, `/atomic-a2ui/playground/api` for a copy in a subfolder), same origin. The host
 * forwards that one path to the agent server (docs/server/DEPLOY.md; `vp dev` / `vp preview` proxy `/api` to
 * AGENT_SERVER_URL). Another origin: put its absolute URL here (`https://someserver.com/agent-api`; the server
 * must list this origin in `server.cors_origins`).
 */
export const AGENT_API_BASE = toUrlPath("/api");

/** `{base}/<endpoint>` with optional query parameters, for a path or an absolute base. */
export const agentUrl = (
  endpoint: string,
  query: Readonly<Record<string, string>> = {},
  base: string = AGENT_API_BASE,
): string => baseUrl(base, endpoint, query);
