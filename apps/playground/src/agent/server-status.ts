import { useEffect, useState } from "react";
import { AGENT_API_BASE, agentUrl } from "./endpoint.ts";
import { field } from "./http.ts";

/** A probe that gets no answer in this time counts as "no server" (a hanging proxy never leaves a spinner). */
export const PROBE_TIMEOUT_MS = 5000;

/**
 * R2-STATIC: is an agent server behind `base`? `GET {base}/health` answers the server's own JSON (it names its
 * `contractVersion`, errors included); no connection, a static host's 404 page or any other body means no server.
 */
export async function agentServerUp(
  base: string = AGENT_API_BASE,
  signal?: AbortSignal,
): Promise<boolean> {
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(agentUrl("health", {}, base), {
      signal: signal === undefined ? giveUp.signal : AbortSignal.any([signal, giveUp.signal]),
    });
    const body: unknown = await response.json().catch(() => undefined);
    return field(body, "contractVersion") !== undefined;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** The probe of the page that mounts this: `down` shows the "no agent server" notice; `recheck` asks again. */
export function useAgentServer(base: string = AGENT_API_BASE) {
  const [state, setState] = useState<"checking" | "up" | "down">("checking");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    void agentServerUp(base, abort.signal).then((up) => {
      if (!abort.signal.aborted) setState(up ? "up" : "down");
    });
    return () => abort.abort();
  }, [base, attempt]);
  return {
    state,
    recheck: () => {
      setState("checking");
      setAttempt((count) => count + 1);
    },
  };
}

/** What `useAgentServer` returns: the probe's state and the way to ask again. */
export type AgentServer = ReturnType<typeof useAgentServer>;
