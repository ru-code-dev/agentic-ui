import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { chatStore } from "../chats/chat-store.ts";
import { KITS } from "../kits.ts";
import { persistAgentChat } from "./chat-persistence.ts";
import { chatOn, demoOf, outcome, serverFetch } from "./test-fixtures.ts";

describe.each(KITS)("deleting the current Agent chat of the $id kit", (kit) => {
  it("is refused while its turn runs: the chat stays saved and shown", async () => {
    const { messages } = demoOf(kit);
    const releases: (() => void)[] = [];
    const gate = new Promise<void>((done) => releases.push(done));
    let turns = 0;
    const { fetch } = serverFetch(
      { prompt: async () => (++turns === 2 ? gate.then(() => outcome(messages)) : outcome([])) },
      kit.contractVersion,
    );
    const chat = chatOn(kit, fetch);
    const history = persistAgentChat(kit, chat);
    await history.restored;
    await chat.send("первый");
    await waitFor(async () => expect(await chatStore.list(history.scope)).toHaveLength(1));
    const [saved] = await chatStore.list(history.scope);
    const running = chat.send("медленно");
    await waitFor(() => expect(chat.busy()).toBe(true));
    await history.remove(saved!);
    expect(await chatStore.list(history.scope)).toHaveLength(1);
    expect(chat.getState().chatId).toBe(saved?.id);
    releases[0]?.();
    await running;
    await waitFor(async () =>
      expect((await chatStore.get(saved!.id))?.data).toMatchObject({ turns: [{}, {}] }),
    );
    chat.dispose();
  });
});
