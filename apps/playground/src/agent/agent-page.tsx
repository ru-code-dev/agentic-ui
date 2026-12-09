import { SquarePen } from "lucide-react";
import { useEffect, useState } from "react";
import { Group, Panel } from "react-resizable-panels";
import { useChatsMenu } from "../chats/chat-list.tsx";
import { PaneHeader } from "../components/pane-header.tsx";
import { Button } from "../components/ui/button.tsx";
import { ScrollArea } from "../components/ui/scroll-area.tsx";
import { useKit } from "../state/use-kit.ts";
import { CollapsiblePanel } from "../workspace/collapsible-panel.tsx";
import { ResizeHandle } from "../workspace/resize-handle.tsx";
import { agentSession } from "./agent-chat.ts";
import { AgentPanels } from "./agent-panels.tsx";
import { AgentPreview } from "./agent-preview.tsx";
import { ChatHistory, ChatNotices } from "./chat-history.tsx";
import { Composer } from "./composer.tsx";
import { ModelSelect } from "./model-select.tsx";
import { NoServerNotice } from "./no-server-notice.tsx";
import { useAgentPreview } from "./use-agent-preview.ts";
import { useAgentServer } from "./server-status.ts";
import { useChat } from "./use-chat.ts";

/**
 * `/agent`: chat with the agent server (P8) for the selected kit, one chat for every kit: it talks only to our
 * server with the kit's catalogId, checks answers against the kit's contract version, and validates and renders
 * through the kit's settings. Events and Data model tabs beside the preview. The kit's chats are kept in the
 * browser: the current one comes back after a reload, earlier ones are listed under «Чаты».
 */
export function AgentPage() {
  const { chat, log, history } = agentSession(useKit());
  const server = useAgentServer();
  const state = useChat(chat, server.state === "up");
  const toPreview = useAgentPreview(state, log);
  const busy = state.working !== undefined || state.models?.pending === true;
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    void history.restored.then(() => setRestored(true));
  }, [history]);
  const chats = useChatsMenu(history.scope, state.chatId, history.open, history.remove);
  return (
    <Group orientation="horizontal" className="min-h-0 flex-1">
      <Panel defaultSize="38" minSize="26">
        <div
          className="flex h-full min-w-0 flex-col bg-background"
          data-testid="agent-chat"
          data-restored={restored ? "true" : undefined}
        >
          <PaneHeader
            actions={
              <>
                {chats.toggle}
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label="Новый чат"
                  title="Новый чат"
                  onClick={() => void history.fresh()}
                  disabled={busy}
                >
                  <SquarePen />
                  <span className="max-xl:hidden">Новый чат</span>
                </Button>
              </>
            }
          >
            <span className="font-medium">Агент</span>
            <ModelSelect chat={state} />
          </PaneHeader>
          {chats.panel}
          <NoServerNotice server={server} />
          <ChatNotices chat={state} />
          <ScrollArea className="min-h-0 flex-1" fill={state.turns.length === 0}>
            <ChatHistory chat={state} />
          </ScrollArea>
          <Composer chat={state} />
        </div>
      </Panel>
      <ResizeHandle orientation="horizontal" />
      <Panel minSize="30">
        <Group orientation="vertical">
          <Panel defaultSize="64" minSize="25">
            <AgentPreview chat={state} log={log} />
          </Panel>
          <ResizeHandle orientation="vertical" />
          <CollapsiblePanel defaultSize="36" minSize="12">
            {(collapse) => (
              <AgentPanels chat={state} log={log} toPreview={toPreview} {...collapse} />
            )}
          </CollapsiblePanel>
        </Group>
      </Panel>
    </Group>
  );
}
