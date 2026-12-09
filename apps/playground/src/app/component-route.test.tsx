import { render, screen } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

// The pages themselves are not under test: what matters is which page the path reaches.
vi.mock("../catalog/component-detail-page.tsx", () => ({
  ComponentDetailPage: ({ slug }: { slug: string }) => <p data-testid="component-page">{slug}</p>,
}));
vi.mock("../workspace/workspace-page.tsx", () => ({
  WorkspacePage: () => <p data-testid="workspace-page" />,
}));

// jsdom has no Web Animations API; the sidebar's ScrollArea calls it on a timer.
Element.prototype.getAnimations ??= () => [];

afterEach(() => history.pushState(null, "", "/workspace"));

/** Folder names a kit's component registry accepts: lower-case words joined by `-`, digits included. */
const SLUGS = [
  "flex",
  "key-value-table",
  "detail-card-variant-1",
  "table-2-columns",
  "h1",
  "bar-3d",
];

describe("the component page route (/components/<folder>)", () => {
  it.each(SLUGS)("%s: opens that component's page, never the Workspace", async (slug) => {
    history.pushState(null, "", `/components/${slug}`);
    const { App } = await import("./app.tsx");
    render(<App />);
    expect((await screen.findByTestId("component-page")).textContent).toBe(slug);
    expect(screen.queryByTestId("workspace-page")).toBeNull();
  });

  it.each([
    "/components/Flex",
    "/components/1-Card",
    "/components/a--b",
    "/",
    "/nowhere",
    "/workspace/examples/none",
  ])(
    "[ATOMIC-R17] %s is no page of its own: the app goes to /workspace/, replacing the entry",
    async (path) => {
      history.pushState(null, "", "/components");
      history.pushState(null, "", path);
      const { App } = await import("./app.tsx");
      render(<App />);
      expect(await screen.findByTestId("workspace-page")).toBeTruthy();
      expect(location.pathname).toBe("/workspace/");
      expect(screen.queryByTestId("component-page")).toBeNull();
    },
  );

  it.each([
    "/workspace",
    `/workspace/examples/${atomicKit.compositionDemos[0]!.id}`,
    `/workspace/components/${atomicKit.componentDemos[0]!.id}`,
  ])("[ATOMIC-R17] %s is the Workspace at that URL", async (path) => {
    history.pushState(null, "", path);
    const { App } = await import("./app.tsx");
    render(<App />);
    expect(await screen.findByTestId("workspace-page")).toBeTruthy();
    expect(location.pathname).toBe(`${path}`);
  });
});
