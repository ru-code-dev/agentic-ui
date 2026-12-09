import { DynamicStringSchema } from "@a2ui/web_core/v0_9";
import { schema } from "../../contract/api.ts";
import { size } from "../../contract/size.ts";
import { MARGIN, styleProps } from "../../contract/style.ts";

export default schema(
  {
    ...styleProps(MARGIN),
    text: DynamicStringSchema.describe(
      "REF:#/$defs/DynamicString|The caption text: a literal or a data-model binding.",
    ),
    size: size(),
  },
  "Small, muted secondary text.",
);
