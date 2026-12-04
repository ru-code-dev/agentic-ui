import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { REPAIR_DELAY_MS } from "./repair.ts";
import { chatOn, demoOf, outcome, serverFetch, update } from "./test-fixtures.ts";

const prompts = (requests: ReturnType<typeof serverFetch>["requests"]) =>
  requests.filter(({ endpoint }) => endpoint === "prompt").map(({ body }) => body);

const settle = () => new Promise((done) => setTimeout(done, REPAIR_DELAY_MS + 150));

describe.each(KITS)("Agent chat repairs for the $id kit (DEC-063, DEC-064)", (kit) => {
  const { messages, surfaceId } = demoOf(kit);
  const server = (routes: Parameters<typeof serverFetch>[0]) =>
    serverFetch(routes, kit.contractVersion);

  it("[DEC-063] sends a reply the kit rejects back once with the exact errors and the rejected turnId; the repaired UI is shown", async () => {
    const replies = [
      outcome(update("ghost"), { turnId: "t1" }),
      outcome(messages, { turnId: "t2" }),
    ];
    const { fetch, requests } = server({ prompt: () => replies.shift() ?? outcome(messages) });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    await settle();
    const [asked, repair] = prompts(requests);
    expect(repair?.["repairOf"]).toBe("t1");
    expect(repair?.["chatId"]).toBe(asked?.["chatId"]);
    expect(String(repair?.["text"])).toContain("ghost");
    expect(repair?.["requestId"]).not.toBe(asked?.["requestId"]);
    const { turns, surfaces } = chat.getState();
    expect(turns.map((turn) => turn.result?.state)).toEqual(["rejected", "ui"]);
    expect(turns[1]?.request).toMatchObject({ kind: "prompt", repair: true });
    expect(surfaces.processor.getSurface(surfaceId)).toBeDefined();
  });

  it("does not repair a repair: a reply rejected again stays rejected and Повторить asks the user's request", async () => {
    const { fetch, requests } = server({ prompt: () => outcome(update("ghost")) });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    await settle();
    await settle();
    expect(prompts(requests)).toHaveLength(2);
    expect(chat.getState().turns.map((turn) => turn.result?.state)).toEqual([
      "rejected",
      "rejected",
    ]);
    await chat.retry();
    expect(prompts(requests)[2]?.["text"]).toBe("покажи");
    chat.dispose();
  });

  it("drops a shown reply that fails to render, asks for one repair naming it, and shows the repaired UI", async () => {
    const replies = [outcome(messages, { turnId: "t1" }), outcome(messages, { turnId: "t2" })];
    const { fetch, requests } = server({ prompt: () => replies.shift() ?? outcome(messages) });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    chat.reportRenderError("Avatar «go»: boom");
    chat.reportRenderError("Avatar «go»: boom");
    await settle();
    const [, repair] = prompts(requests);
    expect(repair?.["repairOf"]).toBe("t1");
    expect(String(repair?.["text"]).match(/Avatar «go»/g)).toHaveLength(1);
    expect(chat.getState().surfaces.processor.getSurfaces().size).toBe(1);
    expect(chat.getState().surfaces.processor.getSurface(surfaceId)).toBeDefined();
    chat.reportRenderError("Avatar «go»: again");
    await settle();
    expect(prompts(requests)).toHaveLength(2);
  });

  it("[A5-03] carries every error of a render-error burst in one repair", async () => {
    const { fetch, requests } = server({ prompt: () => outcome(messages, { turnId: "t1" }) });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    chat.reportRenderError("Button «b1»: boom");
    chat.reportRenderError("Avatar «a1»: boom");
    await settle();
    const text = String(prompts(requests)[1]?.["text"]);
    expect(text).toContain("Button «b1»");
    expect(text).toContain("Avatar «a1»");
    chat.dispose();
  });

  it("keeps a shown reply without turnId on screen and sends no repairOf", async () => {
    const { fetch, requests } = server({ prompt: () => outcome(messages) });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    chat.reportRenderError("Avatar «go»: boom");
    await settle();
    const [, repair] = prompts(requests);
    expect("repairOf" in (repair ?? {})).toBe(false);
    expect(chat.getState().turns[1]?.request).toMatchObject({ repair: true });
    chat.dispose();
  });

  it("asks for no repair when the last turn showed no UI", async () => {
    const { fetch, requests } = server({ prompt: () => outcome([], { text: "Только текст" }) });
    const chat = chatOn(kit, fetch);
    await chat.send("привет");
    chat.reportRenderError("Avatar «go»: boom");
    await settle();
    expect(prompts(requests)).toHaveLength(1);
  });

  it("drops a pending repair when a new chat starts", async () => {
    const { fetch, requests } = server({ prompt: () => outcome(messages, { turnId: "t1" }) });
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    chat.reportRenderError("Avatar «go»: boom");
    await chat.reset();
    await settle();
    expect(prompts(requests)).toHaveLength(1);
  });
});
