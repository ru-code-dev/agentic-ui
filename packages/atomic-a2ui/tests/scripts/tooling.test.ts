import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { componentFolders, componentName } from "../../scripts/components.mjs";
import { componentFiles, sourcesOf } from "../../scripts/sources.ts";
const tooling = await import("../../scripts/tooling.ts");

const folders = componentFolders(join(process.cwd(), "src", "components"));

describe("the tooling entry (atomic-a2ui/tooling)", () => {
  it("keys a glob's `../`-relative paths by their path inside the package, the text untouched", () => {
    expect(
      sourcesOf({ "../src/components/x/schema.ts": "a", "../../y.ts": "b", "src/z.ts": "c" }),
    ).toEqual({ "src/components/x/schema.ts": "a", "y.ts": "b", "src/z.ts": "c" });
  });

  it("shows the source of each component folder's wrapper and schema, as on disk, keyed by its path in the package", () => {
    const paths = folders.flatMap((folder) => [
      `src/components/${folder}/component.tsx`,
      `src/components/${folder}/schema.ts`,
    ]);
    expect(Object.keys(tooling.componentSources).toSorted()).toEqual(paths.toSorted());
    for (const path of paths)
      expect(tooling.componentSources[path], path).toBe(readFileSync(path, "utf8"));
  });

  it("finds a component's files by the folder its name is derived from: a multi-word name, a digit, never a look-alike", () => {
    const sources = {
      "src/components/key-value-table/component.tsx": "a",
      "src/components/key-value-table/schema.ts": "b",
      "src/components/keyvaluetable/schema.ts": "c",
      "src/components/key/schema.ts": "d",
      "src/components/card-v2/schema.ts": "e",
      "src/contract/key-value-table.ts": "f",
    };
    expect(componentFiles(sources, "KeyValueTable")).toEqual([
      { path: "src/components/key-value-table/component.tsx", code: "a" },
      { path: "src/components/key-value-table/schema.ts", code: "b" },
    ]);
    expect(componentFiles(sources, "Keyvaluetable")).toEqual([
      { path: "src/components/keyvaluetable/schema.ts", code: "c" },
    ]);
    expect(componentFiles(sources, "CardV2")).toEqual([
      { path: "src/components/card-v2/schema.ts", code: "e" },
    ]);
    expect(componentFiles(sources, "Missing")).toEqual([]);
  });

  it("finds both files of every component folder of this tree under its registry name", () => {
    for (const folder of folders)
      expect(
        tooling.componentFiles(tooling.componentSources, componentName(folder)).map((f) => f.path),
      ).toEqual([`src/components/${folder}/component.tsx`, `src/components/${folder}/schema.ts`]);
  });
});
