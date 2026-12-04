import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PreviewPage } from "./preview-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

describe("/preview opened directly [PG-23]", () => {
  it("tells a lone tab without a share link what to do, instead of a blank page", () => {
    history.replaceState(null, "", "/preview");
    render(<PreviewPage />);
    expect(screen.getByTestId("preview-hint").textContent).toContain(
      "откройте превью из Workspace",
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows no hint in a frame, where the page that owns it renders into the preview", () => {
    history.replaceState(null, "", "/preview");
    vi.stubGlobal("parent", {});
    render(<PreviewPage />);
    expect(screen.queryByTestId("preview-hint")).toBeNull();
  });

  it("shows no hint for a tab that carries a share link", () => {
    history.replaceState(null, "", "/preview#AAAA");
    render(<PreviewPage />);
    expect(screen.queryByTestId("preview-hint")).toBeNull();
  });
});
