import { useEffect, useState } from "react";
import { chatStore, type SavedChat } from "./chat-store.ts";

/** The browser's chats of one page (`scope`), newest first; follows every save and delete. */
export function useSavedChats(scope: string): readonly SavedChat[] {
  const [chats, setChats] = useState<readonly SavedChat[]>([]);
  useEffect(() => {
    let alive = true;
    const refresh = () =>
      void chatStore.list(scope).then((list) => {
        if (alive) setChats(list);
      });
    refresh();
    const stop = chatStore.subscribe((changed) => {
      if (changed === scope) refresh();
    });
    return () => {
      alive = false;
      stop();
    };
  }, [scope]);
  return chats;
}
