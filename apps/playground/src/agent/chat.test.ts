import { describe, expect, it, vi } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { chatOn, demoOf, json, outcome, serverFetch, update } from "./test-fixtures.ts";

const states = (chat: ReturnType<typeof chatOn>) =>
  chat.getState().turns.map((turn) => turn.result?.state);
const later = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe.each(KITS)("Agent chat of the $id kit", (kit) => {
  const { messages, surfaceId } = demoOf(kit);
  const server = (routes: Parameters<typeof serverFetch>[0]) =>
    serverFetch(routes, kit.contractVersion);

  it("sends the kit's catalogId on every request and shows the validated UI with the reply's text", async () => {
    const { fetch, requests } = server({
      prompt: () => outcome(messages, { text: "Готово" }),
      action: () => outcome(update(surfaceId), { text: "Обновлено" }),
    });
    const chat = chatOn(kit, fetch);
    await chat.send("  покажи  ");
    const [first] = chat.getState().turns;
    expect(first?.result).toMatchObject({ state: "ui", text: "Готово", surfaceIds: [surfaceId] });
    expect(chat.getState().surfaces.processor.getSurface(surfaceId)).toBeDefined();
    await chat.action({ name: "go", surfaceId, context: { a: 1 }, dataModel: { b: 2 } });
    expect(states(chat)).toEqual(["ui", "ui"]);
    expect(chat.getState().surfaces.processor.getSurfaces().size).toBe(1);
    expect(
      requests.map(({ endpoint, body }) => [endpoint, body["catalogId"], body["chatId"]]),
    ).toEqual([
      ["prompt", kit.catalogId, chat.getState().chatId],
      ["action", kit.catalogId, chat.getState().chatId],
    ]);
    expect(requests[0]?.body["text"]).toBe("покажи");
    expect(requests[1]?.body).toMatchObject({
      surfaceId,
      event: { name: "go", context: { a: 1 } },
      dataModel: { b: 2 },
    });
  });

  it("keeps the text of a reply without UI as a text turn that changes no surface", async () => {
    const chat = chatOn(kit, server({ prompt: () => outcome([], { text: "Только текст" }) }).fetch);
    await chat.send("привет");
    expect(chat.getState().turns[0]?.result).toMatchObject({
      state: "text",
      text: "Только текст",
      surfaceIds: [],
    });
    expect(chat.getState().surfaces.processor.getSurfaces().size).toBe(0);
  });

  it("refuses a reply the kit rejects against the surfaces it holds, shows why, and retry asks the same request again", async () => {
    let calls = 0;
    const { fetch, requests } = server({
      prompt: () => outcome(calls++ === 0 ? update("ghost") : messages),
    });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    expect(chat.getState().turns[0]?.result).toMatchObject({
      state: "rejected",
      surfaceIds: [],
      problem: { kind: "invalid-ui", request: "POST /api/prompt" },
    });
    expect(chat.getState().turns[0]?.result?.errors.length).toBeGreaterThan(0);
    expect(chat.getState().surfaces.processor.getSurfaces().size).toBe(0);
    expect(chat.getState().status).toBe("error");
    await chat.retry();
    expect(states(chat)).toEqual(["rejected", "ui"]);
    expect(requests[1]?.body["requestId"]).toBe(requests[0]?.body["requestId"]);
    chat.dispose();
  });

  it("[A5-09] shows a failed request as an error turn with the server's message, and retry runs it again (the same requestId)", async () => {
    let calls = 0;
    const { fetch, requests } = server({
      prompt: () =>
        calls++ === 0
          ? json({ error: "unavailable", message: "сервис недоступен" }, 503)
          : outcome(messages),
    });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    expect(chat.getState().turns[0]?.result).toMatchObject({
      state: "error",
      reason: "http_503",
      problem: { kind: "http", httpStatus: 503, title: "сервис недоступен" },
    });
    await chat.retry();
    expect(states(chat)).toEqual(["error", "ui"]);
    expect(requests).toHaveLength(2);
  });

  it("marks a fallback answer as failed UI and an answer of another contract as an error with both versions", async () => {
    const fallback = server({
      prompt: () =>
        outcome([], { status: "fallback", fallback: true, text: "не вышло", errors: ["x"] }),
    });
    const failed = chatOn(kit, fallback.fetch);
    await failed.send("покажи");
    expect(failed.getState().turns[0]?.result).toMatchObject({
      state: "failed-ui",
      text: "не вышло",
    });
    const other = chatOn(
      kit,
      serverFetch({ prompt: () => outcome(messages) }, "urn:other sha256:000000000000").fetch,
    );
    await other.send("покажи");
    expect(other.getState().turns[0]?.result?.problem).toMatchObject({ kind: "contract" });
    expect(other.getState().turns[0]?.result?.problem?.title).toContain(kit.contractVersion);
  });

  it("ignores a message while a turn runs; Cancel asks the server and the cancelled answer ends the turn", async () => {
    let release!: () => void;
    const { fetch, requests } = server({
      prompt: () =>
        new Promise<object>((done) => (release = () => done(outcome([], { status: "cancelled" })))),
      cancel: ({ body }) => {
        release();
        return { chatId: body["chatId"], cancelled: true };
      },
    });
    const chat = chatOn(kit, fetch);
    const turn = chat.send("долго");
    await chat.send("ещё");
    expect(chat.getState().working).toBeDefined();
    await chat.cancel();
    await turn;
    expect(states(chat)).toEqual(["cancelled"]);
    expect(requests.map(({ endpoint }) => endpoint).filter((name) => name !== "progress")).toEqual([
      "prompt",
      "cancel",
    ]);
  });

  it("aborts the request in the browser when the server has no /cancel", async () => {
    const { fetch } = server({
      prompt: () => new Promise<object>(() => {}),
    });
    const chat = chatOn(kit, (input, init) =>
      String(input).endsWith("/prompt")
        ? new Promise((_, reject) =>
            init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
          )
        : fetch(input, init),
    );
    const turn = chat.send("долго");
    await later(5);
    await chat.cancel();
    await turn;
    expect(chat.getState().turns[0]?.result).toMatchObject({ state: "cancelled", reason: "local" });
  });

  it("follows /progress while the turn runs and stops polling an endpoint nobody has", async () => {
    let release!: () => void;
    const progress = {
      state: "repairing",
      attempt: 2,
      maxAttempts: 4,
      errors: ["e"],
      errorCount: 1,
      elapsedMs: 10,
    };
    const { fetch } = server({
      prompt: () => new Promise<object>((done) => (release = () => done(outcome(messages)))),
      progress: ({ body }) => ({ chatId: body["chatId"], ...progress }),
    });
    const chat = chatOn(kit, fetch);
    const turn = chat.send("покажи");
    await vi.waitFor(() => expect(chat.getState().working?.progress?.attempt).toBe(2));
    release();
    await turn;
    expect(chat.getState().working).toBeUndefined();
  });
});
