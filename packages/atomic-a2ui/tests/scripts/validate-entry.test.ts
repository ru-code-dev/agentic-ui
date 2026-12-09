import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { validate } from "../../src/validate.ts";

const root = process.cwd();
const entry = join(root, "src", "validate.ts");

/** What the Node-safe entry may reach: the validator, the protocol's schemas and Zod; the contract helper's `@a2ui/web_core/catalog` comes with any schema. */
const NODE_SAFE_PACKAGES = new Set([
  "@a2ui/agent",
  "@a2ui/web_core/catalog",
  "@a2ui/web_core/v0_9",
  "zod",
]);

const VALUE_IMPORT = /^(?:import|export)\s+(?!type\s)[^;]*?from\s+"([^"]+)"/gm;

const COMPONENT_FOLDER = /\/src\/components\/[^/]+\//;

/**
 * Every file under src/ the entry reaches, and every package it imports, by its value imports (types are erased).
 * Of a component folder's files only the imports that leave the folder count (the packages a component author
 * imports are theirs; the lint rules keep a schema.ts Zod-only).
 */
function graphOf(start: string): { files: string[]; packages: string[] } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const visit = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    for (const match of readFileSync(file, "utf8").matchAll(VALUE_IMPORT)) {
      const specifier = match[1] ?? "";
      if (!specifier.startsWith(".")) {
        if (!COMPONENT_FOLDER.test(file)) packages.add(specifier);
        continue;
      }
      if (COMPONENT_FOLDER.test(file) && !specifier.startsWith("../")) continue;
      const target = join(dirname(file), specifier);
      if (existsSync(target)) visit(target);
    }
  };
  visit(start);
  return {
    files: [...files].map((file) => relative(root, file)).toSorted(),
    packages: [...packages].toSorted(),
  };
}

describe("the Node-safe entry (atomic-a2ui/validate)", () => {
  it("[NODE-SAFE] reaches no component implementation, no render module and no UI or React package", () => {
    const { files, packages } = graphOf(entry);
    expect(files.filter((file) => /\/component\.tsx$|^src\/render\//.test(file))).toEqual([]);
    expect(files.filter((file) => file.endsWith(".tsx"))).toEqual([]);
    expect(files).toContain("src/validation/validate.ts");
    expect(files).toContain("src/components/schemas.generated.ts");
    const own = files.filter((file) => file.startsWith("src/components/"));
    expect(own.filter((file) => !/^src\/components\/[^/]+\/schema\.ts$/.test(file))).toEqual([
      "src/components/schemas.generated.ts",
    ]);
    expect(packages).toContain("@a2ui/agent");
    expect(packages).toContain("@a2ui/web_core/v0_9");
    expect(packages.filter((name) => !NODE_SAFE_PACKAGES.has(name))).toEqual([]);
  });

  it("judges a payload with the consumer entry's validator (the same rules, no DOM needed)", () => {
    expect(validate(42)).toEqual({ ok: false, errors: expect.any(Array) });
    expect(validate([]).ok).toBe(true);
  });
});
