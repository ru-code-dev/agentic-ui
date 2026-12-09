import type { KitSettings } from "@agentic-ui/kit-settings";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { chatScope, chatStore, type SavedChat } from "./chat-store.ts";
import { clearOutdatedChats, useOutdatedChats } from "./outdated-chats.ts";

const kit = (version: string) => ({ id: "atomic", contractVersion: version }) as KitSettings;
const chat = (id: string, contractVersion: string): SavedChat => ({
  id,
  scope: chatScope("atomic", "agent"),
  title: id,
  createdAt: 1,
  updatedAt: 1,
  contractVersion,
  data: {},
});

beforeEach(() => useOutdatedChats.setState({ notice: undefined }));

describe("saved chats follow the kit's contract version [LR-04]", () => {
  it("[LR-04] a changed contract version clears the saved chats and leaves a notice", async () => {
    await chatStore.save(chat("a", "v1"));
    await chatStore.save(chat("b", "v1"));
    expect(await clearOutdatedChats([kit("v2")])).toBe(2);
    expect(await chatStore.list(chatScope("atomic", "agent"))).toEqual([]);
    expect(useOutdatedChats.getState().notice).toEqual({ count: 2, version: "v2" });
    useOutdatedChats.getState().dismiss();
    expect(useOutdatedChats.getState().notice).toBeUndefined();
  });

  it("[LR-04] the same contract version (a component-code change) keeps the chats and says nothing", async () => {
    await chatStore.save(chat("a", "v1"));
    expect(await clearOutdatedChats([kit("v1")])).toBe(0);
    expect((await chatStore.list(chatScope("atomic", "agent"))).map((c) => c.id)).toEqual(["a"]);
    expect(useOutdatedChats.getState().notice).toBeUndefined();
    await chatStore.remove(chatScope("atomic", "agent"), "a");
  });

  it("[LR-04] a browser whose chat storage fails has nothing to clear", async () => {
    const failing = vi
      .spyOn(chatStore, "removeOutdated")
      .mockRejectedValue(new Error("no storage"));
    expect(await clearOutdatedChats([kit("v2")])).toBe(0);
    expect(useOutdatedChats.getState().notice).toBeUndefined();
    failing.mockRestore();
  });

  it("[LR-04] no kit, no notice", async () => {
    expect(await clearOutdatedChats([])).toBe(0);
  });
});
