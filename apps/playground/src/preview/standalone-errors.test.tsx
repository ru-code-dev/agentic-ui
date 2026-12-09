import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { isStandalone, StandaloneErrors } from "./standalone-errors.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a preview document without an owner", () => {
  it("is a lone tab only without a parent frame and without an opener", () => {
    expect(isStandalone()).toBe(true);
    vi.stubGlobal("opener", {});
    expect(isStandalone()).toBe(false);
    vi.stubGlobal("opener", null);
    vi.stubGlobal("parent", {});
    expect(isStandalone()).toBe(false);
  });

  it("shows nothing without errors and every error message as an alert otherwise", () => {
    const { rerender } = render(<StandaloneErrors messages={[]} />);
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(<StandaloneErrors messages={["one", "two"]} />);
    expect(screen.getByRole("alert").textContent).toBe("one\ntwo");
  });
});
