import type { HostMessage } from "@agentic-ui/kit-settings";
import { act, render, screen, waitFor } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
import { describe, expect, it, vi } from "vite-plus/test";
import type { AgentClient } from "../agent/client.ts";
import { chatStore } from "../chats/chat-store.ts";
import { HostChatFrame } from "./host-chat-frame.tsx";
import type { SavedHostChat } from "./host-chat-history.ts";

const SCOPE = "atomic/integration/byo-chat-store/scripted";
const CHAT = "chat-0123456789abcdef";
const REPLIES = 300;
const REJECTED_EVERY = 10;

const card = (i: number) => [
  { version: "v0.9", createSurface: { surfaceId: `s${i}`, catalogId: atomicKit.catalogId } },
  {
    version: "v0.9",
    updateComponents: {
      surfaceId: `s${i}`,
      components: [
        { id: "root", component: "Flex", direction: "column", children: ["t", "c"] },
        { id: "t", component: "Title", text: `Карточка ${i}` },
        { id: "c", component: "Caption", text: { path: "/note" } },
      ],
    },
  },
  { version: "v0.9", updateDataModel: { surfaceId: `s${i}`, path: "/note", value: `note ${i}` } },
];
const rejected = (i: number) => [
  {
    version: "v0.9",
    updateDataModel: { surfaceId: `s${i - 1}`, path: "/note", value: { not: "a string" } },
  },
];

/** A long chat as the browser kept it: 300 replies, every 10th one the kit rejects (a model slip). */
function longChat(): SavedHostChat {
  const messages: HostMessage[] = [];
  for (let i = 0; i < REPLIES; i += 1) {
    const bad = i % REJECTED_EVERY === REJECTED_EVERY - 1;
    messages.push(
      { id: `user-${2 * i + 1}`, role: "user", parts: [{ type: "text", text: `покажи ${i}` }] },
      {
        id: `assistant-${2 * i + 2}`,
        role: "assistant",
        parts: [
          { type: "text", text: `Готово ${i}` },
          { type: "a2ui", data: JSON.parse(JSON.stringify(bad ? rejected(i) : card(i))) },
        ],
      },
    );
  }
  return {
    id: CHAT,
    messages,
    turns: messages
      .filter((m) => m.role === "user")
      .map(() => ({ request: { kind: "prompt", text: "x" }, text: "" })),
    calls: [],
  };
}

const client = (): AgentClient => ({
  prompt: vi.fn(),
  action: vi.fn(),
  cancel: vi.fn(async () => undefined),
  progress: vi.fn(async () => undefined),
  models: vi.fn(async () => undefined),
  setModel: vi.fn(async (_c, m: string) => m),
});

const storeChat = atomicKit.integrations.find((page) => page.slug === "byo-chat-store");
if (storeChat?.kind !== "host-chat")
  throw new Error("atomic has no host-chat integration with a store");

describe("a restored long chat in the store integration («Свой чат + store»)", () => {
  it("shows every surface again (the rejected replies named), fast, and stays fast on a re-render", async () => {
    const data = longChat();
    await chatStore.save({
      id: CHAT,
      scope: SCOPE,
      title: "x",
      createdAt: 1,
      updatedAt: 1,
      contractVersion: atomicKit.contractVersion,
      data,
    });
    const keeping = {
      scope: SCOPE,
      contractVersion: atomicKit.contractVersion,
      calls: [],
      restoreCalls: vi.fn(),
    };
    const frame = () => (
      <HostChatFrame client={client()} Messages={storeChat.Demo} keeping={keeping} />
    );
    const started = performance.now();
    const view = render(frame());
    await waitFor(() => expect(screen.getByText(`Карточка ${REPLIES - 2}`)).toBeTruthy(), {
      timeout: 20_000,
    });
    const restored = performance.now() - started;
    expect(screen.getAllByRole("alert")).toHaveLength(REPLIES / REJECTED_EVERY);
    expect(screen.getAllByRole("alert")[0]?.textContent).toContain("Интерфейс не прошёл проверку");
    const again = performance.now();
    await act(async () => {
      view.rerender(frame());
    });
    const rerendered = performance.now() - again;
    console.log(
      `restored long chat: ${REPLIES} replies shown in ${restored.toFixed(0)} ms, re-render ${rerendered.toFixed(0)} ms`,
    );
    expect(screen.getAllByText(/^Карточка \d+$/)).toHaveLength(REPLIES - REPLIES / REJECTED_EVERY);
    expect(restored).toBeLessThan(10_000);
    expect(rerendered).toBeLessThan(500);
  }, 60_000);
});
