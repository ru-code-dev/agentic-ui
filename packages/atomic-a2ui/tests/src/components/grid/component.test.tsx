import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { emittedCss, renderData, surface } from "../../../support/render.tsx";

describe("Grid", () => {
  it("lays children into a fixed column count", () => {
    renderData(
      surface("s", [
        { id: "root", component: "Grid", columns: 2, gap: "4", children: ["a"] },
        { id: "a", component: "Text", text: "Cell" },
      ]),
    );
    expect(screen.getByText("Cell")).toBeTruthy();
    expect(emittedCss()).toContain("repeat(2, minmax(0, 1fr))");
  });

  it("passes an exact pixel width through to the DOM", () => {
    renderData(surface("s", [{ id: "root", component: "Grid", w: "240px", children: [] }]));
    expect(emittedCss()).toContain("240px");
  });

  it("omits columns when none is given", () => {
    renderData(
      surface("s", [
        { id: "root", component: "Grid", children: ["a"] },
        { id: "a", component: "Text", text: "Bare" },
      ]),
    );
    expect(screen.getByText("Bare")).toBeTruthy();
  });
});
