import {
  Catalog,
  type CatalogOptions,
  type ComponentApi,
  type FunctionApi,
} from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { COMPONENT_APIS } from "../components/schemas.ts";

/** The catalog id (`urn:atomic-a2ui:v1`) every `createSurface` of an atomic reply names. */
export const CATALOG_ID = "urn:atomic-a2ui:v1";
export const PROTOCOL_VERSION = "v0.9";

export const CATALOG_OPTIONS = {
  schemaUri: "https://json-schema.org/draft/2020-12/schema",
  schemaId: CATALOG_ID,
  title: "atomic-a2ui",
  description: "Components of the atomic-a2ui kit.",
  declaredProtocolVersion: null,
  commonTypesUri: "https://a2ui.org/specification/v0_9/common_types.json",
  themeSchema: z.object({}).strict(),
  themeLocation: "defs",
  unions: { anyComponent: true },
  defs: { anyFunction: false },
} satisfies CatalogOptions;

/** The A2UI catalog of the six components (the contract: schemas only, what `catalog.json` is built from). */
export const contract = new Catalog<ComponentApi, FunctionApi>(
  CATALOG_ID,
  PROTOCOL_VERSION,
  [...COMPONENT_APIS],
  [],
  CATALOG_OPTIONS,
);
