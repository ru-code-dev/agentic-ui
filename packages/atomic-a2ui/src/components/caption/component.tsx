import type { FC } from "react";
import type { ComponentProps } from "../../contract/component.tsx";
import { cssOf } from "../../styles/css.ts";
import { FONT_SIZE, MUTED, NO_MARGIN } from "../../styles/tokens.ts";
import type schema from "./schema.ts";

const Caption: FC<ComponentProps<typeof schema>> = ({ text, size, ...rest }) => (
  <p style={{ ...NO_MARGIN, ...cssOf(rest), color: MUTED, fontSize: FONT_SIZE[size ?? "xs"] }}>
    {text}
  </p>
);

export default Caption;
