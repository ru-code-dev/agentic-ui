import { DynamicStringSchema } from "@a2ui/web_core/v0_9";
import { schema } from "../../../src/contract/api.ts";
import { size } from "../../../src/contract/size.ts";
import { MARGIN, styleProps } from "../../../src/contract/style.ts";

export default schema(
  {
    ...styleProps(MARGIN),
    text: DynamicStringSchema.describe(
      "REF:#/$defs/DynamicString|The text: a literal or a data-model binding.",
    ),
    size: size(),
  },
  "A test-only line of text.",
);
