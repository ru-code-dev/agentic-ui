import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { atomicKit } from "atomic-a2ui-playground";
import { describe, expect, it } from "vite-plus/test";
import type { Analysis } from "../use-analysis.ts";
import { CatalogPanel } from "./catalog-panel.tsx";

const components = atomicKit.catalog.toJson().components as Record<string, unknown>;
const surface = (...types: string[]) => [
  { version: "v0.9", createSurface: { surfaceId: "s", catalogId: atomicKit.catalogId } },
  {
    version: "v0.9",
    updateComponents: {
      surfaceId: "s",
      components: types.map((component, index) => ({ id: `c${index}`, component })),
    },
  },
];
const parsed = (messages: unknown[]): Analysis => ({
  parse: { ok: true, messages, format: "array" },
  issue: undefined,
  empty: false,
});
const broken: Analysis = {
  parse: { ok: false, error: { message: "bad", line: 1, column: 1 } },
  issue: undefined,
  empty: false,
};
const names = () => screen.queryAllByTestId("catalog-block").map((block) => block.textContent);

describe("the Catalog tab [PG-13]", () => {
  it("lists the used components once each, in order of first use, unknown types left out", () => {
    render(
      <CatalogPanel
        buffer="a"
        analysis={parsed(surface("Flex", "Text", "Text", "NoSuchThing", "Button", "Flex"))}
      />,
    );
    expect(names().map((text) => text?.replace(/Copy.*$/, ""))).toEqual(["Flex", "Text", "Button"]);
    expect(screen.getByText("3 used")).toBeTruthy();
  });

  it("shows a component's schema only once its block is opened, and its copy button copies that schema", async () => {
    const user = userEvent.setup();
    render(<CatalogPanel buffer="a" analysis={parsed(surface("Text"))} />);
    const block = screen.getByTestId("catalog-block");
    expect(within(block).queryByTestId("highlighted-code")).toBeNull();
    await user.click(within(block).getByRole("button", { name: "Text" }));
    await user.click(within(block).getByRole("button", { name: "Copy Text schema" }));
    expect(await navigator.clipboard.readText()).toBe(JSON.stringify(components.Text, null, 2));
  });

  it("copies the used components' schemas as one JSON, and the whole catalog", async () => {
    const user = userEvent.setup();
    render(<CatalogPanel buffer="a" analysis={parsed(surface("Text", "Button"))} />);
    await user.click(screen.getByRole("button", { name: "Copy used" }));
    expect(JSON.parse(await navigator.clipboard.readText())).toEqual({
      Text: components.Text,
      Button: components.Button,
    });
    await user.click(screen.getByRole("button", { name: "Copy full catalog" }));
    expect(await navigator.clipboard.readText()).toBe(
      JSON.stringify(atomicKit.catalog.toJson(), null, 2),
    );
  });

  it("says so when no component is used, and still offers the whole catalog", () => {
    render(<CatalogPanel buffer="a" analysis={parsed([])} />);
    expect(screen.getByText("No components used")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy full catalog" })).toBeTruthy();
  });

  it("keeps the list while an edit of the same buffer is half typed, and drops it for another buffer", () => {
    const { rerender } = render(<CatalogPanel buffer="a" analysis={parsed(surface("Text"))} />);
    rerender(<CatalogPanel buffer="a" analysis={broken} />);
    expect(names()).toHaveLength(1);
    rerender(<CatalogPanel buffer="b" analysis={broken} />);
    expect(names()).toHaveLength(0);
    rerender(<CatalogPanel buffer="b" analysis={parsed(surface("Button"))} />);
    expect(names()).toHaveLength(1);
  });
});
