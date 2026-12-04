import { History, MessagesSquare, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button.tsx";
import { cn } from "../lib/utils.ts";
import type { SavedChat } from "./chat-store.ts";
import { useSavedChats } from "./use-saved-chats.ts";

const when = (time: number) => {
  const date = new Date(time);
  const today = new Date().toDateString() === date.toDateString();
  return date.toLocaleString("ru-RU", {
    ...(today ? {} : { day: "numeric", month: "short" }),
    hour: "2-digit",
    minute: "2-digit",
  });
};

function ChatRow({
  chat,
  current,
  onOpen,
  onDelete,
}: {
  chat: SavedChat;
  current: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li
      data-testid="chat-list-item"
      data-chat-id={chat.id}
      aria-current={current ? "true" : undefined}
      className={cn(
        "group relative flex h-8 items-center gap-1 rounded-md pr-1 pl-2.5 text-[12.5px] transition-colors",
        confirming
          ? "bg-destructive/[0.08]"
          : current
            ? "bg-brand/10 font-medium text-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-brand"
            : "text-foreground/85 hover:bg-foreground/[0.05]",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        title={chat.title}
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-3 text-left outline-none focus-visible:underline"
      >
        <span className="min-w-0 flex-1 truncate" data-testid="chat-list-title">
          {chat.title}
        </span>
        {confirming ? null : (
          <time
            dateTime={new Date(chat.updatedAt).toISOString()}
            className="shrink-0 font-normal text-[11px] text-muted-foreground tabular-nums"
          >
            {when(chat.updatedAt)}
          </time>
        )}
      </button>
      {confirming ? (
        <span
          className="flex shrink-0 items-center gap-1 font-normal text-[12px]"
          data-testid="chat-delete-confirm"
        >
          <span className="px-1 text-destructive-foreground">Удалить?</span>
          <Button size="xs" variant="destructive" onClick={onDelete}>
            Да
          </Button>
          <Button size="xs" variant="outline" onClick={() => setConfirming(false)}>
            Нет
          </Button>
        </span>
      ) : (
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Удалить чат"
          className="shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100 hover:text-destructive-foreground focus-visible:opacity-100"
          onClick={() => setConfirming(true)}
        >
          <Trash2 />
        </Button>
      )}
    </li>
  );
}

/** The saved chats of a page: open one, delete one (confirmed), the shown one marked. */
export function ChatList({
  chats,
  currentId,
  onOpen,
  onDelete,
}: {
  chats: readonly SavedChat[];
  currentId: string | undefined;
  onOpen: (chat: SavedChat) => void;
  onDelete: (chat: SavedChat) => void;
}) {
  if (chats.length === 0)
    return (
      <p
        className="flex items-center gap-2 px-2.5 py-1.5 text-[12.5px] text-muted-foreground"
        data-testid="chat-list-empty"
      >
        <MessagesSquare className="size-3.5 shrink-0" aria-hidden />
        Сохранённых чатов пока нет: они появятся после первого ответа.
      </p>
    );
  return (
    <ul className="flex flex-col gap-0.5" data-testid="chat-list" aria-label="Чаты">
      {chats.map((chat) => (
        <ChatRow
          key={chat.id}
          chat={chat}
          current={chat.id === currentId}
          onOpen={() => onOpen(chat)}
          onDelete={() => onDelete(chat)}
        />
      ))}
    </ul>
  );
}

/**
 * The "Чаты" control of a page with saved chats: the toggle (with the count) and, when open, the list under it.
 * `toggle` is rendered where the page's header puts it; `panel` where the list belongs.
 */
export function useChatsMenu(
  scope: string,
  currentId: string | undefined,
  open: (chat: SavedChat) => void,
  remove: (chat: SavedChat) => void,
) {
  const chats = useSavedChats(scope);
  const [shown, setShown] = useState(false);
  const toggle = (
    <Button
      size="xs"
      variant="ghost"
      aria-pressed={shown}
      aria-label="Чаты"
      onClick={() => setShown((value) => !value)}
      className={shown ? "bg-accent" : undefined}
    >
      <History />
      Чаты{chats.length === 0 ? "" : ` ${chats.length}`}
    </Button>
  );
  const panel = shown ? (
    <div
      className="max-h-[min(40vh,18rem)] shrink-0 overflow-y-auto border-b bg-panel p-1.5"
      data-testid="chats-panel"
    >
      <ChatList
        chats={chats}
        currentId={currentId}
        onOpen={(chat) => {
          setShown(false);
          open(chat);
        }}
        onDelete={remove}
      />
    </div>
  ) : null;
  return { toggle, panel };
}
