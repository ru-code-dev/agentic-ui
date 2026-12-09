import { ChildListSchema } from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { schema } from "../../contract/api.ts";
import { DIMENSIONS, GAP, MARGIN, PADDING, styleProps, SURFACE } from "../../contract/style.ts";

const ALIGN = ["start", "center", "end", "stretch"] as const;
const JUSTIFY = ["start", "center", "end", "space-between", "space-around"] as const;

export default schema(
  {
    ...styleProps(PADDING, MARGIN, GAP, DIMENSIONS, SURFACE),
    direction: z
      .enum(["row", "column"])
      .describe("Main axis: row places children side by side, column stacks them.")
      .optional(),
    align: z.enum(ALIGN).describe("Alignment of children across the main axis.").optional(),
    justify: z.enum(JUSTIFY).describe("Distribution of children along the main axis.").optional(),
    children: ChildListSchema.describe(
      "REF:#/$defs/ChildList|Child component ids laid out in order.",
    ).optional(),
  },
  "A flexbox row or column; use gap for spacing between children.",
);
