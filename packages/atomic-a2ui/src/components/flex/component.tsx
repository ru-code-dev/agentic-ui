import type { FC } from "react";
import type { ComponentProps } from "../../contract/component.tsx";
import { cssOf } from "../../styles/css.ts";
import type schema from "./schema.ts";

const Flex: FC<ComponentProps<typeof schema>> = ({
  direction,
  align,
  justify,
  children,
  ...rest
}) => (
  <div
    style={{
      display: "flex",
      ...cssOf(rest),
      flexDirection: direction,
      alignItems: align,
      justifyContent: justify,
    }}
  >
    {children}
  </div>
);

export default Flex;
