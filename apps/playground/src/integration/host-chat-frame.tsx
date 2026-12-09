import type { HostMessage, HostTextPart, KitHostChatProps } from "@agentic-ui/kit-settings";
import { MessageSquareText, SquarePen } from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";
import { useLayout } from "../layout/use-layout.ts";
import type { AgentClient } from "../agent/client.ts";
import { ChatInput } from "../chats/chat-input.tsx";
import { useChatsMenu } from "../chats/chat-list.tsx";
import { useFollowEnd } from "../chats/follow-end.ts";
import { ModelPicker } from "../chats/model-picker.tsx";
import { PaneHeader } from "../components/pane-header.tsx";
import { Button } from "../components/ui/button.tsx";
import { ScrollArea } from "../components/ui/scroll-area.tsx";
import { EmptyHint } from "../workspace/panels/empty-hint.tsx";
import { useHostChat, type HostChatKeeping } from "./host-chat.ts";

/** The host's own bubble for a text part: the kit's bubble. */
function RegularMessage({ role, part }: { role: HostMessage["role"]; part: HostTextPart }) {
  const { Bubble } = useLayout();
  return (
    <Bubble role={role} testId="host-message">
      {part.text}
    </Bubble>
  );
}

const ChatScroll = ({ children, fill }: { children: ReactNode; fill: boolean }) => (
  <ScrollArea className="min-h-0 flex-1" fill={fill}>
    {children}
  </ScrollArea>
);

/**
 * The host's chat around a kit's host-chat integration (playground plumbing, the Agent page's chat look): the
 * header with the model selector and the saved chats («Чаты», a new one), the kit's chat container around the
 * messages the integration renders (it follows the end as messages arrive) and the input.
 */
export function HostChatFrame({
  client,
  Messages,
  keeping,
}: {
  client: AgentClient;
  Messages: ComponentType<KitHostChatProps>;
  keeping: HostChatKeeping;
}) {
  const chat = useHostChat(client, keeping);
  const chats = useChatsMenu(keeping.scope, chat.id, chat.open, chat.remove);
  const [text, setText] = useState("");
  const end = useFollowEnd(`${chat.messages.length}/${chat.busy}`);
  const { ChatContainer } = useLayout();
  const empty = chat.messages.length === 0 && !chat.busy;
  return (
    <div
      className="flex h-full min-h-80 flex-col overflow-hidden rounded-xl border bg-background"
      data-testid="host-chat"
      data-restored={chat.restored ? "true" : undefined}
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
              onClick={chat.fresh}
              disabled={chat.busy}
            >
              <SquarePen />
              <span className="max-xl:hidden">Новый чат</span>
            </Button>
          </>
        }
      >
        <span className="font-medium">Чат хоста</span>
        {chat.models === undefined ? null : (
          <ModelPicker
            list={chat.models.list}
            current={chat.models.current}
            pending={chat.models.pending}
            error={chat.models.error}
            disabled={chat.busy}
            choose={chat.models.choose}
          />
        )}
      </PaneHeader>
      {chats.panel}
      <ChatContainer
        empty={empty}
        busy={chat.busy}
        Scroll={ChatScroll}
        emptyHint={
          <EmptyHint
            icon={MessageSquareText}
            title="Новый чат"
            hint="Напишите хосту, что показать: ответ агента придёт сюда сообщением и интерфейсом."
          />
        }
        endRef={end}
      >
        <Messages key={chat.id} chat={chat} RegularMessage={RegularMessage} />
      </ChatContainer>
      <ChatInput
        value={text}
        onChange={setText}
        onSend={() => {
          chat.send(text.trim());
          setText("");
        }}
        busy={chat.busy}
        label="Сообщение хосту"
        placeholder="Напишите, что показать…"
        sendLabel="Отправить хосту"
      />
    </div>
  );
}
