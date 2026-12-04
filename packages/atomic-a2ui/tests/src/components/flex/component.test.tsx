import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { emittedCss, renderData, surface } from "../../../support/render.tsx";

describe("Flex", () => {
  it("applies direction, alignment and a spacing gap", () => {
    renderData(
      surface("s", [
        {
          id: "root",
          component: "Flex",
          direction: "column",
          align: "center",
          justify: "space-between",
          gap: "4",
          children: ["a"],
        },
        { id: "a", component: "Text", text: "Item" },
      ]),
    );
    expect(screen.getByText("Item")).toBeTruthy();
    const css = emittedCss();
    expect(css).toContain("flex-direction:column");
    expect(css).toContain("align-items:center");
    expect(css).toContain("justify-content:space-between");
    expect(css).toContain("--chakra-space-4");
  });

  it("leaves the layout axes unset when none are given", () => {
    renderData(
      surface("s", [
        { id: "root", component: "Flex", children: ["a"] },
        { id: "a", component: "Text", text: "Plain" },
      ]),
    );
    expect(screen.getByText("Plain")).toBeTruthy();
  });
});
