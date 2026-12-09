import { describe, expect, it } from "vite-plus/test";
import { chatScope, chatStore, chatTitle, type SavedChat } from "./chat-store.ts";

const saved = (id: string, scope: string, updatedAt: number): SavedChat => ({
  id,
  scope,
  title: id,
  createdAt: updatedAt,
  updatedAt,
  contractVersion: "v1",
  data: { turns: [id] },
});

describe("the browser's chats", () => {
  it("lists a page's chats newest first, separate per kit and page, and keeps the one the page shows", async () => {
    const atomic = chatScope("atomic", "agent");
    const other = chatScope("other", "agent");
    await chatStore.save(saved("a1", atomic, 1));
    await chatStore.save(saved("a2", atomic, 3));
    await chatStore.save(saved("o1", other, 2));
    await chatStore.save(saved("i1", chatScope("atomic", "integration/byo-chat"), 2));
    expect((await chatStore.list(atomic)).map((chat) => chat.id)).toEqual(["a2", "a1"]);
    expect((await chatStore.list(other)).map((chat) => chat.id)).toEqual(["o1"]);
    expect(await chatStore.current(atomic)).toBe("a2");
    expect(await chatStore.get("a1")).toEqual(saved("a1", atomic, 1));
    expect(await chatStore.get("nope")).toBeUndefined();
    await chatStore.setCurrent(atomic, "a1");
    expect(await chatStore.current(atomic)).toBe("a1");
    await chatStore.setCurrent(atomic, undefined);
    expect(await chatStore.current(atomic)).toBeUndefined();
    expect((await chatStore.list(atomic)).map((chat) => chat.id)).toEqual(["a2", "a1"]);
  });

  it("deleting a chat drops it from the list and, when it was the shown one, from the page", async () => {
    const scope = chatScope("atomic", "agent");
    const seen: string[] = [];
    const stop = chatStore.subscribe((changed) => seen.push(changed));
    await chatStore.save(saved("a1", scope, 1));
    await chatStore.save(saved("a2", scope, 2));
    await chatStore.remove(scope, "a1");
    expect(await chatStore.current(scope)).toBe("a2");
    await chatStore.remove(scope, "a2");
    expect(await chatStore.current(scope)).toBeUndefined();
    expect(await chatStore.list(scope)).toEqual([]);
    stop();
    await chatStore.save(saved("a3", scope, 3));
    expect(seen).toEqual([scope, scope, scope, scope]);
  });

  it("[LR-04] removeOutdated deletes the chats of a kit saved under another contract version (and the pointers to them), nothing else", async () => {
    const atomic = chatScope("atomic", "agent");
    const hostPage = chatScope("atomic", "integration/byo-chat/live");
    const other = chatScope("other", "agent");
    const old = (id: string, scope: string): SavedChat => ({
      ...saved(id, scope, 1),
      contractVersion: "v0",
    });
    await chatStore.save(saved("keep", atomic, 1));
    await chatStore.save(old("old-a", atomic));
    await chatStore.save(old("old-h", hostPage));
    await chatStore.save(old("foreign", other));
    await chatStore.save({
      ...saved("none", atomic, 2),
      contractVersion: undefined as unknown as string,
    });
    await chatStore.setCurrent(atomic, "old-a");
    const seen: string[] = [];
    const stop = chatStore.subscribe((changed) => seen.push(changed));
    const removed = await chatStore.removeOutdated({ atomic: "v1" });
    stop();
    expect(removed.map((chat) => chat.id).toSorted()).toEqual(["none", "old-a", "old-h"]);
    expect((await chatStore.list(atomic)).map((chat) => chat.id)).toEqual(["keep"]);
    expect(await chatStore.list(hostPage)).toEqual([]);
    expect((await chatStore.list(other)).map((chat) => chat.id)).toEqual(["foreign"]);
    expect(await chatStore.current(atomic)).toBeUndefined();
    expect(new Set(seen)).toEqual(new Set([atomic, hostPage]));
    expect(await chatStore.removeOutdated({ atomic: "v1" })).toEqual([]);
    expect(seen).toHaveLength(2);
  });

  it("titles a chat by its first message on one line, shortened", () => {
    expect(chatTitle("  Имя,Сумма\nАнна,1200\n\nПокажи таблицей  ")).toBe(
      "Имя,Сумма Анна,1200 Покажи таблицей",
    );
    expect(chatTitle("x".repeat(80))).toBe(`${"x".repeat(59)}…`);
  });
});
