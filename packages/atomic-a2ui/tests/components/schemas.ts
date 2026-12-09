import type { AtomicApi } from "../../src/contract/api.ts";
import boxSchema from "./box/schema.ts";
import labelSchema from "./label/schema.ts";
import pressSchema from "./press/schema.ts";

export const APIS = {
  Box: { name: "Box", schema: boxSchema },
  Label: { name: "Label", schema: labelSchema },
  Press: { name: "Press", schema: pressSchema },
} as const;

export const COMPONENT_APIS: readonly AtomicApi[] = Object.values(APIS);
