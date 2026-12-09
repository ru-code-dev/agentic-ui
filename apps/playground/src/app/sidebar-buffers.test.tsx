import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { originalOf, SCRATCH_ID, sourceOf } from "../state/buffers.ts";
import { useSession } from "../state/session-store.ts";
import { useWorkspace } from "../state/workspace-store.ts";
import { installBufferRoute } from "../workspace/buffer-route.ts";
import { usePathname } from "./router.tsx";
import { Sidebar } from "./sidebar.tsx";

const [first, second] = atomicKit.compositionDemos;
const component = atomicKit.componentDemos[0]!;
const store = () => useWorkspace.getState();
const sourceNow = () => sourceOf(store().buffers, store().activeId);
const edit = (text: string) => act(() => store().setSource(text));
const item = (id: string) => screen.getByTestId(`buffer-${id}`);
const workspaceLink = () => screen.getByRole("link", { name: "Workspace" });

/** The sidebar on the live URL, the store following it, as main.tsx wires the app. */
function Shell() {
  return <Sidebar pathname={usePathname()} kit={atomicKit} kits={[atomicKit]} />;
}

let uninstall = () => {};
beforeEach(() => {
  store().resetAll();
  useSession.getState().clearEvents();
  history.replaceState(null, "", "/workspace");
  uninstall = installBufferRoute("/workspace");
  render(<Shell />);
});
afterEach(() => uninstall());

/** The browser's Back: the entry before, then the popstate event the app listens to. */
const goBack = (to: string) =>
  act(() => {
    history.replaceState(null, "", to);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });

describe("the menu's buffers [PG-01]", () => {
  it("opens on the Workspace item, highlighted, with no edited mark anywhere", () => {
    expect(workspaceLink().getAttribute("aria-current")).toBe("page");
    expect(screen.queryAllByRole("img", { name: "Edited" })).toHaveLength(0);
    expect(screen.queryAllByRole("button", { name: "Reset to original" })).toHaveLength(0);
  });

  it("opens an example's own buffer when it is picked, and highlights only the active item", () => {
    fireEvent.click(screen.getByTestId(`example-${first!.id}`));
    expect(store().activeId).toBe(first!.id);
    expect(sourceNow()).toBe(originalOf(atomicKit, first!.id));
    expect(screen.getByTestId(`example-${first!.id}`).getAttribute("aria-current")).toBe("page");
    expect(workspaceLink().getAttribute("aria-current")).toBeNull();
    fireEvent.click(screen.getByTestId(`example-${component.id}`));
    expect(screen.getByTestId(`example-${first!.id}`).getAttribute("aria-current")).toBeNull();
    expect(screen.getByTestId(`example-${component.id}`).getAttribute("aria-current")).toBe("page");
  });

  it("[ATOMIC-R17] every item is a link to its own URL (`/workspace`, `/workspace/examples/<file>`, `/workspace/components/<folder>`), a click sets the URL, and Back brings the earlier buffer back", () => {
    expect(workspaceLink().getAttribute("href")).toBe("/workspace/");
    expect(screen.getByTestId(`example-${first!.id}`).getAttribute("href")).toBe(
      `/workspace/examples/${first!.id}/`,
    );
    expect(screen.getByTestId(`example-${component.id}`).getAttribute("href")).toBe(
      `/workspace/components/${component.id}/`,
    );
    fireEvent.click(screen.getByTestId(`example-${first!.id}`));
    expect(location.pathname).toBe(`/workspace/examples/${first!.id}/`);
    fireEvent.click(screen.getByTestId(`example-${component.id}`));
    expect(location.pathname).toBe(`/workspace/components/${component.id}/`);
    expect(store().activeId).toBe(component.id);
    goBack(`/workspace/examples/${first!.id}/`);
    expect(store().activeId).toBe(first!.id);
    expect(screen.getByTestId(`example-${first!.id}`).getAttribute("aria-current")).toBe("page");
    goBack("/workspace/");
    expect(store().activeId).toBe(SCRATCH_ID);
    expect(workspaceLink().getAttribute("aria-current")).toBe("page");
  });

  it("[ATOMIC-R17] on another page no menu item is the current page, whatever buffer the Workspace holds", () => {
    fireEvent.click(screen.getByTestId(`example-${first!.id}`));
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Pages" })).getByRole("link", {
        name: "Components",
      }),
    );
    expect(location.pathname).toBe("/components/");
    expect(store().activeId).toBe(first!.id);
    expect(
      screen.queryAllByRole("link", { current: "page" }).map((link) => link.textContent),
    ).toEqual(["Components"]);
    goBack(`/workspace/examples/${first!.id}/`);
    expect(screen.getByTestId(`example-${first!.id}`).getAttribute("aria-current")).toBe("page");
  });

  it("marks an edited buffer with a dot and a Reset icon that restores the original", () => {
    fireEvent.click(screen.getByTestId(`example-${first!.id}`));
    expect(within(item(first!.id)).queryByRole("img", { name: "Edited" })).toBeNull();
    edit("[edited]");
    expect(within(item(first!.id)).getByRole("img", { name: "Edited" })).toBeTruthy();
    expect(within(item(second!.id)).queryByRole("img", { name: "Edited" })).toBeNull();
    fireEvent.click(within(item(first!.id)).getByRole("button", { name: "Reset to original" }));
    expect(sourceNow()).toBe(originalOf(atomicKit, first!.id));
    expect(within(item(first!.id)).queryByRole("img", { name: "Edited" })).toBeNull();
  });

  it("keeps each buffer's text while the others are open; Workspace is always the scratch buffer", () => {
    edit("typed in the scratch buffer");
    expect(within(item(SCRATCH_ID)).getByRole("img", { name: "Edited" })).toBeTruthy();
    fireEvent.click(screen.getByTestId(`example-${first!.id}`));
    edit("[edited example]");
    fireEvent.click(screen.getByTestId(`example-${second!.id}`));
    expect(sourceNow()).toBe(originalOf(atomicKit, second!.id));
    fireEvent.click(workspaceLink());
    expect(store().activeId).toBe(SCRATCH_ID);
    expect(sourceNow()).toBe("typed in the scratch buffer");
    expect(workspaceLink().getAttribute("aria-current")).toBe("page");
    fireEvent.click(screen.getByTestId(`example-${first!.id}`));
    expect(sourceNow()).toBe("[edited example]");
    fireEvent.click(within(item(SCRATCH_ID)).getByRole("button", { name: "Reset to original" }));
    fireEvent.click(workspaceLink());
    expect(sourceNow()).toBe("");
  });

  it("starts the next buffer with a clean session, and keeps it when the same buffer is picked again", () => {
    const log = () =>
      act(() =>
        useSession.getState().logEvent({
          time: "t",
          kind: "action",
          surfaceId: "s",
          name: "e",
          context: undefined,
          dataModel: undefined,
        }),
      );
    fireEvent.click(screen.getByTestId(`example-${first!.id}`));
    log();
    act(() => useSession.getState().reportError("render", "boom"));
    fireEvent.click(screen.getByTestId(`example-${first!.id}`));
    expect(useSession.getState().events).toHaveLength(1);
    expect(useSession.getState().previewErrors).toHaveLength(1);
    fireEvent.click(screen.getByTestId(`example-${second!.id}`));
    expect(useSession.getState().events).toHaveLength(0);
    expect(useSession.getState().previewErrors).toHaveLength(0);
  });
});
