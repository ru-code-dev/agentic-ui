import { describe, expect, it } from "vite-plus/test";
import { bind, messages, surface } from "./composition.ts";
import { actionsOf, carriedTexts, shownTexts } from "./data.ts";

describe("the demo data helpers", () => {
  it("tell a bound action (a context value that binds) from a literal one, resolving the context per row", () => {
    const [remove, refresh] = actionsOf(messages);
    expect(remove).toMatchObject({
      surfaceId: "s",
      label: "Remove",
      name: "remove",
      bound: true,
      contexts: [
        { sku: "t", order: "o-1" },
        { sku: "m", order: "o-1" },
        { sku: "j", order: "o-1" },
      ],
    });
    expect(refresh).toMatchObject({
      name: "refresh",
      bound: true,
      contexts: [{ order: "o-1", note: "o-1" }],
    });
    const literal = [
      messages[0],
      {
        updateComponents: {
          surfaceId: "s",
          components: [
            {
              id: "root",
              component: "Button",
              label: "Go",
              action: { event: { name: "go", context: { k: "v" } } },
            },
          ],
        },
      },
    ];
    expect(actionsOf(literal)).toEqual([
      { surfaceId: "s", label: "Go", name: "go", bound: false, contexts: [{ k: "v" }] },
    ]);
    expect(actionsOf(literal).some((action) => action.bound)).toBe(false);
  });

  it("resolve the shown texts per instance, one per template row, the reachable instances only", () => {
    expect(shownTexts(messages)).toEqual([
      "Ann",
      "Tea",
      "Mug",
      "Jar",
      "1",
      "2",
      "3",
      "Remove",
      "Remove",
      "Remove",
      "Refresh",
    ]);
    expect(carriedTexts(messages)).toBe(11);
  });

  it("count the carried texts per row whether or not they resolve; an instance without text or label carries none", () => {
    const bare = [
      messages[0],
      {
        updateComponents: {
          surfaceId: "s",
          components: [
            { id: "root", component: "Flex", children: ["rule", "rule2"] },
            { id: "rule", component: "Divider", m: "2" },
            { id: "rule2", component: "Divider", tags: [{ label: "not a text prop" }] },
          ],
        },
      },
    ];
    expect(carriedTexts(bare)).toBe(0);
    expect(shownTexts(bare)).toEqual([]);
    const dangling = [
      messages[0],
      {
        updateComponents: {
          ...surface,
          components: [
            ...surface.components,
            { id: "root", component: "Flex", children: ["title", "rows", "refresh", "gone"] },
            { id: "gone", component: "Text", text: bind("/order/customer/phone") },
          ],
        },
      },
      messages[2],
    ];
    expect(carriedTexts(dangling)).toBe(12);
    expect(shownTexts(dangling)).toHaveLength(11);
  });

  it("carry a text or label only when it is a literal string, a number or a binding, never a boolean, an object or a list", () => {
    const bar = (label: unknown) => [
      messages[0],
      {
        updateDataModel: { surfaceId: "s", path: "/", value: { done: 40, unit: ["%"] } },
      },
      {
        updateComponents: {
          surfaceId: "s",
          components: [{ id: "root", component: "Progress", value: 40, label }],
        },
      },
    ];
    for (const other of [true, false, { on: true }, ["a", "b"], null])
      expect(carriedTexts(bar(other)), JSON.stringify(other)).toBe(0);
    expect(carriedTexts(bar("Done"))).toBe(1);
    expect(shownTexts(bar(40))).toEqual(["40"]);
    expect(shownTexts(bar(bind("/done")))).toEqual(["40"]);
    expect(carriedTexts(bar(bind("/unit")))).toBe(1);
    expect(shownTexts(bar(bind("/unit")))).toEqual([]);
  });

  it("walk every surface of the messages, not only the first, for the texts and the actions", () => {
    const second = {
      surfaceId: "t",
      components: [
        { id: "root", component: "Flex", children: ["note", "ok"] },
        { id: "note", component: "Text", text: bind("/memo") },
        {
          id: "ok",
          component: "Button",
          label: "Ok",
          action: { event: { name: "ok", context: { memo: bind("/memo") } } },
        },
      ],
    };
    const two = [
      ...messages,
      { createSurface: { surfaceId: "t", catalogId: "c" } },
      { updateComponents: second },
      { updateDataModel: { surfaceId: "t", path: "/", value: { memo: "Call back" } } },
    ];
    expect(carriedTexts(two)).toBe(carriedTexts(messages) + 2);
    expect(shownTexts(two)).toEqual([...shownTexts(messages), "Call back", "Ok"]);
    expect(actionsOf(two).map((action) => [action.surfaceId, action.name])).toEqual([
      ["s", "remove"],
      ["s", "refresh"],
      ["t", "ok"],
    ]);
    expect(actionsOf(two).at(-1)?.contexts).toEqual([{ memo: "Call back" }]);
  });
});
