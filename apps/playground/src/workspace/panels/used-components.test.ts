import { describe, expect, it } from "vite-plus/test";
import { usedComponents } from "./used-components.ts";

const catalog = { Text: { t: 1 }, Button: { b: 1 }, Flex: { f: 1 } };
const update = (...types: unknown[]) => ({
  updateComponents: {
    surfaceId: "s",
    components: types.map((component, index) => ({ id: `c${index}`, component })),
  },
});

describe("usedComponents", () => {
  it("lists each component once, in order of first use, with its schema", () => {
    const used = usedComponents(
      [update("Flex", "Text", "Text"), update("Button", "Flex"), update("Text")],
      catalog,
    );
    expect(used).toEqual([
      { name: "Flex", schema: { f: 1 } },
      { name: "Text", schema: { t: 1 } },
      { name: "Button", schema: { b: 1 } },
    ]);
  });

  it("leaves out types the catalog does not define, including inherited object keys", () => {
    expect(usedComponents([update("Slider", "toString", "Text")], catalog)).toEqual([
      { name: "Text", schema: { t: 1 } },
    ]);
  });

  it("ignores messages without components and malformed entries", () => {
    const messages = [
      null,
      "text",
      { createSurface: { surfaceId: "s" } },
      { updateComponents: { surfaceId: "s" } },
      { updateComponents: { components: [null, 3, {}, { component: 7 }] } },
      update("Button"),
    ];
    expect(usedComponents(messages, catalog).map((entry) => entry.name)).toEqual(["Button"]);
  });

  it("is empty for no messages", () => {
    expect(usedComponents([], catalog)).toEqual([]);
  });
});
