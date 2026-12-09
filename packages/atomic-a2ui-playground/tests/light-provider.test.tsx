import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { LightProvider } from "../src/light-provider.tsx";

describe("LightProvider", () => {
  it("renders its children as they are: no wrapper element, no injected style (the host's UI kit provider goes here)", () => {
    const before = document.querySelectorAll("style").length;
    const view = render(
      <LightProvider>
        <span>inside</span>
      </LightProvider>,
    );
    expect(view.container.innerHTML).toBe("<span>inside</span>");
    expect(document.querySelectorAll("style")).toHaveLength(before);
  });
});
