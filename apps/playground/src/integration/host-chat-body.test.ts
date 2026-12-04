import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { bytesOf } from "../agent/chat-history-data.ts";
import type { AgentClient, PromptRequest } from "../agent/client.ts";
import { AgentRequestError } from "../agent/responses.ts";
import { outcome } from "../agent/test-fixtures.ts";
import { useHostChat } from "./host-chat.ts";

const SERVER_BODY = 1_048_576;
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
const PASTE = `Данные:\n${"id;имя;город;сумма\n1;Иван Петров;Новосибирск;100\n".repeat(5500)}Покажи таблицу.`;

describe("useHostChat: the history resent to a server that lost the chat", () => {
  it("[FX-06] a long chat and a 467 KB paste: the history leaves the paste its room in the server's body", async () => {
    const api: AgentClient = {
      prompt: vi.fn(async (_chatId, { text }: PromptRequest) => ({
        ...outcome([{ n: text.length, rows: "я".repeat(17_500) }], { text: "ok" }),
        status: "ok" as const,
      })),
      action: vi.fn(),
      cancel: vi.fn(async () => undefined),
      progress: vi.fn(async () => undefined),
      models: vi.fn(async () => undefined),
      setModel: vi.fn(),
    };
    const keeping = {
      scope: "atomic/integration/byo-chat/scripted",
      contractVersion: "urn:test:v1 sha256:0",
      calls: [],
      restoreCalls: vi.fn(),
    };
    const { result } = renderHook(() => useHostChat(api, keeping));
    for (let i = 1; i <= 20; i += 1) {
      act(() => result.current.send("x".repeat(i)));
      await waitFor(() => expect(result.current.messages).toHaveLength(2 * i));
    }
    vi.mocked(api.prompt).mockImplementationOnce(async () => {
      throw unknownChat();
    });
    act(() => result.current.send(PASTE));
    await waitFor(() => expect(result.current.messages).toHaveLength(43));
    const resent = vi.mocked(api.prompt).mock.calls.at(-1)?.[1];
    expect(bytesOf(resent)).toBeLessThanOrEqual(SERVER_BODY);
    expect(resent?.history?.replies.length).toBeGreaterThan(5);
    expect(resent?.history?.replies.length).toBeLessThan(18);
  });
});
