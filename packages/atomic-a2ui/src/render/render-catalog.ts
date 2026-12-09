import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import { Catalog } from "@a2ui/web_core/v0_9";
import { CATALOG_ID, CATALOG_OPTIONS, PROTOCOL_VERSION } from "../contract/catalog.ts";
import { COMPONENTS } from "../components/components.generated.ts";

/** The same catalog with the React implementation of each component, for an A2UI message processor. */
export const renderCatalog = new Catalog<ReactComponentImplementation>(
  CATALOG_ID,
  PROTOCOL_VERSION,
  [...COMPONENTS],
  [],
  CATALOG_OPTIONS,
);
