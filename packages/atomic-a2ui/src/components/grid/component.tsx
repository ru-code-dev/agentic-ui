import type { FC } from "react";
import type { ComponentProps } from "../../contract/component.tsx";
import { cssOf } from "../../styles/css.ts";
import type schema from "./schema.ts";

const Grid: FC<ComponentProps<typeof schema>> = ({ columns, children, ...rest }) => (
  <div
    style={{
      display: "grid",
      ...cssOf(rest),
      gridTemplateColumns: columns === undefined ? undefined : `repeat(${columns}, minmax(0, 1fr))`,
    }}
  >
    {children}
  </div>
);

export default Grid;
