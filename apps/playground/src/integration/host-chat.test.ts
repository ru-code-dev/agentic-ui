import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { AgentClient, Outcome, PromptRequest } from "../agent/client.ts";
import { AgentRequestError } from "../agent/responses.ts";
import { outcome } from "../agent/test-fixtures.ts";
import { chatStore } from "../chats/chat-store.ts";
import type { LoggedCall } from "./connection.ts";
import { useHostChat, type HostChatKeeping } from "./host-chat.ts";

const UI = [{ version: "v0.9", createSurface: { surfaceId: "s", catalogId: "urn:x" } }];
const answer = (messages: readonly unknown[], text: string): Outcome => ({
  ...outcome(messages, { text }),
  status: "ok",
});

function client(over: Partial<AgentClient> = {}): AgentClient {
  return {
    prompt: vi.fn(async (_chatId, { text }: PromptRequest) =>
      answer(text === "ui" ? UI : [], `re: ${text}`),
    ),
    action: vi.fn(async () => answer([], "done")),
    cancel: vi.fn(async () => undefined),
    progress: vi.fn(async () => undefined),
    models: vi.fn(async () => ({ models: [{ id: "a", name: "A" }], current: "a" })),
    setModel: vi.fn(async (_chatId, model: string) => model),
    ...over,
  };
}

const CALL: LoggedCall = {
  id: 1,
  time: "t",
  request: "POST /prompt",
  body: {},
  status: 200,
  reply: {},
};
const keeping = (scope = "atomic/integration/byo-chat/scripted"): HostChatKeeping => ({
  scope,
  contractVersion: "urn:test:v1 sha256:0",
  calls: [CALL],
  restoreCalls: vi.fn(),
});
const hook = (api: AgentClient, keep = keeping()) => renderHook(() => useHostChat(api, keep));

describe("useHostChat: the host's own chat over our server", () => {
  it("keeps every prompt and reply as messages; a reply with UI carries it as an a2ui part", async () => {
    const api = client();
    const { result } = hook(api);
    act(() => result.current.send("hi"));
    expect(result.current.busy).toBe(true);
    expect(result.current.messages).toEqual([
      { id: "user-1", role: "user", parts: [{ type: "text", text: "hi" }] },
    ]);
    await waitFor(() => expect(result.current.busy).toBe(false));
    act(() => result.current.send("ui"));
    await waitFor(() => expect(result.current.messages).toHaveLength(4));
    expect(result.current.messages[1]?.parts).toEqual([{ type: "text", text: "re: hi" }]);
    expect(result.current.messages[3]?.parts).toEqual([
      { type: "text", text: "re: ui" },
      { type: "a2ui", data: UI },
    ]);
    const chatIds = vi.mocked(api.prompt).mock.calls.map((call) => call[0]);
    expect(chatIds[0]).toMatch(/^chat-[0-9a-f]{16}$/);
    expect(chatIds[1]).toBe(chatIds[0]);
  });

  it("posts a surface action with its context as the host's own message and keeps the reply", async () => {
    const api = client();
    const { result } = hook(api);
    act(() => result.current.sendAction({ surfaceId: "s", name: "confirm", context: { n: 1 } }));
    await waitFor(() => expect(result.current.messages).toHaveLength(2));
    expect(api.action).toHaveBeenCalledWith(expect.any(String), {
      surfaceId: "s",
      event: { name: "confirm", context: { n: 1 } },
    });
    expect(result.current.messages.map((message) => message.parts[0])).toEqual([
      { type: "text", text: "▶ confirm" },
      { type: "text", text: "done" },
    ]);
  });

  it("shows a failed request as the server's problem, and a host note as the host's own message", async () => {
    const api = client({
      prompt: vi.fn(async () => {
        throw new AgentRequestError({
          kind: "http",
          request: "POST /prompt",
          httpStatus: 503,
          title: "сервис временно недоступен",
          details: [],
          excerpt: "",
        });
      }),
      action: vi.fn(async () => {
        throw new Error("offline");
      }),
    });
    const { result } = hook(api);
    act(() => result.current.send("x"));
    await waitFor(() => expect(result.current.messages).toHaveLength(2));
    expect(result.current.messages[1]?.parts).toEqual([
      { type: "text", text: "Ошибка: сервис временно недоступен" },
    ]);
    act(() => result.current.sendAction({ surfaceId: "s", name: "go" }));
    await waitFor(() => expect(result.current.messages).toHaveLength(4));
    expect(result.current.messages[3]?.parts).toEqual([{ type: "text", text: "Ошибка: offline" }]);
    act(() => result.current.notify("Интерфейс не показан"));
    expect(result.current.messages[4]).toEqual({
      id: "assistant-5",
      role: "assistant",
      parts: [{ type: "text", text: "Интерфейс не показан" }],
    });
  });

  it("offers the server's models and applies a choice; a refused choice is named; no list without /models", async () => {
    const api = client({
      setModel: vi.fn(async (_chatId, model: string) => {
        if (model === "bad") throw new Error("unknown model");
        return model;
      }),
    });
    const { result } = hook(api);
    await waitFor(() => expect(result.current.models?.current).toBe("a"));
    act(() => result.current.models?.choose("b"));
    expect(result.current.models?.pending).toBe(true);
    await waitFor(() => expect(result.current.models?.current).toBe("b"));
    act(() => result.current.models?.choose("bad"));
    await waitFor(() => expect(result.current.models?.error).toBe("unknown model"));
    expect(result.current.models?.current).toBe("b");
    const bare = hook(client({ models: vi.fn(async () => undefined) }));
    await act(async () => {});
    expect(bare.result.current.models).toBeUndefined();
  });
});

const unknownChat = () =>
  new AgentRequestError(
    {
      kind: "http",
      request: "POST /prompt",
      httpStatus: 409,
      title: "chat is not held",
      details: [],
      excerpt: "",
      code: "unknown_chat",
    },
    true,
  );

describe("useHostChat: the chat kept in the browser", () => {
  it("[FX-05] sends `continued` from the second turn on; a server that lost the chat gets it again with the history, and the host says so", async () => {
    const api = client();
    const { result } = hook(api);
    act(() => result.current.send("ui"));
    await waitFor(() => expect(result.current.messages).toHaveLength(2));
    expect(vi.mocked(api.prompt).mock.calls[0]?.[1]).toEqual({ text: "ui" });
    act(() => result.current.sendAction({ surfaceId: "s", name: "go" }));
    await waitFor(() => expect(result.current.messages).toHaveLength(4));
    expect(vi.mocked(api.action).mock.calls[0]?.[1]).toEqual({
      surfaceId: "s",
      event: { name: "go" },
      continued: true,
    });
    vi.mocked(api.prompt).mockImplementationOnce(async () => {
      throw unknownChat();
    });
    act(() => result.current.send("more"));
    await waitFor(() => expect(result.current.messages).toHaveLength(7));
    expect(result.current.messages[5]?.parts[0]).toEqual({
      type: "text",
      text: "Сервер не знал этот чат: история отправлена заново (ответов применено снова: 1; модели переданы все: 2 хода)",
    });
    expect(vi.mocked(api.prompt).mock.calls[2]?.[1]).toEqual({
      text: "more",
      continued: true,
      history: {
        replies: [UI],
        turns: [
          { request: { kind: "prompt", text: "ui" }, text: "re: ui" },
          { request: { kind: "action", surfaceId: "s", event: { name: "go" } }, text: "done" },
        ],
      },
    });
    expect(result.current.messages[6]?.parts[0]).toEqual({ type: "text", text: "re: more" });
  });

  it("saves the chat after every reply (with the page's request log), restores the current one on the next mount, opens and deletes saved chats", async () => {
    const api = client();
    const keep = keeping();
    const first = hook(api, keep);
    await waitFor(() => expect(first.result.current.restored).toBe(true));
    act(() => first.result.current.send("Покажи карточку"));
    await waitFor(() => expect(first.result.current.messages).toHaveLength(2));
    const id = first.result.current.id;
    await waitFor(async () =>
      expect((await chatStore.list(keep.scope)).map((c) => c.id)).toEqual([id]),
    );
    const [saved] = await chatStore.list(keep.scope);
    expect(saved).toMatchObject({
      id,
      title: "Покажи карточку",
      contractVersion: keep.contractVersion,
      data: { id, calls: [CALL] },
    });
    first.unmount();

    const second = hook(api, keep);
    await waitFor(() => expect(second.result.current.restored).toBe(true));
    expect(second.result.current.id).toBe(id);
    expect(second.result.current.messages).toHaveLength(2);
    expect(keep.restoreCalls).toHaveBeenCalledWith([CALL]);
    act(() => second.result.current.fresh());
    expect(second.result.current.messages).toEqual([]);
    expect(second.result.current.id).not.toBe(id);
    expect(keep.restoreCalls).toHaveBeenLastCalledWith([]);
    expect(await chatStore.current(keep.scope)).toBeUndefined();
    act(() => second.result.current.open(saved!));
    await waitFor(() => expect(second.result.current.id).toBe(id));
    expect(second.result.current.messages).toHaveLength(2);
    expect(await chatStore.current(keep.scope)).toBe(id);
    act(() => second.result.current.remove(saved!));
    await waitFor(() => expect(second.result.current.id).not.toBe(id));
    expect(await chatStore.list(keep.scope)).toEqual([]);
    expect(hook(api, keeping("atomic/integration/byo-chat/live")).result.current.messages).toEqual(
      [],
    );
  });
});
