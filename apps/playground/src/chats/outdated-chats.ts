import type { KitSettings } from "@agentic-ui/kit-settings";
import { create } from "zustand";
import { KITS } from "../kits.ts";
import { chatStore } from "./chat-store.ts";

/** What the page tells after it cleared chats of an older contract. */
export interface OutdatedChatsNotice {
  /** How many chats were cleared. */
  readonly count: number;
  /** The contract version the kits have now. */
  readonly version: string;
}

interface NoticeState {
  readonly notice: OutdatedChatsNotice | undefined;
  dismiss(): void;
}

export const useOutdatedChats = create<NoticeState>()((set) => ({
  notice: undefined,
  dismiss: () => set({ notice: undefined }),
}));

/**
 * At the start of the page: deletes the saved chats whose contract version is not their kit's now (their surfaces
 * and replies were made for another catalog, so they could not be shown or resent) and leaves a notice for the shell.
 * A component-code change keeps the version and so keeps the chats. A browser without a usable IndexedDB keeps
 * nothing to clear. Resolves with the number of chats cleared.
 */
export async function clearOutdatedChats(kits: readonly KitSettings[] = KITS): Promise<number> {
  const versions = Object.fromEntries(kits.map((kit) => [kit.id, kit.contractVersion]));
  const removed = await chatStore.removeOutdated(versions).catch(() => []);
  const version = kits[0]?.contractVersion;
  if (removed.length > 0 && version !== undefined)
    useOutdatedChats.setState({ notice: { count: removed.length, version } });
  return removed.length;
}
