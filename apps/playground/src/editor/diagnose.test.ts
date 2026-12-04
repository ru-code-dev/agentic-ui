import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { parseIssue, schemaIssue } from "./diagnose.ts";

const unknownComponent = (catalogId: string) =>
  JSON.stringify([
    { version: "v0.9", createSurface: { surfaceId: "s", catalogId } },
    {
      version: "v0.9",
      updateComponents: { surfaceId: "s", components: [{ id: "root", component: "Slider" }] },
    },
  ]);

describe("editor diagnostics", () => {
  it("both report a JSON syntax error at its position", () => {
    for (const kit of KITS)
      expect(schemaIssue(kit.validate)("[1,"), kit.id).toEqual(parseIssue("[1,"));
  });

  it("a blank text is no lint error: an empty buffer is not a mistake", () => {
    for (const kit of KITS) expect(schemaIssue(kit.validate)("  \n"), kit.id).toBeUndefined();
  });

  it("the kit's validator reports a component its catalog lacks", () => {
    for (const kit of KITS)
      expect(schemaIssue(kit.validate)(unknownComponent(kit.catalogId))?.message, kit.id).toContain(
        "Slider",
      );
  });

  it("the parse check leaves schema errors to the kit that owns the catalog", () => {
    expect(parseIssue(unknownComponent("any"))).toBeUndefined();
  });
});
