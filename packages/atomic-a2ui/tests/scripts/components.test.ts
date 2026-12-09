import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";
import {
  componentFolders,
  componentName,
  CONTRACT_ORDER,
  GENERATED,
  registry,
  writeRegistry,
} from "../../scripts/components.mjs";

const components = join(process.cwd(), "src", "components");
const imported = (text: string) => [...text.matchAll(/^import (?:\{ )?(\w+)/gm)].map((m) => m[1]);
const scratch = mkdtempSync(join(tmpdir(), "atomic-registry-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** A `src/components` with the given folders, each holding the files named. */
function fixture(name: string, folders: Record<string, readonly string[]>): string {
  const dir = join(scratch, name);
  for (const [folder, files] of Object.entries(folders)) {
    mkdirSync(join(dir, folder), { recursive: true });
    for (const file of files) writeFileSync(join(dir, folder, file), "export default 1;\n");
  }
  return dir;
}

describe("the component registry generator (scripts/components.mjs)", () => {
  it("names a component after its folder: lower-case words joined by - become one capitalised word", () => {
    expect(componentName("flex")).toBe("Flex");
    expect(componentName("key-value-table")).toBe("KeyValueTable");
  });

  it("lists the contract's folders in its order, then any other folder alphabetically", () => {
    const dir = fixture("more", {
      "zebra-list": GENERATED.length === 2 ? ["schema.ts", "component.tsx"] : [],
      alpha: ["schema.ts", "component.tsx"],
      text: ["schema.ts", "component.tsx"],
      grid: ["schema.ts", "component.tsx"],
    });
    expect(componentFolders(dir)).toEqual(["grid", "text", "alpha", "zebra-list"]);
    expect(registry(dir).names).toEqual(["Grid", "Text", "Alpha", "ZebraList"]);
  });

  it("writes the two files the tree holds: the schemas (Node-safe) and the implementations, each a plain default import per folder", () => {
    const { files } = registry(components);
    for (const name of GENERATED)
      expect(readFileSync(join(components, name), "utf8"), name).toBe(files[name]);
    const made = registry(
      fixture("two", {
        grid: ["schema.ts", "component.tsx"],
        "key-value-table": ["schema.ts", "component.tsx"],
      }),
    ).files;
    expect(made[GENERATED[0] ?? ""]).not.toContain("component.tsx");
    for (const name of GENERATED) expect(made[name]).not.toContain("import * as");
    expect(made[GENERATED[0] ?? ""]).toContain('import gridSchema from "./grid/schema.ts";');
    expect(made[GENERATED[0] ?? ""]).toContain(
      'KeyValueTable: { name: "KeyValueTable", schema: keyValueTableSchema },',
    );
    expect(made[GENERATED[1] ?? ""]).toContain('import gridComponent from "./grid/component.tsx";');
    expect(made[GENERATED[1] ?? ""]).toContain("component(APIS.Grid, gridComponent),");
    expect(made[GENERATED[1] ?? ""]).toContain(
      "component(APIS.KeyValueTable, keyValueTableComponent),",
    );
  });

  it("writes a registry of no component with nothing unused in it, so an emptied tree still type-checks and lints", () => {
    const { names, files } = registry(fixture("none", { notes: [] }));
    expect(names).toEqual([]);
    for (const name of GENERATED) {
      const text = files[name] ?? "";
      expect(text).not.toMatch(/^import (?!type )/m);
      expect(ts.transpileModule(text, { reportDiagnostics: true }).diagnostics, name).toEqual([]);
    }
    expect(files[GENERATED[0] ?? ""]).toContain("export const APIS = {\n} as const;");
    expect(files[GENERATED[1] ?? ""]).toContain(
      "export const COMPONENTS: readonly ReactComponentImplementation[] = [\n];",
    );
  });

  it("writes only what changed, and reports it", () => {
    const dir = fixture("write", { "key-value-table": ["schema.ts", "component.tsx"] });
    expect(writeRegistry(dir)).toEqual({ names: ["KeyValueTable"], written: GENERATED });
    expect(readFileSync(join(dir, GENERATED[1] ?? ""), "utf8")).toContain(
      'import keyValueTableComponent from "./key-value-table/component.tsx";',
    );
    expect(writeRegistry(dir).written).toEqual([]);
    mkdirSync(join(dir, "badge"));
    writeFileSync(join(dir, "badge", "schema.ts"), "");
    writeFileSync(join(dir, "badge", "component.tsx"), "");
    expect(writeRegistry(dir)).toEqual({ names: ["Badge", "KeyValueTable"], written: GENERATED });
  });

  it("run as a script (prepare, build, the dev watcher), it writes the registry of the package folder it is given (its own by default) and names the components", async () => {
    const copy = fixture(
      join("package", "src", "components"),
      Object.fromEntries(CONTRACT_ORDER.map((folder) => [folder, ["schema.ts", "component.tsx"]])),
    );
    const untouched = GENERATED.map((name) => statSync(join(components, name)).mtimeMs);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const argv = process.argv;
    process.argv = [
      argv[0] ?? "",
      join(process.cwd(), "scripts", "components.mjs"),
      join(scratch, "package"),
    ];
    try {
      vi.resetModules();
      await import("../../scripts/components.mjs");
      expect(log.mock.calls).toEqual([
        [`components: ${CONTRACT_ORDER.map(componentName).join(", ")}`],
      ]);
    } finally {
      process.argv = argv;
      log.mockRestore();
    }
    const { files } = registry(copy);
    for (const name of GENERATED)
      expect(readFileSync(join(copy, name), "utf8"), name).toBe(files[name]);
    expect(GENERATED.map((name) => statSync(join(components, name)).mtimeMs)).toEqual(untouched);
  });

  it("names the generated imports so any folder compiles, also a JavaScript keyword or the helper's name", () => {
    const folders = {
      switch: ["schema.ts", "component.tsx"],
      component: ["schema.ts", "component.tsx"],
    };
    const { files } = registry(fixture("keywords", folders));
    for (const name of GENERATED) {
      const text = files[name] ?? "";
      expect(ts.transpileModule(text, { reportDiagnostics: true }).diagnostics, name).toEqual([]);
      expect(new Set(imported(text)).size, name).toBe(imported(text).length);
    }
  });

  it("fails with a clear message on a folder with only one of the two files, or a name outside the convention", () => {
    expect(() => componentFolders(fixture("no-component", { badge: ["schema.ts"] }))).toThrow(
      "src/components/badge: has schema.ts but no component.tsx; a component is one folder with both schema.ts and component.tsx",
    );
    expect(() => componentFolders(fixture("no-schema", { badge: ["component.tsx"] }))).toThrow(
      "src/components/badge: has component.tsx but no schema.ts; a component is one folder with both schema.ts and component.tsx",
    );
    expect(() => componentFolders(fixture("named", { KeyValue: ["schema.ts"] }))).toThrow(
      'src/components/KeyValue: a component folder is lower-case words joined by "-"',
    );
    expect(componentFolders(fixture("empty", { notes: [] }))).toEqual([]);
  });
});
