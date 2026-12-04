import type { KitSettings } from "@agentic-ui/kit-settings";
import { chatScope, chatStore, chatTitle, type SavedChat } from "../chats/chat-store.ts";
import type { Chat } from "./chat.ts";
import type { SavedAgentChat } from "./chat-history-data.ts";
import type { ChatTurn } from "./chat-state.ts";
import { field } from "./http.ts";

export const AGENT_PAGE = "agent";

const isSavedAgentChat = (data: unknown): data is SavedAgentChat =>
  typeof field(data, "id") === "string" && Array.isArray(field(data, "turns"));

const titleOf = (turns: readonly ChatTurn[]) => {
  const first = turns[0]?.request;
  return chatTitle(
    first === undefined ? "" : first.kind === "prompt" ? first.text : `▶ ${first.name}`,
  );
};

/**
 * Keeps a kit's Agent chat in the browser (IndexedDB, one list per kit): the current chat comes back when the
 * session starts, every finished turn is saved, a saved chat can be opened again or deleted.
 */
export function persistAgentChat(kit: KitSettings, chat: Chat) {
  const scope = chatScope(kit.id, AGENT_PAGE);
  let createdAt = Date.now();
  let saved = { chatId: chat.getState().chatId, turns: 0 };

  const save = () => {
    const { chatId, turns: all } = chat.getState();
    const turns = all.filter((turn) => turn.result !== undefined);
    if (saved.chatId !== chatId) {
      saved = { chatId, turns: 0 };
      createdAt = Date.now();
    }
    if (turns.length === 0 || turns.length === saved.turns) return;
    saved = { chatId, turns: turns.length };
    const data: SavedAgentChat = { id: chatId, turns };
    void chatStore.save({
      id: chatId,
      scope,
      title: titleOf(turns),
      createdAt,
      updatedAt: Date.now(),
      contractVersion: kit.contractVersion,
      data,
    });
  };
  chat.subscribe(save);

  const show = (record: SavedChat) => {
    if (!isSavedAgentChat(record.data)) return;
    createdAt = record.createdAt;
    saved = { chatId: record.data.id, turns: record.data.turns.length };
    chat.load(record.data);
  };
  const restored = chatStore
    .current(scope)
    .then((id) => (id === undefined ? undefined : chatStore.get(id)))
    .then((record) => {
      if (record !== undefined && !chat.busy()) show(record);
    });

  return {
    scope,
    /** Settled once the current chat (if any) is shown again. */
    restored,
    async open(record: SavedChat): Promise<void> {
      if (chat.busy()) return;
      await chatStore.setCurrent(scope, record.id);
      show(record);
    },
    async remove(record: SavedChat): Promise<void> {
      if (chat.busy() && chat.getState().chatId === record.id) return;
      await chatStore.remove(scope, record.id);
      if (chat.getState().chatId === record.id) await chat.reset();
    },
    /** A new chat; a reload then shows this empty chat, not the previous one. */
    async fresh(): Promise<void> {
      if (chat.busy()) return;
      await chat.reset();
      await chatStore.setCurrent(scope, undefined);
    },
  };
}

export type AgentChatHistory = ReturnType<typeof persistAgentChat>;
