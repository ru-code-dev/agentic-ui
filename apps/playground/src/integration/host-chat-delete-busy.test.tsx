import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
import { describe, expect, it, vi } from "vite-plus/test";
import type { AgentClient, Outcome } from "../agent/client.ts";
import { chatStore } from "../chats/chat-store.ts";
import { HostChatFrame } from "./host-chat-frame.tsx";

const SCOPE = "atomic/integration/byo-chat/delete-busy";

const outcome = (text: string): Outcome => ({
  chatId: "c",
  status: "ok",
  messages: [],
  text,
  fallback: false,
  errors: [],
  attempts: 1,
  durationMs: 1,
});

const byo = atomicKit.integrations.find((page) => page.slug === "byo-chat");
if (byo?.kind !== "host-chat") throw new Error("no byo integration");

async function send(text: string) {
  fireEvent.change(screen.getByLabelText("Сообщение хосту"), { target: { value: text } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Отправить хосту" }));
  });
}

describe("deleting the current chat of a host-chat integration", () => {
  it("is refused while its turn runs: the chat stays saved and shown", async () => {
    const releases: ((reply: Outcome) => void)[] = [];
    const prompt = vi
      .fn()
      .mockResolvedValueOnce(outcome("первый"))
      .mockImplementationOnce(() => new Promise<Outcome>((done) => releases.push(done)));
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
    render(<HostChatFrame client={client} Messages={byo.Demo} keeping={keeping} />);
    await waitFor(() => expect(screen.getByTestId("host-chat").dataset["restored"]).toBe("true"));
    await send("привет");
    await waitFor(async () => expect(await chatStore.list(SCOPE)).toHaveLength(1));
    await send("медленно");
    await waitFor(() => expect(screen.getByTestId("host-busy")).toBeTruthy());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Чаты/ }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Удалить чат" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Да" }));
    });
    expect(await chatStore.list(SCOPE)).toHaveLength(1);
    await act(async () => releases[0]?.(outcome("второй")));
    await waitFor(() => expect(screen.queryByTestId("host-busy")).toBeNull());
    expect(await chatStore.list(SCOPE)).toHaveLength(1);
    expect(screen.getByText("второй")).toBeTruthy();
  });
});
