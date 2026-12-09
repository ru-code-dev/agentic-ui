import { useEffect, useSyncExternalStore } from "react";
import type { Chat } from "./chat.ts";

/**
 * A chat's state with its actions, for the Agent page; the model list is asked for once a server is known to be
 * there (`serverUp`): with none, the page makes no further request than the health probe.
 */
export function useChat(chat: Chat, serverUp: boolean) {
  const state = useSyncExternalStore(chat.subscribe, chat.getState, chat.getState);
  useEffect(() => {
    if (serverUp) void chat.loadModels();
  }, [chat, serverUp]);
  return {
    ...state,
    send: chat.send,
    cancel: chat.cancel,
    retry: chat.retry,
    setModel: chat.setModel,
    chat,
  };
}

export type UseChat = ReturnType<typeof useChat>;
