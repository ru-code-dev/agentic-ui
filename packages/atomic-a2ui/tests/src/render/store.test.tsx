import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vite-plus/test";
import { A2UIStore, useA2UIStore } from "../../../src/render/store.tsx";
import { renderCatalog } from "../../../src/render/render-catalog.ts";
import { AtomicStore } from "../../../src/validation/store.ts";
import { A2UISurface, type A2UIFailure } from "../../../src/render/surface.tsx";
import type { ValidationResult } from "../../../src/validation/validate.ts";
import { expectCaughtRenderError } from "../../support/console.ts";
import { components, create, data, remove } from "../../support/render.tsx";

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const titled = (id: string, text: string) =>
  components(id, [{ id: "root", component: "Label", text }]);

interface Reply {
  readonly id: string;
  readonly data: A2uiMessage[];
}

function History({
  replies,
  onError,
}: {
  readonly replies: readonly Reply[];
  readonly onError?: (failure: A2UIFailure) => void;
}) {
  return (
    <A2UIStore>
      {replies.map((reply) => (
        <A2UISurface key={reply.id} data={reply.data} {...(onError ? { onError } : {})} />
      ))}
    </A2UIStore>
  );
}

describe("A2UIStore", () => {
  it("updates an earlier surface in place and survives a fresh re-render", () => {
    const replies = [
      { id: "r1", data: [create("s"), titled("s", "First")] },
      { id: "r2", data: [titled("s", "Second")] },
    ];
    const view = render(<History replies={replies.map(clone)} />);
    expect(screen.getByText("Second")).toBeTruthy();
    expect(screen.queryByText("First")).toBeNull();
    view.rerender(<History replies={replies.map(clone)} />);
    expect(screen.getAllByText("Second")).toHaveLength(1);
    expect(screen.queryByText("First")).toBeNull();
  });

  it("applies identical payloads that arrive as different replies, in order (show, hide, show)", () => {
    const show = [titled("s", "Details")];
    const hide = [titled("s", "Hidden")];
    const replies = [
      { id: "r1", data: [create("s"), titled("s", "Hidden")] },
      { id: "r2", data: clone(show) },
      { id: "r3", data: clone(hide) },
      { id: "r4", data: clone(show) },
    ];
    const view = render(<History replies={replies.map(clone)} />);
    expect(screen.getByText("Details")).toBeTruthy();
    view.rerender(<History replies={replies.map(clone)} />);
    expect(screen.getAllByText("Details")).toHaveLength(1);
    expect(screen.queryByText("Hidden")).toBeNull();
  });

  it("reports a reply identical to an earlier update once its surface is deleted", () => {
    const errors: string[][] = [];
    const update = [data("s", "/x", "1")];
    const replies = [
      { id: "r1", data: [create("s"), titled("s", "Hi")] },
      { id: "r2", data: clone(update) },
      { id: "r3", data: [remove("s")] },
      { id: "r4", data: clone(update) },
    ];
    const view = render(
      <History replies={replies.map(clone)} onError={(e) => errors.push(e.errors)} />,
    );
    view.rerender(<History replies={replies.map(clone)} onError={(e) => errors.push(e.errors)} />);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.[0]).toContain("'s' has no surface to update");
  });

  it("raises no error when history is re-rendered after a delete", () => {
    const errors: string[][] = [];
    const replies = [
      { id: "r1", data: [create("s"), titled("s", "Hi")] },
      { id: "r2", data: [remove("s")] },
    ];
    const view = render(
      <History replies={replies.map(clone)} onError={(e) => errors.push(e.errors)} />,
    );
    view.rerender(<History replies={replies.map(clone)} onError={(e) => errors.push(e.errors)} />);
    expect(screen.queryByText("Hi")).toBeNull();
    expect(errors).toEqual([]);
  });

  it("reports a rejection once and renders nothing for an uncreated surface", () => {
    const errors: string[][] = [];
    const replies = [{ id: "r1", data: [titled("ghost", "X")] }];
    const view = render(
      <History replies={replies.map(clone)} onError={(e) => errors.push(e.errors)} />,
    );
    view.rerender(<History replies={replies.map(clone)} onError={(e) => errors.push(e.errors)} />);
    expect(screen.queryByText("X")).toBeNull();
    expect(errors).toHaveLength(1);
    expect(errors[0]?.[0]).toContain("ghost");
  });

  it("reports a duplicate createSurface instead of throwing (ARV-01)", () => {
    const store = new AtomicStore(renderCatalog);
    store.apply([create("main"), titled("main", "First")]);
    expect(store.apply([create("main"), titled("main", "Second")]).ok).toBe(false);
    store.dispose();
  });

  it("keeps the history up and reports via onError when a reply re-uses a surfaceId (ARV-01)", () => {
    const errors: string[][] = [];
    const replies = [
      { id: "r1", data: [create("main"), titled("main", "First")] },
      { id: "r2", data: [create("main"), titled("main", "Second")] },
    ];
    expect(() =>
      render(<History replies={replies.map(clone)} onError={(e) => errors.push(e.errors)} />),
    ).not.toThrow();
    expect(screen.getByText("First")).toBeTruthy();
    expect(errors).toHaveLength(1);
  });

  it("shows only the newest surface once after create, delete, create again (ARV-02)", () => {
    const replies = [
      { id: "r1", data: [create("s"), titled("s", "One")] },
      { id: "r2", data: [remove("s")] },
      { id: "r3", data: [create("s"), titled("s", "Two")] },
    ];
    render(<History replies={replies.map(clone)} />);
    expect(screen.queryByText("One")).toBeNull();
    expect(screen.getAllByText("Two")).toHaveLength(1);
  });

  it("hides an earlier surface when a later reply deletes it", () => {
    const base = [{ id: "r1", data: [create("s"), titled("s", "Visible")] }];
    const view = render(<History replies={base.map(clone)} />);
    expect(screen.getByText("Visible")).toBeTruthy();
    view.rerender(<History replies={[...base, { id: "r2", data: [remove("s")] }].map(clone)} />);
    expect(screen.queryByText("Visible")).toBeNull();
  });

  it("applies a changed update to the same reply slot", () => {
    const replies = (text: string) => [
      { id: "r1", data: [create("s"), titled("s", "Zero")] },
      { id: "r2", data: [titled("s", text)] },
    ];
    const view = render(<History replies={replies("A").map(clone)} />);
    expect(screen.getByText("A")).toBeTruthy();
    view.rerender(<History replies={replies("B").map(clone)} />);
    expect(screen.getByText("B")).toBeTruthy();
  });

  it("renders nothing for a reply that creates and deletes a surface in one payload", () => {
    const errors: string[][] = [];
    const replies = [{ id: "r1", data: [create("s"), titled("s", "Flash"), remove("s")] }];
    render(<History replies={replies.map(clone)} onError={(e) => errors.push(e.errors)} />);
    expect(screen.queryByText("Flash")).toBeNull();
    expect(errors).toEqual([]);
  });

  it("leaves the caller's messages untouched when a later update changes the data model (F6)", () => {
    const store = new AtomicStore(renderCatalog);
    const first: A2uiMessage[] = [
      create("s"),
      components("s", [{ id: "root", component: "Label", text: { path: "/result" } }]),
      data("s", "/", { result: "First" }),
    ];
    const snapshot = clone(first);
    expect(store.apply(first).ok).toBe(true);
    expect(store.apply([data("s", "/result", "Second")]).ok).toBe(true);
    expect(first).toEqual(snapshot);
    store.dispose();
  });

  it("validates, renders and notifies subscribers directly", () => {
    const store = new AtomicStore(renderCatalog);
    const verdict = store.apply(clone([create("s"), titled("s", "Hi")]));
    expect(verdict.ok).toBe(true);
    expect(store.getSurface("s")).toBeTruthy();
    expect(store.apply([titled("ghost", "no")]).ok).toBe(false);

    let pings = 0;
    const unsubscribe = store.subscribe(() => {
      pings += 1;
    });
    const before = store.getRevision();
    store.apply([create("s2"), titled("s2", "Yo")]);
    expect(pings).toBeGreaterThan(0);
    expect(store.getRevision()).toBeGreaterThan(before);
    unsubscribe();
    store.dispose();
  });
});

const shell = (children: ReactNode) => <A2UIStore>{children}</A2UIStore>;

describe("useA2UIStore", () => {
  it("validates against the surfaces the store holds, re-rendering its user when the store changes; throws outside a store", () => {
    const seen: ValidationResult[] = [];
    const Probe = ({ payload }: { readonly payload: unknown }) => {
      seen.push(useA2UIStore().validate(payload));
      return null;
    };
    const tree = () => (
      <>
        <A2UISurface data={[create("s"), titled("s", "Shown")]} />
        <Probe payload={[data("s", "/x", 1)]} />
      </>
    );
    const view = render(shell(tree()));
    expect(seen.map((verdict) => verdict.ok)).toEqual([false, true]);
    view.rerender(shell(tree()));
    expect(seen.map((verdict) => verdict.ok)).toEqual([false, true, true]);
    expect(() => render(<Probe payload={[]} />)).toThrow("<A2UIStore>");
    expectCaughtRenderError();
  });

  it("hands out the same validate for the same store; validate never applies", () => {
    const seen: ((data: unknown) => ValidationResult)[] = [];
    const Probe = () => {
      seen.push(useA2UIStore().validate);
      return null;
    };
    const view = render(shell(<Probe />));
    view.rerender(shell(<Probe />));
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]);
    expect(seen[0]?.([create("s"), titled("s", "Twice")]).ok).toBe(true);
    expect(seen[0]?.([create("s"), titled("s", "Twice")]).ok).toBe(true);
  });
});
