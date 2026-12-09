import { describe, expect, it } from "vite-plus/test";
import { namedLike } from "./names.ts";

/** `[folder, the component's name the registry makes of it]` (atomic's `scripts/naming.mjs`: words split by `-`, each capitalised). */
const NAMES: Array<[string, string]> = [
  ["flex", "Flex"],
  ["bound-note", "BoundNote"],
  ["key-value-table", "KeyValueTable"],
  ["bar-3d", "Bar3d"],
  ["bar-d3", "BarD3"],
  ["h2", "H2"],
  ["a1-2b", "A12b"],
  ["x3-y-4z", "X3Y4z"],
];

describe("namedLike (e2e/support/names.ts)", () => {
  it.each(NAMES)(
    "%s → %s: matches the folder, the name, a snake form and a file path holding them, in any case",
    (folder, name) => {
      for (const written of [
        folder,
        name,
        folder.replaceAll("-", "_"),
        folder.toUpperCase(),
        name.toLowerCase(),
      ])
        for (const given of [name, folder])
          expect(namedLike(given).test(written), `${given}: ${written}`).toBe(true);
      expect(namedLike(name).test(`atomic-a2ui/src/components/${folder}/schema.ts`)).toBe(true);
      expect(namedLike(folder).test(`### ${name} — a heading`)).toBe(true);
    },
  );

  it("matches no other registry name: a name's words in another order, a shorter or a longer name, another kit's", () => {
    const names = NAMES.map(([, name]) => name);
    for (const name of names)
      for (const [otherFolder, other] of NAMES)
        if (other !== name && !other.includes(name))
          expect(namedLike(name).test(otherFolder), `${name} vs ${otherFolder}`).toBe(false);
    expect(namedLike("BoundNote").test("Button")).toBe(false);
    expect(namedLike("Bar3d").test("bar-d3")).toBe(false);
    expect(namedLike("bar-3d").test("BarD3")).toBe(false);
    expect(namedLike("key-value-table").test("KeyValue")).toBe(false);
    expect(namedLike("BarD3").test("bar-3d")).toBe(false);
    expect(namedLike("Flex").test("Grid")).toBe(false);
    expect(namedLike("KeyValueTable").test("key-value")).toBe(false);
  });

  it("joins the words by nothing, `-` or `_` only: a space, a dot or a slash between them is another text", () => {
    for (const written of [
      "Bound Note",
      "Bound.Note",
      "bound/note",
      "bound--note",
      "key-value table",
    ])
      for (const given of ["BoundNote", "bound-note", "KeyValueTable"])
        expect(namedLike(given).test(written), `${given}: ${written}`).toBe(false);
  });
});
