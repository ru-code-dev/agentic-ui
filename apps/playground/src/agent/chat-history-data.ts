import type { KitChatSurfaces, KitSettings } from "@agentic-ui/kit-settings";
import type { ChatHistory, HistoryTurn, Outcome } from "./client.ts";
import type { Sent } from "./chat-results.ts";
import type { ChatStore, ChatTurn } from "./chat-state.ts";
import { plural, type PluralForms } from "../lib/plural.ts";
import { AgentRequestError, type ResponseProblem } from "./responses.ts";

/** The Agent page's chat as the browser keeps it: the server chat id and the finished turns. */
export interface SavedAgentChat {
  readonly id: string;
  readonly turns: readonly ChatTurn[];
}

const TURNS: PluralForms = ["ход", "хода", "ходов"];

/** A 409 `unknown_chat`: the server does not hold the chat (SERVER-CONTRACT.md: continuing a chat). */
export const unknownChat = (failure: unknown): failure is AgentRequestError =>
  failure instanceof AgentRequestError && failure.problem.code === "unknown_chat";

const historyTurn = ({ request, result }: ChatTurn): HistoryTurn => ({
  request:
    request.kind === "prompt"
      ? { kind: "prompt", text: request.text }
      : {
          kind: "action",
          surfaceId: request.surfaceId,
          event:
            request.context === undefined
              ? { name: request.name }
              : { name: request.name, context: request.context },
        },
  text: result?.text ?? "",
});

/**
 * The server's caps on a resent chat (SERVER-CONTRACT.md): replies, turns, characters per turn text, and the request
 * body (1 MiB, counted in bytes) that the history shares with the new request: the turns get at most 200 KiB, the
 * replies at most 640 KiB and what the limit leaves after the request and the turns.
 */
const HISTORY_REPLIES = 500;
const HISTORY_TURNS = 40;
const TURN_CHARS = 20_000;
const REPLIES_BYTES = 640 * 1024;
const TURNS_BYTES = 200 * 1024;
const ACTION_CONTEXT_CHARS = 10_000;
const BODY_BYTES = 1024 * 1024;
const ENVELOPE_BYTES = 4 * 1024;

/** The UTF-8 bytes of `value` as JSON: what it takes of the server's request body. */
export const bytesOf = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).length;

/** The newest items that fit the count and the bytes, each as `prepare` returns it, oldest first. */
function newest<T>(
  items: readonly T[],
  count: number,
  bytes: number,
  prepare: (item: T) => T,
): T[] {
  const kept: T[] = [];
  let size = 0;
  for (const original of items.toReversed()) {
    const item = prepare(original);
    size += bytesOf(item);
    if (kept.length === count || size > bytes) break;
    kept.push(item);
  }
  return kept.toReversed();
}

const cutText = (text: string): string => {
  const characters = [...text];
  return characters.length <= TURN_CHARS ? text : characters.slice(0, TURN_CHARS).join("");
};

const cutRequest = (request: HistoryTurn["request"]): HistoryTurn["request"] => {
  if (request.kind === "prompt") return { kind: "prompt", text: cutText(request.text) };
  const tooBig = (JSON.stringify(request.event.context) ?? "").length > ACTION_CONTEXT_CHARS;
  return tooBig ? { ...request, event: { name: request.event.name } } : request;
};

const cutTurn = ({ request, text }: HistoryTurn): HistoryTurn => ({
  request: cutRequest(request),
  text: cutText(text),
});

/**
 * The newest turns that fit the server's caps, oldest first: at most 40, within the bytes the turns may take, each
 * text cut to 20000 characters (never half a surrogate pair) and an action's context dropped when it is too long for
 * the server's line.
 */
export const newestTurns = (turns: readonly HistoryTurn[]): HistoryTurn[] =>
  newest(turns, HISTORY_TURNS, TURNS_BYTES, cutTurn);

/** What the model's context lost to the caps, as notice lines: turns left out and turns that were cut. */
export function contextNotes(all: readonly HistoryTurn[], sent: readonly HistoryTurn[]): string[] {
  const earliest = all.length - sent.length;
  const cut = sent.filter(
    (turn, index) => JSON.stringify(turn) !== JSON.stringify(all[earliest + index]),
  ).length;
  return [
    earliest > 0
      ? `модели переданы последние ${sent.length} из ${plural(all.length, TURNS)} (ограничение размера)`
      : `модели переданы все: ${plural(all.length, TURNS)}`,
    ...(cut > 0
      ? [`в ${cut} из ${sent.length} ходов содержимое обрезано до ${TURN_CHARS} символов`]
      : []),
  ];
}

/**
 * The chat for a server that lost it, travelling with a request of `requestBytes`: the newest turns (the model's
 * context), then the newest applied replies (the state) that fit what the body limit leaves.
 */
export function historyFor(
  replies: readonly (readonly unknown[])[],
  turns: readonly HistoryTurn[],
  requestBytes: number,
): ChatHistory {
  const kept = newestTurns(turns);
  const room = BODY_BYTES - ENVELOPE_BYTES - requestBytes - bytesOf(kept);
  const bytes = Math.max(0, Math.min(REPLIES_BYTES, room));
  return { replies: newest(replies, HISTORY_REPLIES, bytes, (reply) => reply), turns: kept };
}

/** The Agent page's chat for a server that lost it, resent with a request of `requestBytes`. */
export const historyOf = (finished: readonly ChatTurn[], requestBytes: number): ChatHistory =>
  historyFor(
    finished.flatMap((turn) =>
      turn.result === undefined || turn.result.messages.length === 0 ? [] : [turn.result.messages],
    ),
    finished.map(historyTurn),
    requestBytes,
  );

/** The chat's notice that the server got the whole chat again, and how much of it the model sees. */
export const resent = (
  failure: AgentRequestError,
  turns: readonly ChatTurn[],
  history: ChatHistory,
): ResponseProblem => ({
  ...failure.problem,
  title:
    "Сервер не знал этот чат (перезапуск или давно не было сообщений): история отправлена заново",
  details: [
    `ответов применено снова: ${history.replies.length}`,
    ...contextNotes(turns.map(historyTurn), history.turns),
  ],
});

/** The turns the server answered: only they make it hold the chat, and only they are conversation worth resending (a failed request never was). */
const answeredTurns = (turns: readonly ChatTurn[]): ChatTurn[] =>
  turns.filter((turn) => turn.result?.answer !== undefined);

/**
 * The request of a chat the server has answered says so (`continued`); a chat whose requests all failed is sent as
 * a new one. A server that does not hold the chat any more (restarted, forgotten: 409 `unknown_chat`) gets the
 * request once more with the chat's history, and the chat says so with a notice (SERVER-CONTRACT.md: continuing a
 * chat).
 */
export async function continued(
  sent: Sent,
  chatId: string,
  signal: AbortSignal,
  store: ChatStore,
): Promise<Outcome> {
  const earlier = answeredTurns(store.get().turns);
  if (earlier.length === 0) return sent.call(chatId, signal, {});
  try {
    return await sent.call(chatId, signal, { continued: true });
  } catch (failure) {
    if (!unknownChat(failure)) throw failure;
    const history = historyOf(earlier, sent.bytes);
    store.set({ notices: [...store.get().notices, resent(failure, earlier, history)] });
    return sent.call(chatId, signal, { continued: true, history });
  }
}

/** A repair drops the shown reply of turn `id`: off the surfaces, and never restored or resent. */
export function dropShown(store: ChatStore, id: number | undefined): void {
  store.get().surfaces.undoReply();
  const turns = store
    .get()
    .turns.map((turn) =>
      turn.id === id && turn.result
        ? Object.assign({}, turn, { result: Object.assign({}, turn.result, { messages: [] }) })
        : turn,
    );
  store.set({ turns });
}

/** The text of the last user prompt of the turns (`agent.retry` re-sends it). */
export const lastPromptOf = (turns: readonly ChatTurn[]): string | undefined =>
  turns.flatMap((turn) => (turn.request.kind === "prompt" ? [turn.request.text] : [])).at(-1);

/** A saved chat's surfaces again: every applied reply re-applied, in order, to new surfaces of the kit. */
export function restoredSurfaces(kit: KitSettings, turns: readonly ChatTurn[]): KitChatSurfaces {
  const surfaces = kit.createChatSurfaces();
  for (const turn of turns)
    if (turn.result !== undefined && turn.result.messages.length > 0)
      surfaces.apply(turn.result.messages);
  return surfaces;
}
