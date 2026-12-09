import { ServerOff } from "lucide-react";
import { Button } from "../components/ui/button.tsx";
import { AGENT_API_BASE } from "./endpoint.ts";
import { NO_SERVER_TITLE } from "./responses.ts";
import { useAgentServer, type AgentServer } from "./server-status.ts";

/**
 * R2-STATIC: shown by the pages that need our agent server (Agent, the Live mode of an integration) while nothing
 * answers at `api/` under the playground's folder. Everything else of the playground works without a server, and these
 * pages stay usable: a request sent anyway ends as an ordinary turn, and «Проверить снова» asks the server again.
 * The page owns the probe (`useAgentServer`), so it can hold back its own requests while there is no server.
 */
export function NoServerNotice({ server: { state, recheck } }: { server: AgentServer }) {
  if (state !== "down") return null;
  return (
    <div
      role="status"
      data-testid="no-agent-server"
      className="flex shrink-0 items-start gap-2.5 border-b bg-info/[0.07] px-4 py-2.5 text-[12.5px]"
    >
      <ServerOff className="mt-0.5 size-4 shrink-0 text-info-foreground" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-medium text-info-foreground">{NO_SERVER_TITLE}</p>
        <p className="text-muted-foreground">
          По адресу <code className="font-mono">{AGENT_API_BASE}/</code> никто не отвечает.
          Остальное работает без сервера (docs/server/DEPLOY.md).
        </p>
      </div>
      <Button size="xs" variant="ghost" onClick={recheck}>
        Проверить снова
      </Button>
    </div>
  );
}

/** The notice with a probe of its own, for a page that needs nothing else from it (the Live mode of an integration). */
export function ProbedNoServerNotice() {
  return <NoServerNotice server={useAgentServer()} />;
}
