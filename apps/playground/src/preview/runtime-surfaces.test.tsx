import { act, render, screen } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { RuntimeSurfaces } from "./runtime-surfaces.tsx";

const { catalogId } = atomicKit;
const create = { version: "v0.9", createSurface: { surfaceId: "s1", catalogId } };
const components = (...list: object[]) => ({
  version: "v0.9",
  updateComponents: { surfaceId: "s1", components: list },
});

const runtimes: Array<ReturnType<typeof atomicKit.createRuntime>> = [];
afterEach(() => runtimes.splice(0).forEach((runtime) => runtime.dispose()));

function show(messages: readonly unknown[]) {
  const runtime = atomicKit.createRuntime();
  runtimes.push(runtime);
  let failure: unknown;
  try {
    runtime.push(messages);
  } catch (error) {
    failure = error;
  }
  render(<RuntimeSurfaces runtime={runtime} />);
  return { runtime, failure };
}

describe("a surface in the preview [PG-08]", () => {
  it("says it has no root component when its components were rejected, never the library's [Loading root...]", () => {
    const { failure } = show([
      create,
      components(
        { id: "root", component: "Flex", children: ["u"] },
        { id: "u", component: "Unknown" },
      ),
    ]);
    expect(String(failure)).toContain("Unknown component type");
    expect(screen.getByTestId("surface-notice").textContent).toBe(
      "Not rendered: surface “s1” has no root component (see the errors).",
    );
    expect(document.body.textContent).not.toContain("Loading");
  });

  it("draws the surface as soon as the root arrives", () => {
    const { runtime } = show([create]);
    expect(screen.getByTestId("surface-notice")).toBeTruthy();
    act(() => runtime.push([components({ id: "root", component: "Text", text: "Hello" })]));
    expect(screen.queryByTestId("surface-notice")).toBeNull();
    expect(screen.getByText("Hello")).toBeTruthy();
  });

  it("draws a surface with a root with no notice", () => {
    show([create, components({ id: "root", component: "Text", text: "Hi" })]);
    expect(screen.queryByTestId("surface-notice")).toBeNull();
    expect(screen.getByText("Hi")).toBeTruthy();
  });
});
