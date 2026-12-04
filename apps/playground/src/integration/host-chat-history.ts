import type { HostMessage } from "@agentic-ui/kit-settings";
import type { ChatHistory, HistoryTurn } from "../agent/client.ts";
import { contextNotes, historyFor } from "../agent/chat-history-data.ts";
import { field } from "../agent/http.ts";
import type { LoggedCall } from "./connection.ts";

/** A host chat as the browser keeps it: the server chat id, the messages, the turns, the page's request log. */
export interface SavedHostChat {
  readonly id: string;
  readonly messages: readonly HostMessage[];
  readonly turns: readonly HistoryTurn[];
  readonly calls: readonly LoggedCall[];
}

export const isSavedHostChat = (data: unknown): data is SavedHostChat =>
  typeof field(data, "id") === "string" &&
  Array.isArray(field(data, "messages")) &&
  Array.isArray(field(data, "turns")) &&
  Array.isArray(field(data, "calls"));

/** The first thing the user wrote, for the chat list. */
export const firstUserText = (messages: readonly HostMessage[]): string => {
  const part = messages.find((message) => message.role === "user")?.parts[0];
  return part?.type === "text" ? part.text : "";
};

/** The chat for a server that lost it, resent with a request of `requestBytes`: every A2UI reply the host showed, the newest turns. */
export const hostHistoryOf = (
  messages: readonly HostMessage[],
  turns: readonly HistoryTurn[],
  requestBytes: number,
): ChatHistory =>
  historyFor(
    messages.flatMap((message) =>
      message.parts.flatMap((part) =>
        part.type === "a2ui" && Array.isArray(part.data) ? [part.data as readonly unknown[]] : [],
      ),
    ),
    turns,
    requestBytes,
  );

/** The host's note that the server got the chat again (and how much of it the model sees). */
export const resentNote = (turns: readonly HistoryTurn[], history: ChatHistory) =>
  `Сервер не знал этот чат: история отправлена заново (ответов применено снова: ${history.replies.length}; ` +
  `${contextNotes(turns, history.turns).join("; ")})`;
