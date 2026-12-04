import { act, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import type { A2UIAction } from "../../../../src/render/surface.tsx";
import { renderData, surface } from "../../../support/render.tsx";

const clickable = (extra: object) =>
  surface("s", [
    {
      id: "root",
      component: "Button",
      label: "Press",
      action: { event: { name: "go", context: { id: "7" } } },
      ...extra,
    },
  ]);

describe("Button", () => {
  it("shows its label and dispatches its action with resolved context", async () => {
    const seen: A2UIAction[] = [];
    renderData(clickable({ color: "danger", size: "lg" }), {
      onAction: (action) => seen.push(action),
    });
    await act(async () => {
      screen.getByRole("button", { name: "Press" }).click();
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]?.name).toBe("go");
    expect(seen[0]?.context).toEqual({ id: "7" });
    expect(seen[0]?.surfaceId).toBe("s");
    expect(seen[0]?.sourceComponentId).toBe("root");
    expect(typeof seen[0]?.timestamp).toBe("string");
  });

  it("renders with default color and size when none are given", () => {
    renderData(surface("s", [{ id: "root", component: "Button", label: "Plain" }]));
    expect(screen.getByRole("button", { name: "Plain" })).toBeTruthy();
  });

  it("renders the secondary colour", () => {
    renderData(
      surface("s", [{ id: "root", component: "Button", label: "Second", color: "secondary" }]),
    );
    expect(screen.getByRole("button", { name: "Second" })).toBeTruthy();
  });

  it("stays clickable without an onAction handler", async () => {
    renderData(clickable({}));
    await act(async () => {
      screen.getByRole("button", { name: "Press" }).click();
    });
    expect(screen.getByRole("button", { name: "Press" })).toBeTruthy();
  });
});
