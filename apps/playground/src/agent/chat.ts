import type { KitSettings } from "@agentic-ui/kit-settings";
import { createAgentClient } from "./client.ts";
import { chatModels, notice, pollProgress } from "./chat-extras.ts";
import { createRepairs } from "./repair.ts";
import {
  continued,
  dropShown,
  lastPromptOf,
  restoredSurfaces,
  type SavedAgentChat,
} from "./chat-history-data.ts";
import { createChatStore, type TurnResult } from "./chat-state.ts";
import {
  actionSent,
  failedResult,
  invalidUi,
  promptSent,
  randomChatId,
  type FiredAction,
  type Refused,
  type Sent,
} from "./chat-results.ts";
import { carriesUi } from "../preview/deleted-surfaces.ts";
import { agentUrl } from "./http.ts";

/** The fallback surface's button (SV-C9): the chat re-sends its last prompt. */
export const RETRY_EVENT = "agent.retry";
/** After a confirmed /cancel the request must answer within this grace, else the chat stops waiting (A3-16). */
export const CANCEL_GRACE_MS = 10_000;

export interface ChatOptions {
  readonly kit: KitSettings;
  /** The server base (`/api` or an absolute URL). */
  readonly endpoint: string;
  readonly fetch?: typeof globalThis.fetch;
  /** `/progress` poll interval (ms). */
  readonly pollMs?: number;
}

/**
 * The Agent page's chat with our server for one kit: one turn at a time; the text of every reply is kept, its
 * messages are checked against the chat's surfaces by the kit (created/updated in place by surfaceId). A text-only
 * reply and text + failed UI are explicit turn states. A reply the kit refuses (or cannot render) gets one repair
 * turn with the exact errors (DEC-063, `repairOf` DEC-064). Cancel uses `/cancel` when the server has it, else
 * aborts the request.
 */
export function createChat({ kit, endpoint, fetch, pollMs = 1000 }: ChatOptions) {
  const client = createAgentClient({
    endpoint,
    catalogId: kit.catalogId,
    contractVersion: kit.contractVersion,
    ...(fetch === undefined ? {} : { fetch }),
  });
  const store = createChatStore(randomChatId(), kit.createChatSurfaces());
  const models = chatModels(client, store);
  let sequence = 0;
  let lastPrompt: string | undefined;
  let lastFailed: Sent | undefined;
  let shown: (Refused & { repaired: boolean }) | undefined;
  let turn:
    | { id: number; abort: AbortController; grace?: ReturnType<typeof setTimeout> }
    | undefined;
  const busy = () => store.get().working !== undefined || store.get().models?.pending === true;

  const finish = (id: number, result: TurnResult) =>
    store.set({
      turns: store.get().turns.map((t) => (t.id === id ? Object.assign({}, t, { result }) : t)),
      working: store.get().working?.turnId === id ? undefined : store.get().working,
    });

  const repairs = createRepairs<Refused>(busy, (text, refused) => {
    const { origin, turnId, shown: wasShown } = refused;
    if (shown === refused) shown.repaired = true; // A5-03: the whole burst went into this one repair
    if (turnId !== undefined && wasShown) dropShown(store, refused.turn);
    return run(promptSent(client, text, { turnId }), origin); // a new request: never joins the rejected one
  });

  async function run(sent: Sent, origin: Sent = sent): Promise<void> {
    if (busy()) return;
    const { chatId, surfaces } = store.get();
    lastFailed = undefined;
    const id = ++sequence;
    const startedAt = Date.now();
    store.set({
      turns: [
        ...store.get().turns,
        { id, request: sent.request, model: store.get().models?.current },
      ],
      working: {
        turnId: id,
        startedAt,
        progress: undefined,
        cancelling: false,
        cancelUnconfirmed: false,
      },
    });
    turn = { id, abort: new AbortController() };
    const stop = pollProgress(client, store, id, pollMs);
    try {
      const outcome = await continued(sent, chatId, turn.abort.signal, store);
      if (store.get().chatId !== chatId) return;
      const base = {
        text: outcome.text,
        attempts: outcome.attempts,
        durationMs: outcome.durationMs,
        errors: outcome.errors,
        reason: outcome.reason ?? undefined,
        answer: structuredClone(outcome),
      };
      const turnId = outcome.turnId ?? undefined;
      const repaired = sent.request.kind === "prompt" && sent.request.repair === true;
      const applied = outcome.messages.length === 0 ? undefined : surfaces.apply(outcome.messages);
      if (applied?.ok === false) {
        lastFailed = origin; // A4-15: «Повторить» asks the agent again
        finish(id, {
          ...base,
          state: "rejected",
          surfaceIds: [],
          messages: [],
          errors: applied.errors,
          problem: invalidUi(
            `POST ${agentUrl(endpoint, sent.request.kind)}`,
            applied.errors,
            outcome.messages,
          ),
        });
        if (!repaired) repairs.later(applied.errors, { origin, turnId, shown: false });
        return;
      }
      shown = { origin, turnId, shown: applied !== undefined, repaired, turn: id };
      const state =
        outcome.status === "cancelled"
          ? "cancelled"
          : outcome.status === "fallback"
            ? "failed-ui"
            : applied && carriesUi(outcome.messages)
              ? "ui"
              : "text";
      finish(id, {
        ...base,
        state,
        surfaceIds: applied?.surfaceIds ?? [],
        messages: applied === undefined ? [] : structuredClone(outcome.messages),
      });
    } catch (failure) {
      lastFailed = sent;
      if (store.get().chatId === chatId) finish(id, failedResult(failure, startedAt));
    } finally {
      stop();
      clearTimeout(turn?.grace);
      if (turn?.id === id) turn = undefined;
    }
  }

  const giveUp = (reason: string) => turn?.abort.abort(reason);
  const prompt = (text: string): Sent => promptSent(client, text);

  function open({ id, turns }: SavedAgentChat): void {
    repairs.reset();
    lastFailed = shown = undefined;
    lastPrompt = lastPromptOf(turns);
    sequence = Math.max(0, ...turns.map((turn) => turn.id));
    store.get().surfaces.dispose();
    const surfaces = restoredSurfaces(kit, turns);
    store.set({ chatId: id, surfaces, turns, working: undefined, notices: [] });
  }

  return {
    store,
    getState: store.get,
    subscribe: store.subscribe,
    /** True while a turn runs or a model change is in flight: send and action are ignored then. */
    busy,
    /** A user message (ignored while a turn runs or the text is blank). */
    send(text: string): Promise<void> {
      const trimmed = text.trim();
      if (trimmed === "" || busy()) return Promise.resolve();
      lastPrompt = trimmed;
      return run(prompt(trimmed));
    },
    /** A surface action, sent with the surface's data model (ignored while a turn runs). */
    action(fired: FiredAction): Promise<void> {
      if (busy()) return Promise.resolve();
      if (fired.name === RETRY_EVENT)
        return lastPrompt === undefined ? Promise.resolve() : run(prompt(lastPrompt));
      return run(actionSent(client, fired));
    },
    /** The failed request again as it was sent; otherwise the last prompt again. */
    retry(): Promise<void> {
      const again = lastFailed ?? (lastPrompt === undefined ? undefined : prompt(lastPrompt));
      return again === undefined ? Promise.resolve() : run(again);
    },
    /**
     * Stops the running turn: `/cancel` when the server has it (its request then answers `cancelled`; no answer
     * within CANCEL_GRACE_MS, or a second Cancel, stops waiting); a `/cancel` that fails or is not applied marks
     * the turn `cancelUnconfirmed` and the next Cancel stops waiting (A3-16); no `/cancel` aborts at once.
     */
    async cancel(): Promise<void> {
      const working = store.get().working;
      if (working === undefined || turn === undefined) return;
      if (working.cancelling || working.cancelUnconfirmed)
        return void giveUp("Отменено на странице: сервер не подтвердил отмену");
      store.set({ working: { ...working, cancelling: true } });
      const confirmed = await client.cancel(store.get().chatId).catch((failure: unknown) => {
        notice(store, failure); // A4-21: a malformed or wrong-contract answer is a chat notice
        return false;
      });
      const now = store.get().working;
      if (now?.turnId !== working.turnId || turn === undefined) return;
      if (confirmed === true)
        turn.grace = setTimeout(() => giveUp("сервер не ответил после отмены"), CANCEL_GRACE_MS);
      else if (confirmed === undefined) giveUp("у сервера нет /cancel: запрос прерван на странице");
      else store.set({ working: { ...now, cancelling: false, cancelUnconfirmed: true } });
    },
    /** DEC-063: an expression or render error of the reply on screen asks the agent once to fix it. */
    reportRenderError(message: string): void {
      // A5-03: every error of the burst is collected; `repaired` is set when the repair is sent
      if (shown === undefined || shown.repaired || !shown.shown) return;
      repairs.later([message], shown);
    },
    loadModels: models.load,
    setModel: models.choose,
    /** A host's own data-model edit (the Data model tab), checked like a reply; throws the reason. */
    editDataModel(surfaceId: string, value: unknown): void {
      if (typeof value !== "object" || value === null || Array.isArray(value))
        throw new Error("Корень модели данных должен быть JSON-объектом");
      store.get().surfaces.editDataModel(surfaceId, value);
    },
    /**
     * A fresh conversation (new chatId = new agent session) with new surfaces; a chosen model is applied to
     * the new chat too (it would start on the CLI default otherwise).
     */
    async reset(chatId: string = randomChatId()): Promise<void> {
      if (busy()) return;
      open({ id: chatId, turns: [] });
      const model = store.get().models?.current;
      if (model !== undefined && model !== "") await models.choose(model);
    },
    /** A saved chat again (the browser's history): its turns, its surfaces re-applied, its server chat id. */
    load(saved: SavedAgentChat): void {
      if (!busy()) open(saved);
    },
    dispose(): void {
      repairs.reset();
      giveUp("chat disposed");
    },
  };
}

export type Chat = ReturnType<typeof createChat>;
