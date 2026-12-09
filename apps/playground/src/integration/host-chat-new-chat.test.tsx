import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
import { describe, expect, it, vi } from "vite-plus/test";
import type { AgentClient, Outcome } from "../agent/client.ts";
import { HostChatFrame } from "./host-chat-frame.tsx";

const SCOPE = "atomic/integration/byo-chat-store/new-chat";

const card = (title: string, status: string) => [
  { version: "v0.9", createSurface: { surfaceId: "request", catalogId: atomicKit.catalogId } },
  {
    version: "v0.9",
    updateComponents: {
      surfaceId: "request",
      components: [
        { id: "root", component: "Flex", direction: "column", children: ["t", "s"] },
        { id: "t", component: "Title", text: title },
        { id: "s", component: "Caption", text: { path: "/status" } },
      ],
    },
  },
  { version: "v0.9", updateDataModel: { surfaceId: "request", path: "/status", value: status } },
];

const outcome = (messages: readonly unknown[]): Outcome => ({
  chatId: "c",
  status: "ok",
  messages,
  text: "Вот карточка.",
  fallback: false,
  errors: [],
  attempts: 1,
  durationMs: 1,
});

const storeChat = atomicKit.integrations.find((page) => page.slug === "byo-chat-store");
if (storeChat?.kind !== "host-chat") throw new Error("no store integration");

async function send(text: string) {
  fireEvent.change(screen.getByLabelText("Сообщение хосту"), { target: { value: text } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Отправить хосту" }));
  });
}

describe("«Новый чат» in the store integration", () => {
  it("starts with a new store: the first card of the new chat shows although the old chat used the same surface id", async () => {
    const replies = [
      outcome(card("Первый чат", "Ожидает")),
      outcome([
        {
          version: "v0.9",
          updateDataModel: { surfaceId: "request", path: "/status", value: "Подтверждено" },
        },
      ]),
      outcome(card("Второй чат", "Ожидает")),
    ];
    const prompt = vi.fn(async () => replies.shift() as Outcome);
    const client: AgentClient = {
      prompt,
      action: vi.fn(),
      cancel: vi.fn(async () => undefined),
      progress: vi.fn(async () => undefined),
      models: vi.fn(async () => undefined),
      setModel: vi.fn(async (_chat, model: string) => model),
    };
    const keeping = {
      scope: SCOPE,
      contractVersion: "urn:test:v1 sha256:0",
      calls: [],
      restoreCalls: vi.fn(),
    };
    render(<HostChatFrame client={client} Messages={storeChat.Demo} keeping={keeping} />);
    await waitFor(() => expect(screen.getByTestId("host-chat").dataset["restored"]).toBe("true"));
    await send("покажи");
    await waitFor(() => expect(screen.getByText("Первый чат")).toBeTruthy());
    await send("подтверди");
    await waitFor(() => expect(screen.getByText("Подтверждено")).toBeTruthy());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Новый чат" }));
    });
    await send("покажи");
    await waitFor(() => expect(screen.getByText("Второй чат")).toBeTruthy());
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
    expect(screen.queryByText("Первый чат")).toBeNull();
  });
});
