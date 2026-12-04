import type { Script, ScriptRequest } from "@agentic-ui/kit-settings";
import { field } from "../agent/http.ts";

export interface ScriptedServerOptions {
  /** The kit's contract version, named by every answer. */
  readonly contractVersion: string;
  /** false: only /prompt and /action exist (a minimal server, SV-C26); default true. */
  readonly optional?: boolean;
  /** How long a reply takes (the working state is visible). */
  readonly delayMs?: number;
}

const MODELS = [
  { id: "scripted", name: "Сценарий", description: "встроенный агент без сервера и LLM" },
  { id: "scripted-slow", name: "Сценарий (медленно)" },
];

const requestOf = (endpoint: string, body: Record<string, unknown>): ScriptRequest =>
  endpoint === "prompt"
    ? { kind: "prompt", text: String(body["text"] ?? "") }
    : {
        kind: "action",
        name: String((body["event"] as { name?: unknown } | undefined)?.name ?? ""),
        surfaceId: String(body["surfaceId"] ?? ""),
        context: (body["event"] as { context?: unknown } | undefined)?.context,
        dataModel: body["dataModel"],
      };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The earlier turns of a chat's `history` as script requests (SERVER-CONTRACT.md: continuing a chat). */
const historyRequests = (history: unknown): ScriptRequest[] => {
  const turns = field(history, "turns");
  if (!Array.isArray(turns)) return [];
  return turns.map((turn: unknown) => {
    const request = field(turn, "request");
    const body: Record<string, unknown> = isRecord(request) ? request : {};
    return requestOf(body["kind"] === "action" ? "action" : "prompt", body);
  });
};

/**
 * The Scripted mode of the Integration pages: an agent server inside the browser, as a `fetch` for
 * `createAgentClient` (so the real client, its response checks and the contract version run). `/prompt` and
 * `/action` ask the script; with `optional`, `/models`, `/model`, `/progress` and `/cancel` answer like the
 * reference server; without, they are 404 (absent). Like the reference server it runs one conversation per
 * `chatId` (a script of its own) and holds only the chats it saw: a `continued` request of another chat is 409
 * `unknown_chat` until it comes with `history`, whose turns are then run through the chat's script so its state
 * is the chat's.
 */
export function scriptedServer(
  newScript: () => Script,
  { contractVersion, optional = true, delayMs = 500 }: ScriptedServerOptions,
): typeof globalThis.fetch {
  const answer = (status: number, body: object) =>
    new Response(JSON.stringify({ contractVersion, ...body }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  let model = MODELS[0]?.id ?? "";
  let running: { startedAt: number; cancel: () => void } | undefined;
  const chats = new Map<string, Script>();
  const reply = async (endpoint: string, body: Record<string, unknown>, signal?: AbortSignal) => {
    const startedAt = Date.now();
    const chatId = String(body["chatId"] ?? "");
    let script = chats.get(chatId);
    if (script === undefined) {
      if (body["continued"] === true && body["history"] === undefined)
        return answer(409, {
          error: "unknown_chat",
          message: `сценарий: чат ${chatId} не известен, отправьте его историю`,
        });
      script = newScript();
      chats.set(chatId, script);
      for (const earlier of historyRequests(body["history"])) script(earlier);
    }
    const scripted = script(requestOf(endpoint, body));
    const wait = scripted.delayMs ?? (model === "scripted-slow" ? delayMs * 4 : delayMs);
    const cancelled = await new Promise<boolean>((done, fail) => {
      const timer = setTimeout(() => done(false), wait);
      running = {
        startedAt,
        cancel: () => {
          clearTimeout(timer);
          done(true);
        },
      };
      signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        fail(new DOMException("The operation was aborted.", "AbortError"));
      });
    }).finally(() => (running = undefined));
    if (scripted.failure !== undefined && !cancelled)
      return answer(scripted.failure, { error: "unavailable", message: scripted.text });
    const said = cancelled ? { text: "Отменено.", messages: [] } : scripted;
    const status = cancelled ? "cancelled" : (said.status ?? "ok");
    return answer(200, {
      chatId: String(body["chatId"] ?? ""),
      status,
      messages: said.messages ?? [],
      text: said.text,
      fallback: status === "fallback",
      errors: status === "fallback" ? ["сценарий: интерфейс не построен"] : [],
      attempts: status === "fallback" ? 4 : 1,
      reason: status === "fallback" ? "attempts_exhausted" : null,
      durationMs: Date.now() - startedAt,
    });
  };
  return async (input, init) => {
    const url = new URL(String(input), "http://scripted");
    const endpoint = url.pathname.split("/").at(-1) ?? "";
    const body = (init?.body === undefined ? {} : JSON.parse(String(init.body))) as Record<
      string,
      unknown
    >;
    const chatId = String(body["chatId"] ?? url.searchParams.get("chatId") ?? "");
    if (endpoint === "prompt" || endpoint === "action")
      return reply(endpoint, body, init?.signal ?? undefined);
    if (!optional) return new Response("Not Found", { status: 404 });
    if (endpoint === "models")
      return answer(200, { models: MODELS, default: MODELS[0]?.id, current: model });
    if (endpoint === "model") {
      model = String(body["model"]);
      return answer(200, { chatId, model });
    }
    if (endpoint === "cancel") {
      const cancelled = running !== undefined;
      running?.cancel();
      return answer(200, { chatId, cancelled });
    }
    if (endpoint === "progress" && running !== undefined)
      return answer(200, {
        chatId,
        state: "running",
        attempt: 1,
        maxAttempts: 4,
        errors: [],
        errorCount: 0,
        elapsedMs: Date.now() - running.startedAt,
      });
    return answer(404, { error: "not_found", message: `нет запроса для ${endpoint}` });
  };
}
