import { describe, expect, it } from "vite-plus/test";
const tooling = await import("../../scripts/tooling.ts");

describe("the tooling entry (atomic-a2ui/tooling)", () => {
  it("exports what tools building on atomic read: the catalog, the renderer's pieces and the prompt builders", () => {
    expect(Object.keys(tooling).toSorted()).toEqual([
      "AtomicStore",
      "CATALOG_ID",
      "INCREMENTAL_VALIDATION",
      "PROMPT_EXAMPLES",
      "componentSection",
      "componentSources",
      "contract",
      "createdSurfaceIds",
      "describeComponents",
      "promptParts",
      "renderCatalog",
      "updatedSurfaceIds",
    ]);
  });

  it("shows the source of each component's wrapper and schema, keyed by its path in the package", () => {
    expect(Object.keys(tooling.componentSources).toSorted()).toEqual(
      ["button", "caption", "flex", "grid", "text", "title"].flatMap((name) => [
        `src/components/${name}/component.tsx`,
        `src/components/${name}/schema.ts`,
      ]),
    );
    expect(tooling.componentSources["src/components/title/schema.ts"]).toContain("Title");
  });
});
