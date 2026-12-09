import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { rawText } from "../../scripts/raw-text.ts";

describe("the ?raw build plugin", () => {
  it("resolves a ?raw import next to its importer and loads the file's text as it is", () => {
    const dir = mkdtempSync(join(tmpdir(), "raw-text-"));
    mkdirSync(join(dir, "demos"));
    const text = 'import { A } from "../src/a.ts";\nexport const a = "é";\n';
    writeFileSync(join(dir, "demos", "demo.tsx"), text);
    const id = rawText.resolveId("./demo.tsx?raw", join(dir, "demos", "index.ts"));
    expect(id).toBe(join(dir, "demos", "demo.tsx?raw"));
    expect(rawText.load(id ?? "")).toBe(`export default ${JSON.stringify(text)};`);
  });

  it("leaves every other import and module to the bundler", () => {
    expect(rawText.resolveId("./x.ts", "/a/b.ts")).toBeNull();
    expect(rawText.resolveId("./x.ts?raw", undefined)).toBeNull();
    expect(rawText.load("/x.ts")).toBeNull();
  });
});
