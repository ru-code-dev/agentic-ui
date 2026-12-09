import { describe, expect, it } from "vite-plus/test";
import { bind, literal, messages, model, surface, without } from "./composition.ts";
import { bindingsOf, complex, depthOf, hasTemplate, listsOf } from "./data.ts";

describe("the demo data helpers", () => {
  it("measure a model's depth and find its lists at any level", () => {
    expect(depthOf("x")).toBe(0);
    expect(depthOf({})).toBe(1);
    expect(depthOf({ a: { b: 1 } })).toBe(2);
    expect(depthOf(model)).toBe(4);
    expect(depthOf([[1]])).toBe(2);
    expect(listsOf(model).map((list) => list.length)).toEqual([3]);
    expect(listsOf({ a: [1, [2, 3]], b: { c: [] } })).toEqual([[1, [2, 3]], [2, 3], []]);
    expect(listsOf("x")).toEqual([]);
  });

  it("count every path of the messages (a binding, a template's list, an update's), never a literal", () => {
    expect(bindingsOf(messages)).toEqual([
      "/order/customer/name",
      "/order/items",
      "name",
      "qty",
      "sku",
      "/order/id",
      "/order/id",
      "/order/total",
      "/order/customer/city",
      "/",
    ]);
    expect(bindingsOf({ path: 3, text: "path" })).toEqual([]);
  });

  it("detect a template among the surface's instances", () => {
    expect(hasTemplate(messages)).toBe(true);
    expect(hasTemplate(without((c) => c.id === "rows"))).toBe(false);
    expect(
      hasTemplate([{ updateDataModel: { surfaceId: "s", path: "/x", value: "componentId" } }]),
    ).toBe(false);
  });

  it("select a composition as complex only with depth ≥ 3, a list of ≥ 3, a template, ≥ 10 bindings and a bound action", () => {
    expect(complex(messages)).toBe(true);
    expect(bindingsOf(messages)).toHaveLength(10);
    expect(complex(without((c) => c.id === "unused")), "nine bindings").toBe(false);
    const listed = [
      messages[0],
      {
        updateComponents: {
          ...surface,
          components: [
            ...surface.components.filter((c) => c.id !== "rows"),
            { id: "rows", component: "Flex", children: ["row"] },
            { id: "spare", component: "Text", text: bind("/order/id") },
          ],
        },
      },
      messages[2],
    ];
    expect(bindingsOf(listed)).toHaveLength(10);
    expect(complex(listed), "no template, as many bindings").toBe(false);
    const flat = [
      messages[0],
      messages[1],
      {
        updateDataModel: {
          surfaceId: "s",
          path: "/",
          value: { order: { items: model.order.items } },
        },
      },
    ];
    expect(depthOf({ order: { items: model.order.items } })).toBe(4);
    expect(complex(flat), "a model as deep, with the same list: still complex").toBe(true);
    const three = [
      messages[0],
      messages[1],
      {
        updateDataModel: {
          surfaceId: "s",
          path: "/",
          value: { order: { items: ["a", "b", "c"] } },
        },
      },
    ];
    expect(depthOf({ order: { items: ["a", "b", "c"] } })).toBe(3);
    expect(complex(three), "three levels, a list of three: the boundary, still complex").toBe(true);
    const shallow = [
      messages[0],
      messages[1],
      { updateDataModel: { surfaceId: "s", path: "/", value: { items: ["a", "b", "c"] } } },
    ];
    expect(depthOf({ items: ["a", "b", "c"] })).toBe(2);
    expect(complex(shallow), "two levels, a list of three: not complex").toBe(false);
    const short = [
      messages[0],
      messages[1],
      {
        updateDataModel: {
          surfaceId: "s",
          path: "/",
          value: { ...model, order: { ...model.order, items: model.order.items.slice(0, 2) } },
        },
      },
    ];
    expect(complex(short), "a list of two").toBe(false);
    const unbound = [
      messages[0],
      {
        updateComponents: {
          ...surface,
          components: [
            ...surface.components.filter((c) => c.action === undefined),
            { id: "remove", component: "Button", label: "Remove", action: literal("remove") },
            { id: "refresh", component: "Button", label: "Refresh", action: literal("refresh") },
          ],
        },
      },
      {
        updateDataModel: {
          surfaceId: "s",
          path: "/",
          value: { ...model, more: { a: bind("/x"), b: bind("/y"), c: bind("/z") } },
        },
      },
    ];
    expect(bindingsOf(unbound).length).toBeGreaterThanOrEqual(10);
    expect(complex(unbound), "no bound action").toBe(false);
  });
});
