import { DynamicStringSchema } from "@a2ui/web_core/v0_9";
import { api } from "../../contract/api.ts";
import { size } from "../../contract/size.ts";
import { MARGIN, styleProps } from "../../contract/style.ts";

export const TextApi = api(
  "Text",
  {
    ...styleProps(...MARGIN),
    text: DynamicStringSchema.describe(
      "REF:#/$defs/DynamicString|The body text: a literal or a data-model binding.",
    ),
    size: size(),
  },
  "A paragraph of body text.",
);
