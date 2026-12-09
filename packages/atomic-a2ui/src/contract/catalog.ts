import {
  Catalog,
  type CatalogOptions,
  type ComponentApi,
  type FunctionApi,
} from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { COMPONENT_APIS } from "../components/schemas.generated.ts";
import { VALUE_DEFS } from "./style.ts";

/** The catalog id (`urn:atomic-a2ui:v1`) every `createSurface` of an atomic reply names. */
export const CATALOG_ID = "urn:atomic-a2ui:v1";
export const PROTOCOL_VERSION = "v0.9";
const COMMON_TYPES = "https://a2ui.org/specification/v0_9/common_types.json";

export const CATALOG_OPTIONS = {
  schemaUri: "https://json-schema.org/draft/2020-12/schema",
  schemaId: CATALOG_ID,
  title: "atomic-a2ui",
  description: "Components of the atomic-a2ui kit.",
  declaredProtocolVersion: null,
  commonTypesUri: COMMON_TYPES,
  themeSchema: z.object({}).strict(),
  themeLocation: "defs",
  unions: { anyComponent: true },
  defs: { anyFunction: false },
  defModels: VALUE_DEFS,
} satisfies CatalogOptions;

const FOREIGN = `${COMMON_TYPES}#/$defs/`;

function localize(node: unknown, own: ReadonlySet<string>): void {
  if (Array.isArray(node)) {
    for (const item of node) localize(item, own);
    return;
  }
  if (typeof node !== "object" || node === null) return;
  const record = node as Record<string, unknown>;
  const ref = record["$ref"];
  if (typeof ref === "string" && ref.startsWith(FOREIGN) && own.has(ref.slice(FOREIGN.length)))
    record["$ref"] = `#/$defs/${ref.slice(FOREIGN.length)}`;
  for (const value of Object.values(record)) localize(value, own);
}

class AtomicCatalog extends Catalog<ComponentApi, FunctionApi> {
  override toJson(): Record<string, unknown> {
    const document = super.toJson();
    localize(document, new Set(Object.keys(document["$defs"] as Record<string, unknown>)));
    return document;
  }
}

/** The A2UI catalog of the six components (the contract: schemas only, what `catalog.json` is built from). */
export const contract: Catalog<ComponentApi, FunctionApi> = new AtomicCatalog(
  CATALOG_ID,
  PROTOCOL_VERSION,
  [...COMPONENT_APIS],
  [],
  CATALOG_OPTIONS,
);
