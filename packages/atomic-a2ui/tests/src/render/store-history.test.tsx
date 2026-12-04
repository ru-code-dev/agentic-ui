import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { TestProvider } from "../../support/provider.tsx";
import { A2UIStore, useA2UIStore } from "../../../src/render/store.tsx";
import { A2UISurface, type A2UIFailure } from "../../../src/render/surface.tsx";
import { components, create, remove } from "../../support/render.tsx";

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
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
            <A2UISurface key={reply.id} data={clone(reply.data)} onError={onError} />
          ))}
      </A2UIStore>
    </TestProvider>
  );
}

describe("a history remounted under one A2UIStore", () => {
  it("shows an earlier surface again without re-applying its reply", () => {
    const onError = vi.fn();
    const replies = [{ id: "r1", data: [create("s"), titled("s", "First")] }];
    const view = render(<Chat replies={replies} visible={["r1"]} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={[]} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={["r1"]} onError={onError} />);
    expect(screen.getByText("First")).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });

  it("does not re-apply an update reply that scrolls back into view (virtualized list)", () => {
    const onError = vi.fn();
    const replies = [
      { id: "r1", data: [create("s"), titled("s", "Hidden")] },
      { id: "r2", data: [titled("s", "Details")] },
      { id: "r3", data: [titled("s", "Hidden")] },
    ];
    const all = ["r1", "r2", "r3"];
    const view = render(<Chat replies={replies} visible={all} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={["r1", "r3"]} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={all} onError={onError} />);
    expect(screen.getByText("Hidden")).toBeTruthy();
    expect(screen.queryByText("Details")).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it("does not show a surface a later reply re-created when the earlier reply remounts", () => {
    const onError = vi.fn();
    const replies = [
      { id: "r1", data: [create("s"), titled("s", "Old")] },
      { id: "r2", data: [remove("s"), create("s"), titled("s", "New")] },
    ];
    const view = render(<Chat replies={replies} visible={["r1", "r2"]} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={["r2"]} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={["r1", "r2"]} onError={onError} />);
    expect(screen.getAllByText("New")).toHaveLength(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("shows one surface when two identical create replies bracket a delete and the first remounts", () => {
    const onError = vi.fn();
    const same = [create("s"), titled("s", "Same")];
    const replies = [
      { id: "r1", data: same },
      { id: "r2", data: [remove("s")] },
      { id: "r3", data: same },
    ];
    const all = ["r1", "r2", "r3"];
    const view = render(<Chat replies={replies} visible={all} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={["r2", "r3"]} onError={onError} />);
    view.rerender(<Chat replies={replies} visible={all} onError={onError} />);
    expect(screen.getAllByText("Same")).toHaveLength(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("reports an invalid reply once under StrictMode", () => {
    const onError = vi.fn();
    render(
      <StrictMode>
        <Chat
          replies={[{ id: "r1", data: [titled("nowhere", "x")] }]}
          visible={["r1"]}
          onError={onError}
        />
      </StrictMode>,
    );
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

function Validated({
  replies,
  log,
  onError,
}: {
  readonly replies: readonly Reply[];
  readonly log: boolean[];
  readonly onError?: (failure: A2UIFailure) => void;
}) {
  const { validate } = useA2UIStore();
  return replies.map((reply) => {
    const verdict = validate(clone(reply.data));
    log.push(verdict.ok);
    return verdict.ok ? (
      <A2UISurface key={reply.id} data={verdict.messages} {...(onError ? { onError } : {})} />
    ) : (
      <p key={reply.id}>rejected</p>
    );
  });
}

const restored = (replies: readonly Reply[], log: boolean[], onError?: () => void) => (
  <StrictMode>
    <TestProvider>
      <A2UIStore>
        <Validated replies={replies} log={log} {...(onError ? { onError } : {})} />
      </A2UIStore>
    </TestProvider>
  </StrictMode>
);

describe("a restored chat validated in render and rendered in one pass", () => {
  it("accepts a later reply that updates a surface an earlier reply of the same pass creates", () => {
    const log: boolean[] = [];
    const replies = [
      { id: "r1", data: [create("s"), titled("s", "First")] },
      { id: "r2", data: [titled("s", "Second")] },
    ];
    render(restored(replies, log));
    expect(log.every(Boolean)).toBe(true);
    expect(screen.getByText("Second")).toBeTruthy();
  });

  it("accepts a new reply on every render of the same pass (StrictMode double render)", () => {
    const log: boolean[] = [];
    const first = { id: "r1", data: [create("s"), titled("s", "First")] };
    const view = render(restored([first], log));
    log.length = 0;
    view.rerender(restored([first, { id: "r2", data: [create("t"), titled("t", "Other")] }], log));
    expect(log.every(Boolean)).toBe(true);
    expect(screen.getByText("Other")).toBeTruthy();
  });

  it("forgets the verdicts of a pass once it is over: a reply checked but never shown holds no surface", async () => {
    const log: boolean[] = [];
    const Probe = ({ text }: { readonly text: string }) => {
      log.push(useA2UIStore().validate([create("s"), titled("s", text)]).ok);
      return null;
    };
    const view = render(
      <A2UIStore>
        <Probe text="Checked" />
      </A2UIStore>,
    );
    await Promise.resolve();
    view.rerender(
      <A2UIStore>
        <Probe text="Other" />
      </A2UIStore>,
    );
    expect(log).toEqual([true, true]);
  });

  it("a reply identical to an earlier createSurface reply: validate ok, nothing shown twice, no error", () => {
    const log: boolean[] = [];
    const onError = vi.fn();
    const reply = [create("s"), titled("s", "Card")];
    const view = render(restored([{ id: "r1", data: reply }], log, onError));
    view.rerender(
      restored(
        [
          { id: "r1", data: reply },
          { id: "r2", data: reply },
        ],
        log,
        onError,
      ),
    );
    expect(log.every(Boolean)).toBe(true);
    expect(onError).not.toHaveBeenCalled();
    expect(screen.getAllByText("Card")).toHaveLength(1);
    expect(screen.queryByText("rejected")).toBeNull();
  });
});
