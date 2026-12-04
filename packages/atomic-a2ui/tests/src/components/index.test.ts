import { describe, expect, it } from "vite-plus/test";
import { COMPONENTS } from "../../../src/components/index.ts";
import { COMPONENT_APIS } from "../../../src/components/schemas.ts";

const folders = Object.keys(import.meta.glob("../../../src/components/*/schema.ts")).map((path) =>
  path.split("/").at(-2),
);
const schemaModules = import.meta.glob<Record<string, unknown>>(
  "../../../src/components/*/schema.ts",
  { eager: true },
);
const componentModules = import.meta.glob<Record<string, unknown>>(
  "../../../src/components/*/component.tsx",
  { eager: true },
);

describe("the component indexes", () => {
  it("list every component folder, schemas and implementations in the same order, by name", () => {
    expect(COMPONENT_APIS.map((api) => api.name)).toEqual(
      COMPONENTS.map((component) => component.name),
    );
    expect(COMPONENT_APIS.map((api) => api.name.toLowerCase()).toSorted()).toEqual(
      folders.toSorted(),
    );
    expect(COMPONENT_APIS.map((api) => api.name)).toEqual([
      "Grid",
      "Flex",
      "Button",
      "Title",
      "Text",
      "Caption",
    ]);
  });

  it("read each folder as a lookup table: one schema and one component per folder, named like it", () => {
    for (const [path, module] of [
      ...Object.entries(schemaModules),
      ...Object.entries(componentModules),
    ]) {
      const folder = path.split("/").at(-2) ?? "";
      const exported = Object.entries(module);
      expect(exported, path).toHaveLength(1);
      const [name, value] = exported[0] ?? ["", undefined];
      expect(name.replace(/Api$/, "").toLowerCase(), path).toBe(folder);
      expect((value as { name: string }).name.toLowerCase(), path).toBe(folder);
    }
  });
});
