import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { chatStore } from "../chats/chat-store.ts";
import { bytesOf } from "./chat-history-data.ts";
import { KITS } from "../kits.ts";
import { persistAgentChat } from "./chat-persistence.ts";
import { chatOn, demoOf, json, outcome, serverFetch, update } from "./test-fixtures.ts";

const unknownChat = () =>
  json({ error: "unknown_chat", message: "resend history", contractVersion: "x" }, 409);

describe.each(KITS)("Agent chat of the $id kit, continued and kept", (kit) => {
  const { messages, surfaceId } = demoOf(kit);
  const server = (routes: Parameters<typeof serverFetch>[0]) =>
    serverFetch(routes, kit.contractVersion);

  it("[FX-05] says `continued` from the second turn on; a server that lost the chat gets the chat again, once, and the chat says so", async () => {
    let lost = false;
    const { fetch, requests } = server({
      prompt: () => outcome(messages, { text: "Готово" }),
      action: () => (lost ? unknownChat() : outcome(update(surfaceId), { text: "Обновлено" })),
    });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    expect(requests[0]?.body["continued"]).toBeUndefined();
    await chat.action({ name: "go", surfaceId, context: { a: 1 } });
    expect(requests[1]?.body).toMatchObject({ continued: true });
    expect(requests[1]?.body["history"]).toBeUndefined();
    lost = true;
    await chat.action({ name: "again", surfaceId });
    expect(chat.getState().turns[2]?.result?.state).toBe("error");
    expect(requests.filter((r) => r.endpoint === "action")).toHaveLength(3);
    const [first, resent] = requests.slice(2, 4);
    expect(first?.body["history"]).toBeUndefined();
    expect(resent?.body).toMatchObject({
      continued: true,
      history: {
        replies: [messages, update(surfaceId)],
        turns: [
          { request: { kind: "prompt", text: "покажи" }, text: "Готово" },
          {
            request: { kind: "action", surfaceId, event: { name: "go", context: { a: 1 } } },
            text: "Обновлено",
          },
        ],
      },
    });
    expect(chat.getState().notices).toHaveLength(1);
    expect(chat.getState().notices[0]).toMatchObject({
      code: "unknown_chat",
      title: expect.stringContaining("история отправлена заново"),
      details: ["ответов применено снова: 2", "модели переданы все: 2 хода"],
    });
  });

  it("[FX-06] a chat the server never answered is sent as a new one: «Повторить» after a failed first request has no `continued`, no history and no notice", async () => {
    let up = false;
    const { fetch, requests } = server({
      prompt: () =>
        up
          ? outcome(messages, { text: "Готово" })
          : json({ error: "unavailable", message: "сервис недоступен" }, 503),
    });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    expect(chat.getState().turns[0]?.result?.state).toBe("error");
    up = true;
    await chat.retry();
    expect(requests).toHaveLength(2);
    for (const request of requests) {
      expect(request.body["continued"]).toBeUndefined();
      expect(request.body["history"]).toBeUndefined();
    }
    expect(chat.getState().notices).toEqual([]);
    expect(chat.getState().turns[1]?.result?.state).toBe("ui");
  });

  it("[FX-06] a restart after answered turns still resends the chat, and the failed turn between them is not conversation", async () => {
    let lost = false;
    let broken = false;
    const { fetch, requests } = server({
      prompt: () =>
        broken
          ? json({ error: "unavailable", message: "сервис недоступен" }, 503)
          : lost
            ? unknownChat()
            : outcome(messages, { text: "Готово" }),
    });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    broken = true;
    await chat.send("сломано");
    broken = false;
    lost = true;
    await chat.send("ещё");
    const history = requests.at(-1)?.body["history"] as { turns: unknown[] } | undefined;
    expect(requests.at(-2)?.body["continued"]).toBe(true);
    expect(requests.at(-1)?.body["continued"]).toBe(true);
    expect(history?.turns).toEqual([
      { request: { kind: "prompt", text: "покажи" }, text: "Готово" },
    ]);
  });

  it("[FX-06] a long chat and a 467 KB paste after a restart: the resent history leaves the paste its room, the body fits the server's limit", async () => {
    const pad = (text: string) => [
      { version: "v0.9", updateDataModel: { surfaceId, path: "/pad", value: text } },
    ];
    let lost = false;
    let turn = 0;
    const { fetch, requests } = server({
      prompt: () => {
        if (lost && requests.at(-1)?.body["history"] === undefined) return unknownChat();
        turn += 1;
        return outcome(turn === 1 ? messages : pad("я".repeat(17_500)), { text: "Готово" });
      },
    });
    const chat = chatOn(kit, fetch);
    for (let i = 0; i < 20; i += 1) await chat.send(`ход ${i}`);
    lost = true;
    const paste = `Данные:\n${"id;имя;город;сумма\n1;Иван Петров;Новосибирск;100\n".repeat(5500)}Покажи таблицу.`;
    await chat.send(paste);
    const [refused, resent] = requests.slice(-2);
    expect(refused?.body["history"]).toBeUndefined();
    const history = resent?.body["history"] as { replies: unknown[] };
    expect(bytesOf(resent?.body)).toBeLessThanOrEqual(1_048_576);
    expect(history.replies.length).toBeGreaterThan(5);
    expect(history.replies.length).toBeLessThan(18);
    expect(chat.getState().turns.at(-1)?.result?.state).not.toBe("error");
  });

  it("a restored chat re-applies its replies, keeps its server chat id, numbers new turns after the old ones and re-sends the last prompt on retry", async () => {
    const { fetch, requests } = server({
      prompt: () => outcome(messages, { text: "Готово" }),
      action: () => outcome(update(surfaceId)),
    });
    const source = chatOn(kit, fetch);
    await source.send("покажи");
    await source.action({ name: "go", surfaceId });
    const saved = { id: source.getState().chatId, turns: structuredClone(source.getState().turns) };
    const chat = chatOn(kit, fetch);
    chat.load(saved);
    expect(chat.getState().chatId).toBe(saved.id);
    expect(chat.getState().turns).toEqual(saved.turns);
    expect(
      chat.getState().surfaces.processor.getSurface(surfaceId)?.dataModel.get("/touched"),
    ).toBe(true);
    await chat.action({ name: "agent.retry", surfaceId });
    expect(requests.at(-1)?.body).toMatchObject({
      text: "покажи",
      chatId: saved.id,
      continued: true,
    });
    expect(chat.getState().turns.map((turn) => turn.id)).toEqual([1, 2, 3]);
  });

  it("keeps the chat in the browser: saved after every finished turn, restored on the next session, opened and deleted from the list", async () => {
    const { fetch } = server({ prompt: () => outcome(messages, { text: "Готово" }) });
    const chat = chatOn(kit, fetch);
    const history = persistAgentChat(kit, chat);
    await history.restored;
    expect(await chatStore.list(history.scope)).toEqual([]);
    await chat.send("Имя,Сумма\nАнна,1200");
    await waitFor(async () => expect(await chatStore.list(history.scope)).toHaveLength(1));
    const [saved] = await chatStore.list(history.scope);
    expect(saved).toMatchObject({
      id: chat.getState().chatId,
      title: "Имя,Сумма Анна,1200",
      scope: history.scope,
      contractVersion: kit.contractVersion,
    });
    expect(saved?.data).toEqual({ id: chat.getState().chatId, turns: chat.getState().turns });

    const next = chatOn(kit, fetch);
    const again = persistAgentChat(kit, next);
    await again.restored;
    expect(next.getState().chatId).toBe(saved?.id);
    expect(next.getState().turns).toHaveLength(1);
    await again.fresh();
    expect(next.getState().turns).toEqual([]);
    expect(await chatStore.current(history.scope)).toBeUndefined();
    await again.open(saved!);
    expect(next.getState().chatId).toBe(saved?.id);
    expect(await chatStore.current(history.scope)).toBe(saved?.id);
    await next.send("ещё");
    await waitFor(async () =>
      expect((await chatStore.get(saved!.id))?.data).toMatchObject({ turns: [{}, {}] }),
    );
    await again.remove(saved!);
    expect(await chatStore.list(history.scope)).toEqual([]);
    expect(next.getState().chatId).not.toBe(saved?.id);
    expect(next.getState().turns).toEqual([]);
  });
});
