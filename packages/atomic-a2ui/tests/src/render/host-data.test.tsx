import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { A2UIStore, useA2UIStore } from "../../../src/render/store.tsx";
import { A2UISurface } from "../../../src/render/surface.tsx";
import { validate } from "../../../src/validation/validate.ts";
import { TestProvider } from "../../support/provider.tsx";
import { components, create } from "../../support/render.tsx";

const loneInvalid = { version: "v0.9", updateComponents: { surfaceId: "x", components: [] } };
const loneValid = create("solo");

const NOT_REPLIES: readonly (readonly [string, unknown])[] = [
  ["null", null],
  ["undefined", undefined],
  ["an empty object", {}],
  ["a string", "text"],
  ["a number", 7],
  ["a boolean", true],
  ["one invalid message object", loneInvalid],
  ["an array of null", [null]],
  ["an array with junk", [1, "x", null, {}, [create("a")]]],
  ["a function", () => 1],
];

describe("every entry point judges any host value instead of throwing", () => {
  it.each(NOT_REPLIES)("validate(%s) answers ok: false", (_, value) => {
    expect(validate(value).ok).toBe(false);
  });

  it.each(NOT_REPLIES)(
    "<A2UISurface data=%s> shows the fallback and calls onError once (kind invalid, data an array)",
    (_, value) => {
      const onError = vi.fn();
      const view = render(
        <TestProvider>
          <A2UISurface data={value} onError={onError} fallback={() => <p>fallback</p>} />
        </TestProvider>,
      );
      expect(view.container.textContent).toBe("fallback");
      expect(onError).toHaveBeenCalledTimes(1);
      const failure = onError.mock.calls[0]?.[0];
      expect(failure).toMatchObject({ kind: "invalid" });
      expect(Array.isArray(failure.data)).toBe(true);
      view.unmount();
    },
  );

  it.each(NOT_REPLIES)("<A2UISurface data=%s> inside <A2UIStore> does the same", (_, value) => {
    const onError = vi.fn();
    const view = render(
      <TestProvider>
        <A2UIStore>
          <A2UISurface data={value} onError={onError} fallback={() => <p>fallback</p>} />
        </A2UIStore>
      </TestProvider>,
    );
    expect(view.container.textContent).toBe("fallback");
    expect(onError).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it.each(NOT_REPLIES)("useA2UIStore().validate(%s) answers ok: false", (_, value) => {
    let verdict: ReturnType<ReturnType<typeof useA2UIStore>["validate"]> | undefined;
    function Probe() {
      verdict = useA2UIStore().validate(value, "probe");
      return null;
    }
    render(
      <TestProvider>
        <A2UIStore>
          <Probe />
        </A2UIStore>
      </TestProvider>,
    );
    expect(verdict?.ok).toBe(false);
  });

  it("one valid message object (not wrapped in an array) still renders", () => {
    const onError = vi.fn();
    render(
      <TestProvider>
        <A2UISurface data={loneValid} onError={onError} />
      </TestProvider>,
    );
    expect(onError).not.toHaveBeenCalled();
  });

  it("an update of an unknown surface sent as one message object reports it once", () => {
    const onError = vi.fn();
    const update = components("ghost", [{ id: "root", component: "Text", text: "x" }]);
    render(
      <TestProvider>
        <A2UISurface data={update} onError={onError} fallback={() => <p>fallback</p>} />
      </TestProvider>,
    );
    expect(screen.getByText("fallback")).toBeTruthy();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
