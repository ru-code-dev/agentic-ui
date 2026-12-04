import type { HostAction, HostChat, HostMessage, HostPart } from "@agentic-ui/kit-settings";
import { useEffect, useRef, useState } from "react";
import { bytesOf, unknownChat } from "../agent/chat-history-data.ts";
import { randomChatId } from "../agent/chat-results.ts";
import type {
  AgentClient,
  Continuation,
  HistoryTurn,
  ModelInfo,
  Outcome,
} from "../agent/client.ts";
import { AgentRequestError, NO_SERVER_TITLE, noServer } from "../agent/responses.ts";
import { chatStore, chatTitle, type SavedChat } from "../chats/chat-store.ts";
import type { LoggedCall } from "./connection.ts";
import {
  firstUserText,
  hostHistoryOf,
  isSavedHostChat,
  resentNote,
  type SavedHostChat,
} from "./host-chat-history.ts";

export interface HostModels {
  readonly list: readonly ModelInfo[];
  readonly current: string;
  readonly pending: boolean;
  readonly error?: string | undefined;
  choose(id: string): void;
}

/** The browser's copy of this host chat: where it is kept, and the page's request log that is saved with it. */
export interface HostChatKeeping {
  readonly scope: string;
  /** The kit's contract version, saved with the chat (a chat of another contract is cleared at the next start). */
  readonly contractVersion: string;
  readonly calls: readonly LoggedCall[];
  readonly restoreCalls: (calls: readonly LoggedCall[]) => void;
}

/** The host's chat with what its frame draws beside the messages: the server's model list, the saved chats. */
export interface HostChatState extends HostChat {
  readonly id: string;
  readonly models: HostModels | undefined;
  /** The current chat (if any) is shown again. */
  readonly restored: boolean;
  open(saved: SavedChat): void;
  remove(saved: SavedChat): void;
  fresh(): void;
}

interface Kept {
  readonly id: string;
  readonly createdAt: number;
  readonly messages: readonly HostMessage[];
  readonly turns: readonly HistoryTurn[];
}

const failureText = (failure: unknown) =>
  failure instanceof AgentRequestError
    ? noServer(failure.problem)
      ? NO_SERVER_TITLE
      : failure.problem.title
    : failure instanceof Error
      ? failure.message
      : String(failure);

const empty = (): Kept => ({ id: randomChatId(), createdAt: Date.now(), messages: [], turns: [] });

/**
 * The host's own chat over our server (the Integration shell's plumbing): every prompt and surface action is a
 * message of the host; a reply is a text part plus, when the server sent UI, the A2UI part the kit renders. The
 * chat is kept in the browser (`keeping.scope`): the current one comes back after a reload, earlier ones can be
 * opened again; a server that lost the chat (409 `unknown_chat`) gets it again with the request.
 */
export function useHostChat(client: AgentClient, keeping: HostChatKeeping): HostChatState {
  const { scope, contractVersion, calls, restoreCalls } = keeping;
  const [kept, setKept] = useState<Kept>(empty);
  const latest = useRef(kept);
  latest.current = kept;
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const [models, setModels] = useState<Omit<HostModels, "choose">>();
  const { id: chatId } = kept;

  const show = (saved: SavedChat) => {
    if (!isSavedHostChat(saved.data)) return;
    const { id, messages, turns } = saved.data;
    setKept({ id, createdAt: saved.createdAt, messages, turns });
    restoreCalls(saved.data.calls);
  };

  useEffect(() => {
    let alive = true;
    void chatStore
      .current(scope)
      .then((id) => (id === undefined ? undefined : chatStore.get(id)))
      .then((saved) => {
        if (!alive) return;
        if (saved !== undefined) show(saved);
        setRestored(true);
      });
    return () => {
      alive = false;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per page: `show` only sets state
  }, [scope]);

  useEffect(() => {
    if (!restored || kept.turns.length === 0) return;
    const data: SavedHostChat = { id: kept.id, messages: kept.messages, turns: kept.turns, calls };
    const title = chatTitle(firstUserText(kept.messages));
    void chatStore.save({
      id: kept.id,
      scope,
      title,
      createdAt: kept.createdAt,
      updatedAt: Date.now(),
      contractVersion,
      data,
    });
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- saved once per finished turn, with the calls then
  }, [restored, kept.turns.length]);

  useEffect(() => {
    let alive = true;
    void client.models(chatId).then((answer) => {
      if (!alive || answer === undefined || answer.models.length === 0) return;
      const current = answer.current ?? answer.default ?? answer.models[0]?.id ?? "";
      setModels({ list: answer.models, current, pending: false });
    });
    return () => {
      alive = false;
    };
  }, [client, chatId]);

  const add = (role: HostMessage["role"], parts: readonly HostPart[]) =>
    setKept((chat) => ({
      ...chat,
      messages: [...chat.messages, { id: `${role}-${chat.messages.length + 1}`, role, parts }],
    }));

  const called = async (
    request: HistoryTurn["request"],
    call: (continuation: Continuation) => Promise<Outcome>,
  ) => {
    const { messages, turns } = latest.current;
    if (turns.length === 0) return call({});
    try {
      return await call({ continued: true });
    } catch (failure) {
      if (!unknownChat(failure)) throw failure;
      const history = hostHistoryOf(
        messages,
        turns,
        bytesOf(request.kind === "prompt" ? request.text : request.event),
      );
      add("assistant", [{ type: "text", text: resentNote(turns, history) }]);
      return call({ continued: true, history });
    }
  };

  const ask = async (
    shown: readonly HostPart[],
    request: HistoryTurn["request"],
    call: (continuation: Continuation) => Promise<Outcome>,
  ) => {
    add("user", shown);
    setBusy(true);
    try {
      const reply = await called(request, call);
      add("assistant", [
        { type: "text", text: reply.text },
        ...(reply.messages.length === 0 ? [] : [{ type: "a2ui", data: reply.messages } as const]),
      ]);
      setKept((chat) => ({ ...chat, turns: [...chat.turns, { request, text: reply.text }] }));
    } catch (failure) {
      add("assistant", [{ type: "text", text: `Ошибка: ${failureText(failure)}` }]);
    } finally {
      setBusy(false);
    }
  };

  const choose = (id: string) => {
    setModels((state) => state && { ...state, pending: true, error: undefined });
    void client.setModel(chatId, id).then(
      (current) => setModels((state) => state && { ...state, current, pending: false }),
      (failure: unknown) =>
        setModels((state) => state && { ...state, pending: false, error: failureText(failure) }),
    );
  };

  const fresh = () => {
    if (busy) return;
    setKept(empty());
    restoreCalls([]);
    void chatStore.setCurrent(scope, undefined);
  };

  return {
    id: chatId,
    messages: kept.messages,
    busy,
    restored,
    send: (text) =>
      void ask([{ type: "text", text }], { kind: "prompt", text }, (continuation) =>
        client.prompt(chatId, { text, ...continuation }),
      ),
    sendAction: ({ surfaceId, name, context }: HostAction) => {
      const event = context === undefined ? { name } : { name, context };
      void ask(
        [{ type: "text", text: `▶ ${name}` }],
        { kind: "action", surfaceId, event },
        (continuation) => client.action(chatId, { surfaceId, event, ...continuation }),
      );
    },
    notify: (text) => add("assistant", [{ type: "text", text }]),
    models: models && { ...models, choose },
    open: (saved) => {
      if (busy) return;
      void chatStore.setCurrent(scope, saved.id).then(() => show(saved));
    },
    remove: (saved) => {
      if (busy && latest.current.id === saved.id) return;
      void chatStore.remove(scope, saved.id).then(() => {
        if (latest.current.id === saved.id) fresh();
      });
    },
    fresh,
  };
}
