import { describe, expect, it } from "vite-plus/test";
import { validate } from "atomic-a2ui";
import contract from "atomic-a2ui/contract-version.json" with { type: "json" };
import { CATALOG_ID } from "atomic-a2ui/tooling";
import { integrations } from "../src/integrations.ts";
import { atomicKit } from "../src/kit.ts";
import { atomicPrompt } from "./support/prompt.ts";

describe("atomic kit settings", () => {
  it("identifies the kit and its catalog", () => {
    expect(atomicKit.id).toBe("atomic");
    expect(atomicKit.label).toBe("atomic");
    expect(atomicKit.catalogId).toBe(CATALOG_ID);
    expect(atomicKit.catalog.id).toBe(CATALOG_ID);
    expect(atomicKit.theme).toEqual({ mode: "light", background: "#ffffff" });
  });

  it("validates with the atomic validator and prompts with the default atomic prompt", () => {
    expect(atomicKit.validate).toBe(validate);
    expect(atomicKit.context.prompt(atomicKit.context.defaults)).toBe(atomicPrompt);
  });

  it("offers the two host-chat integrations and the preset mock rules of its demos", () => {
    expect(atomicKit.integrations).toBe(integrations);
    expect(atomicKit.mockRules.map((rule) => rule.event)).toEqual([
      "call",
      "message",
      "contact-member",
      "confirm-order",
      "subscribe",
      "submit",
    ]);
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

  it("carries demos for every component", () => {
    expect(atomicKit.componentDemos.length).toBe(6);
    expect(atomicKit.compositionDemos.length).toBeGreaterThan(0);
  });
});
