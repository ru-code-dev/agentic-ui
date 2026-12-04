import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { ChatHistory } from "./chat-history.tsx";
import { chatOn, outcome, serverFetch } from "./test-fixtures.ts";
import { useChat } from "./use-chat.ts";

const [kit] = KITS;
const original = Element.prototype.scrollIntoView;
const chat = chatOn(
  kit,
  serverFetch({ prompt: () => outcome([], { text: "Готово" }) }, kit.contractVersion).fetch,
);

/** The history of a real chat on a scripted server, as the Agent page renders it. */
function History() {
  return <ChatHistory chat={useChat(chat, true)} />;
}

beforeEach(() => {
  // Newer browsers return a Promise from scroll methods (OWN-01: the owner's crash on 867c5dc).
  Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as unknown as typeof original;
});
afterEach(() => {
  Element.prototype.scrollIntoView = original;
  vi.restoreAllMocks();
});

describe("ChatHistory with a Promise-returning scrollIntoView [OWN-01]", () => {
  it("renders across updates without calling the scroll result as an effect cleanup", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await chat.send("первый");
    const view = render(<History />);
    await act(() => chat.send("второй"));
    await act(() => chat.send("третий"));
    view.unmount();
    expect(errors).not.toHaveBeenCalled();
    render(<History />);
    expect(screen.getAllByTestId("chat-turn")).toHaveLength(3);
  });
});
