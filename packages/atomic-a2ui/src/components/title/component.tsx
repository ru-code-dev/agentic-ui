import type { FC } from "react";
import type { ComponentProps } from "../../contract/component.tsx";
import { cssOf } from "../../styles/css.ts";
import { FONT_SIZE, HEADING, NO_MARGIN } from "../../styles/tokens.ts";
import type schema from "./schema.ts";

const Title: FC<ComponentProps<typeof schema>> = ({ text, size, ...rest }) => (
  <h2 style={{ ...NO_MARGIN, ...cssOf(rest), ...HEADING, fontSize: FONT_SIZE[size ?? "xl"] }}>
    {text}
  </h2>
);

export default Title;
