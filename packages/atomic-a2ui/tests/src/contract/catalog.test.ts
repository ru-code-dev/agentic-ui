import { describe, expect, it } from "vite-plus/test";
import { contract, CATALOG_ID } from "../../../src/contract/catalog.ts";
import { COMPONENT_APIS } from "../../../src/components/schemas.generated.ts";
import { renderCatalog } from "../../../src/render/render-catalog.ts";

const names = COMPONENT_APIS.map((api) => api.name).toSorted();

describe("catalog json", () => {
  it("builds a v0.9 catalog document for every registered component, and no other", () => {
    const json = contract.toJson();
    expect(json["catalogId"]).toBe(CATALOG_ID);
    expect(names.length).toBeGreaterThan(0);
    expect(Object.keys(json["components"] as object).toSorted()).toEqual(names);
  });

  it("exposes a render catalog targeting the same id with the same components", () => {
    expect(renderCatalog.id).toBe(CATALOG_ID);
    expect([...renderCatalog.components.keys()].toSorted()).toEqual(names);
  });
});
