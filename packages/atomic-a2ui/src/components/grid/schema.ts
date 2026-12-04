import { ChildListSchema } from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { api } from "../../contract/api.ts";
import { LAYOUT, styleProps } from "../../contract/style.ts";

export const GridApi = api(
  "Grid",
  {
    ...styleProps(...LAYOUT),
    columns: z.number().int().min(1).max(12).describe("Number of equal-width columns.").optional(),
    children: ChildListSchema.describe(
      "REF:#/$defs/ChildList|Child component ids placed into the grid in order.",
    ).optional(),
  },
  "A responsive grid that lays its children out in equal-width columns.",
);
