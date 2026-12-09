import { describe, expect, it } from "vite-plus/test";
import contract from "atomic-a2ui/contract-version.json" with { type: "json" };
import { atomicKit } from "../src/index.ts";
import { atomicPrompt } from "./support/prompt.ts";

describe("atomic kit settings", () => {
  it("prompts with the default atomic prompt", () => {
    expect(atomicKit.context.prompt(atomicKit.context.defaults)).toBe(atomicPrompt);
  });

  it("names the contract version the catalog hashes to, embedded at build [A6-05]", () => {
    expect(atomicKit.contractVersion).toBe(contract.contractVersion);
    expect(atomicKit.contractVersion).toMatch(/^urn:atomic-a2ui:v1 sha256:[0-9a-f]{12}$/);
  });

  it("creates each chat's surfaces from its own state", () => {
    const first = atomicKit.createChatSurfaces();
    const second = atomicKit.createChatSurfaces();
    expect(first.processor).not.toBe(second.processor);
    first.dispose();
    second.dispose();
  });
});
