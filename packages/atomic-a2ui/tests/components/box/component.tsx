import type { FC } from "react";
import type { ComponentProps } from "../../../src/contract/component.tsx";
import type schema from "./schema.ts";

const Box: FC<ComponentProps<typeof schema>> = ({ direction, columns, children, ...rest }) => (
  <div
    data-style={JSON.stringify(rest)}
    style={{
      display: columns === undefined ? "flex" : "grid",
      flexDirection: direction,
      gridTemplateColumns: columns === undefined ? undefined : `repeat(${columns}, minmax(0, 1fr))`,
    }}
  >
    {children}
  </div>
);

export default Box;
