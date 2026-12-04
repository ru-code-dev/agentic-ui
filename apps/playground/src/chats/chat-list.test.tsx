import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { useChatsMenu } from "./chat-list.tsx";
import { chatStore, type SavedChat } from "./chat-store.ts";

const SCOPE = "atomic/agent";
const saved = (id: string, title: string, updatedAt: number): SavedChat => ({
  id,
  scope: SCOPE,
  title,
  createdAt: updatedAt,
  updatedAt,
  contractVersion: "v1",
  data: {},
});

function Menu({ open, remove }: { open: (c: SavedChat) => void; remove: (c: SavedChat) => void }) {
  const chats = useChatsMenu(SCOPE, "b", open, remove);
  return (
    <div>
      <header>{chats.toggle}</header>
      {chats.panel}
    </div>
  );
}

describe("the chats menu", () => {
  it("counts the page's chats, lists them newest first with the shown one marked, opens one (closing the list) and deletes one after a confirmation", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    const remove = vi.fn(async (chat: SavedChat) => chatStore.remove(SCOPE, chat.id));
    await chatStore.save(saved("a", "Первый чат", 1));
    await chatStore.save(saved("b", "Второй чат", 2));
    render(<Menu open={open} remove={remove} />);
    const toggle = screen.getByRole("button", { name: "Чаты" });
    await waitFor(() => expect(toggle.textContent).toBe("Чаты 2"));
    expect(screen.queryByTestId("chats-panel")).toBeNull();
    await user.click(toggle);
    const items = screen.getAllByTestId("chat-list-item");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Второй чат"),
      expect.stringContaining("Первый чат"),
    ]);
    expect(items[0]?.getAttribute("aria-current")).toBe("true");
    expect(items[1]?.getAttribute("aria-current")).toBeNull();
    await user.click(screen.getAllByRole("button", { name: "Удалить чат" })[1]!);
    expect(screen.getByTestId("chat-delete-confirm").textContent).toContain("Удалить?");
    await user.click(screen.getByRole("button", { name: "Нет" }));
    expect(screen.queryByTestId("chat-delete-confirm")).toBeNull();
    expect(remove).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("button", { name: "Удалить чат" })[1]!);
    await user.click(screen.getByRole("button", { name: "Да" }));
    expect(remove).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
    await waitFor(() => expect(screen.getAllByTestId("chat-list-item")).toHaveLength(1));
    await user.click(screen.getByText("Второй чат"));
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    expect(screen.queryByTestId("chats-panel")).toBeNull();
    await act(() => chatStore.remove(SCOPE, "b"));
    await user.click(toggle);
    expect(screen.getByTestId("chat-list-empty")).toBeTruthy();
    expect(toggle.textContent).toBe("Чаты");
  });
});
