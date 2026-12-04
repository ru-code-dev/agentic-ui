import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { writeArtifacts } from "../../scripts/catalog.ts";
import { validateAfter } from "../../src/validation/validate.ts";

const read = (file: string): string => readFileSync(`dist/${file}`, "utf8");

const jsonBlocks = (text: string): unknown[] =>
  [...text.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1] as string));

describe("catalog script", () => {
  it("[PR-01] writes a parseable catalog.json for the six components", () => {
    writeArtifacts("dist");
    const json = JSON.parse(read("catalog.json")) as Record<string, unknown>;
    expect(json["catalogId"]).toBe("urn:atomic-a2ui:v1");
    expect(Object.keys(json["components"] as object).toSorted()).toEqual([
      "Button",
      "Caption",
      "Flex",
      "Grid",
      "Text",
      "Title",
    ]);
  });

  it("writes the contract version: the catalog id and the first 12 hex of the catalog's sha256", () => {
    writeArtifacts("dist");
    const { contractVersion } = JSON.parse(read("contract-version.json")) as {
      contractVersion: string;
    };
    const hash = createHash("sha256").update(read("catalog.json"), "utf8").digest("hex");
    expect(contractVersion).toBe(`urn:atomic-a2ui:v1 sha256:${hash.slice(0, 12)}`);
  });

  it("writes a prompt whose examples validate as one chat, in order", () => {
    const md = read("prompt.md");
    expect(md).toContain("# atomic-a2ui");
    const examples = jsonBlocks(md) as A2uiMessage[][];
    expect(examples.length).toBeGreaterThan(0);
    examples.forEach((example, index) =>
      expect(validateAfter(examples.slice(0, index), example).ok).toBe(true),
    );
  });
});
