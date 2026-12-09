import type { FC } from "react";
import type { ComponentProps } from "../../../src/contract/component.tsx";
import type schema from "./schema.ts";

const Label: FC<ComponentProps<typeof schema>> = ({ text, size, ...rest }) => (
  <p data-size={size} data-style={JSON.stringify(rest)} style={{ margin: 0 }}>
    {text}
  </p>
);

export default Label;
