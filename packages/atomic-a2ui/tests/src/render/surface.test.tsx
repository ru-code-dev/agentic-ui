import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { act, render, screen } from "@testing-library/react";
import { useContext, type ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { TestProvider } from "../../support/provider.tsx";
import { A2UIStore, StoreContext, type AtomicStore } from "../../../src/render/store.tsx";
import { A2UISurface, type A2UIFailure } from "../../../src/render/surface.tsx";
import { expectCaughtRenderError } from "../../support/console.ts";
import { components, create, data, renderData, surface } from "../../support/render.tsx";

const clickable = (id: string) =>
  components(id, [
    {
      id: "root",
      component: "Button",
      label: "Go",
      action: { event: { name: "go", context: {} } },
    },
  ]);

const Shell = ({ children }: { readonly children: ReactNode }) => (
  <TestProvider>
    <A2UIStore>{children}</A2UIStore>
  </TestProvider>
);

describe("A2UISurface (standalone)", () => {
  it("renders the surfaces its own data creates", () => {
    renderData(surface("s", [{ id: "root", component: "Text", text: "Alone" }]));
    expect(screen.getByText("Alone")).toBeTruthy();
  });

  it("reports an invalid payload through onError and renders nothing", () => {
    const errors: string[][] = [];
    renderData([create("s"), components("s", [{ id: "root", component: "Nope" }])], {
      onError: (e) => errors.push(e.errors),
    });
    expect(errors).toHaveLength(1);
    expect(screen.queryByText("Nope")).toBeNull();
  });

  it("keeps two standalone surfaces independent (no cross-message updates)", () => {
    render(
      <TestProvider>
        <A2UISurface data={surface("one", [{ id: "root", component: "Text", text: "One" }])} />
        <A2UISurface data={surface("two", [{ id: "root", component: "Text", text: "Two" }])} />
      </TestProvider>,
    );
    expect(screen.getByText("One")).toBeTruthy();
    expect(screen.getByText("Two")).toBeTruthy();
  });

  it("disposes its private store on unmount", () => {
    const view = renderData(surface("s", [{ id: "root", component: "Text", text: "Bye" }]));
    expect(screen.getByText("Bye")).toBeTruthy();
    view.unmount();
    expect(screen.queryByText("Bye")).toBeNull();
  });
});

describe("A2UISurface action wiring", () => {
  it("calls the newest onAction after the handler changes between renders", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const action = [create("s"), clickable("s")];
    const view = render(
      <TestProvider>
        <A2UISurface data={action} onAction={first} />
      </TestProvider>,
    );
    view.rerender(
      <TestProvider>
        <A2UISurface data={action} onAction={second} />
      </TestProvider>,
    );
    await act(async () => {
      screen.getByRole("button", { name: "Go" }).click();
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("stops calling onAction once its A2UISurface has unmounted", async () => {
    const handler = vi.fn();
    let store: AtomicStore | undefined;
    const Grab = () => {
      store = useContext(StoreContext);
      return null;
    };
    const action = [create("s"), clickable("s")];
    const view = render(
      <Shell>
        <Grab />
        <A2UISurface data={action} onAction={handler} />
      </Shell>,
    );
    view.rerender(
      <Shell>
        <Grab />
      </Shell>,
    );
    await store?.getSurface("s")?.dispatchAction({ event: { name: "go", context: {} } }, "root");
    expect(handler).not.toHaveBeenCalled();
  });
});

/**
 * A surface atomic cannot draw that no validator can refuse at reply time: a template list of 101 items (the checks
 * walk the first 100), whose last item binds the row's text to an object (the Text throws while rendering).
 */
const undrawable = (id: string) => [
  create(id),
  components(id, [
    { id: "root", component: "Flex", children: { componentId: "row", path: "/items" } },
    { id: "row", component: "Text", text: { path: "name" } },
  ]),
  data(id, "/items", [
    ...Array.from({ length: 100 }, (_, i) => ({ name: `n${i}` })),
    { name: { a: 1 } },
  ]),
];
const fine = (id: string, text: string) => surface(id, [{ id: "root", component: "Text", text }]);
const fallbackOf = (failure: A2UIFailure) => (
  <p role="alert">{`${failure.kind} ${failure.surfaceId ?? "-"}: ${failure.errors.join("; ")}`}</p>
);

describe.each([
  ["without a store", (children: ReactNode) => <TestProvider>{children}</TestProvider>],
  ["inside a store", (children: ReactNode) => <Shell>{children}</Shell>],
])("A2UISurface never crashes the host, %s", (_, wrap) => {
  it("a component that throws while rendering: fallback shown, onError once, the host stays mounted", () => {
    const failures: A2UIFailure[] = [];
    const view = render(
      wrap(
        <>
          <h1>Host</h1>
          <A2UISurface data={fine("ok", "Fine")} />
          <A2UISurface
            data={undrawable("bad")}
            onError={(f) => failures.push(f)}
            fallback={fallbackOf}
          />
        </>,
      ),
    );
    expectCaughtRenderError();
    expect(screen.getByText("Host")).toBeTruthy();
    expect(screen.getByText("Fine")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/^render bad: /);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      kind: "render",
      surfaceId: "bad",
      data: undrawable("bad"),
    });
    expect(failures[0]?.errors.length).toBeGreaterThan(0);
    view.rerender(
      wrap(
        <>
          <h1>Host</h1>
          <A2UISurface data={fine("ok", "Fine")} />
          <A2UISurface
            data={undrawable("bad")}
            onError={(f) => failures.push(f)}
            fallback={fallbackOf}
          />
        </>,
      ),
    );
    expect(failures).toHaveLength(1);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("without a fallback the failed surface shows nothing; onError is optional", () => {
    render(wrap(<A2UISurface data={undrawable("bad")} />));
    expectCaughtRenderError();
    expect(document.body.textContent).toBe("");
  });

  it("data the store refuses: fallback shown with kind invalid, onError once", () => {
    const failures: A2UIFailure[] = [];
    const ghost = [data("ghost", "/x", 1)];
    const view = render(
      wrap(<A2UISurface data={ghost} onError={(f) => failures.push(f)} fallback={fallbackOf} />),
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "invalid -: Update for surface 'ghost'",
    );
    view.rerender(
      wrap(<A2UISurface data={ghost} onError={(f) => failures.push(f)} fallback={fallbackOf} />),
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      kind: "invalid",
      errors: [expect.stringContaining("'ghost'")],
      data: ghost,
    });
  });
});

describe("A2UISurface inside a store: a failed surface is drawn again when a later reply changes it", () => {
  it("the repaired surface replaces the fallback; an unrelated reply leaves it alone", () => {
    const failures: A2UIFailure[] = [];
    const history = (replies: readonly { id: string; data: A2uiMessage[] }[]) => (
      <Shell>
        {replies.map((reply) => (
          <A2UISurface
            key={reply.id}
            data={reply.data}
            onError={(f) => failures.push(f)}
            fallback={fallbackOf}
          />
        ))}
      </Shell>
    );
    const first = [{ id: "r1", data: undrawable("bad") }];
    const view = render(history(first));
    expectCaughtRenderError();
    expect(screen.getByRole("alert")).toBeTruthy();
    view.rerender(history([...first, { id: "r2", data: fine("other", "Other") }]));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(failures).toHaveLength(1);
    const repaired = { id: "r3", data: [data("bad", "/items", [{ name: "Drawn" }])] };
    view.rerender(history([...first, { id: "r2", data: fine("other", "Other") }, repaired]));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Drawn")).toBeTruthy();
    expect(failures).toHaveLength(1);
  });
});
