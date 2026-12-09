import type { KitHostChatProps, KitIntegration } from "@agentic-ui/kit-settings";
import type { ComponentType } from "react";
import { ByoChat } from "./integrations/byo-chat.tsx";
import byoChat from "./integrations/byo-chat.tsx?raw";
import { ByoChatStore } from "./integrations/byo-chat-store.tsx";
import byoChatStore from "./integrations/byo-chat-store.tsx?raw";
import { INTEGRATIONS, type IntegrationMeta } from "./integrations/meta.ts";

interface HostChatDemo {
  readonly Demo: ComponentType<KitHostChatProps>;
  readonly source: string;
}

const DEMOS: Record<string, HostChatDemo> = {
  "byo-chat": { Demo: ByoChat, source: byoChat },
  "byo-chat-store": { Demo: ByoChatStore, source: byoChatStore },
};

const withDemo = (meta: IntegrationMeta): KitIntegration => {
  const demo = DEMOS[meta.slug];
  if (demo === undefined) throw new Error(`integration ${meta.slug} has no demo`);
  return { ...meta, ...demo };
};

export const integrations: readonly KitIntegration[] = INTEGRATIONS.map(withDemo);
