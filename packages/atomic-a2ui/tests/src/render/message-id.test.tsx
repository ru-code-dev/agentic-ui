import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { TestProvider } from "../../support/provider.tsx";
import { A2UIStore, AtomicStore, useA2UIStore } from "../../../src/render/store.tsx";
import { A2UISurface, type A2UIFailure } from "../../../src/render/surface.tsx";
import { components, create, data, remove } from "../../support/render.tsx";

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const fallback = (failure: A2UIFailure) => <p>{failure.errors.join()}</p>;
const titled = (id: string, text: string) =>
  components(id, [{ id: "root", component: "Title", text }]);

interface Reply {
  readonly id: string;
  readonly data: A2uiMessage[];
}

function Chat({
  replies,
  visible,
  onError,
}: {
  readonly replies: readonly Reply[];
  readonly visible: readonly string[];
  readonly onError: (failure: A2UIFailure) => void;
}) {
  return (
    <TestProvider>
      <A2UIStore>
        {replies
          .filter((reply) => visible.includes(reply.id))
          .map((reply) => (
            <A2UISurface key={reply.id} id={reply.id} data={clone(reply.data)} onError={onError} />
          ))}
      </A2UIStore>
    </TestProvider>
  );
}

function Verdict({ reply, id }: { readonly reply: A2uiMessage[]; readonly id: string }) {
  const { validate } = useA2UIStore();
  return <p>{validate(reply, id).ok ? "valid" : "invalid"}</p>;
}

describe("a reply identified by the host's message id", () => {
  const refresh = [remove("s"), create("s"), titled("s", "Fresh")];
  const replies = [
    { id: "r1", data: [create("s"), titled("s", "Old")] },
    { id: "r2", data: refresh },
    { id: "r3", data: refresh },
  ];
  const all = ["r1", "r2", "r3"];

  it("keeps the live surface when the later of two identical refresh replies remounts first (virtualized list)", () => {
    const onError = vi.fn();
    const view = render(<Chat replies={replies} visible={all} onError={onError} />);
    expect(screen.getAllByText("Fresh")).toHaveLength(1);
    view.rerender(<Chat replies={replies} visible={[]} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={["r3"]} onError={onError} />);
    expect(screen.getAllByText("Fresh")).toHaveLength(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("applies identical replies of different ids one after the other and shows the history again in any order", () => {
    const onError = vi.fn();
    const view = render(<Chat replies={replies} visible={all} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={[]} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={["r2", "r3"]} onError={onError} />);
    expect(screen.getAllByText("Fresh")).toHaveLength(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("is the same reply whenever its id comes back with the same data, even as a new array", () => {
    const onError = vi.fn();
    const first = [{ id: "r1", data: [create("s"), titled("s", "First")] }];
    const view = render(<Chat replies={first} visible={["r1"]} onError={onError} />);
    view.rerender(<Chat replies={first} visible={[]} onError={onError} />);
    view.rerender(<Chat replies={first} visible={["r1"]} onError={onError} />);
    expect(screen.getAllByText("First")).toHaveLength(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("rejects an id reused with other data, naming the id; the earlier reply stays as it was", () => {
    const onError = vi.fn();
    const failures: A2UIFailure[] = [];
    render(
      <TestProvider>
        <A2UIStore>
          <A2UISurface id="r1" data={[create("s"), titled("s", "First")]} onError={onError} />
          <A2UISurface
            id="r1"
            data={[create("s"), titled("s", "Changed")]}
            onError={(failure) => {
              failures.push(failure);
              onError(failure);
            }}
          />
        </A2UIStore>
      </TestProvider>,
    );
    expect(screen.getAllByText("First")).toHaveLength(1);
    expect(screen.queryByText("Changed")).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      kind: "invalid",
      errors: ["id 'r1' was already used for another reply"],
    });
  });

  it("shows the failure of an id reused by the same component, and the reply again when its data returns", () => {
    const onError = vi.fn();
    const show = (text: string) => (
      <TestProvider>
        <A2UIStore>
          <A2UISurface
            id="r1"
            data={[create("s"), titled("s", text)]}
            onError={onError}
            fallback={fallback}
          />
        </A2UIStore>
      </TestProvider>
    );
    const view = render(show("First"));
    view.rerender(show("Changed"));
    expect(screen.getByText("id 'r1' was already used for another reply")).toBeTruthy();
    expect(onError).toHaveBeenCalledTimes(1);
    view.rerender(show("First"));
    expect(screen.getAllByText("First")).toHaveLength(1);
    expect(screen.queryByText(/already used/)).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("keeps updating an earlier surface by its surfaceId from a reply with another id", () => {
    const onError = vi.fn();
    const view = render(
      <TestProvider>
        <A2UIStore>
          <A2UISurface id="m1" data={[create("s"), titled("s", "Card")]} onError={onError} />
          <A2UISurface
            id="m2"
            data={[components("s", [{ id: "root", component: "Title", text: "Updated" }])]}
            onError={onError}
          />
        </A2UIStore>
      </TestProvider>,
    );
    expect(view.getAllByText("Updated")).toHaveLength(1);
    expect(view.queryByText("Card")).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it("shows a standalone surface (no store above) and reports an invalid one once", () => {
    const onError = vi.fn();
    const view = render(
      <TestProvider>
        <A2UISurface id="m1" data={[create("s"), titled("s", "Alone")]} />
        <A2UISurface id="m2" data={[data("gone", "/x", 1)]} onError={onError} />
      </TestProvider>,
    );
    expect(view.getAllByText("Alone")).toHaveLength(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("useA2UIStore().validate with an id", () => {
  const card = [create("s"), titled("s", "Card")];
  const update = [data("s", "/x", 1)];

  it("rejects a reply of equal data after its surface was deleted, while the surface refuses it too", () => {
    const onError = vi.fn();
    render(
      <TestProvider>
        <A2UIStore>
          <A2UISurface id="m1" data={card} onError={onError} />
          <A2UISurface id="m2" data={update} onError={onError} />
          <A2UISurface id="m3" data={[remove("s")]} onError={onError} />
          <Verdict reply={clone(update)} id="m4" />
          <A2UISurface id="m4" data={clone(update)} onError={onError} />
        </A2UIStore>
      </TestProvider>,
    );
    expect(screen.getByText("invalid")).toBeTruthy();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("rejects an id held with other data, accepted or only checked, and changes nothing", () => {
    const store = new AtomicStore();
    const other = [create("s"), titled("s", "Other")];
    expect(store.check(card, "m1")).toMatchObject({ ok: true });
    const clash = { ok: false, errors: ["id 'm1' was already used for another reply"] };
    expect(store.check(other, "m1")).toEqual(clash);
    expect(store.apply(other, "m1")).toEqual(clash);
    expect(store.apply(clone(card), "m1")).toMatchObject({ ok: true });
    expect(store.check(other, "m1")).toEqual(clash);
    expect(store.apply(other, "m1")).toEqual(clash);
    expect(store.getSurface("s")?.componentsModel.get("root")?.properties["text"]).toBe("Card");
    expect(store.check(other, "m2")).toMatchObject({ ok: false });
  });

  it("answers through useA2UIStore().validate: invalid for other data under a known id, valid for the same", () => {
    render(
      <TestProvider>
        <A2UIStore>
          <A2UISurface id="m1" data={card} />
          <Verdict reply={[create("s"), titled("s", "Other")]} id="m1" />
          <Verdict reply={clone(card)} id="m1" />
        </A2UIStore>
      </TestProvider>,
    );
    expect(screen.getAllByText("invalid")).toHaveLength(1);
    expect(screen.getAllByText("valid")).toHaveLength(1);
  });

  it("answers ok for a reply it already holds under that id", () => {
    const store = new AtomicStore();
    expect(store.apply(card, "m1").ok).toBe(true);
    expect(store.apply([remove("s")], "m2").ok).toBe(true);
    expect(store.check(clone(card), "m1")).toMatchObject({ ok: true });
    expect(store.check(clone(update), "m5")).toMatchObject({ ok: false });
    expect(store.check(clone(card), "m6")).toMatchObject({ ok: true });
  });
});

describe("a reply without an id", () => {
  it("is still told apart by its content: a host that sends no id keeps today's behaviour", () => {
    const store = new AtomicStore();
    const card = [create("s"), titled("s", "Card")];
    const update = [data("s", "/x", 1)];
    expect(store.apply(card).ok).toBe(true);
    expect(store.apply(update).ok).toBe(true);
    expect(store.apply([remove("s")]).ok).toBe(true);
    expect(store.check(clone(update)).ok).toBe(true);
    expect(store.check([data("s", "/y", 2)]).ok).toBe(false);
  });
});
