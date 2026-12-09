import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { COMPONENT_APIS } from "../../src/components/schemas.generated.ts";
import { CATALOG_ID } from "../../src/contract/catalog.ts";

const scratch = mkdtempSync(join(tmpdir(), "atomic-catalog-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** The script writes `dist/` of the folder it runs in: imported from the scratch folder, it leaves this package's `dist/` alone. */
const cwd = process.cwd();
const own = join(cwd, "dist", "catalog.json");
const ownBefore = existsSync(own) ? statSync(own).mtimeMs : undefined;
process.chdir(scratch);
const { writeArtifacts } = await import("../../scripts/catalog.ts").finally(() =>
  process.chdir(cwd),
);

const out = join(scratch, "out");
writeArtifacts(out);
const read = (file: string): string => readFileSync(join(out, file), "utf8");

const jsonBlocks = (text: string): unknown[] =>
  [...text.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1] as string));

describe("catalog script", () => {
  it("run as a script, writes the three contract files into dist/ of the current folder", () => {
    for (const file of ["catalog.json", "contract-version.json", "prompt.md"])
      expect(existsSync(join(scratch, "dist", file)), file).toBe(true);
    expect(existsSync(own) ? statSync(own).mtimeMs : undefined).toBe(ownBefore);
  });

  it("[PR-01] writes a parseable catalog.json of every registered component", () => {
    const json = JSON.parse(read("catalog.json")) as Record<string, unknown>;
    expect(json["catalogId"]).toBe(CATALOG_ID);
    expect(Object.keys(json["components"] as object).toSorted()).toEqual(
      COMPONENT_APIS.map((api) => api.name).toSorted(),
    );
  });

  it("writes the contract version: the catalog id and the first 12 hex of the catalog's sha256", () => {
    const { contractVersion } = JSON.parse(read("contract-version.json")) as {
      contractVersion: string;
    };
    const hash = createHash("sha256").update(read("catalog.json"), "utf8").digest("hex");
    expect(contractVersion).toBe(`${CATALOG_ID} sha256:${hash.slice(0, 12)}`);
  });

  it("writes a prompt that documents every registered component and carries no example block", () => {
    const md = read("prompt.md");
    expect(md).toContain("# atomic-a2ui");
    for (const api of COMPONENT_APIS) expect(md).toContain(`### ${api.name} —`);
    expect(jsonBlocks(md)).toEqual([]);
  });
});
