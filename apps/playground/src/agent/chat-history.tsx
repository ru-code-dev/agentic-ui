import type { UseChat } from "./use-chat.ts";
import { MessageSquareText } from "lucide-react";
import { useFollowEnd } from "../chats/follow-end.ts";
import { EmptyHint } from "../workspace/panels/empty-hint.tsx";
import { ProblemCard } from "./problem-card.tsx";
import { TurnView } from "./turn-view.tsx";
import { WorkingMessage } from "./working-message.tsx";

/**
 * The chat's notices (an answer outside a turn the page could not use, a chat the server got again), pinned
 * above the conversation so a notice that arrives while the reader follows the end is seen.
 */
export function ChatNotices({ chat }: { chat: UseChat }) {
  if (chat.notices.length === 0) return null;
  return (
    <div className="flex max-h-48 shrink-0 flex-col gap-2 overflow-y-auto border-b p-3">
      {chat.notices.map((problem) => (
        <ProblemCard
          key={`${problem.request} ${problem.title}`}
          problem={problem}
          testId="agent-notice"
        />
      ))}
    </div>
  );
}

/** The conversation: every turn (prompt or action → outcome) and the running turn. */
export function ChatHistory({ chat }: { chat: UseChat }) {
  const { turns, working } = chat;
  const finished = turns.filter((turn) => turn.result !== undefined).length;
  // A3-18: follow the conversation only when it grows (a turn starts or ends) and the reader is already near its
  // end; progress polls never move the view.
  const end = useFollowEnd(`${turns.length}/${finished}/${working?.turnId}`);

  if (turns.length === 0)
    return (
      <div className="grid h-full">
        <EmptyHint
          icon={MessageSquareText}
          title="Новый чат"
          hint="Вставьте данные (таблица, CSV, JSON, текст) и инструкцию, например «покажи таблицей с итогом»."
        />
      </div>
    );
  return (
    <div className="flex flex-col gap-6 px-4 py-5" data-testid="chat-history">
      {turns.map((turn, index) => (
        <TurnView key={turn.id} turn={turn} last={index === turns.length - 1} chat={chat} />
      ))}
      {working === undefined ? null : <WorkingMessage working={working} chat={chat} />}
      <div ref={end} data-chat-end />
    </div>
  );
}
