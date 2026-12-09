import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ChatInput } from "./chat-input.tsx";

function Harness({ onSend, busy = false }: { onSend: (text: string) => void; busy?: boolean }) {
  const [value, setValue] = useState("");
  return (
    <ChatInput
      value={value}
      onChange={setValue}
      onSend={() => onSend(value)}
      busy={busy}
      label="Сообщение"
      placeholder="…"
      sendLabel="Отправить"
    />
  );
}

describe("the chat input", () => {
  it("Enter sends and Shift+Enter inserts a new line", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<Harness onSend={onSend} />);
    const field = screen.getByRole("textbox", { name: "Сообщение" });
    await user.type(field, "первая{Shift>}{Enter}{/Shift}вторая");
    expect(onSend).not.toHaveBeenCalled();
    expect((field as HTMLTextAreaElement).value).toBe("первая\nвторая");
    await user.type(field, "{Enter}");
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith("первая\nвторая");
  });

  it("Enter sends nothing while the text is blank or the chat is busy", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const { rerender } = render(<Harness onSend={onSend} />);
    await user.type(screen.getByRole("textbox", { name: "Сообщение" }), "{Enter}");
    expect(onSend).not.toHaveBeenCalled();
    rerender(<Harness onSend={onSend} busy />);
    await user.type(screen.getByRole("textbox", { name: "Сообщение" }), "текст{Enter}");
    expect(onSend).not.toHaveBeenCalled();
  });
});
