import { describe, expect, it } from "vite-plus/test";
import { contract, CATALOG_ID } from "../../../src/contract/catalog.ts";
import { renderCatalog } from "../../../src/render/render-catalog.ts";

const COMPONENT_NAMES = ["Button", "Caption", "Flex", "Grid", "Text", "Title"];

describe("catalog json", () => {
  it("builds a v0.9 catalog document for the six components", () => {
    const json = contract.toJson();
    expect(json["catalogId"]).toBe(CATALOG_ID);
    expect(Object.keys(json["components"] as object).toSorted()).toEqual(COMPONENT_NAMES);
  });

  it("declares a theme with no properties and no function that could be called", () => {
    const defs = contract.toJson()["$defs"] as Record<string, unknown>;
    expect(defs["theme"]).toEqual({ type: "object", properties: {}, additionalProperties: false });
    expect(defs["anyFunction"]).toBe(false);
  });

  it("exposes a render catalog targeting the same id", () => {
    expect(renderCatalog.id).toBe(CATALOG_ID);
    expect([...renderCatalog.components.keys()].toSorted()).toEqual(COMPONENT_NAMES);
  });
});
