import type { KitSettings } from "@agentic-ui/kit-settings";
import { create } from "zustand";
import type { LoggedEvent } from "../state/session-store.ts";
import { createChat, type Chat } from "./chat.ts";
import { persistAgentChat, type AgentChatHistory } from "./chat-persistence.ts";
import type { ChatTurn } from "./chat-state.ts";
import { AGENT_API_BASE } from "./endpoint.ts";

/** Events-tab name of a preview action fired while a turn runs (one turn at a time, nothing is sent). */
export const notSent = (name: string) => `${name} (не отправлено: агент занят)`;

/** A finished turn that changed surfaces is a reply event (`prompt → ok`, `form.submit → fallback`). */
function replyEvent(turn: ChatTurn): Omit<LoggedEvent, "id"> | undefined {
  const { request, result } = turn;
  const surfaceId = result?.surfaceIds[0];
  if (result === undefined || surfaceId === undefined) return undefined;
  const asked = request.kind === "prompt" ? "prompt" : request.name;
  return {
    time: new Date().toISOString(),
    kind: "reply",
    surfaceId,
    name: `${asked} → ${result.state === "failed-ui" ? "fallback" : "ok"}`,
    context: undefined,
    dataModel: undefined,
  };
}

export interface SurfaceAction {
  readonly name: string;
  readonly surfaceId: string;
  readonly context: unknown;
  readonly timestamp: string;
  readonly dataModel: unknown;
}

/**
 * The Agent page's Events and Data model tabs and error banner over a chat: surface actions (sent or dropped while
 * the chat is busy), reply events for every finished turn that changed surfaces, the data models the preview
 * reports, and the surfaces' render errors (cleared when a repair turn rebuilds them). A new chat empties them.
 */
export function createAgentLog(chat: Chat) {
  const useLog = create<{
    readonly events: readonly LoggedEvent[];
    readonly runtimeErrors: readonly string[];
    readonly dataModels: Readonly<Record<string, unknown>>;
  }>()(() => ({ events: [], runtimeErrors: [], dataModels: {} }));
  let sequence = 0;
  let chatId = chat.getState().chatId;
  const logged = new Set<number>();
  let repairing = 0;
  const add = (event: Omit<LoggedEvent, "id">) =>
    useLog.setState((state) => ({ events: [...state.events, { ...event, id: ++sequence }] }));
  chat.subscribe(() => {
    const { chatId: current, turns } = chat.getState();
    if (current !== chatId) {
      chatId = current;
      logged.clear();
      repairing = 0;
      useLog.setState({ events: [], runtimeErrors: [], dataModels: {} });
    }
    const latest = turns.at(-1);
    if (latest?.request.kind === "prompt" && latest.request.repair && latest.id !== repairing) {
      repairing = latest.id;
      useLog.setState({ runtimeErrors: [] });
    }
    for (const turn of turns) {
      if (turn.result === undefined || logged.has(turn.id)) continue;
      logged.add(turn.id);
      const reply = replyEvent(turn);
      if (reply !== undefined) add(reply);
    }
  });
  return {
    useLog,
    /** Every surface action, marked when the busy chat did not send it. */
    action({ timestamp, surfaceId, name, context, dataModel }: SurfaceAction, sent: boolean): void {
      add({
        time: timestamp,
        kind: "action",
        surfaceId,
        name: sent ? name : notSent(name),
        context,
        dataModel,
      });
    },
    /** The preview's errors: one banner line per distinct message; the chat may ask the agent for one repair (DEC-063). */
    error(message: string): void {
      useLog.setState((state) =>
        state.runtimeErrors.includes(message)
          ? state
          : { runtimeErrors: [...state.runtimeErrors, message] },
      );
      chat.reportRenderError(message);
    },
    clear(): void {
      useLog.setState({ events: [] });
    },
    /** A surface's data model as the preview reports it (inputs included). */
    dataModel(surfaceId: string, value: unknown): void {
      useLog.setState((state) => ({ dataModels: { ...state.dataModels, [surfaceId]: value } }));
    },
    /** A surface the chat deleted has no data model any more. */
    forgetDataModel(surfaceId: string): void {
      useLog.setState(({ dataModels: { [surfaceId]: _gone, ...rest } }) => ({ dataModels: rest }));
    },
    /** The preview renders from a clean state: its surfaces report their models again. */
    forgetDataModels(): void {
      useLog.setState({ dataModels: {} });
    },
  };
}

export type AgentLog = ReturnType<typeof createAgentLog>;

interface Session {
  readonly chat: Chat;
  readonly log: AgentLog;
  /** The kit's saved chats in the browser (the current one is restored when the session starts). */
  readonly history: AgentChatHistory;
}

const sessions = new Map<string, Session>();

/**
 * The Agent page's chat of one kit. Module scope, so a chat (and a POST /model in flight, A4-19) survives leaving
 * the page or switching kits and back; a reload shows the chat the browser kept for the kit.
 */
export function agentSession(kit: KitSettings): Session {
  const existing = sessions.get(kit.id);
  if (existing !== undefined) return existing;
  const chat = createChat({ kit, endpoint: AGENT_API_BASE });
  const log = createAgentLog(chat);
  const session = { chat, log, history: persistAgentChat(kit, chat) };
  sessions.set(kit.id, session);
  return session;
}
