import { ActionSchema } from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { api } from "../../contract/api.ts";
import { size } from "../../contract/size.ts";
import { MARGIN, styleProps } from "../../contract/style.ts";

export const ButtonApi = api(
  "Button",
  {
    ...styleProps(...MARGIN, "w"),
    label: z.string().describe("The button's visible text."),
    color: z
      .enum(["primary", "secondary", "danger"])
      .describe("Visual intent of the button.")
      .optional(),
    size: size(),
    action: ActionSchema.describe(
      "REF:#/$defs/Action|What happens when the button is pressed.",
    ).optional(),
  },
  "A clickable button that dispatches its action.",
);
