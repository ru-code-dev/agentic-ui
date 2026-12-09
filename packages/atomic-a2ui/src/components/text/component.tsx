import type { FC } from "react";
import type { ComponentProps } from "../../contract/component.tsx";
import { cssOf } from "../../styles/css.ts";
import { FONT_SIZE, NO_MARGIN } from "../../styles/tokens.ts";
import type schema from "./schema.ts";

const Text: FC<ComponentProps<typeof schema>> = ({ text, size, ...rest }) => (
  <p style={{ ...NO_MARGIN, ...cssOf(rest), fontSize: FONT_SIZE[size ?? "md"] }}>{text}</p>
);

export default Text;
