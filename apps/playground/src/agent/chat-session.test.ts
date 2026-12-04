import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { chatOn, demoOf, outcome, serverFetch } from "./test-fixtures.ts";

describe.each(KITS)("Agent chat of the $id kit: models, new chats, edits", (kit) => {
  const { messages, surfaceId } = demoOf(kit);
  const server = (routes: Parameters<typeof serverFetch>[0]) =>
    serverFetch(routes, kit.contractVersion);

  it("offers the server's models and applies the chosen one; no /models means no choice", async () => {
    const { fetch, requests } = server({
      models: () => ({
        models: [
          { id: "model-a", name: "A" },
          { id: "model-b", name: "B" },
        ],
        current: "model-a",
      }),
      model: ({ body }) => ({ chatId: body["chatId"], model: body["model"] }),
    });
    const chat = chatOn(kit, fetch);
    await chat.loadModels();
    expect(chat.getState().models).toMatchObject({ current: "model-a", pending: false });
    await chat.setModel("model-b");
    expect(chat.getState().models?.current).toBe("model-b");
    expect(requests.at(-1)?.body).toMatchObject({ model: "model-b", catalogId: kit.catalogId });
    const bare = chatOn(kit, server({}).fetch);
    await bare.loadModels();
    expect(bare.getState().models).toBeUndefined();
  });

  it("starts a new conversation with new surfaces and keeps the chosen model", async () => {
    const { fetch, requests } = server({
      prompt: () => outcome(messages),
      models: () => ({ models: [{ id: "model-a", name: "A" }], current: "model-a" }),
      model: ({ body }) => ({ chatId: body["chatId"], model: body["model"] }),
    });
    const chat = chatOn(kit, fetch);
    await chat.loadModels();
    await chat.send("покажи");
    const before = chat.getState();
    await chat.reset();
    const after = chat.getState();
    expect(after.chatId).not.toBe(before.chatId);
    expect(after.turns).toEqual([]);
    expect(after.surfaces).not.toBe(before.surfaces);
    expect(after.surfaces.processor.getSurfaces().size).toBe(0);
    expect(requests.at(-1)).toMatchObject({
      endpoint: "model",
      body: { chatId: after.chatId, model: "model-a" },
    });
  });

  it("edits a data model only with an object and only of a surface it holds", async () => {
    const chat = chatOn(kit, server({ prompt: () => outcome(messages) }).fetch);
    await chat.send("покажи");
    expect(() => chat.editDataModel(surfaceId, [1])).toThrow("JSON-объектом");
    expect(() => chat.editDataModel("ghost", {})).toThrow();
    chat.editDataModel(surfaceId, { edited: true });
    expect(chat.getState().surfaces.processor.getSurface(surfaceId)?.dataModel.get("/edited")).toBe(
      true,
    );
  });

  it("sends the last prompt again for the fallback surface's retry action", async () => {
    const { fetch, requests } = server({ prompt: () => outcome(messages) });
    const chat = chatOn(kit, fetch);
    await chat.action({ name: "agent.retry", surfaceId: "agent-fallback" });
    expect(requests).toHaveLength(0);
    await chat.send("покажи");
    await chat.action({ name: "agent.retry", surfaceId: "agent-fallback" });
    expect(requests.map(({ endpoint, body }) => [endpoint, body["text"]])).toEqual([
      ["prompt", "покажи"],
      ["prompt", "покажи"],
    ]);
  });
});
