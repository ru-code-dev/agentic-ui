import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { atomicKit } from "atomic-a2ui-playground";
import { useWorkspace } from "../state/workspace-store.ts";
import { Sidebar } from "./sidebar.tsx";

const second = { ...atomicKit, id: "second", label: "second" };

describe("the kit selector in the sidebar", () => {
  it("is not shown when there is one kit", () => {
    const { container } = render(<Sidebar pathname="/" kit={atomicKit} kits={[atomicKit]} />);
    expect(screen.queryByTestId("kit-selector")).toBeNull();
    expect(container.querySelector("aside")?.getAttribute("data-kit")).toBe("atomic");
  });

  it("is shown with one option per kit when there is more than one, and choosing one sets the kit", () => {
    render(<Sidebar pathname="/" kit={atomicKit} kits={[atomicKit, second]} />);
    expect(screen.getByTestId("kit-selector")).toBeTruthy();
    expect(screen.getByTestId("kit-option-atomic").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("kit-option-second").getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByTestId("kit-option-atomic"));
    expect(useWorkspace.getState().kit).toBe("atomic");
  });
});
