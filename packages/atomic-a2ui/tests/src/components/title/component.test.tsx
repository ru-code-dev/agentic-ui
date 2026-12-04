import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { emittedCss, renderData, surface } from "../../../support/render.tsx";

describe("Title", () => {
  it("renders a heading at its default size", () => {
    renderData(surface("s", [{ id: "root", component: "Title", text: "Welcome" }]));
    expect(screen.getByText("Welcome")).toBeTruthy();
    expect(emittedCss()).toContain("--chakra-fontSizes-xl");
  });

  it("maps an explicit size token and a margin to the DOM", () => {
    renderData(
      surface("s", [{ id: "root", component: "Title", text: "Big", size: "xxl", mt: "4" }]),
    );
    expect(emittedCss()).toContain("--chakra-fontSizes-2xl");
    expect(emittedCss()).toContain("--chakra-space-4");
  });
});
