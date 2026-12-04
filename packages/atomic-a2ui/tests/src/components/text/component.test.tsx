import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { emittedCss, renderData, surface } from "../../../support/render.tsx";

describe("Text", () => {
  it("renders body text at the default size", () => {
    renderData(surface("s", [{ id: "root", component: "Text", text: "Body" }]));
    expect(screen.getByText("Body")).toBeTruthy();
    expect(emittedCss()).toContain("--chakra-fontSizes-md");
  });

  it("maps the smallest size token to an explicit rem value", () => {
    renderData(surface("s", [{ id: "root", component: "Text", text: "Tiny", size: "xxs" }]));
    expect(emittedCss()).toContain("font-size:0.625rem");
  });
});
