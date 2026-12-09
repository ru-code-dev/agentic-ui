import { describe, expect, it } from "vite-plus/test";
import { validate, type ValidationResult } from "../../../src/validation/validate.ts";
import { create, components, data } from "../../support/render.tsx";

const errorsOf = (result: ValidationResult) => (result.ok ? [] : result.errors).join(" ");
const ROOT = { id: "root", component: "Box", direction: "column", children: ["c"] };
const surface = (...list: object[]) => [create("s"), components("s", list)];
const child = (component: string, props: object) => ({ id: "c", component, ...props });

const ITEMS = [{ name: "a" }, { name: "b" }];
const rows = (path: string, rowText: unknown = { path: "name" }) => [
  { id: "root", component: "Box", children: { componentId: "row", path } },
  { id: "row", component: "Label", text: rowText },
];

describe("validate: a prop bound to a data value of another type (the server's rule, A4-26)", () => {
  it("accepts a text bound to a string, a number, null or nothing yet", () => {
    for (const value of ["s", 1, null])
      expect(
        validate([
          ...surface(child("Label", { text: { path: "/v" } }), ROOT),
          data("s", "/v", value),
        ]).ok,
      ).toBe(true);
    expect(validate(surface(ROOT, child("Label", { text: { path: "/missing" } }))).ok).toBe(true);
  });

  it("rejects a text bound to a boolean (React renders nothing for it), in the same words", () => {
    for (const value of [true, false])
      expect(
        validate([
          ...surface(child("Label", { text: { path: "/v" } }), ROOT),
          data("s", "/v", value),
        ]),
      ).toEqual({
        ok: false,
        errors: [
          "messages (surface 's'): Component 'c' binds 'text' to '/v', which holds a boolean; 'text' needs a string: bind it to a field of that value or change the data model",
        ],
      });
  });

  it("rejects a text bound to an object or an array, naming the component, the prop and the path", () => {
    for (const value of [{ a: 1 }, [1]]) {
      const result = validate([
        ...surface(ROOT, child("Label", { text: { path: "/v" } })),
        data("s", "/v", value),
      ]);
      expect(errorsOf(result)).toContain("Component 'c' binds 'text' to '/v', which holds");
      expect(errorsOf(result)).toContain("'text' needs a string");
    }
  });

  it("resolves a template row's relative path in each item, and absolute and escaped paths", () => {
    const ok = [...surface(...rows("/items")), data("s", "/items", ITEMS)];
    expect(validate(ok).ok).toBe(true);
    const bad = [
      ...surface(...rows("/items")),
      data("s", "/items", [...ITEMS, { name: { deep: 1 } }]),
    ];
    expect(errorsOf(validate(bad))).toContain("binds 'text' to '/items/2/name'");
    const absolute = [
      ...surface(...rows("/items", { path: "/k~1x" })),
      data("s", "/", { items: ITEMS, "k/x": {} }),
    ];
    expect(errorsOf(validate(absolute))).toContain("'/k~1x'");
    const relativeAtRoot = [
      ...surface(ROOT, child("Label", { text: { path: "v" } })),
      data("s", "/v", []),
    ];
    expect(errorsOf(validate(relativeAtRoot))).toContain(
      "binds 'text' to '/v', which holds an array",
    );
    expect(
      validate([...surface(...rows("/items", { path: "/__proto__" })), data("s", "/items", ITEMS)])
        .ok,
    ).toBe(false);
  });

  it("rejects a path the renderer refuses to read, and reads only the data model's own keys", () => {
    const team = [
      ...surface(ROOT, child("Label", { text: { path: "/team/constructor" } })),
      data("s", "/team", { constructor: "ACME" }),
    ];
    expect(errorsOf(validate(team))).toContain(
      "Forbidden path segment 'constructor' in path '/team/constructor'.",
    );
    const context = { a: { path: "/__proto__/x" } };
    const button = child("Press", { label: "Go", action: { event: { name: "go", context } } });
    expect(errorsOf(validate(surface(ROOT, button)))).toContain(
      "Forbidden path segment '__proto__'",
    );
    const plain = surface(ROOT, child("Label", { text: "x" }));
    expect(errorsOf(validate([...plain, data("s", "/a/prototype", 1)]))).toBe(
      "Forbidden path segment 'prototype' in path '/a/prototype'.",
    );
    expect(errorsOf(validate([...plain, data("s", "/a", { "@path": "constructor/x" })]))).toBe(
      "Forbidden path segment 'constructor' in path 'constructor/x'.",
    );
    const inherited = {
      id: "root",
      component: "Box",
      children: { componentId: "c", path: "/toString" },
    };
    expect(validate(surface(inherited, child("Label", { text: "x" }))).ok).toBe(true);
  });

  it("walks at most 100 template items and 5000 instances; a path into a non-container is nothing", () => {
    const items = [
      ...Array.from({ length: 100 }, (_, i) => ({ name: `n${i}` })),
      { name: { a: 1 } },
    ];
    expect(validate([...surface(...rows("/items")), data("s", "/items", items)]).ok).toBe(true);
    expect(
      validate([
        ...surface(...rows("/items")),
        data("s", "/items", [...items.slice(0, 99), items[100]]),
      ]).ok,
    ).toBe(false);
    expect(
      validate([...surface(...rows("/items", { path: "name/x/y" })), data("s", "/items", ITEMS)])
        .ok,
    ).toBe(true);
    expect(
      validate([...surface(...rows("/items", { path: "/items/01" })), data("s", "/items", ITEMS)])
        .ok,
    ).toBe(true);
  });

  it("reads a '.' binding as the template item itself: an object item is not text", () => {
    const itself = [...surface(...rows("/items", { path: "." })), data("s", "/items", ITEMS)];
    expect(errorsOf(validate(itself))).toContain(
      "binds 'text' to '/items/0', which holds an object",
    );
    const strings = [...surface(...rows("/items", { path: "." })), data("s", "/items", ["a", "b"])];
    expect(validate(strings).ok).toBe(true);
  });

  it("has nothing to walk in a container without a child list, or with an empty one", () => {
    expect(validate(surface({ id: "root", component: "Box" })).ok).toBe(true);
    expect(validate(surface({ id: "root", component: "Box", children: [] })).ok).toBe(true);
  });

  it("takes a template over a null in the data model for an empty list", () => {
    const nulled = [...surface(...rows("/items")), data("s", "/", { items: null })];
    expect(validate(nulled).ok).toBe(true);
  });

  it("rejects a template over a value that is not an array, and one over the whole data context", () => {
    expect(
      errorsOf(validate([...surface(...rows("/items")), data("s", "/items", { name: "x" })])),
    ).toContain("repeats a template over '/items', which holds an object");
    expect(errorsOf(validate([...surface(...rows("/items")), data("s", "/items", 5)]))).toContain(
      "holds a single value",
    );
    expect(validate([...surface(...rows("/items")), data("s", "/items", null)]).ok).toBe(true);
    expect(errorsOf(validate(surface(...rows(""))))).toContain("the whole data context ('')");
    expect(validate(surface(...rows("."))).ok).toBe(false);
  });

  it("rejects a template over the whole data context in the reply that writes it, under an absent or empty list too (the server's rule)", () => {
    const nested = [
      { id: "root", component: "Box", children: { componentId: "row", path: "/items" } },
      { id: "row", component: "Box", children: { componentId: "cell", path: "." } },
      { id: "cell", component: "Label", text: { path: "name" } },
    ];
    const expected = [
      "messages (surface 's'): Component 'row' repeats a template over the whole data context ('.'); a template list needs the path of an array in the data model",
    ];
    for (const reply of [surface(...nested), [...surface(...nested), data("s", "/items", [])]]) {
      const result = validate(reply);
      expect(result.ok ? [] : result.errors).toEqual(expected);
    }
  });

  it("reports each component and prop once, across template items and a cycle through the context", () => {
    const result = validate([
      ...surface(...rows("/items")),
      data("s", "/items", [{ name: {} }, { name: [] }]),
    ]);
    expect(result.ok ? [] : result.errors).toHaveLength(1);
  });
});
