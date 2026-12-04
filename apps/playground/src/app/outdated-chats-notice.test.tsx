import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { useOutdatedChats } from "../chats/outdated-chats.ts";
import { OutdatedChatsNotice } from "./outdated-chats-notice.tsx";

describe("the cleared-chats notice [LR-04]", () => {
  it("[LR-04, FX-04, FX-05] shows nothing until chats were cleared, then names how many and the new version, until dismissed", async () => {
    const view = render(<OutdatedChatsNotice />);
    expect(view.container.innerHTML).toBe("");
    act(() => useOutdatedChats.setState({ notice: { count: 3, version: "urn:x:v1 sha256:abc" } }));
    const notice = screen.getByTestId("outdated-chats-notice");
    expect(notice.textContent).toContain("сохранённые чаты очищены: 3 чата");
    expect(notice.textContent).toContain("urn:x:v1 sha256:abc");
    await userEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    expect(screen.queryByTestId("outdated-chats-notice")).toBeNull();
    act(() => useOutdatedChats.setState({ notice: { count: 1, version: "v" } }));
    expect(screen.getByTestId("outdated-chats-notice").textContent).toContain(
      "сохранённые чаты очищены: 1 чат",
    );
    act(() => useOutdatedChats.setState({ notice: { count: 5, version: "v" } }));
    expect(screen.getByTestId("outdated-chats-notice").textContent).toContain("5 чатов");
  });
});
