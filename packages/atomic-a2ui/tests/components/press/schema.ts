import { ActionSchema } from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { schema } from "../../../src/contract/api.ts";
import { size } from "../../../src/contract/size.ts";
import { MARGIN, styleProps } from "../../../src/contract/style.ts";

export default schema(
  {
    ...styleProps(MARGIN, "w"),
    label: z.string().describe("The visible text."),
    tone: z.enum(["plain", "loud"]).describe("Visual intent.").optional(),
    size: size(),
    action: ActionSchema.describe("REF:#/$defs/Action|What happens when pressed.").optional(),
  },
  "A test-only button that dispatches its action.",
);
