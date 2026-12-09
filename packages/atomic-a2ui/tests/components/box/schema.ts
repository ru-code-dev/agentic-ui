import { ChildListSchema } from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { schema } from "../../../src/contract/api.ts";
import { GROUPS, styleProps } from "../../../src/contract/style.ts";

export default schema(
  {
    ...styleProps(...Object.values(GROUPS)),
    direction: z.enum(["row", "column"]).describe("Main axis of the box.").optional(),
    columns: z.number().int().min(1).max(12).describe("Equal-width columns.").optional(),
    children: ChildListSchema.describe(
      "REF:#/$defs/ChildList|Child component ids laid out in order.",
    ).optional(),
  },
  "A test-only container: a row or column, or a grid of columns.",
);
