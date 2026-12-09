import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { create } from "zustand";
import type { AgentLog } from "./agent-chat.ts";
import { AgentPanels } from "./agent-panels.tsx";
import type { UseChat } from "./use-chat.ts";

// The panels over an empty chat: no turn, no event, no data model; the collapse state and toggle come from the page.
const log = {
  useLog: create(() => ({ events: [], runtimeErrors: [], dataModels: {} })),
  clear: vi.fn(),
} as unknown as AgentLog;
const chat = { turns: [], chat: { editDataModel: vi.fn() } } as unknown as UseChat;

const mount = (collapsed: boolean) => {
  const onToggle = vi.fn();
  render(
    <AgentPanels
      chat={chat}
      log={log}
      toPreview={vi.fn()}
      collapsed={collapsed}
      onToggle={onToggle}
    />,
  );
  return onToggle;
};

describe("the Agent page's bottom panel collapses to its tab strip like the Workspace's", () => {
  it("open: says so, offers Collapse, and a tab click is a tab click", () => {
    const onToggle = mount(false);
    expect(screen.getByTestId("agent-panels").getAttribute("data-collapsed")).toBe("false");
    fireEvent.click(screen.getByRole("tab", { name: /^Модель данных/ }));
    expect(onToggle).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Collapse panel" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("collapsed: says so, offers Expand, and a tab click expands it", () => {
    const onToggle = mount(true);
    expect(screen.getByTestId("agent-panels").getAttribute("data-collapsed")).toBe("true");
    expect(screen.queryByRole("button", { name: "Collapse panel" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Expand panel" }));
    fireEvent.click(screen.getByRole("tab", { name: /^События/ }));
    expect(onToggle).toHaveBeenCalledTimes(2);
  });
});
