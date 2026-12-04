import { X } from "lucide-react";
import { useOutdatedChats } from "../chats/outdated-chats.ts";
import { plural } from "../lib/plural.ts";

/** Tells, once, that the saved chats of an older contract were cleared (the catalog changed since they were saved). */
export function OutdatedChatsNotice() {
  const notice = useOutdatedChats((state) => state.notice);
  const dismiss = useOutdatedChats((state) => state.dismiss);
  if (notice === undefined) return null;
  return (
    <div
      role="status"
      data-testid="outdated-chats-notice"
      className="flex items-center gap-3 border-b bg-muted px-4 py-2 text-[13px]"
    >
      <p className="min-w-0 flex-1">
        Контракт изменился на <span className="font-mono text-[12px]">{notice.version}</span>,
        сохранённые чаты очищены: {plural(notice.count, ["чат", "чата", "чатов"])}.
      </p>
      <button
        type="button"
        aria-label="Закрыть"
        className="grid size-6 place-items-center rounded-md hover:bg-accent"
        onClick={dismiss}
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
