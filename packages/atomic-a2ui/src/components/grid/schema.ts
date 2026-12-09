import { ChildListSchema } from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { schema } from "../../contract/api.ts";
import { DIMENSIONS, GAP, MARGIN, PADDING, styleProps, SURFACE } from "../../contract/style.ts";

export default schema(
  {
    ...styleProps(PADDING, MARGIN, GAP, DIMENSIONS, SURFACE),
    columns: z.number().int().min(1).max(12).describe("Number of equal-width columns.").optional(),
    children: ChildListSchema.describe(
      "REF:#/$defs/ChildList|Child component ids placed into the grid in order.",
    ).optional(),
  },
  "A responsive grid that lays its children out in equal-width columns.",
);
