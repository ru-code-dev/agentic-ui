import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { emittedCss, renderData, surface } from "../../../support/render.tsx";

describe("Caption", () => {
  it("renders muted secondary text at the default caption size", () => {
    renderData(surface("s", [{ id: "root", component: "Caption", text: "note" }]));
    expect(screen.getByText("note")).toBeTruthy();
    const css = emittedCss();
    expect(css).toContain("--chakra-fontSizes-xs");
    expect(css).toContain("--chakra-colors-gray-500");
  });

  it("honours an explicit size", () => {
    renderData(surface("s", [{ id: "root", component: "Caption", text: "medium", size: "md" }]));
    expect(emittedCss()).toContain("--chakra-fontSizes-md");
  });
});
