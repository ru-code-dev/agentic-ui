import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const src = join(process.cwd(), "src");
const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((path) =>
  /\.tsx?$/.test(path),
);

describe("the consumer code of atomic-a2ui (src/)", () => {
  it("never imports the build scripts or the tooling entry (scripts/ may read src/, not the other way round)", () => {
    const imports = files.flatMap((path) =>
      [...readFileSync(join(src, path), "utf8").matchAll(/from\s+"([^"]+)"/g)]
        .map((match) => match[1] ?? "")
        .filter((specifier) => /(^|\/)scripts\//.test(specifier))
        .map((specifier) => `${path}: ${specifier}`),
    );
    expect(files.length).toBeGreaterThan(20);
    expect(imports).toEqual([]);
  });
});
