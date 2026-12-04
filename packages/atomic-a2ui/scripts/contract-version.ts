import { createHash } from "node:crypto";
import { CATALOG_ID, contract } from "../src/contract/catalog.ts";

export const catalogJson = (): string => `${JSON.stringify(contract.toJson(), null, 2)}\n`;

export const contractVersion = (): string =>
  `${CATALOG_ID} sha256:${createHash("sha256").update(catalogJson(), "utf8").digest("hex").slice(0, 12)}`;
