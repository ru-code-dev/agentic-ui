import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { TestProvider } from "../../support/provider.tsx";
import { A2UIStore, useA2UIStore } from "../../../src/render/store.tsx";
import { A2UISurface } from "../../../src/render/surface.tsx";
import { components, create, data } from "../../support/render.tsx";

const DEPTH = 20000;
const text = components("s", [{ id: "root", component: "Text", text: "x" }]);
const deep = () => [
  create("s"),
  text,
  data("s", "/deep", JSON.parse("[".repeat(DEPTH) + "]".repeat(DEPTH))),
];
const unserializable = () => [create("s"), text, data("s", "/n", 1n)];

function Checked() {
  const { validate } = useA2UIStore();
  const verdict = validate(deep());
  return verdict.ok ? <A2UISurface data={verdict.messages} /> : <p>rejected</p>;
}

describe("a reply no key can be computed for never crashes the host", () => {
  it("useA2UIStore().validate rejects a reply nested beyond the protocol's depth", () => {
    render(
      <TestProvider>
        <A2UIStore>
          <Checked />
        </A2UIStore>
      </TestProvider>,
    );
    expect(screen.getByText("rejected")).toBeTruthy();
  });

  it("A2UISurface given the deep reply directly shows the fallback and reports it once", () => {
    const onError = vi.fn();
    render(
      <TestProvider>
        <A2UISurface data={deep()} onError={onError} fallback={() => <p>fallback</p>} />
      </TestProvider>,
    );
    expect(screen.getByText("fallback")).toBeTruthy();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("A2UISurface given a value JSON cannot serialize still renders what the protocol accepts", () => {
    const onError = vi.fn();
    render(
      <TestProvider>
        <A2UISurface data={unserializable()} onError={onError} fallback={() => <p>fallback</p>} />
      </TestProvider>,
    );
    expect(screen.getByText("x")).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });
});
