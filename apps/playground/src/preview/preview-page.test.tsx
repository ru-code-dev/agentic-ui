import { render, screen } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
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

  it("[ATOMIC-R17] at a demo's own URL (/preview/examples/<file>, /preview/components/<folder>) draws that demo of the kit, no link needed", async () => {
    const composition = atomicKit.compositionDemos[0]!;
    history.replaceState(null, "", `/preview/examples/${composition.id}/?kit=${atomicKit.id}`);
    const { unmount } = render(<PreviewPage />);
    expect(screen.queryByTestId("preview-hint")).toBeNull();
    for (const text of visibleTexts(composition.messages).slice(0, 2))
      expect(await screen.findByText(text, { exact: false })).toBeTruthy();
    unmount();
    const component = atomicKit.componentDemos[0]!;
    history.replaceState(null, "", `/preview/components/${component.id}/`);
    render(<PreviewPage />);
    expect(screen.queryByTestId("preview-hint")).toBeNull();
    for (const text of visibleTexts(component.messages).slice(0, 1))
      expect(await screen.findByText(text, { exact: false })).toBeTruthy();
  });

  it("[ATOMIC-R17] a demo URL of a demo the kit lacks is a lone tab without a link", () => {
    history.replaceState(null, "", "/preview/examples/nope/");
    render(<PreviewPage />);
    expect(screen.getByTestId("preview-hint")).toBeTruthy();
  });
});

const READABLE = new Set(["text", "label"]);

/** The literal texts the demo's components carry. */
function visibleTexts(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    READABLE.has(key) && typeof child === "string" ? [child] : visibleTexts(child),
  );
}
